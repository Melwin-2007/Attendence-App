import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import ConfirmModal from '../components/ConfirmModal';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import {
  cancelSession,
  findUnfinishedSessions,
  listClasses,
  listSubjects,
  resumeSession,
  startSession,
} from '../services';

/**
 * Turns internal session status codes into clear teacher-friendly text labels.
 */
function formatSessionStatus(status) {
  switch (status) {
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'PAUSED':
      return 'Paused';
    case 'REVIEW':
      return 'Ready for Review';
    default:
      return status;
  }
}

/**
 * Home dashboard screen.
 * 1. Checks for any unfinished session so the teacher can resume after a crash/restart.
 * 2. Lets the teacher pick a class and subject and start roll call in one tap.
 * 3. Links to Setup, Student Import, History, and Export/Backup.
 */
export default function HomeScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 640;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unfinished, setUnfinished] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [discardTarget, setDiscardTarget] = useState(null);

  // Loads unfinished sessions and classes together when Home opens or regains focus.
  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [unfinishedRes, classesRes] = await Promise.all([
        findUnfinishedSessions(),
        listClasses(),
      ]);
      if (!unfinishedRes.ok) {
        setError(unfinishedRes.error.message);
      } else {
        setUnfinished(unfinishedRes.data);
      }
      if (!classesRes.ok) {
        setError(classesRes.error.message);
      } else {
        setClasses(classesRes.data);
        setSelectedClassId((prev) =>
          prev && classesRes.data.some((c) => c.id === prev)
            ? prev
            : (classesRes.data[0]?.id ?? null)
        );
      }
    } catch (err) {
      setError(err.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const unsub = navigation?.addListener?.('focus', loadDashboard);
    return unsub;
  }, [navigation, loadDashboard]);

  // Whenever the selected class changes, fetch that class's subjects.
  useEffect(() => {
    let active = true;
    async function loadSubjects() {
      if (!selectedClassId) {
        setSubjects([]);
        setSelectedSubjectId(null);
        return;
      }
      const res = await listSubjects({ classId: selectedClassId });
      if (!active) return;
      if (res.ok) {
        setSubjects(res.data);
        setSelectedSubjectId((prev) =>
          prev && res.data.some((s) => s.id === prev) ? prev : (res.data[0]?.id ?? null)
        );
      } else {
        setError(res.error.message);
      }
    }
    loadSubjects();
    return () => {
      active = false;
    };
  }, [selectedClassId]);

  const handleResume = async (entry) => {
    setBusy(true);
    setError('');
    const res = await resumeSession({ sessionId: entry.session.id });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    if (res.data.session.status === 'REVIEW') {
      navigation.navigate('Review', { sessionId: entry.session.id });
    } else {
      navigation.navigate('RollCall', { sessionId: entry.session.id });
    }
  };

  const handleDiscardConfirm = async () => {
    if (!discardTarget) return;
    setBusy(true);
    const res = await cancelSession({
      sessionId: discardTarget.session.id,
      reason: 'Discarded from home recovery banner',
    });
    setBusy(false);
    setDiscardTarget(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    await loadDashboard();
  };

  const handleStartSession = async () => {
    if (!selectedClassId || !selectedSubjectId) {
      setError('Select a class and subject first (or create them in Setup).');
      return;
    }
    setBusy(true);
    setError('');
    const res = await startSession({
      classId: selectedClassId,
      subjectId: selectedSubjectId,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    navigation.navigate('RollCall', { sessionId: res.data.session.id });
  };

  return (
    <ScreenContainer>
      <View style={styles.headerBlock}>
        <Text style={styles.title}>Offline Attendance</Text>
        <Text style={styles.subtitle}>
          All records are saved locally on this device. No internet or login required.
        </Text>
      </View>

      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {loading ? <LoadingState message="Checking saved sessions..." /> : null}

      {/* Recovery banner appears only when an unfinished session exists */}
      {!loading && unfinished.length > 0 ? (
        <View style={styles.recoverySection} testID="recovery-banner">
          <Text style={styles.recoveryHeading}>Unfinished Session Found</Text>
          {unfinished.map((item) => (
            <View key={item.session.id} style={styles.recoveryCard}>
              <View style={styles.recoveryTitleRow}>
                <Text style={styles.recoveryTitle}>
                  {item.className} — {item.subjectName}
                </Text>
                <Text style={styles.statusPill}>{formatSessionStatus(item.session.status)}</Text>
              </View>
              <Text style={styles.recoveryMeta}>
                Progress: {item.counts.present + item.counts.absent} of {item.counts.total} marked
              </Text>
              <View style={styles.rowActions}>
                <PrimaryButton
                  testID={`resume-session-${item.session.id}`}
                  title="Resume"
                  onPress={() => handleResume(item)}
                  disabled={busy}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Cancel Session"
                  variant="secondary"
                  onPress={() => setDiscardTarget(item)}
                  disabled={busy}
                  style={styles.flexBtn}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {/* Quick Start card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Start Roll Call</Text>
        <ChipSelector
          label="Class"
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
          selectedValue={selectedClassId}
          onSelect={setSelectedClassId}
          emptyText="No classes yet. Open Setup to add one."
        />
        <ChipSelector
          label="Subject"
          options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          selectedValue={selectedSubjectId}
          onSelect={setSelectedSubjectId}
          emptyText="No subjects for this class yet."
        />
        <PrimaryButton
          title="Start Attendance"
          variant="present"
          onPress={handleStartSession}
          loading={busy}
          disabled={!selectedClassId || !selectedSubjectId}
        />
      </View>

      {/* Main navigation buttons: 2 columns on wide screens, stacked on phones */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Manage & Reports</Text>
        <View style={[styles.navGrid, isWide && styles.navGridWide]}>
          <PrimaryButton
            title="Setup (Year / Sem / Class / Subject)"
            variant="secondary"
            onPress={() => navigation.navigate('Setup')}
            style={isWide ? styles.navBtnWide : null}
          />
          <PrimaryButton
            title="Import Students (.xlsx)"
            variant="secondary"
            onPress={() => navigation.navigate('Import')}
            style={isWide ? styles.navBtnWide : null}
          />
          <PrimaryButton
            title="History & Percentages"
            variant="secondary"
            onPress={() => navigation.navigate('History')}
            style={isWide ? styles.navBtnWide : null}
          />
          <PrimaryButton
            title="Export & Backup"
            variant="secondary"
            onPress={() => navigation.navigate('Export')}
            style={isWide ? styles.navBtnWide : null}
          />
        </View>
      </View>

      <ConfirmModal
        visible={Boolean(discardTarget)}
        title="Cancel unfinished session?"
        message={
          discardTarget
            ? `Cancel ${discardTarget.className} — ${discardTarget.subjectName}? Its records will be kept for audit and excluded from percentages.`
            : ''
        }
        confirmLabel="Yes, Cancel Session"
        confirmVariant="danger"
        onConfirm={handleDiscardConfirm}
        onCancel={() => setDiscardTarget(null)}
        loading={busy}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerBlock: {
    gap: SPACING.xs,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textSecondary,
    lineHeight: 21,
  },
  recoverySection: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  recoveryHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  recoveryCard: {
    gap: SPACING.sm,
  },
  recoveryTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  recoveryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusPill: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.warningText,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  recoveryMeta: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  rowActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  flexBtn: {
    flex: 1,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  navGrid: {
    gap: SPACING.sm,
  },
  navGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  navBtnWide: {
    flexBasis: '48%',
    flexGrow: 1,
  },
});
