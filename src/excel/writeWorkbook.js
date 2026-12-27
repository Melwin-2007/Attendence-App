/**
 * Full ExcelJS workbook writer (Member B - M5).
 * Builds all 6 sheet types from docs/SPEC.md section 3:
 *   README, Student Master, one sheet per Subject, Summary, Session Log, Change Log.
 *
 * Security & formatting guarantees:
 * - Always uses workbook.xlsx.writeBuffer() (never Node fs/streams).
 * - roll_no and usn stored as literal text (numFmt: '@').
 * - Any text starting with =, +, -, @, \t, \r is written as literal string (never a formula).
 * - Percentage cells carry BOTH an Excel formula AND its precomputed cached `result`.
 * - NULL attendance records stay completely empty (never 'A').
 */
import ExcelJS from 'exceljs';

import { getLocalTimestamp } from '../utils/localDate';
import { buildExportWorkbookModel, safeTextCellValue } from './workbookData';

const HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E3A8A' },
};
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
const PRESENT_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFD9EAD3' },
};
const ABSENT_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF4CCCC' },
};
const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
  right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
};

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

function styleHeaderRow(row, colCount) {
  row.height = 24;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function configureLandscapePrint(sheet, lastColIndex) {
  sheet.pageSetup = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '1:1',
  };
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: lastColIndex },
  };
}

function writeReadmeSheet(workbook, model) {
  const sheet = workbook.addWorksheet(model.fixedSheets.readme);
  sheet.columns = [
    { width: 26 },
    { width: 52 },
  ];

  const titleRow = sheet.addRow(['Attendance App — Class & Semester Report', '']);
  titleRow.getCell(1).font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } };
  sheet.mergeCells('A1:B1');
  sheet.addRow([]);

  const metaRows = [
    ['Academic Year', model.meta.academicYearName],
    ['Semester', model.meta.semesterName],
    ['Class', model.meta.className],
    ['Exported At (Local)', getLocalTimestamp()],
    ['Schema Version', String(model.meta.schemaVersion ?? 1)],
  ];
  for (const [label, val] of metaRows) {
    const r = sheet.addRow([label, '']);
    r.getCell(1).font = { bold: true };
    setLiteralTextCell(r.getCell(2), val);
  }

  sheet.addRow([]);
  const legendHeader = sheet.addRow(['Legend / Symbol', 'Meaning']);
  styleHeaderRow(legendHeader, 2);

  const presentLegend = sheet.addRow(['1, 2, 3...', 'Present (running count of attended classes)']);
  presentLegend.getCell(1).fill = PRESENT_FILL;
  presentLegend.getCell(1).alignment = { horizontal: 'center' };
  presentLegend.getCell(1).border = THIN_BORDER;

  const absentLegend = sheet.addRow(['A', 'Absent (counted in percentage)']);
  absentLegend.getCell(1).fill = ABSENT_FILL;
  absentLegend.getCell(1).alignment = { horizontal: 'center' };
  absentLegend.getCell(1).border = THIN_BORDER;

  const blankLegend = sheet.addRow(['(blank)', 'Unmarked (NULL) — NEVER treated as Absent']);
  blankLegend.getCell(1).alignment = { horizontal: 'center' };
  blankLegend.getCell(1).border = THIN_BORDER;

  sheet.addRow([]);
  const ruleRow = sheet.addRow(['Percentage Formula', 'P / (P + A) across COMPLETED sessions only. Blank if P + A = 0.']);
  ruleRow.getCell(1).font = { bold: true };

  sheet.addRow([]);
  const dirHeader = sheet.addRow(['Sheet Name', 'Contents']);
  styleHeaderRow(dirHeader, 2);
  for (const name of model.sheetNames) {
    const r = sheet.addRow(['', '']);
    setLiteralTextCell(r.getCell(1), name);
    let desc = 'Subject attendance matrix (COMPLETED sessions)';
    if (name === model.fixedSheets.readme) desc = 'Report info, legend, and sheet directory';
    else if (name === model.fixedSheets.studentMaster) desc = 'Active students plus inactive students with history';
    else if (name === model.fixedSheets.summary) desc = 'Per-subject and overall percentages';
    else if (name === model.fixedSheets.sessionLog) desc = 'All sessions including cancelled and unfinished';
    else if (name === model.fixedSheets.changeLog) desc = 'Append-only audit trail of attendance changes';
    r.getCell(2).value = desc;
  }
}

