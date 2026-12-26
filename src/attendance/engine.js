/**
 * Attendance session state machine (Member A - M3).
 * Every function takes `db` as its first argument so Jest runs on node:sqlite via testAdapter.
 *
 * Key invariants:
 * - NULL is NEVER treated as Absent.
 * - Initial NULL -> P/A writes NO row to attendance_events.
 * - Changing an already marked status (P<->A, or P/A->NULL via Undo) ALWAYS writes attendance_events.
 * - Every query inside withExclusiveTransactionAsync executes on `txn`.
 */
import {
  ACTION_TYPE,
  ATTENDANCE_STATUS,
  ERROR_CODES,
  EVENT_SOURCE,
  SESSION_STATUS,
  UNFINISHED_SESSION_STATUSES,
  err,
  ok,
} from '../contracts';
import { getLocalDateString } from '../utils/localDate';

function mapSessionRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    classId: row.class_id,
    subjectId: row.subject_id,
    sessionDate: row.session_date,
    slotNumber: row.slot_number,
    periodLabel: row.period_label,
    status: row.status,
    currentPosition: row.current_position,
    totalStudents: row.total_students,
    startedAt: row.started_at,
    pausedAt: row.paused_at,
    submittedAt: row.submitted_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    updatedAt: row.updated_at,
  };
}

function mapRecordRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    sessionId: row.session_id,
    studentId: row.student_id,
    rollNoSnapshot: row.roll_no_snapshot,
    usnSnapshot: row.usn_snapshot,
    nameSnapshot: row.name_snapshot,
    sortOrderSnapshot: row.sort_order_snapshot,
    status: row.status,
    markedAt: row.marked_at,
    updatedAt: row.updated_at,
  };
}

function mapEventRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    sessionId: row.session_id,
    recordId: row.record_id,
    studentId: row.student_id,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    source: row.source,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function makeTypedError(code, message, details) {
  const error = new Error(message);
  error.code = code;
  if (details !== undefined) {
    error.details = details;
  }
  return error;
}

function toContractError(error, fallbackMessage) {
  if (error?.code && Object.values(ERROR_CODES).includes(error.code)) {
    return err(error.code, error.message, error.details);
  }
  const msg = String(error?.message ?? '');
  if (msg.includes('idx_one_unfinished_session') || msg.includes('UNIQUE constraint failed: attendance_sessions')) {
    return err(
      ERROR_CODES.UNFINISHED_SESSION_EXISTS,
      'Finish or cancel the current session for this subject before starting a new one.'
    );
  }
  if (msg.includes('UNIQUE constraint failed: attendance_actions')) {
    return err(ERROR_CODES.DOUBLE_TAP_REJECTED, 'Duplicate tap ignored.');
  }
  return err(ERROR_CODES.DB_ERROR, fallbackMessage, { cause: msg });
}

