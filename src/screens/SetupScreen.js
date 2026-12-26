import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import {
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
  listAcademicYears,
  listClasses,
  listSemesters,
  listSubjects,
} from '../services';

/**
 * Setup screen for creating the academic structure in order:
 * 1. Academic Year -> 2. Semester -> 3. Class / Section -> 4. Subjects.
 * All writes go through src/services.js to the local SQLite database.
 */
export default function SetupScreen() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [years, setYears] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [yearId, setYearId] = useState(null);
  const [semesterId, setSemesterId] = useState(null);
  const [classId, setClassId] = useState(null);

  const [yearName, setYearName] = useState('');
  const [semesterName, setSemesterName] = useState('');
  const [className, setClassName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');

  const loadYears = useCallback(async () => {
    setLoading(true);
    setError('');
    const res = await listAcademicYears();
    setLoading(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setYears(res.data);
    setYearId((prev) =>
      prev && res.data.some((y) => y.id === prev) ? prev : (res.data[0]?.id ?? null)
    );
  }, []);

  useEffect(() => {
    loadYears();
  }, [loadYears]);

  const loadSemesters = useCallback(async (activeYearId) => {
    if (!activeYearId) {
      setSemesters([]);
      setSemesterId(null);
      return;
    }
    const res = await listSemesters({ academicYearId: activeYearId });
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSemesters(res.data);
    setSemesterId((prev) =>
      prev && res.data.some((s) => s.id === prev) ? prev : (res.data[0]?.id ?? null)
    );
  }, []);

  useEffect(() => {
    loadSemesters(yearId);
  }, [yearId, loadSemesters]);

  const loadClasses = useCallback(async (activeSemId) => {
    if (!activeSemId) {
      setClasses([]);
      setClassId(null);
      return;
    }
    const res = await listClasses({ semesterId: activeSemId });
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setClasses(res.data);
    setClassId((prev) =>
      prev && res.data.some((c) => c.id === prev) ? prev : (res.data[0]?.id ?? null)
    );
  }, []);

  useEffect(() => {
    loadClasses(semesterId);
  }, [semesterId, loadClasses]);

  const loadSubjects = useCallback(async (activeClassId) => {
    if (!activeClassId) {
      setSubjects([]);
      return;
    }
    const res = await listSubjects({ classId: activeClassId });
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSubjects(res.data);
  }, []);

  useEffect(() => {
    loadSubjects(classId);
  }, [classId, loadSubjects]);

  // Shared helper to avoid repeating saving/error/notice state logic on all 4 forms.
  const runAction = async (fn, onSuccess) => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fn();
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      await onSuccess(res.data);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading setup data..." />;
  }

  return (
    <ScreenContainer>
      <Text style={styles.subtitle}>
        Follow steps 1 to 4 in order: Academic Year, Semester, Class, then Subjects.
      </Text>

      <ErrorBanner message={error} onDismiss={() => setError('')} />
      {notice ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.heading}>1. Academic Year</Text>
        <ChipSelector
          options={years.map((y) => ({ value: y.id, label: y.name }))}
          selectedValue={yearId}
          onSelect={setYearId}
          emptyText="No academic years yet."
        />
        <TextInput
          style={styles.input}
          placeholder="e.g. 2026-27"
          placeholderTextColor={COLORS.textSecondary}
          value={yearName}
          onChangeText={setYearName}
          accessibilityLabel="Academic year name"
        />
        <PrimaryButton
          title="Add Academic Year"
          disabled={saving || !yearName.trim()}
          onPress={() =>
            runAction(
              () => createAcademicYear({ name: yearName }),
              async (created) => {
                setYearName('');
                setNotice(`Added year "${created.name}".`);
                await loadYears();
                setYearId(created.id);
              }
            )
          }
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>2. Semester</Text>
        <ChipSelector
          options={semesters.map((s) => ({ value: s.id, label: s.name }))}
          selectedValue={semesterId}
          onSelect={setSemesterId}
          emptyText={yearId ? 'No semesters in this year.' : 'Create an academic year first.'}
        />
        <TextInput
          style={styles.input}
          placeholder="e.g. Sem 3"
          placeholderTextColor={COLORS.textSecondary}
          value={semesterName}
          onChangeText={setSemesterName}
          accessibilityLabel="Semester name"
        />
        <PrimaryButton
          title="Add Semester"
          disabled={saving || !yearId || !semesterName.trim()}
          onPress={() =>
            runAction(
              () => createSemester({ academicYearId: yearId, name: semesterName }),
              async (created) => {
                setSemesterName('');
                setNotice(`Added semester "${created.name}".`);
                await loadSemesters(yearId);
                setSemesterId(created.id);
              }
            )
          }
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>3. Class / Section</Text>
        <ChipSelector
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
          selectedValue={classId}
          onSelect={setClassId}
          emptyText={semesterId ? 'No classes in this semester.' : 'Select a semester first.'}
        />
        <TextInput
          style={styles.input}
          placeholder="e.g. CSE-3A"
          placeholderTextColor={COLORS.textSecondary}
          value={className}
          onChangeText={setClassName}
          accessibilityLabel="Class name"
        />
        <PrimaryButton
          title="Add Class"
          disabled={saving || !semesterId || !className.trim()}
          onPress={() =>
            runAction(
              () => createClass({ semesterId, name: className }),
              async (created) => {
                setClassName('');
                setNotice(`Added class "${created.name}".`);
                await loadClasses(semesterId);
                setClassId(created.id);
              }
            )
          }
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>4. Subjects</Text>
        {subjects.length === 0 ? (
          <EmptyState
            title="No subjects yet"
            message={classId ? 'Add subjects for this class below.' : 'Select a class first.'}
          />
        ) : (
          <View style={styles.subjectList}>
            {subjects.map((subj) => (
              <View key={subj.id} style={styles.subjectRow}>
                <Text style={styles.subjectName}>{subj.name}</Text>
                {subj.code ? <Text style={styles.subjectCode}>{subj.code}</Text> : null}
              </View>
            ))}
          </View>
        )}
        <TextInput
          style={styles.input}
          placeholder="Subject name (e.g. Data Structures)"
          placeholderTextColor={COLORS.textSecondary}
          value={subjectName}
          onChangeText={setSubjectName}
          accessibilityLabel="Subject name"
        />
        <TextInput
          style={styles.input}
          placeholder="Optional code (e.g. CS301)"
          placeholderTextColor={COLORS.textSecondary}
          value={subjectCode}
          onChangeText={setSubjectCode}
          accessibilityLabel="Subject code"
        />
        <PrimaryButton
          title="Add Subject"
          disabled={saving || !classId || !subjectName.trim()}
          onPress={() =>
            runAction(
              () => createSubject({ classId, name: subjectName, code: subjectCode || null }),
              async (created) => {
                setSubjectName('');
                setSubjectCode('');
                setNotice(`Added subject "${created.name}".`);
                await loadSubjects(classId);
              }
            )
          }
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  subtitle: {
    fontSize: 15,
    color: COLORS.textSecondary,
    lineHeight: 21,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 16,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surface,
  },
  notice: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  noticeText: {
    color: COLORS.successText,
    fontSize: 15,
    fontWeight: '600',
  },
  subjectList: {
    gap: SPACING.xs,
  },
  subjectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
  },
  subjectName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  subjectCode: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
});
