/**
 * Generates real .xlsx test fixtures into scripts/fixtures/ (Member B - M2 & M4).
 * Run: node scripts/generateImportFixtures.js
 */
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');

const FIXTURES_DIR = path.join(__dirname, 'fixtures');

async function writeStudentWorkbook(filePath, headers, rows, { textColumns = [1, 2] } = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Attendance App Fixture Generator';
  const ws = wb.addWorksheet('Students');

  if (headers) {
    ws.addRow(headers);
  }
  for (const r of rows) {
    const row = ws.addRow(r);
    for (const colIdx of textColumns) {
      row.getCell(colIdx).numFmt = '@';
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  fs.writeFileSync(filePath, Buffer.from(buffer));
  return fs.statSync(filePath).size;
}

function makeStudents(count) {
  const rows = [];
  for (let i = 1; i <= count; i += 1) {
    const roll = String(i).padStart(3, '0');
    rows.push([roll, `1RV24CS${roll}`, `Student ${roll}`]);
  }
  return rows;
}

async function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });

  const s100Path = path.join(FIXTURES_DIR, 'students_100.xlsx');
  const s100Size = await writeStudentWorkbook(s100Path, ['Roll No', 'USN', 'Name'], makeStudents(100));

  const s500Path = path.join(FIXTURES_DIR, 'students_500.xlsx');
  const s500Size = await writeStudentWorkbook(s500Path, ['Roll No', 'USN', 'Name'], makeStudents(500));

  // Bad file: duplicate roll (002), duplicate USN (1RV24CS003), empty name, missing roll, missing USN, gap (005 skipped -> 006).
  const badRows = [
    ['001', '1RV24CS001', 'Aarav Sharma'],      // row 2: ok
    ['002', '1RV24CS002', 'Diya Nair'],         // row 3: ok
    ['002', '1RV24CS099', 'Dup Roll Person'],   // row 4: duplicate roll 002
    ['003', '1RV24CS003', 'Karthik Reddy'],     // row 5: ok
    ['004', '1RV24CS003', 'Dup USN Person'],    // row 6: duplicate USN 1RV24CS003
    ['006', '1RV24CS006', ''],                  // row 7: empty name (and gap at 005)
    ['', '1RV24CS007', 'Missing Roll'],         // row 8: missing roll
    ['008', '', 'Missing USN'],                 // row 9: missing USN
    ['009', '1RV24CS009', 'After Gap'],         // row 10: ok
  ];
  const badPath = path.join(FIXTURES_DIR, 'students_bad.xlsx');
  const badSize = await writeStudentWorkbook(badPath, ['Roll No', 'USN', 'Name'], badRows);

  // Messy file: title row, blank rows, extra spaces, alternate headers, Unicode & leading '=' name, trailing blanks.
  const messyWb = new ExcelJS.Workbook();
  const messyWs = messyWb.addWorksheet('Sheet1');
  messyWs.addRow(['CSE Department Roster — Sem 3']); // row 1: title
  messyWs.addRow([]);                                  // row 2: blank
  messyWs.addRow(['  SR NO  ', 'University Seat No', ' Student Name ']); // row 3: alt headers
  messyWs.addRow([]);                                  // row 4: blank
  messyWs.addRow(['  001 ', ' 1rv24cs001 ', '  José O’Connor  ']); // row 5
  messyWs.addRow(['002', '1RV24CS002', '=TEST FORMULA']);          // row 6
  messyWs.addRow(['', '', '']);                        // row 7: blank
  messyWs.addRow(['004', '1RV24CS004', 'Ananya Rao']); // row 8: roll gap (003 missing -> warning)
  messyWs.addRow([]);                                  // row 9: trailing blank
  const messyPath = path.join(FIXTURES_DIR, 'students_messy.xlsx');
  fs.writeFileSync(messyPath, Buffer.from(await messyWb.xlsx.writeBuffer()));
  const messySize = fs.statSync(messyPath).size;

  console.log('Generated fixtures in', FIXTURES_DIR);
  console.log(`  students_100.xlsx   (${s100Size} bytes)`);
  console.log(`  students_500.xlsx   (${s500Size} bytes)`);
  console.log(`  students_bad.xlsx   (${badSize} bytes)`);
  console.log(`  students_messy.xlsx (${messySize} bytes)`);
}

main().catch((error) => {
  console.error('Fixture generation failed:', error);
  process.exit(1);
});
