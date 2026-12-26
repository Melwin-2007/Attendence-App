/**
 * Database CRUD functions for Academic Years, Semesters, Classes, and Subjects.
 * Every function takes `db` as its first argument so Jest runs on node:sqlite via testAdapter.
 */
import { ERROR_CODES, err, ok } from '../contracts';
import { normalizeTextKey } from '../utils/naturalSort';

function isUniqueConstraintError(error) {
  const msg = String(error?.message ?? '');
  return msg.includes('UNIQUE constraint failed');
}

function isForeignKeyError(error) {
  const msg = String(error?.message ?? '');
  return msg.includes('FOREIGN KEY constraint failed');
}

function mapYearRow(row) {
  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

function mapSemesterRow(row) {
  return {
    id: row.id,
    academicYearId: row.academic_year_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function mapClassRow(row) {
  return {
    id: row.id,
    semesterId: row.semester_id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function mapSubjectRow(row) {
  return {
    id: row.id,
    classId: row.class_id,
    name: row.name,
    code: row.code,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function createAcademicYear(db, { name } = {}) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Academic year name is required.');
  }
  const normalized = normalizeTextKey(trimmed);
  const createdAt = new Date().toISOString();

  try {
    const result = await db.runAsync(
      `INSERT INTO academic_years (name, name_normalized, is_active, created_at)
       VALUES (?, ?, 1, ?);`,
      trimmed,
      normalized,
      createdAt
    );
    return ok({
      id: result.lastInsertRowId,
      name: trimmed,
      isActive: 1,
      createdAt,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return err(ERROR_CODES.DUPLICATE_NAME, `Academic year "${trimmed}" already exists.`);
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not create academic year.', { cause: error.message });
  }
}

export async function listAcademicYears(db) {
  try {
    const rows = await db.getAllAsync(
      `SELECT id, name, is_active, created_at
       FROM academic_years
       ORDER BY id DESC;`
    );
    return ok(rows.map(mapYearRow));
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load academic years.', { cause: error.message });
  }
}

export async function createSemester(db, { academicYearId, name } = {}) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Semester name is required.');
  }
  if (!academicYearId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Academic year is required.');
  }
  const normalized = normalizeTextKey(trimmed);
  const createdAt = new Date().toISOString();

  try {
    const year = await db.getFirstAsync(
      'SELECT id FROM academic_years WHERE id = ?;',
      academicYearId
    );
    if (!year) {
      return err(ERROR_CODES.NOT_FOUND, 'Academic year not found.');
    }

    const countRow = await db.getFirstAsync(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order FROM semesters WHERE academic_year_id = ?;',
      academicYearId
    );
    const sortOrder = Number(countRow?.next_order ?? 0);

    const result = await db.runAsync(
      `INSERT INTO semesters (academic_year_id, name, name_normalized, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?);`,
      academicYearId,
      trimmed,
      normalized,
      sortOrder,
      createdAt
    );
    return ok({
      id: result.lastInsertRowId,
      academicYearId,
      name: trimmed,
      sortOrder,
      createdAt,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return err(
        ERROR_CODES.DUPLICATE_NAME,
        `Semester "${trimmed}" already exists in this academic year.`
      );
    }
    if (isForeignKeyError(error)) {
      return err(ERROR_CODES.NOT_FOUND, 'Academic year not found.');
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not create semester.', { cause: error.message });
  }
}

export async function listSemesters(db, { academicYearId } = {}) {
  try {
    const rows = academicYearId
      ? await db.getAllAsync(
          `SELECT id, academic_year_id, name, sort_order, created_at
           FROM semesters
           WHERE academic_year_id = ?
           ORDER BY sort_order ASC, id ASC;`,
          academicYearId
        )
      : await db.getAllAsync(
          `SELECT id, academic_year_id, name, sort_order, created_at
           FROM semesters
           ORDER BY academic_year_id DESC, sort_order ASC, id ASC;`
        );
    return ok(rows.map(mapSemesterRow));
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load semesters.', { cause: error.message });
  }
}

export async function createClass(db, { semesterId, name } = {}) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class name is required.');
  }
  if (!semesterId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Semester is required.');
  }
  const normalized = normalizeTextKey(trimmed);
  const createdAt = new Date().toISOString();

  try {
    const semester = await db.getFirstAsync(
      'SELECT id FROM semesters WHERE id = ?;',
      semesterId
    );
    if (!semester) {
      return err(ERROR_CODES.NOT_FOUND, 'Semester not found.');
    }

    const result = await db.runAsync(
      `INSERT INTO classes (semester_id, name, name_normalized, created_at)
       VALUES (?, ?, ?, ?);`,
      semesterId,
      trimmed,
      normalized,
      createdAt
    );
    return ok({
      id: result.lastInsertRowId,
      semesterId,
      name: trimmed,
      createdAt,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return err(ERROR_CODES.DUPLICATE_NAME, `Class "${trimmed}" already exists in this semester.`);
    }
    if (isForeignKeyError(error)) {
      return err(ERROR_CODES.NOT_FOUND, 'Semester not found.');
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not create class.', { cause: error.message });
  }
}

export async function listClasses(db, { semesterId } = {}) {
  try {
    const rows = semesterId
      ? await db.getAllAsync(
          `SELECT id, semester_id, name, created_at
           FROM classes
           WHERE semester_id = ?
           ORDER BY name_normalized ASC, id ASC;`,
          semesterId
        )
      : await db.getAllAsync(
          `SELECT id, semester_id, name, created_at
           FROM classes
           ORDER BY semester_id DESC, name_normalized ASC, id ASC;`
        );
    return ok(rows.map(mapClassRow));
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load classes.', { cause: error.message });
  }
}

export async function createSubject(db, { classId, name, code = null } = {}) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Subject name is required.');
  }
  if (!classId) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class is required.');
  }
  const normalized = normalizeTextKey(trimmed);
  const trimmedCode = code === null || code === undefined ? null : String(code).trim() || null;
  const createdAt = new Date().toISOString();

  try {
    const cls = await db.getFirstAsync('SELECT id FROM classes WHERE id = ?;', classId);
    if (!cls) {
      return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
    }

    const result = await db.runAsync(
      `INSERT INTO subjects (class_id, name, code, name_normalized, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?);`,
      classId,
      trimmed,
      trimmedCode,
      normalized,
      createdAt
    );
    return ok({
      id: result.lastInsertRowId,
      classId,
      name: trimmed,
      code: trimmedCode,
      isActive: 1,
      createdAt,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return err(ERROR_CODES.DUPLICATE_SUBJECT, `Subject "${trimmed}" already exists in this class.`);
    }
    if (isForeignKeyError(error)) {
      return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
    }
    return err(ERROR_CODES.DB_ERROR, 'Could not create subject.', { cause: error.message });
  }
}

export async function listSubjects(db, { classId } = {}) {
  try {
    const rows = classId
      ? await db.getAllAsync(
          `SELECT id, class_id, name, code, is_active, created_at
           FROM subjects
           WHERE class_id = ?
           ORDER BY name_normalized ASC, id ASC;`,
          classId
        )
      : await db.getAllAsync(
          `SELECT id, class_id, name, code, is_active, created_at
           FROM subjects
           ORDER BY class_id DESC, name_normalized ASC, id ASC;`
        );
    return ok(rows.map(mapSubjectRow));
  } catch (error) {
    return err(ERROR_CODES.DB_ERROR, 'Could not load subjects.', { cause: error.message });
  }
}
