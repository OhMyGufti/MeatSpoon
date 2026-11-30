import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import {
  PersistedStateSnapshot,
  checkMoodleUrlAcademicYearRollover,
  fetchMoodleIcsViaProxy,
  getDynamicMoodleBaseUrl,
  getDynamicMoodleExportPageUrl,
  parseMoodleSyncPayload,
  persistMoodleTasksToStorage,
  validateMoodleIcalExportUrl,
} from '../services/moodleSync';
import { MoodleSyncProps } from './MoodleSync.types';
import { getAppStrings } from '../utils/i18n';

const WEB_MOODLE_LAST_AUTOSYNC_KEY = '@meatspoon_web_moodle_last_autosync_ms';
const WEB_MOODLE_AUTOSYNC_THROTTLE_MS = 30 * 60 * 1000; // 30 minutes

/**
 * Web & iOS PWA Moodle Sync component.
 * - Uses the MeatSpoon Cloudflare Worker CORS proxy (`https://meatspoon-moodle-proxy.meatspoonapp.workers.dev`)
 *   to fetch the user's permanent Moodle iCal URL (`moodleIcalUrl`) directly with zero file downloads.
 * - In `mode="runtime"`, performs a throttled automatic background sync on app launch when `moodleIcalUrl` is saved.
 * - In `mode="settings"` (inside the Moodle Sync modal), renders:
 *   - "Auto-Sync Connected" badge + "Sync Now" + "Change / Disconnect URL" when `moodleIcalUrl` is saved.
 *   - Clean 2-Step one-time setup ("Open Moodle Calendar Export" + "Paste Moodle iCal URL here" + "Save & Sync") when not saved.
 *   - Manual "Upload .ics File" fallback below a subtle divider.
 */
