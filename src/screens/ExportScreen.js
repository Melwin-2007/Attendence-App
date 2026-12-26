import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import ConfirmModal from '../components/ConfirmModal';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import {
  createBackup,
  exportClassSemesterWorkbook,
  inspectBackupFile,
  listClasses,
  listSemesters,
  pickExcelFile,
  restoreBackup,
  shareFile,
} from '../services';

/**
 * Export & Backup screen.
 * 1. Exports a multi-sheet .xlsx workbook safely and lets the teacher share it.
 * 2. Creates a WAL-safe SQLite backup (.db) and reminds users to save it off-device.
 * 3. Validates any backup file and requires TWO confirmations before replacing data.
 */
export default function ExportScreen() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [semesters, setSemesters] = useState([]);
  const [classes, setClasses] = useState([]);
  const [semesterId, setSemesterId] = useState(null);
  const [classId, setClassId] = useState(null);

  const [exportResult, setExportResult] = useState(null);
  const [exportFailed, setExportFailed] = useState(false);

  const [backupResult, setBackupResult] = useState(null);
  const [restoreCandidate, setRestoreCandidate] = useState(null);
  // 0 = closed, 1 = first validation summary, 2 = final overwrite warning
  const [restoreStep, setRestoreStep] = useState(0);
  const [restoreSuccess, setRestoreSuccess] = useState(false);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    setError('');
    const semRes = await listSemesters();
    if (!semRes.ok) {
      setLoading(false);
      setError(semRes.error.message);
      return;
    }
    setSemesters(semRes.data);
    const nextSemId = semRes.data[0]?.id ?? null;
    setSemesterId((prev) =>
      prev && semRes.data.some((s) => s.id === prev) ? prev : nextSemId
    );
    // Preload classes for the initial semester before hiding the loading state
    // so the Export button does not briefly appear disabled or flash "No classes".
    if (nextSemId) {
      const clsRes = await listClasses({ semesterId: nextSemId });
      if (clsRes.ok) {
        setClasses(clsRes.data);
        setClassId((prev) =>
          prev && clsRes.data.some((c) => c.id === prev) ? prev : (clsRes.data[0]?.id ?? null)
        );
      } else {
        setError(clsRes.error.message);
      }
    } else {
      setClasses([]);
      setClassId(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    let active = true;
    async function loadClasses() {
      if (!semesterId) {
        setClasses([]);
        setClassId(null);
        return;
      }
      const res = await listClasses({ semesterId });
      if (!active) return;
      if (res.ok) {
        setClasses(res.data);
        setClassId((prev) =>
          prev && res.data.some((c) => c.id === prev) ? prev : (res.data[0]?.id ?? null)
        );
      } else {
        setError(res.error.message);
      }
    }
    loadClasses();
    return () => {
      active = false;
    };
  }, [semesterId]);

  const handleExport = async () => {
    if (!classId || !semesterId) return;
    setBusy(true);
    setError('');
    setExportFailed(false);
    setExportResult(null);
    const res = await exportClassSemesterWorkbook({ classId, semesterId });
    setBusy(false);
    if (!res.ok) {
      setExportFailed(true);
      setError(res.error.message);
      return;
    }
    setExportResult(res.data);
  };

  const handleShare = async (fileUri, mimeType, dialogTitle) => {
    setBusy(true);
    setError('');
    const res = await shareFile({ fileUri, mimeType, dialogTitle });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    setError('');
    setRestoreSuccess(false);
    const res = await createBackup();
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setBackupResult(res.data);
  };

  const handlePickBackupForRestore = async () => {
    setBusy(true);
    setError('');
    setRestoreSuccess(false);
    setRestoreCandidate(null);
    setRestoreStep(0);

    // Keep handlePickBackupForRestore safe when user cancels or picks an invalid file.
    const pickRes = await pickExcelFile();
    if (!pickRes.ok) {
      setBusy(false);
      setError(pickRes.error.message);
      return;
    }
    if (pickRes.data.cancelled) {
      setBusy(false);
      return;
    }

    const inspectRes = await inspectBackupFile({ fileUri: pickRes.data.uri });
    setBusy(false);
    if (!inspectRes.ok) {
      setError(inspectRes.error.message);
      return;
    }
    if (!inspectRes.data.valid) {
      setError(
        inspectRes.data.error?.message ||
          'This file is not a valid backup. Your data was NOT changed.'
      );
      return;
    }

    setRestoreCandidate({
      fileUri: pickRes.data.uri,
      fileName: pickRes.data.name,
      ...inspectRes.data,
    });
    setRestoreStep(1);
  };

  const handleFinalRestore = async () => {
    if (!restoreCandidate) return;
    setRestoreStep(0);
    setBusy(true);
    setError('');
    const res = await restoreBackup({ fileUri: restoreCandidate.fileUri });
    setBusy(false);
    setRestoreCandidate(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setRestoreSuccess(true);
    await loadOptions();
  };

  if (loading) {
    return <LoadingState message="Loading classes..." />;
  }

  return (
    <ScreenContainer>
      <ErrorBanner
        testID="export-error-banner"
        message={error}
        detail={
          exportFailed
            ? 'Your attendance data is still safely saved in the app.'
            : undefined
        }
        onDismiss={() => {
          setError('');
          setExportFailed(false);
        }}
      />

      <View style={styles.card}>
        <Text style={styles.heading}>Export Attendance Workbook (.xlsx)</Text>
        <ChipSelector
          label="Semester"
          options={semesters.map((s) => ({ value: s.id, label: s.name }))}
          selectedValue={semesterId}
          onSelect={setSemesterId}
          emptyText="No semesters yet."
        />
        <ChipSelector
          label="Class"
          options={classes.map((c) => ({ value: c.id, label: c.name }))}
          selectedValue={classId}
          onSelect={setClassId}
          emptyText="No classes in this semester."
        />
        <PrimaryButton
          testID="export-excel-button"
          title="Export Excel"
          onPress={handleExport}
          loading={busy}
          disabled={!classId || !semesterId}
        />

        {exportResult ? (
          <View style={styles.successBox} testID="export-success">
            <Text style={styles.successTitle}>Export Ready</Text>
            <Text style={styles.successText}>
              {exportResult.fileName} ({Math.max(1, Math.round(exportResult.byteSize / 1024))} KB ·{' '}
              {exportResult.sheetNames.length} sheets)
            </Text>
            <PrimaryButton
              testID="share-workbook-button"
              title="Share Workbook"
              variant="present"
              disabled={busy}
              onPress={() =>
                handleShare(
                  exportResult.fileUri,
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  'Share Attendance Workbook'
                )
              }
            />
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.heading}>Backup & Restore</Text>
        <View style={styles.reminderBox} testID="backup-reminder">
          <Text style={styles.reminderText}>
            Save your backup file outside this phone (Google Drive, laptop, USB). Uninstalling the
            app deletes all data.
          </Text>
        </View>

        <PrimaryButton
          testID="create-backup-button"
          title="Create Backup"
          onPress={handleCreateBackup}
          loading={busy}
        />

        {backupResult ? (
          <View style={styles.successBox}>
            <Text style={styles.successTitle}>Backup Created</Text>
            <Text style={styles.successText}>
              {backupResult.fileName} ({Math.max(1, Math.round(backupResult.byteSize / 1024))} KB)
            </Text>
            <Text style={styles.successText}>
              Students: {backupResult.counts?.students ?? 0} · Sessions:{' '}
              {backupResult.counts?.sessions ?? 0}
            </Text>
            <PrimaryButton
              title="Share Backup"
              variant="present"
              disabled={busy}
              onPress={() =>
                handleShare(
                  backupResult.fileUri,
                  'application/octet-stream',
                  'Save Attendance Backup'
                )
              }
            />
          </View>
        ) : null}

        <Text style={styles.helper}>Choose a previously saved .db backup file to restore.</Text>
        <PrimaryButton
          testID="restore-backup-button"
          title="Restore Backup"
          variant="warning"
          disabled={busy}
          onPress={handlePickBackupForRestore}
        />

        {restoreSuccess ? (
          <View style={styles.successBox} testID="restore-success">
            <Text style={styles.successTitle}>Backup Restored</Text>
            <Text style={styles.successText}>
              Your attendance database now matches the restored backup.
            </Text>
          </View>
        ) : null}
      </View>

      <ConfirmModal
        visible={restoreStep === 1}
        title="Valid backup found"
        message={
          restoreCandidate
            ? `File: ${restoreCandidate.fileName}\nSchema v${restoreCandidate.schemaVersion}\nStudents: ${restoreCandidate.counts?.students ?? 0} · Sessions: ${restoreCandidate.counts?.sessions ?? 0}`
            : ''
        }
        confirmLabel="Continue"
        confirmVariant="warning"
        onConfirm={() => setRestoreStep(2)}
        onCancel={() => {
          setRestoreStep(0);
          setRestoreCandidate(null);
        }}
        confirmTestID="restore-step1-continue"
      />

      <ConfirmModal
        visible={restoreStep === 2}
        title="Replace ALL current data?"
        message="This will REPLACE all current attendance data on this phone with the selected backup. A safety copy will be made automatically before replacing."
        confirmLabel="Replace My Data"
        confirmVariant="danger"
        onConfirm={handleFinalRestore}
        onCancel={() => {
          setRestoreStep(0);
          setRestoreCandidate(null);
        }}
        confirmTestID="restore-step2-confirm"
        loading={busy}
      />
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
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  helper: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  reminderBox: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  reminderText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.warningText,
    lineHeight: 20,
  },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  successTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.successText,
  },
  successText: {
    fontSize: 14,
    color: COLORS.successText,
  },
});