function writeStudentMasterSheet(workbook, model) {
  const sheet = workbook.addWorksheet(model.fixedSheets.studentMaster, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const headers = ['Roll No', 'USN', 'Name', 'Status', 'Sort Order'];
  sheet.columns = [
    { width: 12 },
    { width: 18 },
    { width: 32 },
    { width: 12 },
    { width: 12 },
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  for (const st of model.studentMasterRows) {
    const row = sheet.addRow(['', '', '', st.statusLabel, st.sortOrder]);
    setLiteralTextCell(row.getCell(1), st.rollNo, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(2), st.usn, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(3), st.name);
    for (let c = 1; c <= headers.length; c += 1) {
      row.getCell(c).border = THIN_BORDER;
    }
  }

  configureLandscapePrint(sheet, headers.length);
}

function writeSubjectSheet(workbook, matrix) {
  const sheet = workbook.addWorksheet(matrix.sheetName, {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }],
  });

  const fixedHeaders = ['Roll No', 'USN', 'Name', 'Status'];
  const sessionHeaders = matrix.columns.map((c) => c.header);
  const trailingHeaders = ['Present', 'Absent', 'Total Marked', 'Percentage'];
  const allHeaders = [...fixedHeaders, ...sessionHeaders, ...trailingHeaders];

  const widths = [
    12,
    18,
    30,
    11,
    ...sessionHeaders.map((h) => Math.max(12, Math.min(18, h.length + 2))),
    10,
    10,
    13,
    13,
  ];
  sheet.columns = widths.map((width) => ({ width }));

  const headerRow = sheet.addRow(allHeaders);
  styleHeaderRow(headerRow, allHeaders.length);

  const firstSessionCol = fixedHeaders.length + 1;
  const lastSessionCol = fixedHeaders.length + sessionHeaders.length;
  const presentColIdx = lastSessionCol + 1;
  const absentColIdx = lastSessionCol + 2;
  const totalColIdx = lastSessionCol + 3;
  const pctColIdx = lastSessionCol + 4;

  const firstSessionLetter = columnIndexToLetter(firstSessionCol);
  const lastSessionLetter = columnIndexToLetter(lastSessionCol);
  const presentLetter = columnIndexToLetter(presentColIdx);
  const absentLetter = columnIndexToLetter(absentColIdx);
  const totalLetter = columnIndexToLetter(totalColIdx);

  for (let i = 0; i < matrix.rows.length; i += 1) {
    const rData = matrix.rows[i];
    const rowNum = i + 2;
    const row = sheet.getRow(rowNum);

    setLiteralTextCell(row.getCell(1), rData.rollNo, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(2), rData.usn, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(3), rData.name);
    row.getCell(4).value = rData.statusLabel;

    let runningPresent = 0;
    for (let sIdx = 0; sIdx < rData.statuses.length; sIdx += 1) {
      const cell = row.getCell(firstSessionCol + sIdx);
      const status = rData.statuses[sIdx];
      if (status === 'P') {
        runningPresent += 1;
        cell.value = runningPresent;
        cell.fill = PRESENT_FILL;
      } else if (status === 'A') {
        cell.value = 'A';
        cell.fill = ABSENT_FILL;
      } else {
        cell.value = null;
      }
      cell.alignment = { horizontal: 'center' };
      cell.border = THIN_BORDER;
    }

    if (sessionHeaders.length > 0) {
      row.getCell(presentColIdx).value = {
        formula: `COUNT(${firstSessionLetter}${rowNum}:${lastSessionLetter}${rowNum})`,
        result: rData.present,
      };
      row.getCell(absentColIdx).value = {
        formula: `COUNTIF(${firstSessionLetter}${rowNum}:${lastSessionLetter}${rowNum},"A")`,
        result: rData.absent,
      };
    } else {
      row.getCell(presentColIdx).value = 0;
      row.getCell(absentColIdx).value = 0;
    }

    row.getCell(totalColIdx).value = {
      formula: `${presentLetter}${rowNum}+${absentLetter}${rowNum}`,
      result: rData.totalMarked,
    };

    const pctCell = row.getCell(pctColIdx);
    pctCell.value = {
      formula: `IF(${totalLetter}${rowNum}=0,"",${presentLetter}${rowNum}/${totalLetter}${rowNum})`,
      result: rData.totalMarked === 0 ? '' : rData.present / rData.totalMarked,
    };
    pctCell.numFmt = '0.0%';

    for (let c = 1; c <= 4; c += 1) {
      row.getCell(c).border = THIN_BORDER;
    }
    for (let c = presentColIdx; c <= pctColIdx; c += 1) {
      row.getCell(c).alignment = { horizontal: 'center' };
      row.getCell(c).border = THIN_BORDER;
    }
  }

  configureLandscapePrint(sheet, allHeaders.length);
}

