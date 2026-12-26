import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import { ATTENDANCE_STATUS, EVENT_SOURCE, SESSION_STATUS } from '../contracts';
import {
  correctRecord,
  getChangeLog,
  getSessionState,
  getStudentPercentages,
  listClasses,
  listSessionHistory,
  listSubjects,
} from '../services';

/**
 * Friendly text label for attendance record statuses.
 * Keeps text labels visible so users never rely on color alone.
 */
function formatRecordStatus(status) {
  if (status === ATTENDANCE_STATUS.PRESENT) return 'PRESENT';
  if (status === ATTENDANCE_STATUS.ABSENT) return 'ABSENT';
  return 'UNMARKED';
}

/**
 * Friendly text label for session lifecycle statuses.
 */
function formatSessionStatus(status) {
  switch (status) {
    case SESSION_STATUS.COMPLETED:
      return 'COMPLETED';
    case SESSION_STATUS.CANCELLED:
      return 'CANCELLED';
    case SESSION_STATUS.IN_PROGRESS:
      return 'IN PROGRESS';
    case SESSION_STATUS.PAUSED:
      return 'PAUSED';
    case SESSION_STATUS.REVIEW:
      return 'REVIEW';
    default:
      return status;
  }
}

/**
 * History, Attendance Percentages, and Audit Change Log screen.
 * - Percentages use COMPLETED sessions only: P / (P + A) * 100.
 * - Shows "—" when P + A === 0 (never NaN or 0%).
 * - Editing a COMPLETED session requires a reason and appends to the Change Log.
 */
