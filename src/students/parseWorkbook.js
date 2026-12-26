/**
 * Parses .xlsx student roster files safely with ExcelJS (Member B - M2 & M4).
 * Handles:
 * - Empty 0-byte files and non-xlsx/corrupt files -> FILE_INVALID
 * - Password-protected/encrypted OLE2 workbooks (D0 CF 11 E0) -> FILE_ENCRYPTED
 * - Leading blank or title rows before the real header row
 * - Fuzzy header matching with manual column-mapping fallback
 * - Rich text, cached formula results, numeric rolls, Unicode, apostrophes, leading '='
 */
import ExcelJS from 'exceljs';

import { ERROR_CODES, err, ok } from '../contracts';

// OLE2 Compound File Binary magic header used by encrypted/password-protected .xlsx files.
const OLE2_MAGIC = Object.freeze([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
// Standard ZIP local file header ("PK\x03\x04") used by valid .xlsx files.
const ZIP_MAGIC = Object.freeze([0x50, 0x4b, 0x03, 0x04]);

const HEADER_ALIASES = Object.freeze({
  rollNo: ['roll', 'roll no', 'roll number', 'rollno', 'sl', 'sl no', 'sr', 'sr no', 'serial no'],
  usn: [
    'usn',
    'university seat no',
    'university seat number',
    'reg no',
    'reg number',
    'registration no',
    'registration number',
    'id',
    'student id',
    'university id',
  ],
  name: ['name', 'student name', 'full name', 'student full name', 'candidate name'],
});

const MAX_HEADER_SCAN_ROWS = 15;

function matchesMagic(bytes, magic) {
  if (!bytes || bytes.length < magic.length) return false;
  for (let i = 0; i < magic.length; i += 1) {
    if (bytes[i] !== magic[i]) return false;
  }
  return true;
}

function normalizeHeaderText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts plain text and metadata from any ExcelJS cell value safely.
 * Preserves numeric type flag so validateImport can warn about stripped leading zeros.
 */
export function extractCellInfo(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return { text: '', wasNumeric: false };
  }
  if (typeof rawValue === 'number') {
    return { text: String(rawValue), wasNumeric: true };
  }
  if (typeof rawValue === 'string') {
    return { text: rawValue, wasNumeric: false };
  }
  if (typeof rawValue === 'boolean') {
    return { text: String(rawValue), wasNumeric: false };
  }
  if (rawValue instanceof Date) {
    return { text: rawValue.toISOString(), wasNumeric: false };
  }
  if (typeof rawValue === 'object') {
    if (Array.isArray(rawValue.richText)) {
      const joined = rawValue.richText.map((part) => part?.text ?? '').join('');
      return { text: joined, wasNumeric: false };
    }
    if ('result' in rawValue && rawValue.result !== undefined && rawValue.result !== null) {
      return extractCellInfo(rawValue.result);
    }
    if ('text' in rawValue && rawValue.text !== undefined && rawValue.text !== null) {
      return { text: String(rawValue.text), wasNumeric: false };
    }
    if ('formula' in rawValue) {
      return { text: '', wasNumeric: false };
    }
  }
  return { text: String(rawValue), wasNumeric: false };
}

function matchFieldForHeader(normalizedHeader) {
  if (!normalizedHeader) return null;
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(normalizedHeader)) {
      return field;
    }
  }
  // Secondary partial match for variants like "Student Name (Full)" or "USN / Reg No"
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.some((alias) => normalizedHeader.includes(alias))) {
      return field;
    }
  }
  return null;
}

function extractRowCells(worksheet, rowNumber, maxCols) {
  const row = worksheet.getRow(rowNumber);
  const cells = [];
  const colLimit = Math.max(maxCols, row.cellCount || 0);
  for (let c = 1; c <= colLimit; c += 1) {
    cells.push(extractCellInfo(row.getCell(c).value));
  }
  return cells;
}

