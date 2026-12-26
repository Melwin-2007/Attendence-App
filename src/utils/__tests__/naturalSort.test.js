import { compareRollNo, normalizeTextKey, normalizeUsn } from '../naturalSort';

describe('naturalSort helpers', () => {
  it('should sort zero-padded and alphanumeric roll numbers naturally', () => {
    const input = ['10B', '2', '010', '10A', '001', '9', '002'];
    const sorted = [...input].sort(compareRollNo);
    expect(sorted).toEqual(['001', '002', '2', '9', '010', '10A', '10B']);
  });

  it('should preserve deterministic order for equal numeric values with different padding', () => {
    expect(compareRollNo('002', '2')).toBeLessThan(0);
    expect(compareRollNo('2', '002')).toBeGreaterThan(0);
    expect(compareRollNo('001', '001')).toBe(0);
  });

  it('should normalize USN and text keys safely', () => {
    expect(normalizeUsn('  1rv24cs001 ')).toBe('1RV24CS001');
    expect(normalizeTextKey('  Data Structures  ')).toBe('data structures');
  });
});
