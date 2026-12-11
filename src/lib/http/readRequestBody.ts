export type LimitedBodyReadResult =
  | { readonly ok: true; readonly text: string; readonly byteLength: number }
  | { readonly ok: false; readonly reason: 'too_large' | 'unreadable' };

/**
 * Reads a request body incrementally and stops as soon as the UTF-8 byte limit
 * is exceeded. Unlike request.text(), memory use is bounded by maxBytes.
 */
export async function readRequestBodyWithLimit(
  request: Request,
  maxBytes: number,
): Promise<LimitedBodyReadResult> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError('maxBytes must be a non-negative safe integer.');
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength && /^\d+$/.test(contentLength)) {
    const declaredLength = Number(contentLength);
    if (Number.isSafeInteger(declaredLength) && declaredLength > maxBytes) {
      try {
        await request.body?.cancel();
      } catch {
        // The size violation is already established by the declared length.
      }
      return { ok: false, reason: 'too_large' };
    }
  }

  if (!request.body) {
    return { ok: true, text: '', byteLength: 0 };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let byteLength = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      byteLength += value.byteLength;
      if (byteLength > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // The size violation is already established; keep the 413 response.
        }
        return { ok: false, reason: 'too_large' };
      }

      chunks.push(decoder.decode(value, { stream: true }));
    }

    chunks.push(decoder.decode());
    return { ok: true, text: chunks.join(''), byteLength };
  } catch {
    try {
      await reader.cancel();
    } catch {
      // Preserve the original read failure.
    }
    return { ok: false, reason: 'unreadable' };
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // A cancelled or errored stream may already have released its reader.
    }
  }
}
