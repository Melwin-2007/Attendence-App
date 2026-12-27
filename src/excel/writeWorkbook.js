/**
 * Clean, print-ready ExcelJS workbook writer.
 * Outputs ONLY one sheet per subject with ONLY these columns:
 *   USN | Name | <Date columns: 1, 2, 3... for Present, A for Absent, blank for Unmarked> | Percentage
 *
 * Security & formatting guarantees:
 * - Always uses workbook.xlsx.writeBuffer() (never Node fs/streams).
 * - USN stored as literal text (numFmt: '@').
 * - Any text starting with =, +, -, @, \t, \r is written as literal string (never a formula).
 * - Percentage cells carry BOTH an Excel formula AND its precomputed cached `result`.
 * - NULL attendance records stay completely empty (never 'A').
 */
import ExcelJS from 'exceljs';

import { buildExportWorkbookModel, safeTextCellValue } from './workbookData';

const TITLE_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF4338CA' },
};
const TITLE_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 14 };
const HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E293B' },
};
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
const ZEBRA_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};
const PRESENT_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFDCFCE7' },
};
const PRESENT_FONT = { bold: true, color: { argb: 'FF14532D' }, size: 11 };
const ABSENT_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEE2E2' },
};
const ABSENT_FONT = { bold: true, color: { argb: 'FF991B1B' }, size: 11 };
const PCT_LOW_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFEE2E2' },
};
const PCT_LOW_FONT = { bold: true, color: { argb: 'FF991B1B' }, size: 11 };
const PCT_OK_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFDCFCE7' },
};
const PCT_OK_FONT = { bold: true, color: { argb: 'FF14532D' }, size: 11 };
const DATA_FONT = { color: { argb: 'FF0F172A' }, size: 11 };
const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

const ATTENDANCE_OK_THRESHOLD = 0.75;

function toUint8Array(bufferLike) {
  if (bufferLike instanceof Uint8Array) return bufferLike;
  if (bufferLike instanceof ArrayBuffer) return new Uint8Array(bufferLike);
  if (ArrayBuffer.isView(bufferLike)) {
    return new Uint8Array(bufferLike.buffer, bufferLike.byteOffset, bufferLike.byteLength);
  }
  return new Uint8Array(bufferLike);
}

/**
 * Converts a 1-based Excel column index (1 -> A, 27 -> AA) to its letter label.
 */
