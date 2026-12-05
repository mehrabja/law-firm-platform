import type { Json } from '@/types/supabase';

export type AllowedTextAlign = 'right' | 'center' | 'left' | 'justify';

export interface TiptapMark {
  readonly type: 'bold' | 'italic' | 'underline' | 'link';
  readonly attrs?: {
    readonly href?: string;
    readonly target?: string;
    readonly rel?: string;
  };
}

export interface TiptapNode {
  readonly type:
    | 'doc'
    | 'paragraph'
    | 'heading'
    | 'bulletList'
    | 'orderedList'
    | 'listItem'
    | 'blockquote'
    | 'image'
    | 'table'
    | 'tableRow'
    | 'tableHeader'
    | 'tableCell'
    | 'horizontalRule'
    | 'hardBreak'
    | 'text';
  readonly attrs?: {
    readonly level?: 2 | 3 | 4;
    readonly textAlign?: AllowedTextAlign;
    readonly src?: string;
    readonly alt?: string;
    readonly title?: string;
    readonly colspan?: number;
    readonly rowspan?: number;
  };
  readonly text?: string;
  readonly marks?: readonly TiptapMark[];
  readonly content?: readonly TiptapNode[];
}

export interface TiptapDoc {
  readonly type: 'doc';
  readonly content: readonly TiptapNode[];
}

export const EMPTY_TIPTAP_DOC: TiptapDoc = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

const ALLOWED_NODE_TYPES = new Set<TiptapNode['type']>([
  'doc',
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'image',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'horizontalRule',
  'hardBreak',
  'text',
]);

const ALLOWED_ALIGNMENTS = new Set<AllowedTextAlign>(['right', 'center', 'left', 'justify']);

/**
 * Validates link URLs strictly — allows only http(s), mailto, tel, hash, or relative paths.
 * Blocks javascript:, data:, vbscript:, and malformed control-character payloads.
 */
