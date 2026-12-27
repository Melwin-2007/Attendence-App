/**
 * End-to-end 500 students x 60 sessions (= 30,000 attendance records) benchmark & verifier (Member B - M6).
 * Run: node --disable-warning=ExperimentalWarning scripts/e2e500x60.js
 *
 * Uses Member A's real node:sqlite adapter, migrations, setup, roster, engine, and exportData
 * alongside Member B's workbook writer, then reads the generated .xlsx back with ExcelJS
 * and compares EVERY cell status and percentage against direct SQLite queries.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { registerHooks } = require('node:module');
const { fileURLToPath, pathToFileURL } = require('node:url');
const ExcelJS = require('exceljs');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const parentDir = context.parentURL
        ? path.dirname(fileURLToPath(context.parentURL))
        : process.cwd();
      const fullPath = path.resolve(parentDir, specifier);
      if (!path.extname(fullPath) && fs.existsSync(fullPath + '.js')) {
        return { url: pathToFileURL(fullPath + '.js').href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

async function main() {
  const { openTestDatabase } = await import('../src/database/testAdapter.js');
  const { runMigrations } = await import('../src/database/migrations.js');
  const { createAcademicYear, createSemester, createClass, createSubject } = await import('../src/database/setup.js');
  const { upsertRoster } = await import('../src/database/roster.js');
  const {
    startSession,
    markStudent,
    goToReview,
    submitSession,
    cancelSession,
    correctRecord,
  } = await import('../src/attendance/engine.js');
  const { getClassSemesterExportData } = await import('../src/database/exportData.js');
  const { buildWorkbookBuffer } = await import('../src/excel/writeWorkbook.js');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-e2e-'));
  const dbPath = path.join(tmpDir, 'e2e_500x60.db');
  const xlsxPath = path.join(tmpDir, 'e2e_500x60.xlsx');
  const db = openTestDatabase(dbPath);

  const t0 = Date.now();
  try {
    await runMigrations(db);
    const year = (await createAcademicYear(db, { name: '2026-27' })).data;
    const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
    const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;

    const subjects = [
      (await createSubject(db, { classId: cls.id, name: 'Data Structures', code: 'CS301' })).data,
      (await createSubject(db, { classId: cls.id, name: 'Operating Systems', code: 'CS302' })).data,
      (await createSubject(db, { classId: cls.id, name: 'Computer Networks', code: 'CS303' })).data,
    ];

    const studentCount = 500;
    const students = Array.from({ length: studentCount }, (_, i) => {
      const roll = String(i + 1).padStart(3, '0');
      return {
        rollNo: roll,
        usn: `1RV24CS${roll}`,
        name: i === 4 ? '=TEST Student' : `Student ${roll}`,
      };
    });
    const rosterRes = await upsertRoster(db, { classId: cls.id, students });
    if (!rosterRes.ok) throw new Error('Roster seed failed: ' + rosterRes.error.message);

    // Seed 60 sessions across 3 subjects (20 each):
    // - 2 sessions on the same date for subject 1
    // - 2 cancelled sessions
    // - Leave some records NULL (unmarked)
    // - Perform 5 COMPLETED corrections with reasons
    let sessionCount = 0;
    let totalCorrections = 0;
    const nowIso = new Date().toISOString();

    for (let sIdx = 0; sIdx < subjects.length; sIdx += 1) {
      const subj = subjects[sIdx];
      for (let dayNum = 1; dayNum <= 20; dayNum += 1) {
        sessionCount += 1;
        // Force two sessions on 2026-10-01 for subject 0.
        const dateStr =
          sIdx === 0 && dayNum <= 2
            ? '2026-10-01'
            : `2026-10-${String(dayNum).padStart(2, '0')}`;

        const startRes = await startSession(db, {
          classId: cls.id,
          subjectId: subj.id,
          sessionDate: dateStr,
        });
        if (!startRes.ok) throw new Error('startSession failed: ' + startRes.error.message);
        const sessionId = startRes.data.session.id;

        if (sIdx === 2 && dayNum >= 19) {
          await cancelSession(db, { sessionId, reason: 'Bench cancelled session' });
          continue;
        }

        // Fast bulk mark inside one exclusive transaction mirroring exact engine state.
        await db.withExclusiveTransactionAsync(async (txn) => {
          const recs = await txn.getAllAsync(
            'SELECT id, sort_order_snapshot FROM attendance_records WHERE session_id = ? ORDER BY sort_order_snapshot ASC;',
            sessionId
          );
          for (const rec of recs) {
            const idx = rec.sort_order_snapshot;
            const mod = (idx + sessionCount) % 20;
            const status = mod === 0 ? null : mod <= 3 ? 'A' : 'P';
            if (status !== null) {
              await txn.runAsync(
                'UPDATE attendance_records SET status = ?, marked_at = ?, updated_at = ? WHERE id = ?;',
                status,
                nowIso,
                nowIso,
                rec.id
              );
            }
          }
          await txn.runAsync(
            'UPDATE attendance_sessions SET current_position = ?, status = ?, updated_at = ? WHERE id = ?;',
            recs.length,
            'REVIEW',
            nowIso,
            sessionId
          );
        });

        await goToReview(db, { sessionId });
        const submitRes = await submitSession(db, { sessionId, allowUnmarked: true });
        if (!submitRes.ok) throw new Error('submitSession failed: ' + submitRes.error.message);

        if (totalCorrections < 5 && sIdx === 0 && dayNum <= 5) {
          const targetRec = await db.getFirstAsync(
            "SELECT id, status FROM attendance_records WHERE session_id = ? AND status IS NOT NULL LIMIT 1;",
            sessionId
          );
          const nextStatus = targetRec.status === 'P' ? 'A' : 'P';
          const corrRes = await correctRecord(db, {
            sessionId,
            recordId: targetRec.id,
            newStatus: nextStatus,
            reason: `E2E correction ${totalCorrections + 1}`,
          });
          if (!corrRes.ok) throw new Error('correctRecord failed: ' + corrRes.error.message);
          totalCorrections += 1;
        }
      }
    }

    const tSeed = Date.now();

    // Verify exact DB query export
    const exportDataRes = await getClassSemesterExportData(db, {
      classId: cls.id,
      semesterId: sem.id,
    });
    if (!exportDataRes.ok) throw new Error('getClassSemesterExportData failed: ' + exportDataRes.error.message);
    const tQuery = Date.now();

    // Build and write .xlsx
    const { bytes, model } = await buildWorkbookBuffer(exportDataRes.data);
    fs.writeFileSync(xlsxPath, bytes);
    const fileSizeBytes = fs.statSync(xlsxPath).size;
    const tWrite = Date.now();

    // Read back and compare EVERY SINGLE cell status + percentage against SQLite
    const readWb = new ExcelJS.Workbook();
    await readWb.xlsx.load(fs.readFileSync(xlsxPath));

    let checkedCells = 0;
    let mismatches = 0;

    for (const matrix of model.subjectMatrices) {
      const ws = readWb.getWorksheet(matrix.sheetName);
      if (!ws) {
        console.error('MISMATCH: missing worksheet', matrix.sheetName);
        mismatches += 1;
        continue;
      }

      const dbSessions = await db.getAllAsync(
        `SELECT id, session_date, slot_number
         FROM attendance_sessions
         WHERE class_id = ? AND subject_id = ? AND status = 'COMPLETED'
         ORDER BY session_date ASC, slot_number ASC, id ASC;`,
        cls.id,
        matrix.subject.id
      );

      if (dbSessions.length !== matrix.columns.length) {
        console.error('MISMATCH: session column count for', matrix.subject.name);
        mismatches += 1;
        continue;
      }

      const dbRecords = await db.getAllAsync(
        `SELECT r.session_id, r.student_id, r.status
         FROM attendance_records r
         JOIN attendance_sessions s ON s.id = r.session_id
         WHERE s.class_id = ? AND s.subject_id = ? AND s.status = 'COMPLETED';`,
        cls.id,
        matrix.subject.id
      );
      const dbStatusMap = new Map();
      for (const r of dbRecords) {
        dbStatusMap.set(`${r.session_id}:${r.student_id}`, r.status ?? null);
      }

      const firstSessionCol = 5;
      const pctColIdx = firstSessionCol + dbSessions.length + 3;

      for (let rowIdx = 0; rowIdx < matrix.rows.length; rowIdx += 1) {
        const stRow = matrix.rows[rowIdx];
        const excelRow = ws.getRow(rowIdx + 2);

        // Verify '=TEST Student' stays literal text, never a formula.
        if (stRow.rollNo === '005') {
          const nameVal = excelRow.getCell(3).value;
          if (typeof nameVal !== 'string' || nameVal !== '=TEST Student') {
            console.error('MISMATCH: formula injection guard failed on row', rowIdx + 2, nameVal);
            mismatches += 1;
          }
        }

        let dbP = 0;
        let dbA = 0;
        for (let cIdx = 0; cIdx < dbSessions.length; cIdx += 1) {
          const rawExpected = dbStatusMap.get(`${dbSessions[cIdx].id}:${stRow.studentId}`) ?? null;
          let expectedCell = null;
          if (rawExpected === 'P') {
            dbP += 1;
            expectedCell = dbP; // Running cumulative present count: 1, 2, 3...
          } else if (rawExpected === 'A') {
            dbA += 1;
            expectedCell = 'A';
          }
          const actual = excelRow.getCell(firstSessionCol + cIdx).value ?? null;
          checkedCells += 1;

          if (expectedCell !== actual) {
            console.error(
              `MISMATCH: ${matrix.sheetName} row=${rowIdx + 2} col=${firstSessionCol + cIdx} expected=${expectedCell} actual=${actual}`
            );
            mismatches += 1;
          }
        }

        const pctCell = excelRow.getCell(pctColIdx).value;
        const expectedPct = dbP + dbA === 0 ? '' : dbP / (dbP + dbA);
        const actualPct = pctCell && typeof pctCell === 'object' ? pctCell.result : pctCell;
        if (expectedPct === '') {
          if (actualPct !== '' && actualPct !== undefined && actualPct !== null) {
            console.error('MISMATCH: expected blank pct', matrix.sheetName, rowIdx + 2, actualPct);
            mismatches += 1;
          }
        } else if (Math.abs(Number(actualPct) - expectedPct) > 1e-9) {
          console.error('MISMATCH: pct diff', matrix.sheetName, rowIdx + 2, expectedPct, actualPct);
          mismatches += 1;
        }
      }
    }

    const tVerify = Date.now();
    const rssMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(1);

    console.log('=== 500x60 End-to-End Benchmark Summary ===');
    console.log(`Students: ${studentCount} | Sessions: ${sessionCount} (2 cancelled) | Corrections: ${totalCorrections}`);
    console.log(`Total DB records: ${exportDataRes.data.records.length}`);
    console.log(`Checked Excel status cells: ${checkedCells}`);
    console.log(`Mismatches: ${mismatches}`);
    console.log(`File size: ${(fileSizeBytes / 1024).toFixed(1)} KB (${(fileSizeBytes / (1024 * 1024)).toFixed(2)} MB)`);
    console.log(`Timing: seed=${tSeed - t0}ms | exportQuery=${tQuery - tSeed}ms | excelBuild=${tWrite - tQuery}ms | verifyReadBack=${tVerify - tWrite}ms | total=${tVerify - t0}ms`);
    console.log(`Peak RSS (current): ${rssMb} MB`);
    console.log(mismatches === 0 ? 'RESULT: PASS' : 'RESULT: FAIL');

    if (mismatches > 0) {
      process.exitCode = 1;
    }
  } finally {
    await db.closeAsync();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('E2E 500x60 failed:', error);
  process.exit(1);
});