function writeSummarySheet(workbook, model) {
  const sheet = workbook.addWorksheet(model.fixedSheets.summary, {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }],
  });

  const subjectHeaders = model.summary.subjects.map((s) => `${s.name} (%)`);
  const headers = [
    'Roll No',
    'USN',
    'Name',
    'Status',
    ...subjectHeaders,
    'Overall Present',
    'Overall Absent',
    'Overall %',
  ];
  sheet.columns = [
    { width: 12 },
    { width: 18 },
    { width: 30 },
    { width: 11 },
    ...subjectHeaders.map((h) => ({ width: Math.max(14, Math.min(24, h.length + 2)) })),
    { width: 14 },
    { width: 14 },
    { width: 13 },
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  const firstSubjCol = 5;
  const overallPresentCol = firstSubjCol + subjectHeaders.length;
  const overallAbsentCol = overallPresentCol + 1;
  const overallPctCol = overallPresentCol + 2;
  const overallPresentLetter = columnIndexToLetter(overallPresentCol);
  const overallAbsentLetter = columnIndexToLetter(overallAbsentCol);

  for (let i = 0; i < model.summary.rows.length; i += 1) {
    const rData = model.summary.rows[i];
    const rowNum = i + 2;
    const row = sheet.getRow(rowNum);

    setLiteralTextCell(row.getCell(1), rData.rollNo, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(2), rData.usn, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(3), rData.name);
    row.getCell(4).value = rData.statusLabel;

    for (let sIdx = 0; sIdx < rData.subjectStats.length; sIdx += 1) {
      const stat = rData.subjectStats[sIdx];
      const cell = row.getCell(firstSubjCol + sIdx);
      cell.value = stat.totalMarked === 0 ? null : stat.present / stat.totalMarked;
      cell.numFmt = '0.0%';
      cell.alignment = { horizontal: 'center' };
      cell.border = THIN_BORDER;
    }

    row.getCell(overallPresentCol).value = rData.overallPresent;
    row.getCell(overallAbsentCol).value = rData.overallAbsent;
    const overallPctCell = row.getCell(overallPctCol);
    overallPctCell.value = {
      formula: `IF((${overallPresentLetter}${rowNum}+${overallAbsentLetter}${rowNum})=0,"",${overallPresentLetter}${rowNum}/(${overallPresentLetter}${rowNum}+${overallAbsentLetter}${rowNum}))`,
      result: rData.overallTotal === 0 ? '' : rData.overallPresent / rData.overallTotal,
    };
    overallPctCell.numFmt = '0.0%';

    for (let c = 1; c <= 4; c += 1) {
      row.getCell(c).border = THIN_BORDER;
    }
    for (let c = overallPresentCol; c <= overallPctCol; c += 1) {
      row.getCell(c).alignment = { horizontal: 'center' };
      row.getCell(c).border = THIN_BORDER;
    }
  }

  configureLandscapePrint(sheet, headers.length);
}

