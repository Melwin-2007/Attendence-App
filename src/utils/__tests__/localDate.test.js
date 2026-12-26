import { getLocalDateString, getLocalTimestamp } from '../localDate';

describe('localDate helpers', () => {
  it('should format date using local calendar fields instead of UTC', () => {
    const sample = new Date(2026, 11, 26, 0, 15, 0); // 00:15 local time
    expect(getLocalDateString(sample)).toBe('2026-12-26');
  });

  it('should zero-pad single-digit month and day values', () => {
    const sample = new Date(2026, 0, 5, 9, 3, 7);
    expect(getLocalDateString(sample)).toBe('2026-01-05');
    expect(getLocalTimestamp(sample)).toBe('2026-01-05 09:03:07');
  });

  it('should throw on invalid Date input', () => {
    expect(() => getLocalDateString(new Date('invalid'))).toThrow();
    expect(() => getLocalTimestamp('2026-12-26')).toThrow();
  });
});
