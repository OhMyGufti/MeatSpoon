import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  PersistedStateSnapshot,
  parseMoodleSyncPayload,
  persistMoodleTasksToStorage,
} from '../services/moodleSync';
import { MoodleSyncProps } from './MoodleSync.types';

/**
 * Web / PWA Moodle Sync component.
 * In `mode="settings"`, renders the 3 Moodle connection options inside the Moodle Sync popup:
 * 1. Direct Moodle Login (APK only — grayed out on Web with Hebrew notice)
 * 2. Moodle iCal URL Link (input + sync button)
 * 3. Upload .ics File (via expo-document-picker)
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
}: MoodleSyncProps) {
  const [syncing, setSyncing] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  if (mode !== 'settings') {
    return null;
  }

  const buildStateSnapshot = (): PersistedStateSnapshot => ({
    events,
    tasks,
    dismissedTaskIds,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    moodleIcalUrl,
  });

  const importAndPersistIcsText = async (
    icsText: string,
    source: 'url' | 'file'
  ): Promise<boolean> => {
    if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) {
      onShowToast(
        source === 'file'
          ? 'Invalid .ics file. Please export your Moodle calendar (.ics) and try again.'
          : 'Invalid Moodle iCal response. Verify your Moodle iCal Export URL.',
        'warning'
      );
      return false;
    }

    const syncedTasks = parseMoodleSyncPayload(icsText, events, catalog);
    if (syncedTasks.length === 0) {
      onShowToast(
        source === 'file'
          ? 'Moodle .ics imported: 0 upcoming tasks found in file.'
          : 'Moodle sync complete: 0 upcoming tasks found in iCal feed.',
        'success'
      );
      return true;
    }

    const { newlyAddedCount, updatedDismissedIds } =
      await persistMoodleTasksToStorage(
        syncedTasks,
        buildStateSnapshot(),
        isHydratingStorage
      );
    onTasksSynced(syncedTasks, updatedDismissedIds);

    onShowToast(
      `Synced ${syncedTasks.length} Moodle task(s) (${newlyAddedCount} new added).`,
      'success'
    );
    return true;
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

  const handleWebMoodleIcalSync = async () => {
    const trimmedUrl = moodleIcalUrl.trim();
    if (!trimmedUrl) {
      onShowToast('Please paste your Moodle iCal Export URL first.', 'warning');
      return;
    }

    if (!/^https?:\/\//i.test(trimmedUrl)) {
      onShowToast(
        'Please enter a valid http/https Moodle iCal Export URL.',
        'warning'
      );
      return;
    }

    if (syncing) return;

    setSyncing(true);
    try {
      const proxyUrl = `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(
        trimmedUrl
      )}`;
      const response = await fetch(proxyUrl);
      if (!response.ok) {
        throw new Error(`Proxy request failed with status ${response.status}`);
      }

      const icsText = await response.text();
      const ok = await importAndPersistIcsText(icsText, 'url');
      if (ok) {
        onCloseSettings();
      }
    } catch (err: any) {
      console.warn('Web Moodle iCal sync error:', err);
      onShowToast(
        err?.message || 'Failed to sync Moodle iCal URL via CORS proxy.',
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
      {/* Option 1: Direct Moodle Login (APK / Native) */}
      <View
        style={[
          styles.optionCard,
          { backgroundColor: cardBg, borderColor: borderCol },
        ]}
      >
        <Text style={[styles.optionTitle, { color: textPrimary }]}>
          1. Direct Moodle Login
        </Text>
        <Text style={[styles.optionDesc, { color: textSecondary }]}>
          Sign in directly to Technion Moodle (Android APK)
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          style={[styles.primaryBtn, styles.disabledBtn]}
          onPress={() => {
            onShowToast('אופציה זו זמינה באנדרואיד בלבד', 'warning');
            if (Platform.OS !== 'web') {
              Alert.alert('Android Only', 'אופציה זו זמינה באנדרואיד בלבד');
            }
          }}
        >
          <Text style={[styles.primaryBtnText, styles.disabledBtnText]}>
            🎓 Connect via Moodle Login
          </Text>
        </TouchableOpacity>
      </View>

      {/* Option 2: Moodle iCal Export URL */}
      <View
        style={[
          styles.optionCard,
          { backgroundColor: cardBg, borderColor: borderCol },
        ]}
      >
        <Text style={[styles.optionTitle, { color: textPrimary }]}>
          2. Moodle iCal URL Link
        </Text>
        <Text style={[styles.optionDesc, { color: textSecondary }]}>
          Paste your Moodle Calendar Export URL to sync assignments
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
          value={moodleIcalUrl}
          onChangeText={onChangeMoodleIcalUrl}
          placeholder="https://moodle.technion.ac.il/calendar/export_execute.php?..."
          placeholderTextColor="#6B7280"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          selectTextOnFocus
        />
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.primaryBtn}
          disabled={syncing}
          onPress={handleWebMoodleIcalSync}
        >
          <Text style={styles.primaryBtnText}>
            {syncing ? '⏳ Syncing iCal URL...' : '🔗 Sync iCal Link'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Option 3: Upload .ics File */}
      <View
        style={[
          styles.optionCard,
          { backgroundColor: cardBg, borderColor: borderCol },
        ]}
      >
        <Text style={[styles.optionTitle, { color: textPrimary }]}>
          3. Upload .ics File
        </Text>
        <Text style={[styles.optionDesc, { color: textSecondary }]}>
          Import a downloaded Moodle calendar (.ics) file from your device
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.secondaryBtn}
          disabled={syncing}
          onPress={handleUploadMoodleIcsFile}
        >
          <Text style={styles.secondaryBtnText}>
            {syncing ? '⏳ Importing .ics...' : '📂 Upload .ics File'}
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
    gap: 6,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  optionDesc: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  urlInput: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12.5,
    marginTop: 2,
  },
  primaryBtn: {
    marginTop: 4,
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
  disabledBtn: {
    backgroundColor: '#374151',
    opacity: 0.55,
  },
  disabledBtnText: {
    color: '#D1D5DB',
  },
  secondaryBtn: {
    marginTop: 4,
    backgroundColor: '#1E3A8A',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3B82F6',
    paddingVertical: 9,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#EFF6FF',
    fontSize: 13,
    fontWeight: '700',
  },
});