function writeSessionLogSheet(workbook, model) {
  const sheet = workbook.addWorksheet(model.fixedSheets.sessionLog, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const headers = [
    'Session ID',
    'Subject',
    'Date',
    'Slot',
    'Status',
    'Present',
    'Absent',
    'Unmarked',
    'Total',
    'Started At',
    'Submitted At',
    'Cancel Reason',
  ];
  sheet.columns = [
    { width: 11 },
    { width: 24 },
    { width: 13 },
    { width: 8 },
    { width: 14 },
    { width: 9 },
    { width: 9 },
    { width: 10 },
    { width: 8 },
    { width: 22 },
    { width: 22 },
    { width: 24 },
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  for (const s of model.sessionLog) {
    const row = sheet.addRow([
      s.sessionId,
      '',
      s.sessionDate,
      s.slotNumber,
      s.status,
      s.present,
      s.absent,
      s.unmarked,
      s.total,
      s.startedAt,
      s.submittedAt,
      '',
    ]);
    setLiteralTextCell(row.getCell(2), s.subjectName);
    setLiteralTextCell(row.getCell(12), s.cancelReason);
    for (let c = 1; c <= headers.length; c += 1) {
      row.getCell(c).border = THIN_BORDER;
    }
  }

  configureLandscapePrint(sheet, headers.length);
}

function writeChangeLogSheet(workbook, model) {
  const sheet = workbook.addWorksheet(model.fixedSheets.changeLog, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  const headers = [
    'Event ID',
    'Date',
    'Subject',
    'Session ID',
    'Roll No',
    'USN',
    'Student Name',
    'From',
    'To',
    'Source',
    'Reason',
    'Changed At',
  ];
  sheet.columns = [
    { width: 10 },
    { width: 13 },
    { width: 22 },
    { width: 11 },
    { width: 11 },
    { width: 18 },
    { width: 26 },
    { width: 8 },
    { width: 8 },
    { width: 18 },
    { width: 28 },
    { width: 22 },
  ];

  const headerRow = sheet.addRow(headers);
  styleHeaderRow(headerRow, headers.length);

  for (const ev of model.changeLog) {
    const row = sheet.addRow([
      ev.eventId,
      ev.sessionDate,
      '',
      ev.sessionId,
      '',
      '',
      '',
      ev.previousStatus,
      ev.newStatus,
      ev.source,
      '',
      ev.createdAt,
    ]);
    setLiteralTextCell(row.getCell(3), ev.subjectName);
    setLiteralTextCell(row.getCell(5), ev.rollNo, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(6), ev.usn, { forceTextFormat: true });
    setLiteralTextCell(row.getCell(7), ev.studentName);
    setLiteralTextCell(row.getCell(11), ev.reason);
    for (let c = 1; c <= headers.length; c += 1) {
      row.getCell(c).border = THIN_BORDER;
    }
  }

  configureLandscapePrint(sheet, headers.length);
}

/**
 * Generates a complete `.xlsx` Uint8Array buffer from Member A's export data snapshot.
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
  // Open straight on the first Subject attendance sheet instead of README (when present).
  if (model.subjectMatrices.length > 0) {
    workbook.views = [{ activeTab: 2 }];
  }

  writeReadmeSheet(workbook, model);
  writeStudentMasterSheet(workbook, model);
  for (const matrix of model.subjectMatrices) {
    writeSubjectSheet(workbook, matrix);
  }
  writeSummarySheet(workbook, model);
  writeSessionLogSheet(workbook, model);
  writeChangeLogSheet(workbook, model);

  const rawBuffer = await workbook.xlsx.writeBuffer();
  return {
    bytes: toUint8Array(rawBuffer),
    sheetNames: model.sheetNames,
    model,
  };
}