export function isSafeHref(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

/**
 * Validates image URLs strictly — allows only https://, http://, or site-relative paths.
 */
export function isSafeImageSrc(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeMarks(rawMarks: unknown): TiptapMark[] | undefined {
  if (!Array.isArray(rawMarks)) return undefined;
  const result: TiptapMark[] = [];

  for (const item of rawMarks) {
    if (!item || typeof item !== 'object') continue;
    const mark = item as Record<string, unknown>;
    const type = mark.type;

    if (type === 'bold' || type === 'italic' || type === 'underline') {
      result.push({ type });
    } else if (type === 'link') {
      const attrs =
        mark.attrs && typeof mark.attrs === 'object'
          ? (mark.attrs as Record<string, unknown>)
          : {};
      const href = typeof attrs.href === 'string' ? attrs.href.trim() : '';
      if (isSafeHref(href)) {
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        result.push({
          type: 'link',
          attrs: {
            href,
            ...(isExternal
              ? { target: '_blank', rel: 'noopener noreferrer nofollow' }
              : {}),
          },
        });
      }
    }
  }

  return result.length > 0 ? result : undefined;
}

function sanitizeNode(raw: unknown): TiptapNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const node = raw as Record<string, unknown>;
  const type = node.type;

  if (typeof type !== 'string' || !ALLOWED_NODE_TYPES.has(type as TiptapNode['type'])) {
    return null;
  }

  const typedType = type as TiptapNode['type'];

  if (typedType === 'text') {
    const text = typeof node.text === 'string' ? node.text : '';
    const marks = sanitizeMarks(node.marks);
    return {
      type: 'text',
      text,
      ...(marks ? { marks } : {}),
    };
  }

  const rawAttrs =
    node.attrs && typeof node.attrs === 'object'
      ? (node.attrs as Record<string, unknown>)
      : {};
  const cleanAttrs: Record<string, unknown> = {};

  if (
    typeof rawAttrs.textAlign === 'string' &&
    ALLOWED_ALIGNMENTS.has(rawAttrs.textAlign as AllowedTextAlign)
  ) {
    cleanAttrs.textAlign = rawAttrs.textAlign;
  }

  if (typedType === 'heading') {
    const rawLevel = Number(rawAttrs.level);
    cleanAttrs.level = rawLevel === 2 || rawLevel === 3 || rawLevel === 4 ? rawLevel : 2;
  }

  if (typedType === 'image') {
    const src = typeof rawAttrs.src === 'string' ? rawAttrs.src.trim() : '';
    if (!isSafeImageSrc(src)) {
      return null;
    }
    cleanAttrs.src = src;
    if (typeof rawAttrs.alt === 'string') {
      cleanAttrs.alt = rawAttrs.alt.trim().slice(0, 300);
    }
    if (typeof rawAttrs.title === 'string' && rawAttrs.title.trim()) {
      cleanAttrs.title = rawAttrs.title.trim().slice(0, 200);
    }
  }

  if (typedType === 'tableCell' || typedType === 'tableHeader') {
    if (typeof rawAttrs.colspan === 'number' && rawAttrs.colspan > 1 && rawAttrs.colspan <= 12) {
      cleanAttrs.colspan = Math.floor(rawAttrs.colspan);
    }
    if (typeof rawAttrs.rowspan === 'number' && rawAttrs.rowspan > 1 && rawAttrs.rowspan <= 20) {
      cleanAttrs.rowspan = Math.floor(rawAttrs.rowspan);
    }
  }

  const rawContent = Array.isArray(node.content) ? node.content : undefined;
  const cleanContent = rawContent
    ? rawContent.map(sanitizeNode).filter((child): child is TiptapNode => child !== null)
    : undefined;

  return {
    type: typedType,
    ...(Object.keys(cleanAttrs).length > 0 ? { attrs: cleanAttrs } : {}),
    ...(cleanContent && cleanContent.length > 0 ? { content: cleanContent } : {}),
  };
}

/**
 * Sanitizes and normalizes any unknown/JSONB payload into a strict, whitelisted
 * Tiptap ProseMirror document safe for both editor hydration and public rendering.
 */
export function normalizeTiptapDoc(input: unknown): TiptapDoc {
  if (typeof input === 'string' && input.trim().length > 0) {
    return {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: input.trim() }],
        },
      ],
    };
  }

  if (!input || typeof input !== 'object') {
    return EMPTY_TIPTAP_DOC;
  }

  const raw = input as Record<string, unknown>;
  if (raw.type === 'doc' && Array.isArray(raw.content)) {
    const cleanChildren = raw.content
      .map(sanitizeNode)
      .filter((child): child is TiptapNode => child !== null);

    if (cleanChildren.length > 0) {
      return {
        type: 'doc',
        content: cleanChildren,
      };
    }
  }

  return EMPTY_TIPTAP_DOC;
}

export function tiptapDocToJson(doc: TiptapDoc): Json {
  return normalizeTiptapDoc(doc) as unknown as Json;
}

export function extractPlainTextFromTiptap(doc: TiptapDoc): string {
  const chunks: string[] = [];

  function walk(node: TiptapNode) {
    if (node.type === 'text' && node.text) {
      chunks.push(node.text);
    }
    if (node.content) {
      for (const child of node.content) {
        walk(child);
      }
    }
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'listItem' ||
      node.type === 'tableRow'
    ) {
      chunks.push(' ');
    }
  }

  for (const child of doc.content) {
    walk(child);
  }

  return chunks.join('').replace(/\s+/g, ' ').trim();
}

export function tiptapDocHasContent(doc: TiptapDoc): boolean {
  if (extractPlainTextFromTiptap(doc).length > 0) {
    return true;
  }
  function hasImage(node: TiptapNode): boolean {
    if (node.type === 'image') return true;
    return node.content ? node.content.some(hasImage) : false;
  }
  return doc.content.some(hasImage);
}

export function estimateReadingMinutesFromTiptap(doc: TiptapDoc): number {
  const text = extractPlainTextFromTiptap(doc);
  if (!text) return 1;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(wordCount / 180));
}
