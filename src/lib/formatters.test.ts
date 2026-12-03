import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatEditorialIndexFa,
  formatReadingTimeFa,
  isActiveRoute,
  normalizePath,
  toPersianDigits,
} from './formatters';

test('toPersianDigits converts ASCII numerals while preserving text', () => {
  assert.equal(toPersianDigits(1404), '۱۴۰۴');
  assert.equal(toPersianDigits('021-8800-0000'), '۰۲۱-۸۸۰۰-۰۰۰۰');
  assert.equal(toPersianDigits('ماده 10 قانون مدنی'), 'ماده ۱۰ قانون مدنی');
});

test('normalizePath strips trailing slashes while preserving root', () => {
  assert.equal(normalizePath('/'), '/');
  assert.equal(normalizePath('/about/'), '/about');
  assert.equal(normalizePath('/practice-areas///'), '/practice-areas');
});

test('isActiveRoute matches exact root and nested sub-routes accurately', () => {
  assert.equal(isActiveRoute('/', '/'), true);
  assert.equal(isActiveRoute('/about', '/'), false);
  assert.equal(isActiveRoute('/practice-areas', '/practice-areas'), true);
  assert.equal(isActiveRoute('/practice-areas/corporate-law', '/practice-areas'), true);
  assert.equal(isActiveRoute('/practice-areas-extra', '/practice-areas'), false);
});

test('formatReadingTimeFa clamps values below 1 and uses Persian numerals', () => {
  assert.equal(formatReadingTimeFa(6), '۶ دقیقه مطالعه');
  assert.equal(formatReadingTimeFa(0), '۱ دقیقه مطالعه');
});

test('formatEditorialIndexFa produces two-digit Persian editorial indices', () => {
  assert.equal(formatEditorialIndexFa(1), '۰۱');
  assert.equal(formatEditorialIndexFa(12), '۱۲');
});