async function getCounts(runner, sessionId) {
  const row = await runner.getFirstAsync(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(CASE WHEN status = 'P' THEN 1 ELSE 0 END), 0) AS present,
       COALESCE(SUM(CASE WHEN status = 'A' THEN 1 ELSE 0 END), 0) AS absent,
       COALESCE(SUM(CASE WHEN status IS NULL THEN 1 ELSE 0 END), 0) AS unmarked
     FROM attendance_records
     WHERE session_id = ?;`,
    sessionId
  );
  return {
    present: Number(row?.present ?? 0),
    absent: Number(row?.absent ?? 0),
    unmarked: Number(row?.unmarked ?? 0),
    total: Number(row?.total ?? 0),
  };
}

async function getCurrentRecordByPosition(runner, sessionId, position) {
  const row = await runner.getFirstAsync(
    `SELECT *
     FROM attendance_records
     WHERE session_id = ? AND sort_order_snapshot = ?;`,
    sessionId,
    position
  );
  return mapRecordRow(row);
}

async function hasUndoableAction(runner, sessionId) {
  const row = await runner.getFirstAsync(
    `SELECT id
     FROM attendance_actions
     WHERE session_id = ? AND action_type = ? AND is_undone = 0
     ORDER BY id DESC
     LIMIT 1;`,
    sessionId,
    ACTION_TYPE.MARK
  );
  return Boolean(row);
}

/**
 * Starts a new attendance session for a class and subject, snapshotting active students.
 * Rejects if an unfinished session already exists for (class_id, subject_id).
 */
export async function startSession(
  db,
  { classId, subjectId, sessionDate = null, periodLabel = null } = {}
) {
  if (!classId || !subjectId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class and subject are required.');
  }

  const resolvedDate = sessionDate ? String(sessionDate).trim() : getLocalDateString();
  const normalizedPeriod =
    periodLabel === null || periodLabel === undefined ? null : String(periodLabel).trim() || null;
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const cls = await txn.getFirstAsync('SELECT id FROM classes WHERE id = ?;', classId);
      if (!cls) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Class not found.');
      }

      const subject = await txn.getFirstAsync(
        'SELECT id FROM subjects WHERE id = ? AND class_id = ?;',
        subjectId,
        classId
      );
      if (!subject) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Subject not found in this class.');
      }

      const existing = await txn.getFirstAsync(
        `SELECT id, status
         FROM attendance_sessions
         WHERE class_id = ? AND subject_id = ?
           AND status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW')
         LIMIT 1;`,
        classId,
        subjectId
      );
      if (existing) {
        throw makeTypedError(
          ERROR_CODES.UNFINISHED_SESSION_EXISTS,
          'Finish or cancel the current session for this subject before starting a new one.',
          { sessionId: existing.id, status: existing.status }
        );
      }

      const activeStudents = await txn.getAllAsync(
        `SELECT id, roll_no, usn, name
         FROM students
         WHERE class_id = ? AND is_active = 1
         ORDER BY sort_order ASC, id ASC;`,
        classId
      );
      if (activeStudents.length === 0) {
        throw makeTypedError(
          ERROR_CODES.VALIDATION_ERROR,
          'Import active students into this class before starting roll call.'
        );
      }

      const slotRow = await txn.getFirstAsync(
        `SELECT COALESCE(MAX(slot_number), 0) + 1 AS next_slot
         FROM attendance_sessions
         WHERE class_id = ? AND subject_id = ? AND session_date = ?;`,
        classId,
        subjectId,
        resolvedDate
      );
      const slotNumber = Number(slotRow?.next_slot ?? 1);

      const sessionRes = await txn.runAsync(
        `INSERT INTO attendance_sessions
         (class_id, subject_id, session_date, slot_number, period_label, status,
          current_position, total_students, started_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?);`,
        classId,
        subjectId,
        resolvedDate,
        slotNumber,
        normalizedPeriod,
        SESSION_STATUS.IN_PROGRESS,
        activeStudents.length,
        now,
        now
      );
      const sessionId = sessionRes.lastInsertRowId;

      for (let idx = 0; idx < activeStudents.length; idx += 1) {
        const student = activeStudents[idx];
        await txn.runAsync(
          `INSERT INTO attendance_records
           (session_id, student_id, roll_no_snapshot, usn_snapshot, name_snapshot,
            sort_order_snapshot, status, marked_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?);`,
          sessionId,
          student.id,
          student.roll_no,
          student.usn,
          student.name,
          idx,
          now
        );
      }

      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      const currentRecord = await getCurrentRecordByPosition(txn, sessionId, 0);
      const counts = await getCounts(txn, sessionId);

      return {
        session: mapSessionRow(sessionRow),
        currentRecord,
        counts,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not start attendance session.');
  }
}

/**
 * Returns full state of a session including ordered snapshot records and undo availability.
 */
export async function getSessionState(db, { sessionId } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }

  try {
    const sessionRow = await db.getFirstAsync(
      'SELECT * FROM attendance_sessions WHERE id = ?;',
      sessionId
    );
    if (!sessionRow) {
      return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
    }

    const recordRows = await db.getAllAsync(
      `SELECT *
       FROM attendance_records
       WHERE session_id = ?
       ORDER BY sort_order_snapshot ASC;`,
      sessionId
    );
    const records = recordRows.map(mapRecordRow);
    const currentRecord = records[sessionRow.current_position] ?? null;
    const counts = await getCounts(db, sessionId);
    const canUndo = await hasUndoableAction(db, sessionId);

    return ok({
      session: mapSessionRow(sessionRow),
      currentRecord,
      records,
      counts,
      canUndo,
    });
  } catch (error) {
    return toContractError(error, 'Could not load session state.');
  }
}

/**
 * Marks the current student Present or Absent and advances current_position in ONE transaction.
 * Rejects marks on non-IN_PROGRESS sessions, out-of-session records, and fast double-taps.
 */
export async function markStudent(
  db,
  { sessionId, recordId, status, expectedPosition, requestId = null, _onBeforeCommit = null } = {}
) {
  if (!sessionId || !recordId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID and record ID are required.');
  }
  if (status !== ATTENDANCE_STATUS.PRESENT && status !== ATTENDANCE_STATUS.ABSENT) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Status must be "P" or "A".');
  }

  const normalizedRequestId =
    requestId === null || requestId === undefined ? null : String(requestId).trim() || null;
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (sessionRow.status !== SESSION_STATUS.IN_PROGRESS) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Cannot mark attendance while session status is ${sessionRow.status}.`
        );
      }

      if (normalizedRequestId) {
        const dupReq = await txn.getFirstAsync(
          'SELECT id FROM attendance_actions WHERE session_id = ? AND request_id = ?;',
          sessionId,
          normalizedRequestId
        );
        if (dupReq) {
          throw makeTypedError(ERROR_CODES.DOUBLE_TAP_REJECTED, 'Duplicate tap ignored.');
        }
      }

      if (
        expectedPosition !== undefined &&
        sessionRow.current_position !== expectedPosition
      ) {
        throw makeTypedError(
          ERROR_CODES.DOUBLE_TAP_REJECTED,
          'This tap was already processed.',
          { expectedPosition, currentPosition: sessionRow.current_position }
        );
      }

      const recordRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_records WHERE id = ? AND session_id = ?;',
        recordId,
        sessionId
      );
      if (!recordRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Student record not found in this session.');
      }
      if (recordRow.sort_order_snapshot !== sessionRow.current_position) {
        throw makeTypedError(
          ERROR_CODES.DOUBLE_TAP_REJECTED,
          'Record does not match the current roll-call position.'
        );
      }
      if (recordRow.status !== null) {
        throw makeTypedError(
          ERROR_CODES.DOUBLE_TAP_REJECTED,
          'Student is already marked. Use Review to change.'
        );
      }

      const previousPosition = sessionRow.current_position;
      const nextPosition = previousPosition + 1;
      const nextStatus =
        nextPosition >= sessionRow.total_students
          ? SESSION_STATUS.REVIEW
          : SESSION_STATUS.IN_PROGRESS;

      await txn.runAsync(
        `UPDATE attendance_records
         SET status = ?, marked_at = ?, updated_at = ?
         WHERE id = ? AND status IS NULL;`,
        status,
        now,
        now,
        recordId
      );

      await txn.runAsync(
        `INSERT INTO attendance_actions
         (session_id, record_id, action_type, previous_status, new_status,
          previous_position, new_position, reason, is_undone, request_id, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, 0, ?, ?);`,
        sessionId,
        recordId,
        ACTION_TYPE.MARK,
        status,
        previousPosition,
        nextPosition,
        normalizedRequestId,
        now
      );

      if (typeof _onBeforeCommit === 'function') {
        await _onBeforeCommit(txn);
      }

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET current_position = ?, status = ?, updated_at = ?
         WHERE id = ?;`,
        nextPosition,
        nextStatus,
        now,
        sessionId
      );

      const updatedSession = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      const currentRecord =
        nextStatus === SESSION_STATUS.IN_PROGRESS
          ? await getCurrentRecordByPosition(txn, sessionId, nextPosition)
          : null;
      const counts = await getCounts(txn, sessionId);
      const canUndo = await hasUndoableAction(txn, sessionId);

      return {
        session: mapSessionRow(updatedSession),
        currentRecord,
        counts,
        canUndo,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not save attendance mark.');
  }
}

/**
 * Undoes the most recent non-undone MARK action from the persistent attendance_actions stack.
 * Works from IN_PROGRESS or REVIEW (moves REVIEW back to IN_PROGRESS at that student).
 * Logs an attendance_events row because changing an already marked status (P/A -> NULL).
 */
export async function undoLastAction(db, { sessionId } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (
        sessionRow.status !== SESSION_STATUS.IN_PROGRESS &&
        sessionRow.status !== SESSION_STATUS.REVIEW
      ) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Cannot undo when session status is ${sessionRow.status}.`
        );
      }

      const lastAction = await txn.getFirstAsync(
        `SELECT *
         FROM attendance_actions
         WHERE session_id = ? AND action_type = ? AND is_undone = 0
         ORDER BY id DESC
         LIMIT 1;`,
        sessionId,
        ACTION_TYPE.MARK
      );
      if (!lastAction) {
        throw makeTypedError(ERROR_CODES.INVALID_STATE, 'Nothing to undo.');
      }

      const recordRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_records WHERE id = ? AND session_id = ?;',
        lastAction.record_id,
        sessionId
      );
      if (!recordRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Record for last action not found.');
      }

      if (recordRow.status !== null) {
        await txn.runAsync(
          `INSERT INTO attendance_events
           (session_id, record_id, student_id, previous_status, new_status, source, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          sessionId,
          recordRow.id,
          recordRow.student_id,
          recordRow.status,
          lastAction.previous_status,
          EVENT_SOURCE.UNDO,
          'Undo last mark',
          now
        );
      }

      await txn.runAsync(
        `UPDATE attendance_records
         SET status = ?, marked_at = NULL, updated_at = ?
         WHERE id = ?;`,
        lastAction.previous_status,
        now,
        recordRow.id
      );

      await txn.runAsync(
        'UPDATE attendance_actions SET is_undone = 1 WHERE id = ?;',
        lastAction.id
      );

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET current_position = ?, status = ?, updated_at = ?
         WHERE id = ?;`,
        lastAction.previous_position,
        SESSION_STATUS.IN_PROGRESS,
        now,
        sessionId
      );

      const updatedSession = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      const undoneRecord = mapRecordRow(
        await txn.getFirstAsync('SELECT * FROM attendance_records WHERE id = ?;', recordRow.id)
      );
      const counts = await getCounts(txn, sessionId);
      const canUndo = await hasUndoableAction(txn, sessionId);

      return {
        session: mapSessionRow(updatedSession),
        currentRecord: undoneRecord,
        undoneRecord,
        counts,
        canUndo,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not undo last mark.');
  }
}

