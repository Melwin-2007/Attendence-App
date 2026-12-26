/**
 * Pure student import validator (Member B - M2 & M4).
 * Produces exact 1-based Excel row-numbered errors and non-blocking warnings.
 * - Roll number gaps are WARNINGS, never errors.
 * - Duplicate roll/USN and missing required fields are ERRORS.
 * - Keeps rollNo as TEXT; trims surrounding spaces; normalizes USN uppercase.
 * - Skips completely blank rows silently.
 */
import { compareRollNo, normalizeUsn } from '../utils/naturalSort';

const NUMERIC_PREFIX_REGEX = /^(\d+)$/;

function cellAt(cells, colIndex) {
  if (colIndex === null || colIndex === undefined || colIndex < 0) {
    return { text: '', wasNumeric: false };
  }
  return cells[colIndex] ?? { text: '', wasNumeric: false };
}

/**
 * Validates parsed Excel rows against the resolved column mapping.
 *
 * @param {Array<{ rowNumber: number, cells: Array<{ text: string, wasNumeric: boolean }> }>} rows
 * @param {{ rollNo: number, usn: number, name: number }} mapping
 * @returns {{ validRows: Array<{ rollNo: string, usn: string, name: string }>, errors: Array<{ rowNumber: number, field: string, code: string, message: string }>, warnings: Array<{ rowNumber?: number, code: string, message: string }> }}
 */
export function validateImportRows(rows, mapping) {
  const validRows = [];
  const errors = [];
  const warnings = [];

  if (
    !mapping ||
    mapping.rollNo === null ||
    mapping.rollNo === undefined ||
    mapping.usn === null ||
    mapping.usn === undefined ||
    mapping.name === null ||
    mapping.name === undefined
  ) {
    errors.push({
      rowNumber: 1,
      field: 'mapping',
      code: 'MAPPING_INCOMPLETE',
      message: 'Please map Roll No, USN, and Name columns before importing.',
    });
    return { validRows, errors, warnings };
  }

  const seenRolls = new Map();
  const seenUsns = new Map();
  let numericRollWarned = false;
  let nonBlankRowCount = 0;

  for (const row of rows) {
    const rollCell = cellAt(row.cells, mapping.rollNo);
    const usnCell = cellAt(row.cells, mapping.usn);
    const nameCell = cellAt(row.cells, mapping.name);

    const rollNo = String(rollCell.text ?? '').trim();
    const usn = normalizeUsn(usnCell.text);
    const name = String(nameCell.text ?? '').trim();

    // Skip fully blank rows (extra blank lines between/after students).
    if (!rollNo && !usn && !name) {
      continue;
    }

    nonBlankRowCount += 1;
    let rowHasError = false;

    if (!rollNo) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'rollNo',
        code: 'MISSING_ROLL',
        message: `Row ${row.rowNumber}: Roll No is missing.`,
      });
      rowHasError = true;
    } else {
      if (rollCell.wasNumeric && !numericRollWarned) {
        warnings.push({
          rowNumber: row.rowNumber,
          code: 'NUMERIC_ROLL_CONVERTED',
          message:
            'Some roll numbers were stored as numbers in Excel (leading zeros like 001 may have been stripped by Excel). Converted to text.',
        });
        numericRollWarned = true;
      }
      if (seenRolls.has(rollNo)) {
        errors.push({
          rowNumber: row.rowNumber,
          field: 'rollNo',
          code: 'DUPLICATE_ROLL',
          message: `Row ${row.rowNumber}: Duplicate Roll No "${rollNo}" (already used on row ${seenRolls.get(rollNo)}).`,
        });
        rowHasError = true;
      } else {
        seenRolls.set(rollNo, row.rowNumber);
      }
    }

    if (!usn) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'usn',
        code: 'MISSING_USN',
        message: `Row ${row.rowNumber}: USN is missing.`,
      });
      rowHasError = true;
    } else if (seenUsns.has(usn)) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'usn',
        code: 'DUPLICATE_USN',
        message: `Row ${row.rowNumber}: Duplicate USN "${usn}" (already used on row ${seenUsns.get(usn)}).`,
      });
      rowHasError = true;
    } else {
      seenUsns.set(usn, row.rowNumber);
    }

    if (!name) {
      errors.push({
        rowNumber: row.rowNumber,
        field: 'name',
        code: 'MISSING_NAME',
        message: `Row ${row.rowNumber}: Student Name is missing.`,
      });
      rowHasError = true;
    }

    if (!rowHasError) {
      validRows.push({ rollNo, usn, name });
    }
  }

  if (nonBlankRowCount === 0) {
    errors.push({
      rowNumber: 1,
      field: 'file',
      code: 'EMPTY_DATA',
      message: 'No student rows found below the header row.',
    });
    return { validRows, errors, warnings };
  }

  validRows.sort((a, b) => compareRollNo(a.rollNo, b.rollNo));

  // Detect purely numeric roll-number gaps as non-blocking warnings.
  const numericRolls = validRows
    .map((r) => (NUMERIC_PREFIX_REGEX.test(r.rollNo) ? Number(r.rollNo) : null))
    .filter((n) => n !== null)
    .sort((a, b) => a - b);

  const gaps = [];
  for (let i = 1; i < numericRolls.length; i += 1) {
    const prev = numericRolls[i - 1];
    const curr = numericRolls[i];
    if (curr - prev > 1) {
      if (curr - prev === 2) {
        gaps.push(String(prev + 1));
      } else {
        gaps.push(`${prev + 1}-${curr - 1}`);
      }
    }
  }
  if (gaps.length > 0) {
    warnings.push({
      code: 'ROLL_GAP',
      message: `Roll number gap detected (missing: ${gaps.slice(0, 10).join(', ')}${gaps.length > 10 ? '...' : ''}). This is allowed — please double-check if intentional.`,
    });
  }

  return { validRows, errors, warnings };
}
