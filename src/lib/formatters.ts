const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

/**
 * Converts ASCII digits (0-9) into Persian numerals (۰-۹) for Persian UI copy.
 */
export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (digit) => {
    const idx = Number(digit);
    return PERSIAN_DIGITS[idx] ?? digit;
  });
}

/**
 * Normalizes a route path by removing trailing slashes (except root "/").
 */
export function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') {
    return '/';
  }
  return pathname.replace(/\/+$/, '') || '/';
}

/**
 * Checks whether a navigation link matches the current page pathname.
 */
export function isActiveRoute(currentPath: string, targetHref: string): boolean {
  const normalizedCurrent = normalizePath(currentPath);
  const normalizedTarget = normalizePath(targetHref);

  if (normalizedTarget === '/') {
    return normalizedCurrent === '/';
  }

  return (
    normalizedCurrent === normalizedTarget ||
    normalizedCurrent.startsWith(`${normalizedTarget}/`)
  );
}

/**
 * Formats estimated reading time in Persian.
 */
export function formatReadingTimeFa(minutes: number): string {
  const safeMinutes = Math.max(1, Math.round(minutes));
  return `${toPersianDigits(safeMinutes)} دقیقه مطالعه`;
}

/**
 * Formats an editorial zero-padded Persian index (e.g. 1 -> "۰۱").
 */
export function formatEditorialIndexFa(index: number): string {
  const padded = String(Math.max(1, index)).padStart(2, '0');
  return toPersianDigits(padded);
}