export default function HistoryScreen() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [classId, setClassId] = useState(null);
  const [subjectId, setSubjectId] = useState(null);
  const [tab, setTab] = useState('percentages');

  const [percentages, setPercentages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [changeLog, setChangeLog] = useState([]);

  const [activeSessionDetail, setActiveSessionDetail] = useState(null);
  const [editRecord, setEditRecord] = useState(null);
  const [editStatus, setEditStatus] = useState(ATTENDANCE_STATUS.PRESENT);
  const [editReason, setEditReason] = useState('');

  useEffect(() => {
    let active = true;
    async function loadClasses() {
      const res = await listClasses();
      if (!active) return;
      if (!res.ok) {
        setError(res.error.message);
        setLoading(false);
        return;
      }
      setClasses(res.data);
      const firstId = res.data[0]?.id ?? null;
      setClassId(firstId);
      if (!firstId) {
        setLoading(false);
      }
    }
    loadClasses();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadSubjects() {
      if (!classId) {
        setSubjects([]);
        setSubjectId(null);
        return;
      }
      const res = await listSubjects({ classId });
      if (!active) return;
      if (res.ok) {
        setSubjects(res.data);
        setSubjectId(null);
      }
    }
    loadSubjects();
    return () => {
      active = false;
    };
  }, [classId]);

  const loadData = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    setError('');
    const [pctRes, sessRes, logRes] = await Promise.all([
      getStudentPercentages({ classId, subjectId }),
      listSessionHistory({ classId, subjectId, includeCancelled: true }),
      getChangeLog({ classId, subjectId }),
    ]);
    setLoading(false);
    if (!pctRes.ok) setError(pctRes.error.message);
    else setPercentages(pctRes.data);
    if (!sessRes.ok) setError(sessRes.error.message);
    else setSessions(sessRes.data);
    if (!logRes.ok) setError(logRes.error.message);
    else setChangeLog(logRes.data);
  }, [classId, subjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openSessionDetail = async (session) => {
    setBusy(true);
    setError('');
    const res = await getSessionState({ sessionId: session.id });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setActiveSessionDetail(res.data);
  };

  // Correcting submitted attendance requires a non-empty written reason.
  const handleSaveCorrection = async () => {
    if (!editRecord || !activeSessionDetail) return;
    if (!editReason.trim()) {
      setError('A reason is required to change submitted attendance.');
      return;
    }
    setBusy(true);
    setError('');
    const res = await correctRecord({
      sessionId: activeSessionDetail.session.id,
      recordId: editRecord.id,
      newStatus: editStatus,
      reason: editReason.trim(),
      source: EVENT_SOURCE.HISTORY_CORRECT,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setEditRecord(null);
    setEditReason('');
    await openSessionDetail(activeSessionDetail.session);
    await loadData();
  };

  return (
    <ScreenContainer>
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <View style={styles.card}>
        <ChipSelector
          label="Class"
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
          selectedValue={classId}
          onSelect={(id) => {
            setClassId(id);
            setActiveSessionDetail(null);
          }}
          emptyText="No classes yet."
        />
        <ChipSelector
          label="Subject"
          options={[
            { value: null, label: 'All Subjects' },
            ...subjects.map((s) => ({ value: s.id, label: s.name })),
          ]}
          selectedValue={subjectId}
          onSelect={(id) => {
            setSubjectId(id);
            setActiveSessionDetail(null);
          }}
        />
        <ChipSelector
          label="View"
          options={[
            { value: 'percentages', label: 'Percentages' },
            { value: 'sessions', label: 'Sessions' },
            { value: 'changelog', label: 'Change Log' },
          ]}
          selectedValue={tab}
          onSelect={(next) => {
            setTab(next);
            setActiveSessionDetail(null);
          }}
        />
      </View>

      {loading ? <LoadingState message="Loading history..." /> : null}

      {!loading && classes.length === 0 ? (
        <EmptyState
          title="No classes yet"
          message="Open Setup to create a class, import students, and take attendance."
        />
      ) : null}

      {!loading && classes.length > 0 && tab === 'percentages' ? (
        <View style={styles.card} testID="percentages-list">
          <Text style={styles.heading}>Attendance Percentages (Completed only)</Text>
          {percentages.length === 0 ? (
            <EmptyState title="No students yet" message="Import students to view percentages." />
          ) : (
            percentages.map((st) => {
              const isLow = st.percentage !== null && st.percentage < 75;
              const isGood = st.percentage !== null && st.percentage >= 75;
              return (
                <View key={st.studentId} style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>
                      {st.rollNo} — {st.name}
                      {st.isActive === 0 ? ' (Inactive)' : ''}
                    </Text>
                    <Text style={styles.rowSub}>
                      Present: {st.present} · Absent: {st.absent}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.pctText,
                      isGood && styles.pctGood,
                      isLow && styles.pctLow,
                    ]}
                  >
                    {st.percentage === null ? '—' : `${st.percentage.toFixed(1)}%`}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      ) : null}

      {!loading && classes.length > 0 && tab === 'sessions' && !activeSessionDetail ? (
        <View style={styles.card}>
          <Text style={styles.heading}>Sessions</Text>
          {sessions.length === 0 ? (
            <EmptyState title="No sessions yet" message="Start roll call from Home." />
          ) : (
            sessions.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                onPress={() => openSessionDetail(s)}
                style={styles.row}
              >
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>
                    {s.subjectName} · {s.sessionDate} (S{s.slotNumber})
                  </Text>
                  <Text style={styles.rowSub}>
                    Present: {s.counts.present} · Absent: {s.counts.absent} · Unmarked:{' '}
                    {s.counts.unmarked}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.statusChip,
                    s.status === SESSION_STATUS.COMPLETED && styles.chipCompleted,
                    s.status === SESSION_STATUS.CANCELLED && styles.chipCancelled,
                  ]}
                >
                  {formatSessionStatus(s.status)}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      {!loading && classes.length > 0 && tab === 'sessions' && activeSessionDetail ? (
        <View style={styles.card}>
          <PrimaryButton
            title="← Back to Session List"
            variant="secondary"
            onPress={() => setActiveSessionDetail(null)}
          />
          <Text style={styles.heading}>
            {activeSessionDetail.session.sessionDate} ·{' '}
            {formatSessionStatus(activeSessionDetail.session.status)}
          </Text>
          {activeSessionDetail.session.status === SESSION_STATUS.COMPLETED ? (
            <Text style={styles.helper}>Tap any student row to make a logged correction.</Text>
          ) : null}
          {activeSessionDetail.records.map((rec) => (
            <Pressable
              key={rec.id}
              accessibilityRole="button"
              disabled={activeSessionDetail.session.status !== SESSION_STATUS.COMPLETED}
              onPress={() => {
                setEditRecord(rec);
                setEditStatus(
                  rec.status === ATTENDANCE_STATUS.PRESENT
                    ? ATTENDANCE_STATUS.ABSENT
                    : ATTENDANCE_STATUS.PRESENT
                );
                setEditReason('');
              }}
              style={styles.row}
            >
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle}>
                  {rec.rollNoSnapshot} — {rec.nameSnapshot}
                </Text>
                <Text style={styles.rowSub}>{rec.usnSnapshot}</Text>
              </View>
              <Text
                style={[
                  styles.statusChip,
                  rec.status === ATTENDANCE_STATUS.PRESENT && styles.chipCompleted,
                  rec.status === ATTENDANCE_STATUS.ABSENT && styles.chipCancelled,
                  rec.status === null && styles.chipUnmarked,
                ]}
              >
                {formatRecordStatus(rec.status)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {!loading && classes.length > 0 && tab === 'changelog' ? (
        <View style={styles.card}>
          <Text style={styles.heading}>Change Log (Audit Trail)</Text>
          {changeLog.length === 0 ? (
            <EmptyState
              title="No changes logged"
              message="Only edits to already-marked attendance appear here."
            />
          ) : (
            changeLog.map((ev) => (
              <View key={ev.id} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>
                    {ev.rollNo} — {ev.studentName} ({ev.previousStatus} → {ev.newStatus ?? 'BLANK'})
                  </Text>
                  <Text style={styles.rowSub}>
                    {ev.subjectName} · {ev.sessionDate} · {ev.source}
                  </Text>
                  {ev.reason ? <Text style={styles.reasonText}>Reason: {ev.reason}</Text> : null}
                </View>
              </View>
            ))
          )}
        </View>
      ) : null}

      <ConfirmModal
        visible={Boolean(editRecord)}
        title={
          editRecord
            ? `Correct ${editRecord.rollNoSnapshot} — ${editRecord.nameSnapshot}`
            : ''
        }
        message="Changing submitted attendance requires a reason and is permanently recorded."
        confirmLabel="Save Correction"
        onConfirm={handleSaveCorrection}
        onCancel={() => {
          setEditRecord(null);
          setEditReason('');
        }}
        confirmTestID="save-correction-button"
        loading={busy}
      >
        <ChipSelector
          label="New Status"
          options={[
            { value: ATTENDANCE_STATUS.PRESENT, label: 'Present (P)' },
            { value: ATTENDANCE_STATUS.ABSENT, label: 'Absent (A)' },
          ]}
          selectedValue={editStatus}
          onSelect={setEditStatus}
        />
        <TextInput
          testID="correction-reason-input"
          style={styles.input}
          placeholder="Required reason (e.g. verified roll sheet)"
          placeholderTextColor={COLORS.textSecondary}
          value={editReason}
          onChangeText={setEditReason}
          accessibilityLabel="Correction reason"
        />
      </ConfirmModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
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
  helper: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
    gap: SPACING.sm,
  },
  rowMain: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  rowSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  reasonText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  pctText: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textPrimary,
    minWidth: 60,
    textAlign: 'right',
  },
  pctGood: {
    color: COLORS.presentText,
  },
  pctLow: {
    color: COLORS.warningText,
  },
  statusChip: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surfaceAlt,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: RADII.sm,
    overflow: 'hidden',
  },
  chipCompleted: {
    color: COLORS.presentText,
    backgroundColor: COLORS.presentSoft,
  },
  chipCancelled: {
    color: COLORS.absentText,
    backgroundColor: COLORS.absentSoft,
  },
  chipUnmarked: {
    color: COLORS.warningText,
    backgroundColor: COLORS.warningBg,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surface,
  },
});
