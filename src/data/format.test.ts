import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDuration } from './format';

describe('formatDuration', () => {
  it.each([
    [0, 'n/a'],
    [-5, 'n/a'],
    [Number.NaN, 'n/a'],
    [400, '<1s'],
    [8_900, '9s'],
    [48_200, '48s'],
    [60_000, '1m'],
    [72_000, '1m 12s'],
  ])('formats %s ms as %s', (ms, expected) => {
    expect(formatDuration(ms)).toBe(expected);
  });
});

describe('formatDateTime', () => {
  it('formats in UTC regardless of the machine time zone', () => {
    expect(formatDateTime('2026-12-10T14:32:00Z')).toBe('10 Dec 2026, 14:32 UTC');
  });

  it('does not throw on an invalid date', () => {
    expect(formatDateTime('not a date')).toBe('Unknown date');
  });
});
