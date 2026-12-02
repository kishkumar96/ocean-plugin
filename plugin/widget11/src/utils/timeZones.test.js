import { formatTvt, formatUtc, formatAge } from './timeZones';

describe('timeZones', () => {
  const t = new Date('2026-12-02T13:30:00Z');

  test('TVT is UTC+12 and rolls over the date', () => {
    expect(formatUtc(t)).toBe('02 Dec 13:30 UTC');
    expect(formatTvt(t)).toBe('03 Dec 01:30 TVT');
  });

  test('invalid dates give empty strings / null', () => {
    expect(formatUtc(new Date('nope'))).toBe('');
    expect(formatTvt(null)).toBe('');
    expect(formatAge(new Date('nope'))).toBeNull();
  });

  test('formatAge', () => {
    const now = new Date('2026-12-02T13:30:00Z');
    expect(formatAge(new Date('2026-12-02T12:45:00Z'), now)).toBe('45 min ago');
    expect(formatAge(new Date('2026-12-02T10:30:00Z'), now)).toBe('3 h ago');
    expect(formatAge(new Date('2026-11-30T10:30:00Z'), now)).toBe('2 d 3 h ago');
    expect(formatAge(new Date('2026-12-03T00:00:00Z'), now)).toBeNull();
  });
});
