/**
 * Shared contract between Member A (Data), Member B (Excel), and Member C (Screens).
 * Do NOT change this file without explicit agreement from all three members.
 *
 * Every contract function is async and returns:
 *   Success: { ok: true, data: <payload> }
 *   Failure: { ok: false, error: { code: string, message: string, details?: any } }
 */

export const SESSION_STATUS = Object.freeze({
  IN_PROGRESS: 'IN_PROGRESS',
  PAUSED: 'PAUSED',
  REVIEW: 'REVIEW',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

export const UNFINISHED_SESSION_STATUSES = Object.freeze([
  SESSION_STATUS.IN_PROGRESS,
  SESSION_STATUS.PAUSED,
  SESSION_STATUS.REVIEW,
]);

export const ATTENDANCE_STATUS = Object.freeze({
  PRESENT: 'P',
  ABSENT: 'A',
});

export const ACTION_TYPE = Object.freeze({
  MARK: 'MARK',
  UNDO: 'UNDO',
  CORRECT: 'CORRECT',
});

export const EVENT_SOURCE = Object.freeze({
  UNDO: 'UNDO',
  REVIEW_CORRECT: 'REVIEW_CORRECT',
  HISTORY_CORRECT: 'HISTORY_CORRECT',
});

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  DUPLICATE_ROLL: 'DUPLICATE_ROLL',
  DUPLICATE_USN: 'DUPLICATE_USN',
  DUPLICATE_SUBJECT: 'DUPLICATE_SUBJECT',
  DUPLICATE_NAME: 'DUPLICATE_NAME',
  UNFINISHED_SESSION_EXISTS: 'UNFINISHED_SESSION_EXISTS',
  INVALID_STATE: 'INVALID_STATE',
  DOUBLE_TAP_REJECTED: 'DOUBLE_TAP_REJECTED',
  REASON_REQUIRED: 'REASON_REQUIRED',
  UNMARKED_CONFIRMATION_REQUIRED: 'UNMARKED_CONFIRMATION_REQUIRED',
  FILE_INVALID: 'FILE_INVALID',
  FILE_ENCRYPTED: 'FILE_ENCRYPTED',
  SCHEMA_MISMATCH: 'SCHEMA_MISMATCH',
  STORAGE_FULL: 'STORAGE_FULL',
  EXPORT_FAILED: 'EXPORT_FAILED',
  BACKUP_FAILED: 'BACKUP_FAILED',
  RESTORE_FAILED: 'RESTORE_FAILED',
  DB_ERROR: 'DB_ERROR',
});

/**
 * Wraps a successful payload in the standard result envelope.
 * @param {any} data
 * @returns {{ ok: true, data: any }}
 */
export function ok(data) {
  return { ok: true, data };
}

/**
 * Wraps an error in the standard result envelope.
 * @param {string} code
 * @param {string} message
 * @param {any} [details]
 * @returns {{ ok: false, error: { code: string, message: string, details?: any } }}
 */
export function err(code, message, details) {
  const error = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return { ok: false, error };
}

/**
 * Canonical list of every service method required by src/fakes.js and src/services.js.
 *
 * Setup (Owner: A)
 *   - createAcademicYear({ name })            -> { id, name, isActive, createdAt }
 *   - listAcademicYears()                     -> Array<AcademicYear>
 *   - createSemester({ academicYearId, name })-> { id, academicYearId, name, sortOrder, createdAt }
 *   - listSemesters({ academicYearId })       -> Array<Semester>
 *   - createClass({ semesterId, name })       -> { id, semesterId, name, createdAt }
 *   - listClasses({ semesterId })             -> Array<Class>
 *   - createSubject({ classId, name, code })  -> { id, classId, name, code, isActive, createdAt }
 *   - listSubjects({ classId })               -> Array<Subject>
 *
 * Roster (Owner: A)
 *   - listStudents({ classId, includeInactive }) -> Array<Student>
 *   - upsertRoster({ classId, students, mode })  -> { added, updated, deactivated, reactivated, totalActive }
 *
 * Import (Owner: B)
 *   - pickExcelFile() -> { uri, name, size } | { cancelled: true }
 *   - previewStudentImport({ fileUri, classId, columnMapping })
 *       -> { validRows, errors, detectedMapping, needsManualMapping, existingRosterCount, warnings }
 *   - confirmStudentImport({ classId, validRows, mode })
 *       -> { added, updated, deactivated, reactivated, totalActive }
 *
 * Attendance Engine (Owner: A)
 *   - startSession({ classId, subjectId, sessionDate, periodLabel }) -> { session, currentRecord, counts }
 *   - getSessionState({ sessionId })                                 -> { session, currentRecord, records, counts, canUndo }
 *   - markStudent({ sessionId, recordId, status, expectedPosition, requestId })
 *       -> { session, currentRecord, counts, canUndo }
 *   - undoLastAction({ sessionId }) -> { session, currentRecord, counts, undoneRecord, canUndo }
 *   - pauseSession({ sessionId })   -> { session }
 *   - resumeSession({ sessionId })  -> { session, currentRecord, counts, canUndo }
 *   - goToReview({ sessionId })     -> { session, records, counts, canUndo }
 *   - correctRecord({ sessionId, recordId, newStatus, reason, source }) -> { record, event, counts }
 *   - submitSession({ sessionId, allowUnmarked }) -> { session, counts }
 *   - cancelSession({ sessionId, reason })        -> { session }
 *
 * Recovery & History (Owner: A)
 *   - findUnfinishedSessions() -> Array<{ session, className, subjectName, counts }>
 *   - listSessionHistory({ classId, subjectId, includeCancelled }) -> Array<SessionSummary>
 *   - getStudentPercentages({ classId, subjectId })
 *       -> Array<{ studentId, rollNo, usn, name, isActive, present, absent, percentage }>
 *   - getChangeLog({ sessionId, classId, subjectId }) -> Array<AttendanceEvent>
 *
 * Export (Owner: A for data, B for workbook & share)
 *   - getClassSemesterExportData({ classId, semesterId }) -> { meta, students, subjects, sessions, records, events }
 *   - exportClassSemesterWorkbook({ classId, semesterId }) -> { fileUri, fileName, byteSize, sheetNames }
 *   - shareFile({ fileUri, mimeType, dialogTitle }) -> { shared: true }
 *
 * Backup & Restore (Owner: A)
 *   - createBackup()                  -> { fileUri, fileName, byteSize, createdAt, counts }
 *   - inspectBackupFile({ fileUri })  -> { valid, schemaVersion, counts, createdAt, error? }
 *   - restoreBackup({ fileUri })      -> { restored: true, safetyBackupUri, counts }
 */
export const CONTRACT_METHODS = Object.freeze([
  // Setup
  'createAcademicYear',
  'listAcademicYears',
  'createSemester',
  'listSemesters',
  'createClass',
  'listClasses',
  'createSubject',
  'listSubjects',
  // Roster
  'listStudents',
  'upsertRoster',
  // Import
  'pickExcelFile',
  'previewStudentImport',
  'confirmStudentImport',
  // Attendance
  'startSession',
  'getSessionState',
  'markStudent',
  'undoLastAction',
  'pauseSession',
  'resumeSession',
  'goToReview',
  'correctRecord',
  'submitSession',
  'cancelSession',
  // Recovery & History
  'findUnfinishedSessions',
  'listSessionHistory',
  'getStudentPercentages',
  'getChangeLog',
  // Export
  'getClassSemesterExportData',
  'exportClassSemesterWorkbook',
  'shareFile',
  // Backup
  'createBackup',
  'inspectBackupFile',
  'restoreBackup',
]);
