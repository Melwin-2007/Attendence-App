import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import ChipSelector from '../components/ChipSelector';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';
import ErrorBanner from '../components/ErrorBanner';
import LoadingState from '../components/LoadingState';
import PrimaryButton from '../components/PrimaryButton';
import ScreenContainer from '../components/ScreenContainer';
import { COLORS, RADII, SPACING } from '../components/theme';
import {
  confirmStudentImport,
  listClasses,
  pickExcelFile,
  previewStudentImport,
} from '../services';

/**
 * Student Excel Import screen.
 * Preview NEVER modifies the database. Nothing is saved until the user fixes any errors
 * and taps Confirm Import (with an extra confirmation if the class already has students).
 */
export default function ImportScreen() {
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [pickedFile, setPickedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mode, setMode] = useState('replace');
  const [manualMapping, setManualMapping] = useState({ rollNo: null, usn: null, name: null });
  const [showOverwriteConfirm, setShowOverwriteConfirm] = useState(false);
  const [resultSummary, setResultSummary] = useState(null);

  const loadClasses = useCallback(async () => {
    setLoadingClasses(true);
    setError('');
    const res = await listClasses();
    setLoadingClasses(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setClasses(res.data);
    setSelectedClassId((prev) =>
      prev && res.data.some((c) => c.id === prev) ? prev : (res.data[0]?.id ?? null)
    );
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const runPreview = async (fileUri, classId, columnMapping = null) => {
    setBusy(true);
    setError('');
    setResultSummary(null);
    const res = await previewStudentImport({ fileUri, classId, columnMapping });
    setBusy(false);
    if (!res.ok) {
      setPreview(null);
      setError(res.error.message);
      return;
    }
    setPreview(res.data);
    if (res.data.detectedMapping) {
      setManualMapping(res.data.detectedMapping);
    }
  };

  const handlePickFile = async () => {
    if (!selectedClassId) {
      setError('Select a class before choosing an Excel file.');
      return;
    }
    setBusy(true);
    setError('');
    setResultSummary(null);
    const pickRes = await pickExcelFile();
    setBusy(false);
    if (!pickRes.ok) {
      setError(pickRes.error.message);
      return;
    }
    if (pickRes.data.cancelled) {
      return;
    }
    setPickedFile(pickRes.data);
    await runPreview(pickRes.data.uri, selectedClassId);
  };

  const handleApplyMapping = async () => {
    if (!pickedFile) return;
    await runPreview(pickedFile.uri, selectedClassId, manualMapping);
  };

  const doConfirmImport = async () => {
    if (!preview || !selectedClassId) return;
    setShowOverwriteConfirm(false);
    setBusy(true);
    setError('');
    const res = await confirmStudentImport({
      classId: selectedClassId,
      validRows: preview.validRows,
      mode,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setResultSummary(res.data);
    setPreview(null);
  };

  // Ask for extra confirmation if the class already has active students.
  const handleConfirmPress = () => {
    if (!preview) return;
    if (preview.existingRosterCount > 0) {
      setShowOverwriteConfirm(true);
    } else {
      doConfirmImport();
    }
  };

  const canConfirm =
    Boolean(preview) &&
    !preview.needsManualMapping &&
    preview.validRows.length > 0 &&
    preview.errors.length === 0 &&
    !busy;

  if (loadingClasses) {
    return <LoadingState message="Loading classes..." />;
  }

  return (
    <ScreenContainer>
      <ErrorBanner message={error} onDismiss={() => setError('')} />

      {classes.length === 0 ? (
        <EmptyState
          title="No classes yet"
          message="Open Setup and create a Year, Semester, and Class before importing students."
        />
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>Import Student Roster (.xlsx)</Text>
          <ChipSelector
            label="Target Class"
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
            selectedValue={selectedClassId}
            onSelect={(id) => {
              setSelectedClassId(id);
              setPreview(null);
              setResultSummary(null);
            }}
          />
          <ChipSelector
            label="Import Mode"
            options={[
              { value: 'replace', label: 'Replace roster (keep history)' },
              { value: 'merge', label: 'Merge / add only' },
            ]}
            selectedValue={mode}
            onSelect={setMode}
          />
          <PrimaryButton
            testID="pick-excel-button"
            title={pickedFile ? `Pick Another File (${pickedFile.name})` : 'Pick Excel File (.xlsx)'}
            onPress={handlePickFile}
            loading={busy}
          />
        </View>
      )}

      {busy && !preview ? <LoadingState message="Reading spreadsheet..." /> : null}

      {/* Shown only if header names could not be matched automatically */}
      {preview && preview.needsManualMapping ? (
        <View style={styles.card} testID="manual-mapping-card">
          <Text style={styles.heading}>Map Spreadsheet Columns</Text>
          <Text style={styles.helper}>
            We could not match all columns automatically. Pick which column holds each field.
          </Text>
          {['rollNo', 'usn', 'name'].map((field) => {
            const label =
              field === 'rollNo' ? 'Roll No' : field === 'usn' ? 'USN' : 'Student Name';
            return (
              <ChipSelector
                key={field}
                label={label}
                options={(preview.headers || []).map((h, idx) => ({
                  value: idx,
                  label: h || `Column ${idx + 1}`,
                }))}
                selectedValue={manualMapping[field]}
                onSelect={(idx) => setManualMapping((prev) => ({ ...prev, [field]: idx }))}
              />
            );
          })}
          <PrimaryButton
            title="Preview With Mapping"
            onPress={handleApplyMapping}
            disabled={
              manualMapping.rollNo === null ||
              manualMapping.usn === null ||
              manualMapping.name === null ||
              busy
            }
          />
        </View>
      ) : null}

      {preview && !preview.needsManualMapping ? (
        <View style={styles.card} testID="import-preview-card">
          <Text style={styles.heading}>Import Preview</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.validBadge}>Valid: {preview.validRows.length}</Text>
            <Text style={preview.errors.length > 0 ? styles.errBadge : styles.mutedBadge}>
              Errors: {preview.errors.length}
            </Text>
            <Text style={preview.warnings.length > 0 ? styles.warnBadge : styles.mutedBadge}>
              Warnings: {preview.warnings.length}
            </Text>
          </View>

          {preview.existingRosterCount > 0 ? (
            <View style={styles.warnBox}>
              <Text style={styles.warnText}>
                This class already has {preview.existingRosterCount} active student(s). You will be
                asked to confirm before updating.
              </Text>
            </View>
          ) : null}

          {preview.warnings.length > 0 ? (
            <View style={styles.warnBox}>
              <Text style={styles.warnTitle}>Warnings (allowed)</Text>
              {preview.warnings.map((w, idx) => (
                <Text key={idx} style={styles.warnText}>
                  • {w.message}
                </Text>
              ))}
            </View>
          ) : null}

          {preview.errors.length > 0 ? (
            <View style={styles.errBox} testID="import-error-list">
              <Text style={styles.errTitle}>
                Fix these problems in Excel before importing (nothing was saved):
              </Text>
              {preview.errors.map((item, idx) => (
                <Text key={idx} style={styles.errText}>
                  • Row {item.rowNumber}: {item.message.replace(/^Row \d+:\s*/i, '')}
                </Text>
              ))}
            </View>
          ) : null}

          {preview.validRows.length > 0 && preview.errors.length === 0 ? (
            <View style={styles.sampleList}>
              <Text style={styles.helper}>First students to import:</Text>
              {preview.validRows.slice(0, 5).map((st) => (
                <Text key={st.usn} style={styles.sampleRow}>
                  {st.rollNo} · {st.usn} · {st.name}
                </Text>
              ))}
            </View>
          ) : null}

          <PrimaryButton
            testID="confirm-import-button"
            title={`Confirm Import (${preview.validRows.length} students)`}
            variant="present"
            disabled={!canConfirm}
            loading={busy}
            onPress={handleConfirmPress}
          />
          {preview.errors.length > 0 ? (
            <Text style={styles.helper}>
              Confirm is disabled until all row errors are fixed.
            </Text>
          ) : null}
        </View>
      ) : null}

      {resultSummary ? (
        <View style={styles.successBox} testID="import-success">
          <Text style={styles.successTitle}>Import Complete</Text>
          <Text style={styles.successText}>
            Added: {resultSummary.added} · Updated: {resultSummary.updated} · Deactivated:{' '}
            {resultSummary.deactivated} · Reactivated: {resultSummary.reactivated}
          </Text>
          <Text style={styles.successText}>Total active students: {resultSummary.totalActive}</Text>
        </View>
      ) : null}

      <ConfirmModal
        visible={showOverwriteConfirm}
        title="Update existing class roster?"
        message={
          mode === 'replace'
            ? `This class already has ${preview?.existingRosterCount ?? 0} active student(s). Missing students will be marked inactive (their past attendance history is NEVER deleted).`
            : `This class already has ${preview?.existingRosterCount ?? 0} active student(s). Existing students will be updated or kept, and new students will be added.`
        }
        confirmLabel="Yes, Update Roster"
        confirmVariant="primary"
        onConfirm={doConfirmImport}
        onCancel={() => setShowOverwriteConfirm(false)}
        confirmTestID="overwrite-confirm-button"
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
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  validBadge: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.presentText,
  },
  errBadge: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  warnBadge: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  mutedBadge: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  warnBox: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  warnTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.warningText,
  },
  warnText: {
    fontSize: 14,
    color: COLORS.warningText,
  },
  errBox: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  errTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.errorText,
  },
  errText: {
    fontSize: 14,
    color: COLORS.errorText,
  },
  sampleList: {
    gap: SPACING.xs,
  },
  sampleRow: {
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  successBox: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.successText,
  },
  successText: {
    fontSize: 15,
    color: COLORS.successText,
  },
});
