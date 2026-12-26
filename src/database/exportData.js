/**
 * Consistent read query returning everything needed to build a Class + Semester
 * Excel export workbook (Member A - M5).
 *
 * Reads all tables inside a single transaction snapshot so concurrent writes
 * can never leave sheets out of sync with each other.
 */
import { ERROR_CODES, err, ok } from '../contracts';
import { getUserVersion } from './migrations';

/**
 * Returns `{ meta, students, subjects, sessions, records, events }` for a class + semester.
 * Includes ALL active students PLUS inactive students who have at least one attendance record.
 *
 * @param {object} db
 * @param {{ classId: number, semesterId: number }} params
 */
export async function getClassSemesterExportData(db, { classId, semesterId } = {}) {
  if (!classId || !semesterId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID and Semester ID are required.');
  }

  try {
    const data = await db.withExclusiveTransactionAsync(async (txn) => {
      const headerRow = await txn.getFirstAsync(
        `SELECT
           c.id AS class_id,
           c.name AS class_name,
           sem.id AS semester_id,
           sem.name AS semester_name,
           y.id AS academic_year_id,
           y.name AS academic_year_name
         FROM classes c
         JOIN semesters sem ON sem.id = c.semester_id
         JOIN academic_years y ON y.id = sem.academic_year_id
         WHERE c.id = ? AND sem.id = ?;`,
        classId,
        semesterId
      );

      if (!headerRow) {
        const notFound = new Error('Class and semester combination not found.');
        notFound.code = ERROR_CODES.NOT_FOUND;
        throw notFound;
      }

      const schemaVersion = await getUserVersion(txn);

      const subjectRows = await txn.getAllAsync(
        `SELECT id, class_id, name, code, is_active, created_at
         FROM subjects
         WHERE class_id = ?
         ORDER BY name_normalized ASC, id ASC;`,
        classId
      );

      const sessionRows = await txn.getAllAsync(
        `SELECT *
         FROM attendance_sessions
         WHERE class_id = ?
         ORDER BY session_date ASC, slot_number ASC, id ASC;`,
        classId
      );

      const recordRows = await txn.getAllAsync(
        `SELECT r.*
         FROM attendance_records r
         JOIN attendance_sessions s ON s.id = r.session_id
         WHERE s.class_id = ?
         ORDER BY r.session_id ASC, r.sort_order_snapshot ASC;`,
        classId
      );

      const eventRows = await txn.getAllAsync(
        `SELECT e.*
         FROM attendance_events e
         JOIN attendance_sessions s ON s.id = e.session_id
         WHERE s.class_id = ?
         ORDER BY e.id ASC;`,
        classId
      );

      // Include all active students + any inactive student who has attendance history in this class.
      const studentRows = await txn.getAllAsync(
        `SELECT
           st.id,
           st.class_id,
           st.roll_no,
           st.usn,
           st.name,
           st.sort_order,
           st.is_active,
           st.created_at,
           st.updated_at,
           EXISTS (
             SELECT 1
             FROM attendance_records hr
             JOIN attendance_sessions hs ON hs.id = hr.session_id
             WHERE hr.student_id = st.id AND hs.class_id = ?
           ) AS has_history
         FROM students st
         WHERE st.class_id = ?
         ORDER BY st.sort_order ASC, st.id ASC;`,
        classId,
        classId
      );

      const students = studentRows
        .filter((row) => row.is_active === 1 || row.has_history === 1)
        .map((row) => ({
          id: row.id,
          classId: row.class_id,
          rollNo: row.roll_no,
          usn: row.usn,
          name: row.name,
          sortOrder: row.sort_order,
          isActive: row.is_active,
          hasHistory: row.has_history === 1,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }));

      return {
        meta: {
          academicYearId: headerRow.academic_year_id,
          academicYearName: headerRow.academic_year_name,
          semesterId: headerRow.semester_id,
          semesterName: headerRow.semester_name,
          classId: headerRow.class_id,
          className: headerRow.class_name,
          exportedAt: new Date().toISOString(),
          schemaVersion,
        },
        students,
        subjects: subjectRows.map((row) => ({
          id: row.id,
          classId: row.class_id,
          name: row.name,
          code: row.code,
          isActive: row.is_active,
          createdAt: row.created_at,
        })),
        sessions: sessionRows.map((row) => ({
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
        })),
        records: recordRows.map((row) => ({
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
        })),
        events: eventRows.map((row) => ({
          id: row.id,
          sessionId: row.session_id,
          recordId: row.record_id,
          studentId: row.student_id,
          previousStatus: row.previous_status,
          newStatus: row.new_status,
          source: row.source,
          reason: row.reason,
          createdAt: row.created_at,
        })),
      };
    });

    return ok(data);
  } catch (error) {
    if (error?.code === ERROR_CODES.NOT_FOUND) {
      return err(ERROR_CODES.NOT_FOUND, error.message);
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not load class export data.', {
      cause: error.message,
    });
  }
}
