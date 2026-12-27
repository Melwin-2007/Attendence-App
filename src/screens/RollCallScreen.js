import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import { ATTENDANCE_STATUS, SESSION_STATUS } from '../contracts';
import {
  cancelSession,
  getSessionState,
  goToReview,
  markStudent,
  pauseSession,
  undoLastAction,
} from '../services';

/**
 * Generates a unique ID for each button tap so the database can ignore duplicate requests.
 */
function makeRequestId(sessionId, position) {
  return `s${sessionId}-p${position}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Fast Roll Call screen.
 * Shows one student at a time with large, well-separated Present and Absent buttons.
 *
 * Important safety rules (from AGENTS.md):
 * - Every student starts unmarked (NULL). NULL is never treated as Absent.
 * - `isSavingRef` prevents two fast taps within the same frame from marking twice.
 * - Android hardware Back button asks before leaving so progress is never lost.
 * - Undo persists in the database, so it works even after closing the app.
 */
export default function RollCallScreen({ navigation, route }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 640;

  const sessionId = route?.params?.sessionId ?? null;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [currentRecord, setCurrentRecord] = useState(null);
  const [counts, setCounts] = useState({ present: 0, absent: 0, unmarked: 0, total: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);

  // Synchronous ref lock guarantees two rapid taps within the same frame call markStudent ONCE.
  const isSavingRef = useRef(false);
  const allowLeaveRef = useRef(false);

  const loadState = useCallback(async () => {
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
    setCurrentRecord(res.data.currentRecord);
    setCounts(res.data.counts);
    setCanUndo(Boolean(res.data.canUndo));
    if (res.data.session.status === SESSION_STATUS.REVIEW) {
      allowLeaveRef.current = true;
      navigation.replace('Review', { sessionId });
    }
  }, [sessionId, navigation]);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Safe Android hardware back button & navigation back guard during active roll call.
  useEffect(() => {
    if (!session || session.status !== SESSION_STATUS.IN_PROGRESS) {
      return undefined;
    }

    const backSub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (allowLeaveRef.current) return false;
      setShowExitModal(true);
      return true;
    });

    const navSub = navigation?.addListener?.('beforeRemove', (event) => {
      if (allowLeaveRef.current) return;
      event.preventDefault();
      setShowExitModal(true);
    });

    return () => {
      backSub?.remove?.();
      if (typeof navSub === 'function') navSub();
    };
  }, [navigation, session]);

  const handleMark = async (status) => {
    if (isSavingRef.current || !session || !currentRecord) {
      return;
    }
    isSavingRef.current = true;
    setSaving(true);
    setError('');

    try {
      const res = await markStudent({
        sessionId: session.id,
        recordId: currentRecord.id,
        status,
        expectedPosition: session.currentPosition,
        requestId: makeRequestId(session.id, session.currentPosition),
      });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setSession(res.data.session);
      setCurrentRecord(res.data.currentRecord);
      setCounts(res.data.counts);
      setCanUndo(Boolean(res.data.canUndo));

      if (res.data.session.status === SESSION_STATUS.REVIEW) {
        allowLeaveRef.current = true;
        navigation.replace('Review', { sessionId: session.id });
      }
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  };

  const handleUndo = async () => {
    if (isSavingRef.current || !session) return;
    isSavingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const res = await undoLastAction({ sessionId: session.id });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      setSession(res.data.session);
      setCurrentRecord(res.data.currentRecord);
      setCounts(res.data.counts);
      setCanUndo(Boolean(res.data.canUndo));
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  };

  const handlePauseAndLeave = async () => {
    if (!session) return;
    setSaving(true);
    const res = await pauseSession({ sessionId: session.id });
    setSaving(false);
    setShowExitModal(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    allowLeaveRef.current = true;
    navigation.navigate('Home');
  };

  const handleCancelAndLeave = async () => {
    if (!session) return;
    setSaving(true);
    const res = await cancelSession({
      sessionId: session.id,
      reason: 'Cancelled from Roll Call back button',
    });
    setSaving(false);
    setShowExitModal(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    allowLeaveRef.current = true;
    navigation.navigate('Home');
  };

  const handleGoToReview = async () => {
    if (isSavingRef.current || !session) return;
    isSavingRef.current = true;
    setSaving(true);
    try {
      const res = await goToReview({ sessionId: session.id });
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      allowLeaveRef.current = true;
      navigation.replace('Review', { sessionId: session.id });
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading roll call..." />;
  }

  if (!sessionId || !session) {
    return (
      <View style={styles.emptyWrap}>
        <EmptyState
          title="No active roll call"
          message="Start or resume a session from the Home screen."
          actionTitle="Go Home"
          onAction={() => navigation.navigate('Home')}
        />
      </View>
    );
  }

  const displayIndex = Math.min(session.currentPosition + 1, session.totalStudents);
  const progressPct =
    session.totalStudents > 0
      ? Math.round((session.currentPosition / session.totalStudents) * 100)
      : 0;

  return (
    <ScreenContainer compact>
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressText} testID="rollcall-progress">
            {displayIndex} of {session.totalStudents}
          </Text>
          <Text style={styles.countsText}>
            Present: {counts.present} · Absent: {counts.absent} · Left: {counts.unmarked}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      </View>

      {currentRecord ? (
        <View style={styles.studentCard} testID="current-student-card">
          <Text style={styles.rollLabel}>Roll Number</Text>
          <Text
            style={styles.rollNo}
            testID="current-roll-no"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {currentRecord.rollNoSnapshot}
          </Text>
          <Text style={styles.studentName} testID="current-student-name">
            {currentRecord.nameSnapshot}
          </Text>
          <Text style={styles.usn}>{currentRecord.usnSnapshot}</Text>
        </View>
      ) : null}

      {/* On wide screens buttons sit side-by-side; on phones they stack vertically */}
      <View style={[styles.markSection, isWide && styles.markSectionWide]}>
        <PrimaryButton
          testID="mark-present-button"
          title="PRESENT"
          variant="present"
          disabled={saving || !currentRecord}
          onPress={() => handleMark(ATTENDANCE_STATUS.PRESENT)}
          style={[styles.bigButton, isWide && styles.bigButtonWide]}
          textStyle={styles.bigButtonText}
        />
        <PrimaryButton
          testID="mark-absent-button"
          title="ABSENT"
          variant="absent"
          disabled={saving || !currentRecord}
          onPress={() => handleMark(ATTENDANCE_STATUS.ABSENT)}
          style={[styles.bigButton, isWide && styles.bigButtonWide]}
          textStyle={styles.bigButtonText}
        />
      </View>

      <View style={styles.secondaryRow}>
        <PrimaryButton
          testID="undo-button"
          title="Undo"
          variant="secondary"
          disabled={saving || !canUndo}
          onPress={handleUndo}
          style={styles.secondaryBtn}
          textStyle={styles.secondaryBtnText}
        />
        <PrimaryButton
          testID="pause-button"
          title="Pause"
          variant="secondary"
          disabled={saving}
          onPress={handlePauseAndLeave}
          style={styles.secondaryBtn}
          textStyle={styles.secondaryBtnText}
        />
        <PrimaryButton
          testID="review-button"
          title="Review"
          variant="secondary"
          disabled={saving}
          onPress={handleGoToReview}
          style={styles.secondaryBtn}
          textStyle={styles.secondaryBtnText}
        />
      </View>

      <ConfirmModal
        visible={showExitModal}
        title="Leave roll call?"
        message="Your progress is saved. Choose whether to stay, pause safely, or cancel this session."
        confirmLabel="Pause & Leave"
        cancelLabel="Stay"
        onConfirm={handlePauseAndLeave}
        onCancel={() => setShowExitModal(false)}
        loading={saving}
      >
        <PrimaryButton
          title="Cancel Session"
          variant="danger"
          disabled={saving}
          onPress={handleCancelAndLeave}
        />
      </ConfirmModal>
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
  progressSection: {
    gap: 6,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  progressText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  countsText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  progressTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
  },
  studentCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rollLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  rollNo: {
    fontSize: 44,
    lineHeight: 48,
    fontWeight: '800',
    color: COLORS.primary,
  },
  studentName: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  usn: {
    fontSize: 15,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  markSection: {
    gap: SPACING.md,
  },
  markSectionWide: {
    flexDirection: 'row',
  },
  bigButton: {
    minHeight: 84,
    borderRadius: RADII.lg,
    paddingVertical: SPACING.md,
  },
  bigButtonWide: {
    flex: 1,
    minHeight: 112,
  },
  bigButtonText: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 1,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  secondaryBtn: {
    flex: 1,
    paddingHorizontal: SPACING.sm,
  },
  secondaryBtnText: {
    fontSize: 15,
  },
});
