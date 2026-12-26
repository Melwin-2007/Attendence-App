/**
 * Recovery, session history, percentages, and change log queries (Member A - M4).
 * - Attendance percent = P / (P + A) * 100 from COMPLETED sessions only.
 * - NULL is never treated as Absent; returns null when P + A === 0.
 * - Inactive students WITH history are included.
 */
import { ERROR_CODES, err, ok } from '../contracts';

/**
 * Finds all unfinished sessions (IN_PROGRESS, PAUSED, REVIEW) with live counts.
 */
export async function findUnfinishedSessions(db) {
  try {
    const rows = await db.getAllAsync(
      `SELECT
         s.*,
         c.name AS class_name,
         subj.name AS subject_name,
         COUNT(r.id) AS total_count,
         COALESCE(SUM(CASE WHEN r.status = 'P' THEN 1 ELSE 0 END), 0) AS present_count,
         COALESCE(SUM(CASE WHEN r.status = 'A' THEN 1 ELSE 0 END), 0) AS absent_count,
         COALESCE(SUM(CASE WHEN r.status IS NULL THEN 1 ELSE 0 END), 0) AS unmarked_count
       FROM attendance_sessions s
       JOIN classes c ON c.id = s.class_id
       JOIN subjects subj ON subj.id = s.subject_id
       LEFT JOIN attendance_records r ON r.session_id = s.id
       WHERE s.status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW')
       GROUP BY s.id
       ORDER BY s.updated_at DESC, s.id DESC;`
    );

    const data = rows.map((row) => ({
      session: {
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
      },
      className: row.class_name,
      subjectName: row.subject_name,
      counts: {
        present: Number(row.present_count),
        absent: Number(row.absent_count),
        unmarked: Number(row.unmarked_count),
        total: Number(row.total_count),
      },
    }));

    return ok(data);
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not search for unfinished sessions.', {
      cause: error.message,
    });
  }
}

/**
 * Lists session history with P/A/Unmarked counts.
 */
export async function listSessionHistory(
  db,
  { classId = null, subjectId = null, includeCancelled = true } = {}
) {
  const conditions = [];
  const params = [];

  if (classId) {
    conditions.push('s.class_id = ?');
    params.push(classId);
  }
  if (subjectId) {
    conditions.push('s.subject_id = ?');
    params.push(subjectId);
  }
  if (!includeCancelled) {
    conditions.push("s.status != 'CANCELLED'");
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const rows = await db.getAllAsync(
      `SELECT
         s.*,
         subj.name AS subject_name,
         COUNT(r.id) AS total_count,
         COALESCE(SUM(CASE WHEN r.status = 'P' THEN 1 ELSE 0 END), 0) AS present_count,
         COALESCE(SUM(CASE WHEN r.status = 'A' THEN 1 ELSE 0 END), 0) AS absent_count,
         COALESCE(SUM(CASE WHEN r.status IS NULL THEN 1 ELSE 0 END), 0) AS unmarked_count
       FROM attendance_sessions s
       JOIN subjects subj ON subj.id = s.subject_id
       LEFT JOIN attendance_records r ON r.session_id = s.id
       ${whereClause}
       GROUP BY s.id
       ORDER BY s.session_date DESC, s.slot_number DESC, s.id DESC;`,
      ...params
    );

    const data = rows.map((row) => ({
      id: row.id,
      classId: row.class_id,
      subjectId: row.subject_id,
      subjectName: row.subject_name,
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
      counts: {
        present: Number(row.present_count),
        absent: Number(row.absent_count),
        unmarked: Number(row.unmarked_count),
        total: Number(row.total_count),
      },
    }));

    return ok(data);
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load session history.', {
      cause: error.message,
    });
  }
}

/**
 * Computes per-student attendance percentages from COMPLETED sessions only.
 * Returns percentage = null when P + A === 0 (never 0% or NaN).
 */
export async function getStudentPercentages(db, { classId, subjectId = null } = {}) {
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID is required.');
  }

  try {
    const subjectJoinFilter = subjectId ? 'AND s.subject_id = ?' : '';
    const params = subjectId
      ? [classId, classId, subjectId, classId]
      : [classId, classId, classId];

    const rows = await db.getAllAsync(
      `SELECT
         st.id AS student_id,
         st.roll_no,
         st.usn,
         st.name,
         st.is_active,
         st.sort_order,
         COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' AND r.status = 'P' THEN 1 ELSE 0 END), 0) AS present_count,
         COALESCE(SUM(CASE WHEN s.status = 'COMPLETED' AND r.status = 'A' THEN 1 ELSE 0 END), 0) AS absent_count,
         EXISTS (
           SELECT 1
           FROM attendance_records hr
           JOIN attendance_sessions hs ON hs.id = hr.session_id
           WHERE hr.student_id = st.id AND hs.class_id = ?
         ) AS has_history
       FROM students st
       LEFT JOIN attendance_records r ON r.student_id = st.id
       LEFT JOIN attendance_sessions s
         ON s.id = r.session_id
         AND s.class_id = ?
         ${subjectJoinFilter}
       WHERE st.class_id = ?
       GROUP BY st.id
       ORDER BY st.sort_order ASC, st.id ASC;`,
      ...params
    );

    const data = [];
    for (const row of rows) {
      if (row.is_active === 0 && !row.has_history) {
        continue;
      }
      const present = Number(row.present_count);
      const absent = Number(row.absent_count);
      const totalMarked = present + absent;
      data.push({
        studentId: row.student_id,
        rollNo: row.roll_no,
        usn: row.usn,
        name: row.name,
        isActive: row.is_active,
        present,
        absent,
        percentage: totalMarked === 0 ? null : (present / totalMarked) * 100,
      });
    }

    return ok(data);
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not calculate student percentages.', {
      cause: error.message,
    });
  }
}

/**
 * Returns append-only attendance_events audit log, newest first.
 */
export async function getChangeLog(
  db,
  { sessionId = null, classId = null, subjectId = null } = {}
) {
  const conditions = [];
  const params = [];

  if (sessionId) {
    conditions.push('e.session_id = ?');
    params.push(sessionId);
  }
  if (classId) {
    conditions.push('s.class_id = ?');
    params.push(classId);
  }
  if (subjectId) {
    conditions.push('s.subject_id = ?');
    params.push(subjectId);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const rows = await db.getAllAsync(
      `SELECT
         e.id,
         e.session_id,
         e.record_id,
         e.student_id,
         e.previous_status,
         e.new_status,
         e.source,
         e.reason,
         e.created_at,
         s.class_id,
         s.subject_id,
         s.session_date,
         subj.name AS subject_name,
         r.roll_no_snapshot,
         r.usn_snapshot,
         r.name_snapshot
       FROM attendance_events e
       JOIN attendance_sessions s ON s.id = e.session_id
       JOIN subjects subj ON subj.id = s.subject_id
       JOIN attendance_records r ON r.id = e.record_id
       ${whereClause}
       ORDER BY e.id DESC;`,
      ...params
    );

    const data = rows.map((row) => ({
      id: row.id,
      sessionId: row.session_id,
      recordId: row.record_id,
      studentId: row.student_id,
      previousStatus: row.previous_status,
      newStatus: row.new_status,
      source: row.source,
      reason: row.reason,
      createdAt: row.created_at,
      classId: row.class_id,
      subjectId: row.subject_id,
      sessionDate: row.session_date,
      subjectName: row.subject_name,
      rollNo: row.roll_no_snapshot,
      usn: row.usn_snapshot,
      studentName: row.name_snapshot,
    }));

    return ok(data);
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load change log.', {
      cause: error.message,
    });
  }
}