export async function pauseSession(db, { sessionId } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (sessionRow.status !== SESSION_STATUS.IN_PROGRESS) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Only an in-progress session can be paused (current: ${sessionRow.status}).`
        );
      }

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET status = ?, paused_at = ?, updated_at = ?
         WHERE id = ?;`,
        SESSION_STATUS.PAUSED,
        now,
        now,
        sessionId
      );
      const updated = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      return { session: mapSessionRow(updated) };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not pause session.');
  }
}

export async function resumeSession(db, { sessionId } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (!UNFINISHED_SESSION_STATUSES.includes(sessionRow.status)) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Cannot resume a ${sessionRow.status} session.`
        );
      }

      const nextStatus =
        sessionRow.status === SESSION_STATUS.PAUSED
          ? SESSION_STATUS.IN_PROGRESS
          : sessionRow.status;

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET status = ?, paused_at = NULL, updated_at = ?
         WHERE id = ?;`,
        nextStatus,
        now,
        sessionId
      );

      const updated = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      const currentRecord =
        nextStatus === SESSION_STATUS.IN_PROGRESS
          ? await getCurrentRecordByPosition(txn, sessionId, updated.current_position)
          : null;
      const counts = await getCounts(txn, sessionId);
      const canUndo = await hasUndoableAction(txn, sessionId);

      return {
        session: mapSessionRow(updated),
        currentRecord,
        counts,
        canUndo,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not resume session.');
  }
}

