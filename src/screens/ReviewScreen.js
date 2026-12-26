import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import { ATTENDANCE_STATUS, EVENT_SOURCE } from '../contracts';
import {
  cancelSession,
  correctRecord,
  getSessionState,
  submitSession,
  undoLastAction,
} from '../services';

/**
 * Converts a stored attendance code into a readable text label.
 * NULL is always shown as UNMARKED — never as Absent.
 */
function formatAttendanceLabel(status) {
  if (status === ATTENDANCE_STATUS.PRESENT) return 'PRESENT';
  if (status === ATTENDANCE_STATUS.ABSENT) return 'ABSENT';
  return 'UNMARKED';
}

/**
 * Review & Submit screen shown after roll call (or when tapping Review early).
 * Lets the teacher filter students, fix mistakes, and confirm before finalizing.
 */
export default function ReviewScreen({ navigation, route }) {
  const sessionId = route?.params?.sessionId ?? null;
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [records, setRecords] = useState([]);
  const [counts, setCounts] = useState({ present: 0, absent: 0, unmarked: 0, total: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [filter, setFilter] = useState('unmarked');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showUnmarkedConfirm, setShowUnmarkedConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const loadReview = useCallback(async () => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const res = await getSessionState({ sessionId });
    setLoading(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSession(res.data.session);
    setRecords(res.data.records);
    setCounts(res.data.counts);
    setCanUndo(Boolean(res.data.canUndo));
    if (res.data.counts.unmarked === 0) {
      setFilter('absent');
    }
  }, [sessionId]);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  // Saves a pre-submission fix and refreshes the counts from the database.
  const handleCorrect = async (newStatus) => {
    if (!selectedRecord || !session) return;
    setBusy(true);
    setError('');
    const res = await correctRecord({
      sessionId: session.id,
      recordId: selectedRecord.id,
      newStatus,
      reason: 'Review adjustment',
      source: EVENT_SOURCE.REVIEW_CORRECT,
    });
    setBusy(false);
    setSelectedRecord(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    await loadReview();
  };

  const handleUndoLast = async () => {
    if (!session) return;
    setBusy(true);
    setError('');
    const res = await undoLastAction({ sessionId: session.id });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    navigation.replace('RollCall', { sessionId: session.id });
  };

  const doSubmit = async (allowUnmarked) => {
    if (!session) return;
    setShowUnmarkedConfirm(false);
    setBusy(true);
    setError('');
    const res = await submitSession({ sessionId: session.id, allowUnmarked });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setSession(res.data.session);
    setCounts(res.data.counts);
    setSubmitted(true);
  };

  // Unmarked students always require explicit teacher confirmation before submitting.
  const handleSubmitPress = () => {
    if (counts.unmarked > 0) {
      setShowUnmarkedConfirm(true);
    } else {
      doSubmit(false);
    }
  };

  const handleCancelSession = async () => {
    if (!session) return;
    setShowCancelConfirm(false);
    setBusy(true);
    const res = await cancelSession({
      sessionId: session.id,
      reason: 'Cancelled from Review screen',
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    navigation.navigate('Home');
  };

  if (loading) {
    return <LoadingState message="Loading review summary..." />;
  }

  if (!sessionId || !session) {
    return (
      <View style={styles.emptyWrap}>
        <EmptyState
          title="No session to review"
          message="Complete a roll call from Home to review attendance."
          actionTitle="Go Home"
          onAction={() => navigation.navigate('Home')}
        />
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={styles.emptyWrap}>
        <View style={styles.successCard} testID="review-submitted">
          <Text style={styles.successTitle}>Attendance Submitted</Text>
          <Text style={styles.successBody}>
            Present: {counts.present} · Absent: {counts.absent} · Unmarked (blank):{' '}
            {counts.unmarked}
          </Text>
          <PrimaryButton title="Back to Home" onPress={() => navigation.navigate('Home')} />
          <PrimaryButton
            title="Open History"
            variant="secondary"
            onPress={() => navigation.navigate('History')}
          />
        </View>
      </View>
    );
  }

  const filteredRecords = records.filter((rec) => {
    if (filter === 'unmarked') return rec.status === null;
    if (filter === 'absent') return rec.status === ATTENDANCE_STATUS.ABSENT;
    return true;
  });

  return (
    <ScreenContainer>
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <View style={styles.countsGrid} testID="review-counts">
        <View style={[styles.countBox, { backgroundColor: COLORS.presentSoft }]}>
          <Text style={[styles.countNum, { color: COLORS.presentText }]}>{counts.present}</Text>
          <Text style={[styles.countLabel, { color: COLORS.presentText }]}>Present</Text>
        </View>
        <View style={[styles.countBox, { backgroundColor: COLORS.absentSoft }]}>
          <Text style={[styles.countNum, { color: COLORS.absentText }]}>{counts.absent}</Text>
          <Text style={[styles.countLabel, { color: COLORS.absentText }]}>Absent</Text>
        </View>
        <View style={[styles.countBox, { backgroundColor: COLORS.warningBg }]}>
          <Text style={[styles.countNum, { color: COLORS.warningText }]}>{counts.unmarked}</Text>
          <Text style={[styles.countLabel, { color: COLORS.warningText }]}>Unmarked</Text>
        </View>
        <View style={[styles.countBox, { backgroundColor: COLORS.surface }]}>
          <Text style={styles.countNum}>{counts.total}</Text>
          <Text style={styles.countLabel}>Total</Text>
        </View>
      </View>

      <ChipSelector
        label="Filter Students"
        options={[
          { value: 'unmarked', label: `Unmarked (${counts.unmarked})` },
          { value: 'absent', label: `Absent (${counts.absent})` },
          { value: 'all', label: `All (${counts.total})` },
        ]}
        selectedValue={filter}
        onSelect={setFilter}
      />

      <View style={styles.card}>
        <Text style={styles.helper}>Tap any student row below to change their status.</Text>
        {filteredRecords.length === 0 ? (
          <EmptyState title="No students in this filter" message="Try another filter tab above." />
        ) : (
          filteredRecords.map((rec) => (
            <Pressable
              key={rec.id}
              accessibilityRole="button"
              onPress={() => setSelectedRecord(rec)}
              style={styles.recordRow}
            >
              <View style={styles.recordInfo}>
                <Text style={styles.recordTitle}>
                  {rec.rollNoSnapshot} — {rec.nameSnapshot}
                </Text>
                <Text style={styles.recordSub}>{rec.usnSnapshot}</Text>
              </View>
              <Text
                style={[
                  styles.statusBadge,
                  rec.status === ATTENDANCE_STATUS.PRESENT && styles.badgeP,
                  rec.status === ATTENDANCE_STATUS.ABSENT && styles.badgeA,
                ]}
              >
                {formatAttendanceLabel(rec.status)}
              </Text>
            </Pressable>
          ))
        )}
      </View>

      <View style={styles.actions}>
        <PrimaryButton
          testID="submit-attendance-button"
          title="Submit Attendance"
          variant="present"
          onPress={handleSubmitPress}
          loading={busy}
        />
        {canUndo ? (
          <PrimaryButton
            title="Undo Last Mark"
            variant="secondary"
            disabled={busy}
            onPress={handleUndoLast}
          />
        ) : null}
        <PrimaryButton
          title="Cancel Session"
          variant="danger"
          disabled={busy}
          onPress={() => setShowCancelConfirm(true)}
        />
      </View>

      <ConfirmModal
        visible={Boolean(selectedRecord)}
        title={
          selectedRecord
            ? `Correct ${selectedRecord.rollNoSnapshot} — ${selectedRecord.nameSnapshot}`
            : ''
        }
        message="Choose the correct status:"
        confirmLabel="Mark Present"
        cancelLabel="Close"
        confirmVariant="present"
        onConfirm={() => handleCorrect(ATTENDANCE_STATUS.PRESENT)}
        onCancel={() => setSelectedRecord(null)}
        loading={busy}
      >
        <PrimaryButton
          title="Mark Absent"
          variant="absent"
          disabled={busy}
          onPress={() => handleCorrect(ATTENDANCE_STATUS.ABSENT)}
        />
      </ConfirmModal>

      <ConfirmModal
        visible={showUnmarkedConfirm}
        title="Submit with unmarked students?"
        message={`${counts.unmarked} student(s) are unmarked. They will stay BLANK (NOT Absent). Submit anyway?`}
        confirmLabel="Submit Anyway"
        confirmVariant="primary"
        onConfirm={() => doSubmit(true)}
        onCancel={() => setShowUnmarkedConfirm(false)}
        confirmTestID="confirm-unmarked-submit"
        loading={busy}
      />

      <ConfirmModal
        visible={showCancelConfirm}
        title="Cancel this session?"
        message="Cancelled sessions stay in the Session Log for audit and are excluded from percentages."
        confirmLabel="Yes, Cancel"
        confirmVariant="danger"
        onConfirm={handleCancelSession}
        onCancel={() => setShowCancelConfirm(false)}
        loading={busy}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    flex: 1,
    padding: SPACING.lg,
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  countsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  countBox: {
    flexGrow: 1,
    minWidth: 74,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    alignItems: 'center',
  },
  countNum: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  countLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  helper: {
    fontSize: 13,
    color: COLORS.textSecondary,
    paddingBottom: SPACING.xs,
  },
  recordRow: {
    minHeight: 56,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceAlt,
    gap: SPACING.sm,
  },
  recordInfo: {
    flex: 1,
  },
  recordTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  recordSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  statusBadge: {
    minWidth: 88,
    textAlign: 'center',
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.sm,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
    backgroundColor: COLORS.warningBg,
    overflow: 'hidden',
  },
  badgeP: {
    color: COLORS.presentText,
    backgroundColor: COLORS.presentSoft,
  },
  badgeA: {
    color: COLORS.absentText,
    backgroundColor: COLORS.absentSoft,
  },
  actions: {
    gap: SPACING.sm,
  },
  successCard: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.successText,
  },
  successBody: {
    fontSize: 16,
    color: COLORS.successText,
  },
});
