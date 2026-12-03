/**
 * Selector matching keyboard-focusable elements inside modal dialogs.
 */
export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Computes the next focusable element index when trapping Tab / Shift+Tab
 * inside a modal dialog. Returns null when default browser Tab progression
 * inside the modal should proceed, or the target index when wrapping is needed.
 */
export function getWrappedFocusIndex(
  currentIndex: number,
  totalFocusable: number,
  shiftKey: boolean,
): number | null {
  if (totalFocusable <= 0) {
    return null;
  }

  // If focus escaped outside the container, pull it back to first or last element.
  if (currentIndex < 0 || currentIndex >= totalFocusable) {
    return shiftKey ? totalFocusable - 1 : 0;
  }

  if (shiftKey && currentIndex === 0) {
    return totalFocusable - 1;
  }

  if (!shiftKey && currentIndex === totalFocusable - 1) {
    return 0;
  }

  return null;
}
