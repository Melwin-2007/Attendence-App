import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

import { ERROR_CODES } from '../../contracts';
import { parseWorkbookBytes } from '../parseWorkbook';
import { validateImportRows } from '../validateImport';

const FIXTURES_DIR = path.resolve('scripts/fixtures');

async function makeBuffer(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  for (const r of rows) {
    ws.addRow(r);
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

describe('Member B M4 difficult import files', () => {
  it('should parse messy fixture with title row, blank rows, spaces, alt headers, Unicode, =name, and gap warning', async () => {
    const bytes = new Uint8Array(fs.readFileSync(path.join(FIXTURES_DIR, 'students_messy.xlsx')));
    const parsed = await parseWorkbookBytes(bytes);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.headerRowNumber).toBe(3);
    expect(parsed.data.needsManualMapping).toBe(false);

    const validated = validateImportRows(parsed.data.rows, parsed.data.mapping);
    expect(validated.errors).toHaveLength(0);
    expect(validated.validRows).toHaveLength(3);
    expect(validated.validRows[0]).toEqual({
      rollNo: '001',
      usn: '1RV24CS001',
      name: 'José O’Connor',
    });
    expect(validated.validRows[1].name).toBe('=TEST FORMULA');
    expect(validated.warnings.some((w) => w.code === 'ROLL_GAP')).toBe(true);
  });

  it('should convert numeric roll numbers to text and emit warning', async () => {
    const bytes = await makeBuffer([
      ['Roll No', 'USN', 'Name'],
      [1, '1RV24CS001', 'Numeric Roll'],
    ]);
    const parsed = await parseWorkbookBytes(bytes);
    expect(parsed.ok).toBe(true);
    const validated = validateImportRows(parsed.data.rows, parsed.data.mapping);
    expect(validated.errors).toHaveLength(0);
    expect(validated.validRows[0].rollNo).toBe('1');
    expect(typeof validated.validRows[0].rollNo).toBe('string');
    expect(validated.warnings.some((w) => w.code === 'NUMERIC_ROLL_CONVERTED')).toBe(true);
  });

  it('should request manual mapping when headers are unrecognized and support override', async () => {
    const bytes = await makeBuffer([
      ['ColA', 'ColB', 'ColC'],
      ['001', '1RV24CS001', 'Manual Mapped'],
    ]);
    const parsed = await parseWorkbookBytes(bytes);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.needsManualMapping).toBe(true);

    const overridden = await parseWorkbookBytes(bytes, { rollNo: 0, usn: 1, name: 2 });
    expect(overridden.data.needsManualMapping).toBe(false);
    const validated = validateImportRows(overridden.data.rows, overridden.data.mapping);
    expect(validated.validRows).toHaveLength(1);
    expect(validated.validRows[0].name).toBe('Manual Mapped');
  });

  it('should reject empty 0-byte file cleanly', async () => {
    const res = await parseWorkbookBytes(new Uint8Array(0));
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe(ERROR_CODES.FILE_INVALID);
  });

  it('should reject renamed non-xlsx text file cleanly', async () => {
    const fake = Buffer.from('Roll,USN,Name\n001,1RV24CS001,Not Excel');
    const res = await parseWorkbookBytes(new Uint8Array(fake));
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe(ERROR_CODES.FILE_INVALID);
  });

  it('should reject OLE2 password-protected / encrypted workbook with FILE_ENCRYPTED', async () => {
    const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
    const res = await parseWorkbookBytes(ole2);
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe(ERROR_CODES.FILE_ENCRYPTED);
  });

  it('should report EMPTY_DATA cleanly for header-only file', async () => {
    const bytes = await makeBuffer([['Roll No', 'USN', 'Name']]);
    const parsed = await parseWorkbookBytes(bytes);
    expect(parsed.ok).toBe(true);
    const validated = validateImportRows(parsed.data.rows, parsed.data.mapping);
    expect(validated.validRows).toHaveLength(0);
    expect(validated.errors[0].code).toBe('EMPTY_DATA');
  });
});
