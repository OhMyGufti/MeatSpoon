import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  WebView,
  WebViewMessageEvent,
  WebViewNavigation,
} from 'react-native-webview';
import {
  MOODLE_BG_INJECTED_SYNC_SCRIPT,
  MOODLE_CALENDAR_EXPORT_URL,
  MOODLE_INJECTED_SYNC_SCRIPT,
  MOODLE_LOGIN_URL,
  PersistedStateSnapshot,
  isMoodleAuthenticatedUrl,
  isMoodleLoginRedirectUrl,
  parseMoodleSyncPayload,
  persistMoodleTasksToStorage,
} from '../services/moodleSync';
import { MoodleSyncProps } from './MoodleSync.types';
import { useMenuBackHandler } from '../hooks/useMenuBackHandler';

/**
 * Native (Android / iOS APK) Moodle Sync component.
 * - In `mode="settings"`, renders the 3 Moodle connection options inside the Moodle Sync popup:
 *   1. Direct Moodle Login (opens the in-app WebView SSO login & auto-extractor)
 *   2. Moodle iCal URL Link (input field + sync button)
 *   3. Upload .ics File (via expo-document-picker)
 * - In `mode="runtime"`, renders the interactive WebView modal + silent 0x0 background sync on mount.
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
  modalVisible,
  onChangeModalVisible,
  onCloseSettings,
  onTasksSynced,
  onShowToast,
  isDark = true,
  primaryHeaderBg = '#111827',
  onPrimaryText = '#F9FAFB',
  onPrimarySubText = '#9CA3AF',
  autoOpenWebworkLogin = false,
  onOpenWebworkLogin,
}: MoodleSyncProps) {
  const [moodleCurrentUrl, setMoodleCurrentUrl] = useState(MOODLE_LOGIN_URL);
  const [moodleSyncing, setMoodleSyncing] = useState(false);
  const [icalBusy, setIcalBusy] = useState(false);
  const moodleWebViewRef = useRef<WebView<{}> | null>(null);

  const autoOpenMoodleLoginRef = useRef<boolean>(autoOpenMoodleLogin);
  autoOpenMoodleLoginRef.current = autoOpenMoodleLogin;

  const autoOpenWebworkLoginRef = useRef<boolean>(autoOpenWebworkLogin);
  autoOpenWebworkLoginRef.current = autoOpenWebworkLogin;

  const [bgMoodleSyncActive, setBgMoodleSyncActive] = useState(true);
  const bgMoodleWebViewRef = useRef<WebView<{}> | null>(null);
  const bgMoodleHandledRef = useRef(false);

  useMenuBackHandler(mode === 'runtime' && modalVisible, () =>
    onChangeModalVisible(false)
  );

  useEffect(() => {
    if (modalVisible) {
      setMoodleSyncing(false);
      setMoodleCurrentUrl(MOODLE_LOGIN_URL);
    }
  }, [modalVisible]);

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

  const persistAndMergeMoodlePayload = async (
    rawData: string
  ): Promise<{ totalCount: number; newlyAddedCount: number }> => {
    const syncedTasks = parseMoodleSyncPayload(rawData, events, catalog);
    if (syncedTasks.length === 0) {
      return { totalCount: 0, newlyAddedCount: 0 };
    }

    const { newlyAddedCount, updatedDismissedIds } =
      await persistMoodleTasksToStorage(
        syncedTasks,
        buildStateSnapshot(),
        isHydratingStorage
      );
    onTasksSynced(syncedTasks, updatedDismissedIds);

    return {
      totalCount: syncedTasks.length,
      newlyAddedCount,
    };
  };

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

    const { totalCount, newlyAddedCount } =
      await persistAndMergeMoodlePayload(icsText);
    if (totalCount === 0) {
      onShowToast(
        source === 'file'
          ? 'Moodle .ics imported: 0 upcoming tasks found in file.'
          : 'Moodle sync complete: 0 upcoming tasks found in iCal feed.',
        'success'
      );
      return true;
    }

    onShowToast(
      `Synced ${totalCount} Moodle task(s) (${newlyAddedCount} new added).`,
      'success'
    );
    return true;
  };

  const handleNativeIcalUrlSync = async () => {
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
    if (icalBusy) return;

    setIcalBusy(true);
    try {
      let icsText = '';
      try {
        const directRes = await fetch(trimmedUrl);
        if (directRes.ok) {
          icsText = await directRes.text();
        }
      } catch {
        // Fallback to proxy if direct fetch fails
      }

      if (!icsText || !icsText.includes('BEGIN:VCALENDAR')) {
        const proxyUrl = `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(
          trimmedUrl
        )}`;
        const proxyRes = await fetch(proxyUrl);
        if (!proxyRes.ok) {
          throw new Error(`Request failed with status ${proxyRes.status}`);
        }
        icsText = await proxyRes.text();
      }

      const ok = await importAndPersistIcsText(icsText, 'url');
      if (ok) {
        onCloseSettings();
      }
    } catch (err: any) {
      console.warn('Native Moodle iCal URL sync error:', err);
      onShowToast(
        err?.message || 'Failed to sync Moodle iCal Export URL.',
        'warning'
      );
    } finally {
      setIcalBusy(false);
    }
  };

  const handleNativeUploadIcsFile = async () => {
    if (icalBusy) return;

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return;
      }

      setIcalBusy(true);
      const asset = result.assets[0];
      let icsText = '';

      if (asset.file && typeof asset.file.text === 'function') {
        icsText = await asset.file.text();
      } else if (asset.uri) {
        const fileResponse = await fetch(asset.uri);
        icsText = await fileResponse.text();
      }

      const ok = await importAndPersistIcsText(icsText, 'file');
      if (ok) {
        onCloseSettings();
      }
    } catch (err: any) {
      console.warn('Native .ics upload error:', err);
      onShowToast(
        err?.message || 'Failed to read selected .ics file.',
        'warning'
      );
    } finally {
      setIcalBusy(false);
    }
  };

  if (mode === 'settings') {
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
            Sign in directly to Technion Moodle & extract upcoming assignments
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.primaryBtn}
            onPress={() => {
              onCloseSettings();
              onChangeModalVisible(true);
            }}
          >
            <Text style={styles.primaryBtnText}>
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
            disabled={icalBusy}
            onPress={handleNativeIcalUrlSync}
          >
            <Text style={styles.primaryBtnText}>
              {icalBusy ? '⏳ Syncing iCal URL...' : '🔗 Sync iCal Link'}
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
            disabled={icalBusy}
            onPress={handleNativeUploadIcsFile}
          >
            <Text style={styles.secondaryBtnText}>
              {icalBusy ? '⏳ Importing .ics...' : '📂 Upload .ics File'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Interactive WebView Moodle Task Sync Handlers
  const handleMoodleNavigationStateChange = (navState: WebViewNavigation) => {
    const url = navState.url || '';
    setMoodleCurrentUrl(url);

    // If the user is on a login or SSO URL, keep the WebView interactive and do not extract
    if (isMoodleLoginRedirectUrl(url)) {
      setMoodleSyncing(false);
      return;
    }

    if (!navState.loading && isMoodleAuthenticatedUrl(url)) {
      moodleWebViewRef.current?.injectJavaScript(MOODLE_INJECTED_SYNC_SCRIPT);
    }
  };

  const handleMoodleWebViewMessage = async (event: WebViewMessageEvent) => {
    const rawData = event.nativeEvent.data;
    if (!rawData) return;

    let parsedMsg: any = null;
    try {
      parsedMsg = JSON.parse(rawData);
    } catch {
      parsedMsg = null;
    }

    if (!parsedMsg || parsedMsg.type === 'MOODLE_NOT_LOGGED_IN') {
      setMoodleSyncing(false);
      return;
    }

    if (parsedMsg.type === 'MOODLE_MANUAL_SYNC_NOT_LOGGED_IN') {
      setMoodleSyncing(false);
      Alert.alert(
        'Login Required',
        'Please sign in to your Technion Moodle account first, then tap "Sync Now".'
      );
      return;
    }

    if (parsedMsg.type === 'MOODLE_SYNC_STARTED') {
      setMoodleSyncing(true);
      return;
    }

    setMoodleSyncing(false);

    if (parsedMsg.type === 'MOODLE_SYNC_ERROR') {
      Alert.alert(
        'Moodle Sync Error',
        parsedMsg.message || 'Could not fetch Moodle calendar tasks.'
      );
      return;
    }

    if (parsedMsg.type !== 'MOODLE_CALENDAR_DATA') {
      return;
    }

    onChangeModalVisible(false);

    const { totalCount, newlyAddedCount } =
      await persistAndMergeMoodlePayload(rawData);

    if (totalCount === 0) {
      Alert.alert(
        'Moodle Sync Complete',
        '0 upcoming tasks were found in your Technion Moodle calendar.'
      );
      return;
    }

    Alert.alert(
      '🎓 Moodle Sync Successful',
      `Synced ${totalCount} assignment(s) from Moodle (${newlyAddedCount} new added to your local schedule).`
    );
  };

  // Silent Background Moodle/SSO Sync Handlers (runs on mount without blocking UI)
  const triggerBgMoodleExpiredNotice = () => {
    if (bgMoodleHandledRef.current) return;
    bgMoodleHandledRef.current = true;
    setBgMoodleSyncActive(false);

    if (autoOpenMoodleLoginRef.current) {
      onChangeModalVisible(true);
    } else if (autoOpenWebworkLoginRef.current && onOpenWebworkLogin) {
      onOpenWebworkLogin();
    } else {
      onShowToast(
        'פג תוקף החיבור למודל. יש להתחבר מחדש דרך ההגדרות.',
        'warning'
      );
    }
  };

  const handleBgMoodleNavigationStateChange = (navState: WebViewNavigation) => {
    if (bgMoodleHandledRef.current) return;
    const url = navState.url || '';
    if (!url) return;

    if (isMoodleLoginRedirectUrl(url)) {
      triggerBgMoodleExpiredNotice();
      return;
    }

    if (!navState.loading) {
      bgMoodleWebViewRef.current?.injectJavaScript(
        MOODLE_BG_INJECTED_SYNC_SCRIPT
      );
    }
  };

  const handleBgMoodleMessage = async (event: WebViewMessageEvent) => {
    if (bgMoodleHandledRef.current) return;
    const rawData = event.nativeEvent.data;
    if (!rawData) return;

    let parsedMsg: any = null;
    try {
      parsedMsg = JSON.parse(rawData);
    } catch {
      parsedMsg = null;
    }

    if (
      !parsedMsg ||
      parsedMsg.type === 'MOODLE_BG_AUTH_EXPIRED' ||
      parsedMsg.type === 'MOODLE_SYNC_ERROR'
    ) {
      triggerBgMoodleExpiredNotice();
      return;
    }

    bgMoodleHandledRef.current = true;
    setBgMoodleSyncActive(false);

    await persistAndMergeMoodlePayload(rawData);
    onShowToast('המטלות סונכרנו בהצלחה', 'success');
  };

  return (
    <>
      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={() => onChangeModalVisible(false)}
      >
        <SafeAreaProvider>
          <SafeAreaView
            style={[
              styles.moodleModalContainer,
              { backgroundColor: primaryHeaderBg },
            ]}
            edges={['top', 'left', 'right', 'bottom']}
          >
            <View
              style={[
                styles.moodleHeader,
                { backgroundColor: primaryHeaderBg },
              ]}
            >
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text
                  style={[styles.moodleHeaderTitle, { color: onPrimaryText }]}
                >
                  🎓 Technion Moodle Task Sync
                </Text>
                <Text
                  style={[styles.moodleHeaderSub, { color: onPrimarySubText }]}
                  numberOfLines={1}
                >
                  {moodleSyncing
                    ? 'Extracting upcoming assignments from Moodle calendar...'
                    : moodleCurrentUrl}
                </Text>
              </View>

              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#0284C7' }]}
                  onPress={() => {
                    moodleWebViewRef.current?.injectJavaScript(`
                      window.__meatSpoonManualMoodleSync = true;
                      window.__meatSpoonMoodleSyncRunning = false;
                      ${MOODLE_INJECTED_SYNC_SCRIPT}
                    `);
                  }}
                >
                  <Text style={styles.btnText}>Sync Now</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => onChangeModalVisible(false)}>
                  <Text style={styles.closeText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>

            {moodleSyncing && (
              <View style={styles.moodleSyncBanner}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.moodleSyncBannerText}>
                  Logged in! Fetching Moodle calendar tasks...
                </Text>
              </View>
            )}

            <WebView<{}>
              ref={moodleWebViewRef}
              source={{ uri: MOODLE_LOGIN_URL }}
              style={{ flex: 1 }}
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              cacheEnabled
              incognito={false}
              saveFormDataDisabled={false}
              keyboardDisplayRequiresUserAction={false}
              injectedJavaScript={MOODLE_INJECTED_SYNC_SCRIPT}
              onNavigationStateChange={handleMoodleNavigationStateChange}
              onMessage={handleMoodleWebViewMessage}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {!isHydratingStorage && bgMoodleSyncActive && !modalVisible && (
        <View style={styles.hiddenBgWebViewContainer} pointerEvents="none">
          <WebView<{}>
            ref={bgMoodleWebViewRef}
            source={{ uri: MOODLE_CALENDAR_EXPORT_URL }}
            style={{ width: 0, height: 0, opacity: 0 }}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            injectedJavaScript={MOODLE_BG_INJECTED_SYNC_SCRIPT}
            onNavigationStateChange={handleBgMoodleNavigationStateChange}
            onMessage={handleBgMoodleMessage}
            onError={triggerBgMoodleExpiredNotice}
            onHttpError={triggerBgMoodleExpiredNotice}
          />
        </View>
      )}
    </>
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
  moodleModalContainer: {
    flex: 1,
    backgroundColor: '#111827',
  },
  moodleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#111827',
    borderBottomWidth: 1,
    borderBottomColor: '#374151',
  },
  moodleHeaderTitle: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  moodleHeaderSub: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 2,
  },
  moodleSyncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0284C7',
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  moodleSyncBannerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  btn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11,
  },
  closeText: {
    color: '#3B82F6',
    fontSize: 16,
    fontWeight: '600',
  },
  hiddenBgWebViewContainer: {
    position: 'absolute',
    width: 0,
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
});
