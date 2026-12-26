/**
 * Atomic Excel export and sharing service (Member B - M5).
 * Always writes to a temp file, verifies it exists, is non-empty, AND reopens cleanly in ExcelJS
 * before replacing the target file. Cleans up temp file on error and keeps previous export intact.
 */
import ExcelJS from 'exceljs';

import { ERROR_CODES, err, ok } from '../contracts';
import { getLocalDateString } from '../utils/localDate';
import { sanitizeFileNamePart } from './workbookData';
import { buildWorkbookBuffer } from './writeWorkbook';

function resolveFileIo(io) {
  if (io) return io;
  const { createExpoFileIo } = require('./expoFileIo');
  return createExpoFileIo();
}

function isStorageFullError(error) {
  const msg = String(error?.message ?? '').toLowerCase();
  return msg.includes('enospc') || msg.includes('no space') || msg.includes('storage') || msg.includes('disk full');
}

/**
 * Exports a class + semester workbook atomically.
 *
 * @param {{ classId: number, semesterId: number }} params
 * @param {{ getExportDataFn: Function, io?: object }} deps
 */
export async function exportClassSemesterWorkbook(
  { classId, semesterId } = {},
  { getExportDataFn, io = null } = {}
) {
  if (!classId || !semesterId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID and Semester ID are required.');
  }
  if (typeof getExportDataFn !== 'function') {
    return err(ERROR_CODES.EXPORT_FAILED, 'Export data provider is not wired.');
  }

  const dataResult = await getExportDataFn({ classId, semesterId });
  if (!dataResult || !dataResult.ok) {
    return dataResult || err(ERROR_CODES.EXPORT_FAILED, 'Could not load export data.');
  }

  const activeIo = resolveFileIo(io);
  const { meta } = dataResult.data;
  const datePart = getLocalDateString();
  const stem = `${sanitizeFileNamePart(meta.className)}_${sanitizeFileNamePart(meta.semesterName)}_Attendance_${datePart}`;
  const targetFileName = `${stem}.xlsx`;
  const tempFileName = `${stem}.tmp.xlsx`;

  try {
    const { bytes, sheetNames } = await buildWorkbookBuffer(dataResult.data);

    const saved = await activeIo.writeExportAtomic(
      targetFileName,
      tempFileName,
      bytes,
      async (writtenBytes) => {
        const checkWb = new ExcelJS.Workbook();
        await checkWb.xlsx.load(writtenBytes);
        if (checkWb.worksheets.length !== sheetNames.length) {
          throw new Error(
            `Export verification failed: expected ${sheetNames.length} sheets, found ${checkWb.worksheets.length}.`
          );
        }
      }
    );

    return ok({
      fileUri: saved.fileUri,
      fileName: saved.fileName,
      byteSize: saved.byteSize,
      sheetNames,
    });
  } catch (error) {
    const code = isStorageFullError(error) ? ERROR_CODES.STORAGE_FULL : ERROR_CODES.EXPORT_FAILED;
    const message =
      code === ERROR_CODES.STORAGE_FULL
        ? 'Not enough storage space to export the Excel file. Your attendance data is still safely saved.'
        : 'Could not export the Excel file. Your previous export and attendance data are still safely saved.';
    return err(code, message, { cause: error.message });
  }
}

/**
 * Shares an exported workbook or backup file through Android's share sheet.
 */
export async function shareFile({ fileUri, mimeType, dialogTitle } = {}, { io = null } = {}) {
  if (!fileUri) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'File URI is required to share.');
  }
  const activeIo = resolveFileIo(io);
  try {
    const result = await activeIo.shareFile({ fileUri, mimeType, dialogTitle });
    return ok(result);
  } catch (error) {
    return err(ERROR_CODES.EXPORT_FAILED, 'Could not open share menu.', { cause: error.message });
  }
}
