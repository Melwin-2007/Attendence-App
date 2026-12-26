/**
 * Student roster storage and transactional updates.
 * - roll_no stays TEXT (preserves leading zeros like "001").
 * - usn is normalized uppercase and unique per class (UNIQUE(class_id, usn)).
 * - Never hard-deletes students; omitted students are marked is_active = 0.
 * - Every query inside withExclusiveTransactionAsync executes on `txn`.
 */
import { ERROR_CODES, err, ok } from '../contracts';
import { compareRollNo, normalizeUsn } from '../utils/naturalSort';

function mapStudentRow(row) {
  return {
    id: row.id,
    classId: row.class_id,
    rollNo: row.roll_no,
    usn: row.usn,
    name: row.name,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateAndNormalizeStudents(students) {
  if (!Array.isArray(students)) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Students list must be an array.');
  }

  const seenRolls = new Set();
  const seenUsns = new Set();
  const normalized = [];

  for (let i = 0; i < students.length; i += 1) {
    const raw = students[i] ?? {};
    const rollNo = String(raw.rollNo ?? raw.roll_no ?? '').trim();
    const usn = normalizeUsn(raw.usn);
    const name = String(raw.name ?? '').trim();

    if (!rollNo || !usn || !name) {
      return err(
        ERROR_CODES.VALIDATION_ERROR,
        `Student at row ${i + 1} is missing rollNo, usn, or name.`,
        { index: i }
      );
    }
    if (seenRolls.has(rollNo)) {
      return err(ERROR_CODES.DUPLICATE_ROLL, `Duplicate roll number "${rollNo}" in class roster.`, {
        rollNo,
        index: i,
      });
    }
    if (seenUsns.has(usn)) {
      return err(ERROR_CODES.DUPLICATE_USN, `Duplicate USN "${usn}" in class roster.`, {
        usn,
        index: i,
      });
    }

    seenRolls.add(rollNo);
    seenUsns.add(usn);
    normalized.push({ rollNo, usn, name });
  }

  normalized.sort((a, b) => compareRollNo(a.rollNo, b.rollNo));
  return ok(normalized);
}

/**
 * Lists students for a class ordered by natural sort_order.
 *
 * @param {object} db
 * @param {{ classId: number, includeInactive?: boolean }} params
 */
export async function listStudents(db, { classId, includeInactive = false } = {}) {
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID is required.');
  }

  try {
    const rows = includeInactive
      ? await db.getAllAsync(
          `SELECT id, class_id, roll_no, usn, name, sort_order, is_active, created_at, updated_at
           FROM students
           WHERE class_id = ?
           ORDER BY sort_order ASC, id ASC;`,
          classId
        )
      : await db.getAllAsync(
          `SELECT id, class_id, roll_no, usn, name, sort_order, is_active, created_at, updated_at
           FROM students
           WHERE class_id = ? AND is_active = 1
           ORDER BY sort_order ASC, id ASC;`,
          classId
        );
    return ok(rows.map(mapStudentRow));
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load students.', { cause: error.message });
  }
}

/**
 * Inserts or updates a class roster atomically without ever deleting history.
 *
 * - mode === 'replace': students omitted from the incoming list become is_active = 0.
 * - mode === 'merge': omitted students stay as-is; incoming roll conflicts with untouched
 *   active students return DUPLICATE_ROLL and roll back the entire transaction.
 *
 * @param {object} db
 * @param {{ classId: number, students: Array<{ rollNo: string, usn: string, name: string }>, mode?: 'replace'|'merge', _onBeforeCommit?: Function }} params
 */
