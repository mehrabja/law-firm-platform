import test from 'node:test';
import assert from 'node:assert/strict';
import { getWrappedFocusIndex } from './focusTrap';

test('getWrappedFocusIndex wraps Shift+Tab from first item to last item', () => {
  assert.equal(getWrappedFocusIndex(0, 5, true), 4);
});

test('getWrappedFocusIndex wraps Tab from last item to first item', () => {
  assert.equal(getWrappedFocusIndex(4, 5, false), 0);
});

test('getWrappedFocusIndex returns null for normal in-bounds progression', () => {
  assert.equal(getWrappedFocusIndex(1, 5, false), null);
  assert.equal(getWrappedFocusIndex(2, 5, true), null);
});

test('getWrappedFocusIndex pulls focus back inside when active element is outside container', () => {
  assert.equal(getWrappedFocusIndex(-1, 5, false), 0);
  assert.equal(getWrappedFocusIndex(-1, 5, true), 4);
});

test('getWrappedFocusIndex returns null for empty focusable list', () => {
  assert.equal(getWrappedFocusIndex(0, 0, false), null);
});
