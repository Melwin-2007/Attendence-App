/**
 * Single source of truth for the default class, subject, and 74-student roster
 * (from students.txt: 63 regular USNs matching last 3 digits, 9 Lateral Entry, 2 COC).
 *
 * Used by:
 * - Android first-launch seed (`seedDefaultDataIfEmpty` in connection.js)
 * - Browser preview / contract fakes (`src/fakes.js`)
 */
import { normalizeTextKey, normalizeUsn } from '../utils/naturalSort';

export const DEFAULT_SEED = Object.freeze({
  academicYear: '2026-27',
  semester: 'Sem 3',
  className: 'CSE-A(3rd SEM)',
  subjectName: 'JAVA',
  subjectCode: null,
  students: Object.freeze([
    { rollNo: '001', usn: '2VX25CS001', name: 'Abhijeet M' },
    { rollNo: '002', usn: '2VX25CS002', name: 'Abhishek' },
    { rollNo: '003', usn: '2VX25CS003', name: 'Abhishek Sajjan' },
    { rollNo: '004', usn: '2VX25CS004', name: 'Aditya Patange' },
    { rollNo: '005', usn: '2VX25CS005', name: 'Afriya Pathan' },
    { rollNo: '006', usn: '2VX25CS006', name: 'Aishwarya' },
    { rollNo: '007', usn: '2VX25CS007', name: 'Aishwarya M' },
    { rollNo: '008', usn: '2VX25CS008', name: 'Aishwarya Mahaligeshwaramath' },
    { rollNo: '009', usn: '2VX25CS009', name: 'Akash G' },
    { rollNo: '010', usn: '2VX25CS010', name: 'Akash Papti' },
    { rollNo: '011', usn: '2VX25CS011', name: 'Anuja Varkal' },
    { rollNo: '012', usn: '2VX25CS012', name: 'Anuradha patil' },
    { rollNo: '013', usn: '2VX25CS013', name: 'Babita' },
    { rollNo: '014', usn: '2VX25CS014', name: 'Basangouda Choudri' },
    { rollNo: '015', usn: '2VX25CS015', name: 'Bhagyashree Hadpad' },
    { rollNo: '016', usn: '2VX25CS016', name: 'Bhagyashree Sonegar' },
    { rollNo: '017', usn: '2VX25CS017', name: 'Bhagyesh Hatti' },
    { rollNo: '018', usn: '2VX25CS018', name: 'Bhavana Dhanavant' },
    { rollNo: '019', usn: '2VX25CS019', name: 'Bhoomika Morade' },
    { rollNo: '020', usn: '2VX25CS020', name: 'Bushra Jangali' },
    { rollNo: '021', usn: '2VX25CS021', name: 'C Nikhil' },
    { rollNo: '022', usn: '2VX25CS022', name: 'Dasaraju Piyushini' },
    { rollNo: '023', usn: '2VX25CS023', name: 'Gundamma Hosagoudar' },
    { rollNo: '024', usn: '2VX25CS024', name: 'Harish' },
    { rollNo: '025', usn: '2VX25CS025', name: 'Hemant' },
    { rollNo: '026', usn: '2VX25CS026', name: 'Hoorbanu Morab' },
    { rollNo: '027', usn: '2VX25CS027', name: 'K Bhoomika' },
    { rollNo: '028', usn: '2VX25CS028', name: 'kadambari chalavadi' },
    { rollNo: '029', usn: '2VX25CS029', name: 'kalyanreddy' },
    { rollNo: '030', usn: '2VX25CS030', name: 'Karthik s h' },
    { rollNo: '031', usn: '2VX25CS031', name: 'Kavya Hanumantappa Haigar' },
    { rollNo: '032', usn: '2VX25CS032', name: 'Keerti Ganiwaddar' },
    { rollNo: '033', usn: '2VX25CS033', name: 'Krutika' },
    { rollNo: '035', usn: '2VX25CS035', name: 'Madhu Ashok Kariyappanavar' },
    { rollNo: '036', usn: '2VX25CS036', name: 'Mahalaxmi Ravi Bhandari' },
    { rollNo: '037', usn: '2VX25CS037', name: 'Mamakka Ashok Mulgunda' },
    { rollNo: '038', usn: '2VX25CS038', name: 'Manjistha Sudhir Khalwadekar' },
    { rollNo: '039', usn: '2VX25CS039', name: 'Melwin Fernandes' },
    { rollNo: '040', usn: '2VX25CS040', name: 'Monika jadhav' },
    { rollNo: '041', usn: '2VX25CS041', name: 'Nagaraj' },
    { rollNo: '042', usn: '2VX25CS042', name: 'Neelakant Saravi' },
    { rollNo: '043', usn: '2VX25CS043', name: 'Neha Gaikwad' },
    { rollNo: '046', usn: '2VX25CS046', name: 'Nirmala Chavan' },
    { rollNo: '047', usn: '2VX25CS047', name: 'Pavitra' },
    { rollNo: '048', usn: '2VX25CS048', name: 'Payal Dubey' },
    { rollNo: '049', usn: '2VX25CS049', name: 'Poornima Rathod' },
    { rollNo: '050', usn: '2VX25CS050', name: 'Pradeep Pattanashetti' },
    { rollNo: '051', usn: '2VX25CS051', name: 'Pragati P' },
    { rollNo: '052', usn: '2VX25CS052', name: 'Prajwal C' },
    { rollNo: '053', usn: '2VX25CS053', name: 'Pramod Hunasikatti' },
    { rollNo: '054', usn: '2VX25CS054', name: 'Pranav Jagtap' },
    { rollNo: '055', usn: '2VX25CS055', name: 'Preeti Ningappa Ramagonda' },
    { rollNo: '056', usn: '2VX25CS056', name: 'Pritam Shetty' },
    { rollNo: '057', usn: '2VX25CS057', name: 'Pushpa chavan' },
    { rollNo: '058', usn: '2VX25CS058', name: 'Puttaraj P' },
    { rollNo: '059', usn: '2VX25CS059', name: 'Radhika Halingali' },
    { rollNo: '060', usn: '2VX25CS060', name: 'Radhika Dandappanavar' },
    { rollNo: '061', usn: '2VX25CS061', name: 'Raghavendra Ambiger' },
    { rollNo: '062', usn: '2VX25CS062', name: 'Rakshita K' },
    { rollNo: '127', usn: '2VX25CS127', name: 'Bhakti Nandkumar Kulam' },
    { rollNo: '129', usn: '2VX25CS129', name: 'Kiran Chavan' },
    { rollNo: '130', usn: '2VX25CS130', name: 'Lubna Pathan' },
    { rollNo: '133', usn: '2VX25CS133', name: 'Samarth C' },
    { rollNo: 'LE-01', usn: 'LATERAL-01', name: 'Chandu Honnolli' },
    { rollNo: 'LE-02', usn: 'LATERAL-02', name: 'Gouri Hosmani' },
    { rollNo: 'LE-03', usn: 'LATERAL-03', name: 'Gurudatta Ginde' },
    { rollNo: 'LE-04', usn: 'LATERAL-04', name: 'Hafsa Sayed' },
    { rollNo: 'LE-05', usn: 'LATERAL-05', name: 'Kadesh' },
    { rollNo: 'LE-06', usn: 'LATERAL-06', name: 'Madhvi Lohar' },
    { rollNo: 'LE-07', usn: 'LATERAL-07', name: 'Mohammed Shihaan Patel' },
    { rollNo: 'LE-08', usn: 'LATERAL-08', name: 'Pooja Bhusannavar' },
    { rollNo: 'LE-09', usn: 'LATERAL-09', name: 'Prasad Bannur' },
    { rollNo: 'COC-01', usn: 'COC-01', name: 'BhushanPrasad' },
    { rollNo: 'COC-02', usn: 'COC-02', name: 'Suleman Ibrahim Mulla' },
  ]),
});

