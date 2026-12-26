/**
 * Student import orchestration service (Member B - M2).
 * - previewStudentImport NEVER writes to the database.
 * - confirmStudentImport delegates strictly to Member A's upsertRoster contract function.
 */
import { ERROR_CODES, err, ok } from '../contracts';
import { parseWorkbookBytes } from './parseWorkbook';
import { validateImportRows } from './validateImport';

function resolveFileIo(io) {
  if (io) return io;
  const { createExpoFileIo } = require('../excel/expoFileIo');
  return createExpoFileIo();
}

/**
 * Reads an Excel file, detects columns, validates rows, and returns a preview without saving.
 *
 * @param {{ fileUri: string, classId: number, columnMapping?: object|null }} params
 * @param {{ io?: object, listStudentsFn?: Function }} [deps]
 */
export async function previewStudentImport(
  { fileUri, classId, columnMapping = null } = {},
  { io = null, listStudentsFn = null } = {}
) {
  if (!fileUri) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Please select an Excel file first.');
  }
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Please select a target class first.');
  }

  const activeIo = resolveFileIo(io);
  let fileInfo;
  try {
    fileInfo = await activeIo.readBytes(fileUri);
  } catch (error) {
    return err(ERROR_CODES.FILE_INVALID, 'Could not read the selected file.', {
      cause: error.message,
    });
  }

  if (!fileInfo.exists) {
    return err(ERROR_CODES.FILE_INVALID, 'The selected file no longer exists on the device.');
  }

  const parsed = await parseWorkbookBytes(fileInfo.bytes, columnMapping);
  if (!parsed.ok) {
    return parsed;
  }

  let existingRosterCount = 0;
  if (typeof listStudentsFn === 'function') {
    const existingRes = await listStudentsFn({ classId, includeInactive: false });
    if (existingRes?.ok && Array.isArray(existingRes.data)) {
      existingRosterCount = existingRes.data.length;
    }
  }

  if (parsed.data.needsManualMapping) {
    return ok({
      validRows: [],
      errors: [],
      warnings: [],
      headers: parsed.data.headers,
      headerRowNumber: parsed.data.headerRowNumber,
      detectedMapping: parsed.data.detectedMapping,
      needsManualMapping: true,
      existingRosterCount,
    });
  }

  const validated = validateImportRows(parsed.data.rows, parsed.data.mapping);

  return ok({
    validRows: validated.validRows,
    errors: validated.errors,
    warnings: validated.warnings,
    headers: parsed.data.headers,
    headerRowNumber: parsed.data.headerRowNumber,
    detectedMapping: parsed.data.mapping,
    needsManualMapping: false,
    existingRosterCount,
  });
}

/**
 * Persists previously validated rows by calling Member A's upsertRoster contract function.
 *
 * @param {{ classId: number, validRows: Array<{ rollNo: string, usn: string, name: string }>, mode?: 'replace'|'merge' }} params
 * @param {{ upsertRosterFn: Function }} deps
 */
export async function confirmStudentImport(
  { classId, validRows, mode = 'replace' } = {},
  { upsertRosterFn } = {}
) {
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID is required.');
  }
  if (!Array.isArray(validRows) || validRows.length === 0) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'No valid students to import.');
  }
  if (typeof upsertRosterFn !== 'function') {
    return err(ERROR_CODES.DB_ERROR, 'Roster save handler is not wired.');
  }

  return upsertRosterFn({
    classId,
    students: validRows,
    mode,
  });
}