export function columnIndexToLetter(index) {
  let num = index;
  let letters = '';
  while (num > 0) {
    const rem = (num - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    num = Math.floor((num - 1) / 26);
  }
  return letters;
}

/**
 * Writes a text value strictly as a literal string cell (never evaluated as a formula).
 */
function setLiteralTextCell(cell, value, { forceTextFormat = false } = {}) {
  const safe = safeTextCellValue(value);
  cell.value = safe.text;
  if (forceTextFormat || safe.isFormulaRisk) {
    cell.numFmt = '@';
  }
}

function writeSubjectSheet(workbook, meta, matrix) {
  const sheet = workbook.addWorksheet(matrix.sheetName, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 2 }],
  });

  const sessionHeaders = matrix.columns.map((c) => c.header);
  const headers = ['USN', 'Name', ...sessionHeaders, 'Percentage'];
  const totalCols = headers.length;
  const lastColLetter = columnIndexToLetter(totalCols);

  sheet.columns = [
    { width: 16 },
    { width: 32 },
    ...sessionHeaders.map((h) => ({ width: Math.max(13, Math.min(18, h.length + 3)) })),
    { width: 14 },
  ];

  // Row 1: Clean merged title banner.
  const titleText = `${meta.className} — ${meta.semesterName} — ${matrix.subject.name} Attendance`;
  const titleRow = sheet.getRow(1);
  titleRow.height = 30;
  setLiteralTextCell(titleRow.getCell(1), titleText);
  titleRow.getCell(1).fill = TITLE_FILL;
  titleRow.getCell(1).font = TITLE_FONT;
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
  if (totalCols > 1) {
    sheet.mergeCells(`A1:${lastColLetter}1`);
  }

  // Row 2: Column headers.
  const headerRow = sheet.getRow(2);
  headerRow.height = 26;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = headerRow.getCell(c);
    cell.value = headers[c - 1];
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 2 ? 'left' : 'center',
      wrapText: true,
    };
    cell.border = THIN_BORDER;
  }

  const firstSessionCol = 3;
  const lastSessionCol = 2 + sessionHeaders.length;
  const pctColIdx = lastSessionCol + 1;
  const firstSessionLetter = columnIndexToLetter(firstSessionCol);
  const lastSessionLetter = columnIndexToLetter(lastSessionCol);

  // Row 3+: One row per student.
  for (let i = 0; i < matrix.rows.length; i += 1) {
    const rData = matrix.rows[i];
    const rowNum = i + 3;
    const row = sheet.getRow(rowNum);
    row.height = 22;
    const isZebra = i % 2 === 1;

    const usnCell = row.getCell(1);
    setLiteralTextCell(usnCell, rData.usn, { forceTextFormat: true });
    usnCell.font = { ...DATA_FONT, bold: true };
    usnCell.alignment = { vertical: 'middle', horizontal: 'center' };
    usnCell.border = THIN_BORDER;
    if (isZebra) usnCell.fill = ZEBRA_FILL;

    const nameCell = row.getCell(2);
    setLiteralTextCell(nameCell, rData.name);
    nameCell.font = DATA_FONT;
    nameCell.alignment = { vertical: 'middle', horizontal: 'left' };
    nameCell.border = THIN_BORDER;
    if (isZebra) nameCell.fill = ZEBRA_FILL;

    let runningPresent = 0;
    for (let sIdx = 0; sIdx < rData.statuses.length; sIdx += 1) {
      const cell = row.getCell(firstSessionCol + sIdx);
      const status = rData.statuses[sIdx];
      if (status === 'P') {
        runningPresent += 1;
        cell.value = runningPresent;
        cell.fill = PRESENT_FILL;
        cell.font = PRESENT_FONT;
      } else if (status === 'A') {
        cell.value = 'A';
        cell.fill = ABSENT_FILL;
        cell.font = ABSENT_FONT;
      } else {
        cell.value = null;
        if (isZebra) cell.fill = ZEBRA_FILL;
      }
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = THIN_BORDER;
    }

    const pctCell = row.getCell(pctColIdx);
    if (sessionHeaders.length > 0) {
      const range = `${firstSessionLetter}${rowNum}:${lastSessionLetter}${rowNum}`;
      const pExpr = `COUNT(${range})`;
      const totalExpr = `(COUNT(${range})+COUNTIF(${range},"A"))`;
      const ratio = rData.totalMarked === 0 ? '' : rData.present / rData.totalMarked;
      pctCell.value = {
        formula: `IF(${totalExpr}=0,"",${pExpr}/${totalExpr})`,
        result: ratio,
      };
      if (rData.totalMarked > 0) {
        if (ratio >= ATTENDANCE_OK_THRESHOLD) {
          pctCell.fill = PCT_OK_FILL;
          pctCell.font = PCT_OK_FONT;
        } else {
          pctCell.fill = PCT_LOW_FILL;
          pctCell.font = PCT_LOW_FONT;
        }
      } else {
        pctCell.font = DATA_FONT;
        if (isZebra) pctCell.fill = ZEBRA_FILL;
      }
    } else {
      pctCell.value = null;
      pctCell.font = DATA_FONT;
      if (isZebra) pctCell.fill = ZEBRA_FILL;
    }
    pctCell.numFmt = '0.0%';
    pctCell.alignment = { vertical: 'middle', horizontal: 'center' };
    pctCell.border = THIN_BORDER;
  }

  sheet.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: 2, column: totalCols },
  };
  sheet.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '1:2',
  };
}

/**
 * Generates a clean `.xlsx` Uint8Array buffer containing ONLY subject attendance sheets:
 * USN, Name, Date columns (1, 2, 3... / A / blank), and Percentage.
 *
 * @param {object} exportData
 * @returns {Promise<{ bytes: Uint8Array, sheetNames: string[], model: object }>}
 */
export async function buildWorkbookBuffer(exportData) {
  const model = buildExportWorkbookModel(exportData);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Attendance App';
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = false;

  const sheetNames = [];
  if (model.subjectMatrices.length === 0) {
    const emptySheet = workbook.addWorksheet('Attendance');
    emptySheet.addRow(['USN', 'Name', 'Percentage']);
    sheetNames.push('Attendance');
  } else {
    for (const matrix of model.subjectMatrices) {
      writeSubjectSheet(workbook, model.meta, matrix);
      sheetNames.push(matrix.sheetName);
    }
  }

  workbook.views = [{ activeTab: 0 }];

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return {
    bytes: toUint8Array(rawBuffer),
    sheetNames,
    model,
  };
}