export async function goToReview(db, { sessionId } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (!UNFINISHED_SESSION_STATUSES.includes(sessionRow.status)) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Cannot open review for a ${sessionRow.status} session.`
        );
      }

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET status = ?, updated_at = ?
         WHERE id = ?;`,
        SESSION_STATUS.REVIEW,
        now,
        sessionId
      );

      const updated = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      const recordRows = await txn.getAllAsync(
        `SELECT *
         FROM attendance_records
         WHERE session_id = ?
         ORDER BY sort_order_snapshot ASC;`,
        sessionId
      );
      const counts = await getCounts(txn, sessionId);
      const canUndo = await hasUndoableAction(txn, sessionId);

      return {
        session: mapSessionRow(updated),
        records: recordRows.map(mapRecordRow),
        counts,
        canUndo,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not open session review.');
  }
}

/**
 * Corrects a single record during REVIEW or after COMPLETED.
 * - COMPLETED corrections REQUIRE a non-empty reason and always log attendance_events.
 * - REVIEW corrections log attendance_events only when changing an already marked status (P <-> A).
 * - CANCELLED sessions cannot be corrected.
 */
export async function correctRecord(
  db,
  { sessionId, recordId, newStatus, reason = '', source = null } = {}
) {
  if (!sessionId || !recordId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID and record ID are required.');
  }
  if (newStatus !== ATTENDANCE_STATUS.PRESENT && newStatus !== ATTENDANCE_STATUS.ABSENT) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'New status must be "P" or "A".');
  }
  const trimmedReason = String(reason ?? '').trim();
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (
        sessionRow.status !== SESSION_STATUS.REVIEW &&
        sessionRow.status !== SESSION_STATUS.COMPLETED
      ) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Corrections are only allowed in REVIEW or COMPLETED sessions (current: ${sessionRow.status}).`
        );
      }
      if (sessionRow.status === SESSION_STATUS.COMPLETED && !trimmedReason) {
        throw makeTypedError(
          ERROR_CODES.REASON_REQUIRED,
          'A reason is required to change submitted attendance.'
        );
      }

      const recordRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_records WHERE id = ? AND session_id = ?;',
        recordId,
        sessionId
      );
      if (!recordRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Student record not found in this session.');
      }

      const previousStatus = recordRow.status;
      let eventRow = null;

      if (previousStatus !== null && previousStatus !== newStatus) {
        const resolvedSource =
          source ||
          (sessionRow.status === SESSION_STATUS.COMPLETED
            ? EVENT_SOURCE.HISTORY_CORRECT
            : EVENT_SOURCE.REVIEW_CORRECT);

        const evRes = await txn.runAsync(
          `INSERT INTO attendance_events
           (session_id, record_id, student_id, previous_status, new_status, source, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          sessionId,
          recordId,
          recordRow.student_id,
          previousStatus,
          newStatus,
          resolvedSource,
          trimmedReason || null,
          now
        );
        eventRow = await txn.getFirstAsync(
          'SELECT * FROM attendance_events WHERE id = ?;',
          evRes.lastInsertRowId
        );
      }

      await txn.runAsync(
        `UPDATE attendance_records
         SET status = ?, marked_at = COALESCE(marked_at, ?), updated_at = ?
         WHERE id = ?;`,
        newStatus,
        now,
        now,
        recordId
      );

      await txn.runAsync(
        `INSERT INTO attendance_actions
         (session_id, record_id, action_type, previous_status, new_status,
          previous_position, new_position, reason, is_undone, request_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?);`,
        sessionId,
        recordId,
        ACTION_TYPE.CORRECT,
        previousStatus,
        newStatus,
        sessionRow.current_position,
        sessionRow.current_position,
        trimmedReason || null,
        now
      );

      await txn.runAsync(
        'UPDATE attendance_sessions SET updated_at = ? WHERE id = ?;',
        now,
        sessionId
      );

      const updatedRecord = await txn.getFirstAsync(
        'SELECT * FROM attendance_records WHERE id = ?;',
        recordId
      );
      const counts = await getCounts(txn, sessionId);

      return {
        record: mapRecordRow(updatedRecord),
        event: mapEventRow(eventRow),
        counts,
      };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not update attendance record.');
  }
}