/**
 * Seeds the default class, subject, and 74 students ONLY when the database is brand new (empty).
 * Safe to call on every app launch; runs inside an exclusive transaction on `txn`.
 *
 * @param {object} db
 * @returns {Promise<{ seeded: boolean, studentCount: number }>}
 */
export async function seedDefaultDataIfEmpty(db) {
  return db.withExclusiveTransactionAsync(async (txn) => {
    const existing = await txn.getFirstAsync('SELECT COUNT(*) AS cnt FROM academic_years;');
    if (Number(existing?.cnt ?? 0) > 0) {
      return { seeded: false, studentCount: 0 };
    }

    const now = new Date().toISOString();

    const yearRes = await txn.runAsync(
      `INSERT INTO academic_years (name, name_normalized, is_active, created_at)
       VALUES (?, ?, 1, ?);`,
      DEFAULT_SEED.academicYear,
      normalizeTextKey(DEFAULT_SEED.academicYear),
      now
    );

    const semRes = await txn.runAsync(
      `INSERT INTO semesters (academic_year_id, name, name_normalized, sort_order, created_at)
       VALUES (?, ?, ?, 0, ?);`,
      yearRes.lastInsertRowId,
      DEFAULT_SEED.semester,
      normalizeTextKey(DEFAULT_SEED.semester),
      now
    );

    const clsRes = await txn.runAsync(
      `INSERT INTO classes (semester_id, name, name_normalized, created_at)
       VALUES (?, ?, ?, ?);`,
      semRes.lastInsertRowId,
      DEFAULT_SEED.className,
      normalizeTextKey(DEFAULT_SEED.className),
      now
    );

    await txn.runAsync(
      `INSERT INTO subjects (class_id, name, code, name_normalized, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?);`,
      clsRes.lastInsertRowId,
      DEFAULT_SEED.subjectName,
      DEFAULT_SEED.subjectCode,
      normalizeTextKey(DEFAULT_SEED.subjectName),
      now
    );

    for (let idx = 0; idx < DEFAULT_SEED.students.length; idx += 1) {
      const st = DEFAULT_SEED.students[idx];
      await txn.runAsync(
        `INSERT INTO students (class_id, roll_no, usn, name, sort_order, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?);`,
        clsRes.lastInsertRowId,
        st.rollNo,
        normalizeUsn(st.usn),
        st.name,
        idx,
        now,
        now
      );
    }

    return { seeded: true, studentCount: DEFAULT_SEED.students.length };
  });
}