function detectHeaderRow(worksheet, maxCols) {
  const scanLimit = Math.min(worksheet.rowCount, MAX_HEADER_SCAN_ROWS);
  let best = {
    headerRowNumber: 1,
    headers: [],
    mapping: { rollNo: null, usn: null, name: null },
    score: 0,
  };

  for (let r = 1; r <= scanLimit; r += 1) {
    const cells = extractRowCells(worksheet, r, maxCols);
    const nonEmptyCount = cells.filter((c) => c.text.trim() !== '').length;
    if (nonEmptyCount === 0) continue;

    const mapping = { rollNo: null, usn: null, name: null };
    let score = 0;

    for (let cIdx = 0; cIdx < cells.length; cIdx += 1) {
      const normalized = normalizeHeaderText(cells[cIdx].text);
      const field = matchFieldForHeader(normalized);
      if (field && mapping[field] === null) {
        mapping[field] = cIdx;
        score += 1;
      }
    }

    if (score > best.score) {
      best = {
        headerRowNumber: r,
        headers: cells.map((c) => c.text.trim()),
        mapping,
        score,
      };
    }

    if (score === 3) {
      break;
    }
  }

  if (best.headers.length === 0) {
    for (let r = 1; r <= scanLimit; r += 1) {
      const cells = extractRowCells(worksheet, r, maxCols);
      if (cells.some((c) => c.text.trim() !== '')) {
        best.headerRowNumber = r;
        best.headers = cells.map((c) => c.text.trim());
        break;
      }
    }
  }

  return best;
}

/**
 * Parses raw .xlsx bytes into headers, detected mapping, and Excel row-numbered data rows.
 *
 * @param {Uint8Array | ArrayBuffer} rawBytes
 * @param {{ rollNo?: number|null, usn?: number|null, name?: number|null, headerRowNumber?: number } | null} [manualMapping]
 */
export async function parseWorkbookBytes(rawBytes, manualMapping = null) {
  const bytes =
    rawBytes instanceof Uint8Array
      ? rawBytes
      : rawBytes instanceof ArrayBuffer
        ? new Uint8Array(rawBytes)
        : ArrayBuffer.isView(rawBytes)
          ? new Uint8Array(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength)
          : new Uint8Array(0);

  if (bytes.byteLength === 0) {
    return err(ERROR_CODES.FILE_INVALID, 'The selected file is empty (0 bytes).');
  }

  if (matchesMagic(bytes, OLE2_MAGIC)) {
    return err(
      ERROR_CODES.FILE_ENCRYPTED,
      'This Excel file is password-protected or uses the old .xls format. Save an unprotected .xlsx copy and try again.'
    );
  }

  if (!matchesMagic(bytes, ZIP_MAGIC)) {
    return err(
      ERROR_CODES.FILE_INVALID,
      'This file is not a valid .xlsx Excel workbook (it may be a renamed text, CSV, or PDF file).'
    );
  }

  let workbook;
  try {
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
  } catch (error) {
    const msg = String(error?.message ?? '').toLowerCase();
    if (msg.includes('encrypt') || msg.includes('password')) {
      return err(
        ERROR_CODES.FILE_ENCRYPTED,
        'This Excel file is password-protected. Remove the password and try again.'
      );
    }
    return err(ERROR_CODES.FILE_INVALID, 'Could not read this .xlsx file. It may be corrupted.', {
      cause: error.message,
    });
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount === 0) {
    return err(ERROR_CODES.FILE_INVALID, 'The Excel workbook has no sheets or rows.');
  }

  const maxCols = Math.max(worksheet.columnCount || 0, 1);
  const detected = detectHeaderRow(worksheet, maxCols);

  const headerRowNumber = manualMapping?.headerRowNumber ?? detected.headerRowNumber;
  const headerCells = extractRowCells(worksheet, headerRowNumber, maxCols);
  const headers = headerCells.map((c) => c.text.trim());

  const resolvedMapping = {
    rollNo:
      manualMapping?.rollNo !== undefined ? manualMapping.rollNo : detected.mapping.rollNo,
    usn: manualMapping?.usn !== undefined ? manualMapping.usn : detected.mapping.usn,
    name: manualMapping?.name !== undefined ? manualMapping.name : detected.mapping.name,
  };

  const needsManualMapping =
    resolvedMapping.rollNo === null ||
    resolvedMapping.usn === null ||
    resolvedMapping.name === null;

  const rows = [];
  for (let r = headerRowNumber + 1; r <= worksheet.rowCount; r += 1) {
    const cells = extractRowCells(worksheet, r, maxCols);
    rows.push({
      rowNumber: r,
      cells,
    });
  }

  return ok({
    sheetName: worksheet.name,
    headerRowNumber,
    headers,
    detectedMapping: detected.mapping,
    mapping: resolvedMapping,
    needsManualMapping,
    rows,
  });
}