/**
 * Submits a REVIEW session to COMPLETED.
 * Requires allowUnmarked: true when any student remains NULL; unmarked rows stay NULL.
 */
export async function submitSession(db, { sessionId, allowUnmarked = false } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (sessionRow.status !== SESSION_STATUS.REVIEW) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Move session to REVIEW before submitting (current: ${sessionRow.status}).`
        );
      }

      const counts = await getCounts(txn, sessionId);
      if (counts.unmarked > 0 && !allowUnmarked) {
        throw makeTypedError(
          ERROR_CODES.UNMARKED_CONFIRMATION_REQUIRED,
          `${counts.unmarked} student(s) are unmarked and will stay blank (not Absent). Confirm to submit.`,
          { unmarkedCount: counts.unmarked }
        );
      }

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET status = ?, submitted_at = ?, updated_at = ?
         WHERE id = ?;`,
        SESSION_STATUS.COMPLETED,
        now,
        now,
        sessionId
      );

      const updated = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      return { session: mapSessionRow(updated), counts };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not submit attendance session.');
  }
}

export async function cancelSession(db, { sessionId, reason = '' } = {}) {
  if (!sessionId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Session ID is required.');
  }
  const normalizedReason = String(reason ?? '').trim() || null;
  const now = new Date().toISOString();

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const sessionRow = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      if (!sessionRow) {
        throw makeTypedError(ERROR_CODES.NOT_FOUND, 'Session not found.');
      }
      if (!UNFINISHED_SESSION_STATUSES.includes(sessionRow.status)) {
        throw makeTypedError(
          ERROR_CODES.INVALID_STATE,
          `Cannot cancel a ${sessionRow.status} session.`
        );
      }

      await txn.runAsync(
        `UPDATE attendance_sessions
         SET status = ?, cancelled_at = ?, cancel_reason = ?, updated_at = ?
         WHERE id = ?;`,
        SESSION_STATUS.CANCELLED,
        now,
        normalizedReason,
        now,
        sessionId
      );

      const updated = await txn.getFirstAsync(
        'SELECT * FROM attendance_sessions WHERE id = ?;',
        sessionId
      );
      return { session: mapSessionRow(updated) };
    });

    return ok(data);
  } catch (error) {
    return toContractError(error, 'Could not cancel session.');
  }
}