export default function MoodleSync({
  mode,
  events,
  catalog,
  tasks,
  dismissedTaskIds,
  desiredCourseIds,
  lockedEvents,
  hiddenKeys,
  includedSpecialGroups,
  autoOpenMoodleLogin,
  moodleIcalUrl,
  onChangeMoodleIcalUrl,
  isHydratingStorage,
  onCloseSettings,
  onTasksSynced,
  onShowToast,
  isDark = true,
  appLanguage = 'en',
}: MoodleSyncProps) {
  const [syncing, setSyncing] = useState(false);
  const [draftUrl, setDraftUrl] = useState(moodleIcalUrl || '');
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [showSetupHelp, setShowSetupHelp] = useState(false);
  const isMountedRef = useRef(true);
  const runtimeAutoSyncAttemptedRef = useRef(false);
  const t = getAppStrings(appLanguage);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Keep draftUrl in sync when moodleIcalUrl hydrates from AsyncStorage or Firestore
  useEffect(() => {
    if (moodleIcalUrl && !isEditingUrl) {
      setDraftUrl(moodleIcalUrl);
    }
  }, [moodleIcalUrl, isEditingUrl]);

  const buildStateSnapshot = (overrideUrl?: string): PersistedStateSnapshot => ({
    events,
    tasks,
    dismissedTaskIds,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    moodleIcalUrl: overrideUrl !== undefined ? overrideUrl : moodleIcalUrl,
  });

  const notifyUser = (
    title: string,
    message: string,
    variant: 'success' | 'warning'
  ) => {
    onShowToast(message, variant);
    if (variant === 'warning') {
      if (
        Platform.OS === 'web' &&
        typeof window !== 'undefined' &&
        typeof window.alert === 'function'
      ) {
        window.alert(`${title}\n\n${message}`);
      } else {
        Alert.alert(title, message);
      }
    }
  };

  const importAndPersistIcsText = async (
    icsText: string,
    source: 'url' | 'file' | 'auto',
    targetUrl?: string
  ): Promise<boolean> => {
    if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) {
      if (source !== 'auto') {
        notifyUser(
          'Moodle Token Expired or Invalid',
          source === 'file'
            ? 'Invalid .ics file. Please export your Moodle calendar (.ics) and try again.'
            : 'Moodle did not return a valid iCal feed. Your Moodle token may have expired — please paste a fresh Moodle iCal URL.',
          'warning'
        );
      }
      return false;
    }

    const activeUrl = targetUrl !== undefined ? targetUrl : moodleIcalUrl;
    const rollover = checkMoodleUrlAcademicYearRollover(activeUrl);
    const syncedTasks = parseMoodleSyncPayload(icsText, events, catalog);

    if (syncedTasks.length === 0) {
      if (rollover.isOlderYear) {
        onShowToast(
          `Your saved Moodle URL is from moodle${rollover.urlYearSuffix}. Please re-link with ${rollover.currentBaseUrl} for the current academic year.`,
          'warning'
        );
      } else if (source !== 'auto') {
        onShowToast(
          source === 'file'
            ? 'Moodle .ics imported: 0 upcoming tasks found in file.'
            : 'Moodle sync complete: 0 upcoming tasks found in iCal feed.',
          'success'
        );
      }
      return true;
    }

    const { newlyAddedCount, updatedDismissedIds } =
      await persistMoodleTasksToStorage(
        syncedTasks,
        buildStateSnapshot(activeUrl),
        isHydratingStorage
      );
    onTasksSynced(syncedTasks, updatedDismissedIds);

    await AsyncStorage.setItem(
      WEB_MOODLE_LAST_AUTOSYNC_KEY,
      String(Date.now())
    ).catch(() => {});

    onShowToast(
      source === 'auto'
        ? 'המטלות סונכרנו בהצלחה'
        : `Synced ${syncedTasks.length} Moodle task(s) (${newlyAddedCount} new added).`,
      'success'
    );
    return true;
  };

  // Throttled automatic background sync on app launch when mode === 'runtime' and moodleIcalUrl is saved
  useEffect(() => {
    if (mode !== 'runtime') return;
    if (isHydratingStorage) return;
    if (runtimeAutoSyncAttemptedRef.current) return;

    const validation = validateMoodleIcalExportUrl(moodleIcalUrl);
    if (!validation.isValid) return;

    runtimeAutoSyncAttemptedRef.current = true;

    const runThrottledAutoSync = async () => {
      try {
        const lastRaw = await AsyncStorage.getItem(WEB_MOODLE_LAST_AUTOSYNC_KEY);
        const lastMs = lastRaw ? parseInt(lastRaw, 10) : 0;
        if (
          !Number.isNaN(lastMs) &&
          lastMs > 0 &&
          Date.now() - lastMs < WEB_MOODLE_AUTOSYNC_THROTTLE_MS
        ) {
          return;
        }

        const icsText = await fetchMoodleIcsViaProxy(validation.normalizedUrl);
        await importAndPersistIcsText(icsText, 'auto', validation.normalizedUrl);
      } catch (err: any) {
        const rollover = checkMoodleUrlAcademicYearRollover(
          validation.normalizedUrl
        );
        if (rollover.isOlderYear) {
          onShowToast(
            `Saved Moodle URL belongs to moodle${rollover.urlYearSuffix}. Re-link with ${rollover.currentBaseUrl} in Settings.`,
            'warning'
          );
        } else if (err?.isAuthExpired) {
          onShowToast(
            'פג תוקף הקישור למודל. יש לעדכן קישור iCal בהגדרות.',
            'warning'
          );
        }
      }
    };

    runThrottledAutoSync();
  }, [mode, isHydratingStorage, moodleIcalUrl]);

  if (mode !== 'settings') {
    return null;
  }

  const savedValidation = validateMoodleIcalExportUrl(moodleIcalUrl);
  const isConnected = savedValidation.isValid && !isEditingUrl;
  const rolloverInfo = checkMoodleUrlAcademicYearRollover(
    isConnected ? moodleIcalUrl : draftUrl
  );
  const dynamicExportPageUrl = getDynamicMoodleExportPageUrl();
  const dynamicMoodleBaseUrl = getDynamicMoodleBaseUrl();

  const handleOpenMoodleExportPage = () => {
    if (
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      typeof window.open === 'function'
    ) {
      window.open(dynamicExportPageUrl, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(dynamicExportPageUrl).catch(() =>
        onShowToast('Could not open Moodle Calendar Export page.', 'warning')
      );
    }
  };

  const handleSyncSavedOrNewUrl = async (urlToUse: string, isSavingNew: boolean) => {
    const validation = validateMoodleIcalExportUrl(urlToUse);
    if (!validation.isValid) {
      notifyUser(
        'Invalid Moodle iCal URL',
        validation.errorMessage ||
          'Please paste a valid Technion Moodle calendar export URL containing authtoken=.',
        'warning'
      );
      return;
    }

    if (syncing) return;

    setSyncing(true);
    try {
      const normalized = validation.normalizedUrl;
      onChangeMoodleIcalUrl(normalized);
      setDraftUrl(normalized);

      const icsText = await fetchMoodleIcsViaProxy(normalized);
      const ok = await importAndPersistIcsText(icsText, 'url', normalized);
      if (ok) {
        setIsEditingUrl(false);
        onCloseSettings();
      }
    } catch (err: any) {
      console.warn('Cloudflare proxy Moodle iCal sync error:', err);
      const rollover = checkMoodleUrlAcademicYearRollover(
        validation.normalizedUrl
      );
      if (rollover.isOlderYear) {
        setIsEditingUrl(true);
        notifyUser(
          'New Academic Year Moodle',
          `Your Moodle URL points to moodle${rollover.urlYearSuffix}.technion.ac.il, while the current active Moodle is ${rollover.currentBaseUrl}. Please open Moodle Calendar Export and paste your new semester URL.`,
          'warning'
        );
      } else if (err?.isAuthExpired) {
        setIsEditingUrl(true);
        notifyUser(
          'Moodle Token Expired',
          'Your Moodle calendar authtoken expired or is invalid. Please click "Open Moodle Calendar Export", copy a fresh calendar URL, and paste it below.',
          'warning'
        );
      } else {
        if (isSavingNew) {
          setIsEditingUrl(true);
        }
        notifyUser(
          'Moodle Sync Error',
          err?.message || 'Failed to sync Moodle iCal URL via proxy.',
          'warning'
        );
      }
    } finally {
      if (isMountedRef.current) {
        setSyncing(false);
      }
    }
  };

  const handleDisconnectUrl = () => {
    onChangeMoodleIcalUrl('');
    setDraftUrl('');
    setIsEditingUrl(false);
    onShowToast('Moodle Auto-Sync URL disconnected.', 'success');
  };

  const handleUploadMoodleIcsFile = async () => {
    if (syncing) return;

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: Platform.OS === 'web' ? ['.ics', 'text/calendar'] : '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      setSyncing(true);
      const asset = result.assets[0];
      let icsText = '';

      if (asset.file && typeof asset.file.text === 'function') {
        icsText = await asset.file.text();
      } else if (asset.uri) {
        const fileResponse = await fetch(asset.uri);
        icsText = await fileResponse.text();
      }

      const imported = await importAndPersistIcsText(icsText, 'file');
      if (imported) {
        onCloseSettings();
      }
    } catch (err: any) {
      console.warn('Manual .ics upload error:', err);
      onShowToast(
        err?.message || 'Failed to read selected .ics file.',
        'warning'
      );
    } finally {
      if (isMountedRef.current) {
        setSyncing(false);
      }
    }
  };

  const cardBg = isDark ? '#11141E' : '#F8FAFC';
  const borderCol = isDark ? '#2E3548' : '#CBD5E1';
  const inputBg = isDark ? '#1E2434' : '#FFFFFF';
  const textPrimary = isDark ? '#F9FAFB' : '#111827';
  const textSecondary = isDark ? '#9CA3AF' : '#64748B';

  return (
    <View style={styles.optionsList}>
      {isConnected ? (
        /* CONNECTED STATE: Green "Auto-Sync Connected" Badge + "Sync Now" + "Change / Disconnect URL" */
        <View
          style={[
            styles.optionCard,
            { backgroundColor: cardBg, borderColor: borderCol },
          ]}
        >
          <View style={styles.connectedHeaderRow}>
            <View style={styles.connectedBadge}>
              <View style={styles.connectedDot} />
              <Text style={styles.connectedBadgeText}>
                {t.moodleAutoSyncConnected}
              </Text>
            </View>
            <Text
              style={[styles.connectedDomainText, { color: textSecondary }]}
              numberOfLines={1}
            >
              {rolloverInfo.urlYearSuffix
                ? `moodle${rolloverInfo.urlYearSuffix}.technion.ac.il`
                : 'moodle.technion.ac.il'}
            </Text>
          </View>

          {rolloverInfo.isOlderYear && (
            <View style={styles.rolloverWarningBox}>
              <Text style={styles.rolloverWarningText}>
                ⚠️ Saved URL is from moodle{rolloverInfo.urlYearSuffix}. Tap
                "{t.moodleChangeUrl}" below to link {dynamicMoodleBaseUrl}.
              </Text>
            </View>
          )}

          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.syncNowBtn}
            disabled={syncing}
            onPress={() => handleSyncSavedOrNewUrl(moodleIcalUrl, false)}
          >
            <Text style={styles.primaryBtnText}>
              {syncing ? t.syncingBtn : t.syncNowBtn}
            </Text>
          </TouchableOpacity>

          <View style={styles.changeDisconnectRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                setDraftUrl(moodleIcalUrl);
                setIsEditingUrl(true);
              }}
            >
              <Text style={styles.subtleLinkText}>{t.moodleChangeUrl}</Text>
            </TouchableOpacity>

            <Text style={{ color: textSecondary, fontSize: 12 }}>•</Text>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={handleDisconnectUrl}
            >
              <Text style={[styles.subtleLinkText, { color: '#EF4444' }]}>
                {t.moodleDisconnectUrl}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        /* ONE-TIME 2-STEP SETUP UI (for iPhone / Web-Only Users) */
        <View
          style={[
            styles.optionCard,
            { backgroundColor: cardBg, borderColor: borderCol },
          ]}
        >
          {/* Step 1: Open Moodle Calendar Export + '?' Help Icon Button */}
          <View style={styles.stepTitleRow}>
            <Text
              style={[styles.optionTitle, { color: textPrimary, flex: 1 }]}
            >
              {t.moodleStep1Title}
            </Text>
            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.helpIconBtn,
                showSetupHelp && styles.helpIconBtnActive,
              ]}
              onPress={() => setShowSetupHelp((prev) => !prev)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Text
                style={[
                  styles.helpIconBtnText,
                  showSetupHelp && { color: '#FFFFFF' },
                ]}
              >
                ?
              </Text>
            </TouchableOpacity>
          </View>

          {showSetupHelp && (
            <View
              style={[
                styles.helpStepsCard,
                {
                  backgroundColor: isDark
                    ? 'rgba(37, 99, 235, 0.14)'
                    : '#EFF6FF',
                  borderColor: isDark ? '#3B82F6' : '#93C5FD',
                },
              ]}
            >
              <Text
                style={[
                  styles.helpStepsHeader,
                  { color: isDark ? '#93C5FD' : '#1D4ED8' },
                  t.isHe && { textAlign: 'right' },
                ]}
              >
                {t.moodleHelpTitle}
              </Text>
              {t.moodleHelpSteps.map((stepStr, sIdx) => (
                <Text
                  key={`moodle-help-${sIdx}`}
                  style={[
                    styles.helpStepItemText,
                    { color: textPrimary },
                    t.isHe && { textAlign: 'right' },
                  ]}
                >
                  {stepStr}
                </Text>
              ))}
            </View>
          )}

          <Text style={[styles.optionDesc, { color: textSecondary }]}>
            {t.moodleStep1Desc}
          </Text>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.stepOneBtn}
            onPress={handleOpenMoodleExportPage}
          >
            <Text style={styles.stepOneBtnText}>{t.moodleOpenExportBtn}</Text>
          </TouchableOpacity>

          {/* Step 2: Paste Moodle iCal URL + Save & Sync */}
          <Text
            style={[
              styles.optionTitle,
              { color: textPrimary, marginTop: 8 },
            ]}
          >
            {t.moodleStep2Title}
          </Text>
          <TextInput
            style={[
              styles.urlInput,
              {
                backgroundColor: inputBg,
                color: textPrimary,
                borderColor: borderCol,
              },
            ]}
            value={draftUrl}
            onChangeText={setDraftUrl}
            placeholder={t.moodleUrlPlaceholder}
            placeholderTextColor="#6B7280"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            selectTextOnFocus
          />

          <View style={styles.setupActionsRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.primaryBtn, { flex: 1 }]}
              disabled={syncing}
              onPress={() => handleSyncSavedOrNewUrl(draftUrl, true)}
            >
              <Text style={styles.primaryBtnText}>
                {syncing ? t.moodleConnectingBtn : t.moodleSaveAndSyncBtn}
              </Text>
            </TouchableOpacity>

            {savedValidation.isValid && isEditingUrl && (
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.cancelEditBtn,
                  { borderColor: borderCol, backgroundColor: inputBg },
                ]}
                onPress={() => {
                  setDraftUrl(moodleIcalUrl);
                  setIsEditingUrl(false);
                }}
              >
                <Text style={[styles.cancelEditBtnText, { color: textSecondary }]}>
                  {t.cancelBtn}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Subtle Divider + Manual .ics Upload Fallback */}
      <View style={[styles.dividerRow, { borderTopColor: borderCol }]}>
        <Text style={[styles.fallbackLabel, { color: textSecondary }]}>
          {t.moodleManualFallbackLabel}
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.secondaryBtn}
          disabled={syncing}
          onPress={handleUploadMoodleIcsFile}
        >
          <Text style={styles.secondaryBtnText}>
            {syncing ? t.moodleImportingIcsBtn : t.moodleUploadIcsBtn}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  optionsList: {
    gap: 10,
  },
  optionCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 7,
  },
  optionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  helpIconBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderWidth: 1,
    borderColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpIconBtnActive: {
    backgroundColor: '#2563EB',
    borderColor: '#60A5FA',
  },
  helpIconBtnText: {
    color: '#3B82F6',
    fontSize: 12.5,
    fontWeight: '900',
  },
  helpStepsCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 4,
    marginVertical: 2,
  },
  helpStepsHeader: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  helpStepItemText: {
    fontSize: 11.5,
    lineHeight: 16.5,
    fontWeight: '600',
  },
  optionDesc: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  connectedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  connectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  connectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  connectedBadgeText: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '800',
  },
  connectedDomainText: {
    fontSize: 11,
    fontWeight: '600',
  },
  rolloverWarningBox: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rolloverWarningText: {
    color: '#F59E0B',
    fontSize: 11.5,
    fontWeight: '700',
    lineHeight: 16,
  },
  syncNowBtn: {
    marginTop: 2,
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeDisconnectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 2,
  },
  subtleLinkText: {
    color: '#3B82F6',
    fontSize: 12,
    fontWeight: '700',
  },
  stepOneBtn: {
    backgroundColor: '#1E3A8A',
    borderWidth: 1,
    borderColor: '#3B82F6',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepOneBtnText: {
    color: '#EFF6FF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  urlInput: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
  },
  setupActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelEditBtn: {
    borderRadius: 8,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelEditBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  dividerRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 6,
  },
  fallbackLabel: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  secondaryBtn: {
    backgroundColor: 'rgba(37, 99, 235, 0.14)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3B82F6',
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#3B82F6',
    fontSize: 12.5,
    fontWeight: '700',
  },
});