export async function upsertRoster(
  db,
  { classId, students, mode = 'replace', _onBeforeCommit = null } = {}
) {
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class ID is required.');
  }
  if (mode !== 'replace' && mode !== 'merge') {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Roster mode must be "replace" or "merge".');
  }

  const validated = validateAndNormalizeStudents(students);
  if (!validated.ok) {
    return validated;
  }
  const incoming = validated.data;
  const now = new Date().toISOString();

  try {
    const summary = await db.withExclusiveTransactionAsync(async (txn) => {
      const cls = await txn.getFirstAsync('SELECT id FROM classes WHERE id = ?;', classId);
      if (!cls) {
        const missing = new Error('CLASS_NOT_FOUND');
        missing.code = ERROR_CODES.NOT_FOUND;
        throw missing;
      }

      const existingRows = await txn.getAllAsync(
        `SELECT id, roll_no, usn, name, sort_order, is_active
         FROM students
         WHERE class_id = ?;`,
        classId
      );

      const byUsn = new Map();
      const byRoll = new Map();
      for (const row of existingRows) {
        byUsn.set(row.usn, row);
        byRoll.set(row.roll_no, row);
      }

      const incomingUsns = new Set(incoming.map((s) => s.usn));

      // Prevent a new/different student from colliding with an untouched student's roll number
      // (both active and inactive, to preserve historical roll numbers cleanly).
      for (const entry of incoming) {
        const holder = byRoll.get(entry.rollNo);
        if (holder && holder.usn !== entry.usn && !incomingUsns.has(holder.usn)) {
          const dup = new Error(
            `Roll number "${entry.rollNo}" is already assigned to USN "${holder.usn}".`
          );
          dup.code = ERROR_CODES.DUPLICATE_ROLL;
          dup.details = {
            rollNo: entry.rollNo,
            existingUsn: holder.usn,
            isActive: holder.is_active === 1,
          };
          throw dup;
        }
      }

      // Free roll numbers ONLY on students present in `incoming` whose roll number is changing,
      // so swaps (e.g. A: 001->002, B: 002->001) succeed without tripping UNIQUE(class_id, roll_no).
      let tempIndex = 0;
      for (const row of existingRows) {
        const incomingMatch = incoming.find((s) => s.usn === row.usn);
        if (incomingMatch && incomingMatch.rollNo !== row.roll_no) {
          tempIndex += 1;
          await txn.runAsync(
            'UPDATE students SET roll_no = ? WHERE id = ?;',
            `__tmp_roll_${row.id}_${tempIndex}`,
            row.id
          );
        }
      }

      let added = 0;
      let updated = 0;
      let deactivated = 0;
      let reactivated = 0;

      for (const entry of incoming) {
        const existing = byUsn.get(entry.usn);
        if (existing) {
          const wasInactive = existing.is_active === 0;
          const changed =
            wasInactive || existing.roll_no !== entry.rollNo || existing.name !== entry.name;

          await txn.runAsync(
            `UPDATE students
             SET roll_no = ?, name = ?, is_active = 1, updated_at = ?
             WHERE id = ?;`,
            entry.rollNo,
            entry.name,
            now,
            existing.id
          );

          if (wasInactive) {
            reactivated += 1;
          } else if (changed) {
            updated += 1;
          }
        } else {
          await txn.runAsync(
            `INSERT INTO students (class_id, roll_no, usn, name, sort_order, is_active, created_at, updated_at)
             VALUES (?, ?, ?, ?, 0, 1, ?, ?);`,
            classId,
            entry.rollNo,
            entry.usn,
            entry.name,
            now,
            now
          );
          added += 1;
        }
      }

      if (mode === 'replace') {
        for (const row of existingRows) {
          if (row.is_active === 1 && !incomingUsns.has(row.usn)) {
            await txn.runAsync(
              'UPDATE students SET is_active = 0, updated_at = ? WHERE id = ?;',
              now,
              row.id
            );
            deactivated += 1;
          }
        }
      }

      // Test hook for verifying rollback on mid-transaction failure.
      if (typeof _onBeforeCommit === 'function') {
        await _onBeforeCommit(txn);
      }

      // Recompute natural sort_order across all students in the class (active + inactive).
      const allClassStudents = await txn.getAllAsync(
        'SELECT id, roll_no, is_active FROM students WHERE class_id = ?;',
        classId
      );
      allClassStudents.sort((a, b) => compareRollNo(a.roll_no, b.roll_no));

      let totalActive = 0;
      for (let idx = 0; idx < allClassStudents.length; idx += 1) {
        const st = allClassStudents[idx];
        await txn.runAsync('UPDATE students SET sort_order = ? WHERE id = ?;', idx, st.id);
        if (st.is_active === 1) {
          totalActive += 1;
        }
      }

      return { added, updated, deactivated, reactivated, totalActive };
    });

    return ok(summary);
  } catch (error) {
    if (error?.code === ERROR_CODES.NOT_FOUND) {
      return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
    }
    if (error?.code === ERROR_CODES.DUPLICATE_ROLL) {
      return err(ERROR_CODES.DUPLICATE_ROLL, error.message, error.details);
    }
    if (String(error?.message ?? '').includes('UNIQUE constraint failed')) {
      const msg = String(error.message);
      if (msg.includes('roll_no')) {
        return err(ERROR_CODES.DUPLICATE_ROLL, 'Duplicate roll number in class.', { cause: msg });
      }
      if (msg.includes('usn')) {
        return err(ERROR_CODES.DUPLICATE_USN, 'Duplicate USN in class.', { cause: msg });
      }
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not save student roster.', { cause: error.message });
  }
}
