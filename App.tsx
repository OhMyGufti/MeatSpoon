// App.tsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
  useColorScheme,
  PanResponder,
  GestureResponderEvent,
  Animated,
  Easing,
  Linking,
  Platform,
  ToastAndroid,
  Switch,
  AppState,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { WebView, WebViewMessageEvent, WebViewNavigation } from 'react-native-webview';
import {
  ASYNC_STORAGE_KEY,
  LocalBackupPayload,
  ScheduleEvent,
  CourseCatalogItem,
  CourseExam,
  CourseTask,
  DayOfWeek,
  ExamNameMode,
} from './src/types/schedule';
import { layoutDayEvents } from './src/utils/overlapLayout';
import {
  generateAutoSchedules,
  GeneratedScheduleOption,
} from './src/utils/autoScheduleBuilder';
import {
  fetchCheeseforkCatalog,
  loadCachedCheeseforkCatalog,
  mergeIdenticalCourseGroups,
  reconcileScheduledEventsWithCatalog,
  syncCheeseforkCatalogWithCache,
  CHEESEFORK_JS_URL,
} from './src/services/cheesefork';
import {
  isTaskDismissed,
  isTaskEffectivelyMinimized,
  mergeMoodleTasks,
  normalizeMoodleTaskId,
  reconcileMoodleTasksWithDismissed,
} from './src/services/moodleSync';
import MoodleSync from './src/components/MoodleSync';
import BaseColorPicker from './src/components/BaseColorPicker';
import ClockTimePickerModal, {
  formatDecimalHourToHHMM,
  timeValueToDecimalHour,
} from './src/components/ClockTimePickerModal';
import {
  CALENDAR_SKIN_OPTIONS,
  CalendarSkin,
  CalendarSkinChromeOverrides,
  CalendarSkinPreviewChip,
  SkinnedCalendarBackground,
  SkinnedEventCard,
  getCalendarSkinChromeOverrides,
  isValidCalendarSkin,
} from './src/components/CalendarSkins';
import {
  AppLanguage,
  getAppStrings,
  isValidAppLanguage,
} from './src/utils/i18n';
import { useMenuBackHandler } from './src/hooks/useMenuBackHandler';
import { useCalendarWebPinchGuard } from './src/hooks/useCalendarWebPinchGuard';
import {
  DEFAULT_COLOR_PALETTE,
  DEFAULT_PRIMARY_COLOR,
  PALETTE_MODE_OPTIONS,
  PaletteMode,
  ResolvedAppTheme,
  THEME_MODE_OPTIONS,
  ThemeMode,
  adjustHexLightness,
  generateCustomPaletteFromHex,
  getBaseColorSwatchIndex,
  getPaletteStepLabels,
  isLightColor,
  isValidPaletteMode,
  isValidThemeMode,
  normalizeHexColor,
  resolveAppTheme,
} from './src/utils/colorPalette';
import { getBuildingMapsUrl } from './src/utils/technionBuildings';
import {
  WEBWORK_LOGIN_URL,
  WEBWORK_INJECTED_SYNC_SCRIPT,
  WEBWORK_MOODLE_NAVIGATION_HELPER_SCRIPT,
  isWebworkAuthenticatedUrl,
  isWebworkLoginRedirectUrl,
  parseWebworkSyncPayload,
} from './src/services/webworkSync';
import {
  auth,
  onAuthStateChanged,
  User,
  fetchUserScheduleFromCloud,
  saveUserScheduleToCloud,
  saveWidgetFeedToCloud,
  FIREBASE_PROJECT_ID,
} from './src/services/firebase';
import {
  buildSanitizedWidgetFeed,
  downloadScriptableFileWeb,
  generateScriptableWidgetCode,
  generateWidgetToken,
} from './src/utils/iosWidgetGenerator';
import {
  signInWithGoogle,
  signOutFromGoogle,
} from './src/services/googleAuth';
import {
  initAndroidWidgetTaskHandler,
  refreshAllWidgets,
} from './src/services/widgetUpdater';
import appConfig from './app.json';

initAndroidWidgetTaskHandler();
const FREE_TIME_DURATION_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
// Feature 1: RTL Schedule Layout (Sunday = 0 on the far right, Thursday = 4 on the far left)
const RTL_DAY_INDICES: DayOfWeek[] = [4, 3, 2, 1, 0];
// Full 7-day RTL order for Monthly View (Saturday = 6 on far left ... Sunday = 0 on far right)
const RTL_MONTH_DAY_INDICES = [6, 5, 4, 3, 2, 1, 0] as const;
const DEFAULT_EXAM_OUTLINE_COLOR = '#DC2626';
const LEGACY_DEFAULT_EXAM_BAR_COLOR = '#FEF2F2';

const START_HOUR = 8;
const END_HOUR = 20;
const DEFAULT_PIXELS_PER_HOUR = 80;
const MIN_PIXELS_PER_HOUR = 36;
const MAX_PIXELS_PER_HOUR = 140;
const FLOATING_BTN_SIZE = 50;
const FLOATING_EDGE_PADDING = 14;
const CONFLICT_TIME_EPS = 1e-4;

function hexToRgbaAlpha(hexColor: string, alpha: number): string {
  const clean = (hexColor || '#3B82F6').replace(/^#/, '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(59, 130, 246, ${alpha})`;
}

type FloatingCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

function normalizeCourseDigits(rawId?: string): string[] {
  if (!rawId) return [];
  const digits = rawId.replace(/\D/g, '');
  if (!digits) return [rawId.trim()];
  const variants = new Set<string>([digits]);
  if (digits.length === 6) {
    variants.add(`0${digits}0`);
    variants.add(`0${digits.slice(0, 3)}0${digits.slice(3)}`);
    variants.add(digits.padStart(8, '0'));
  } else if (digits.length === 8) {
    if (digits.startsWith('0') && digits.endsWith('0')) {
      variants.add(digits.slice(1, 7));
    }
    if (digits.startsWith('0') && digits[4] === '0') {
      variants.add(`${digits.slice(1, 4)}${digits.slice(5)}`);
    }
    variants.add(digits.replace(/^0+/, ''));
  }
  return Array.from(variants);
}

function doesCourseIdMatch(idA?: string, idB?: string): boolean {
  if (!idA || !idB) return false;
  if (idA.trim() === idB.trim()) return true;
  const varsA = normalizeCourseDigits(idA);
  const varsB = new Set(normalizeCourseDigits(idB));
  return varsA.some((v) => varsB.has(v));
}

const GROUP_SECTIONS: {
  type: 'Lecture' | 'Tutorial' | 'Lab';
  label: string;
  accentColor: string;
  bgColor: string;
}[] = [
  {
    type: 'Lecture',
    label: 'Lectures (הרצאה)',
    accentColor: '#1D4ED8',
    bgColor: '#EFF6FF',
  },
  {
    type: 'Tutorial',
    label: 'Tutorials (תרגול)',
    accentColor: '#047857',
    bgColor: '#ECFDF5',
  },
  {
    type: 'Lab',
    label: 'Labs & Projects (מעבדה)',
    accentColor: '#6D28D9',
    bgColor: '#F5F3FF',
  },
];

// Technion Special Group Numbering Filter Definitions
interface SpecialGroupFilter {
  id: string;
  label: string;
  matches: (groupNum: number, rawGroupId: string) => boolean;
}

const SPECIAL_GROUP_FILTERS: SpecialGroupFilter[] = [
  {
    id: '70-79',
    label: '70-79 (GTIIT/China)',
    matches: (n) => n >= 70 && n <= 79,
  },
  {
    id: '80-89',
    label: '80-89 (English)',
    matches: (n) => n >= 80 && n <= 89,
  },
  {
    id: '90-99',
    label: '90-99 (Intl/Prep)',
    matches: (n) => n >= 90 && n <= 99,
  },
  {
    id: '50-69',
    label: '50-69 (Faculty/Med)',
    matches: (n) => n >= 50 && n <= 69,
  },
  {
    id: '40-49',
    label: '40-49 (Online/Hybrid)',
    matches: (n) => n >= 40 && n <= 49,
  },
  {
    id: '00-01',
    label: '00-01 (Admin/Virtual)',
    matches: (n, raw) =>
      n === 0 || n === 1 || raw === '00' || raw === '01' || raw === '0' || raw === '1',
  },
];

interface SpontaneousEventItem {
  key: string;
  courseId: string;
  courseName: string;
  type: string;
  groupId: string;
  lecturer: string;
  location: string;
  startHour: number;
  endHour: number;
  minutesUntilStart: number;
  color: string;
}

/**
 * Returns a canonical relation key used to link related events:
 * - Course events (and custom/exam events assigned to a course) share `course:${courseId}`
 * - Custom event groups share `custom:${groupId}`
 */
function getEventRelationKey(ev: ScheduleEvent): string {
  if (ev.courseId) {
    return `course:${ev.courseId}`;
  }
  if (ev.groupId) {
    return `custom:${ev.groupId}`;
  }
  return `custom:${ev.title}`;
}

/**
 * Checks whether a group ID should be shown given the current enabled special group filters.
 */
function isGroupAllowedByFilters(
  rawGroupId: string,
  includedFilterIds: Record<string, boolean>
): boolean {
  const trimmed = rawGroupId.replace(/[\[\]]/g, '').trim();
  const parsedNum = parseInt(trimmed, 10);
  if (isNaN(parsedNum)) return true;

  for (const rule of SPECIAL_GROUP_FILTERS) {
    if (rule.matches(parsedNum, trimmed)) {
      return Boolean(includedFilterIds[rule.id]);
    }
  }
  return true;
}

/**
 * Returns the Sunday (00:00:00 local time) of the week containing `refDate`.
 */
function getStartOfWeekSunday(refDate: Date): Date {
  const d = new Date(refDate);
  const day = d.getDay(); // 0 = Sun .. 6 = Sat
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Formats a Date object as local "YYYY-MM-DD".
 */
function toLocalDateISO(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats a Date object as "DD/MM".
 */
function toShortDayMonth(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

/**
 * Formats a Date object as "DD/MM/YYYY".
 */
function toFullDayMonthYear(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Parses a "YYYY-MM-DD" string into a local Date object.
 */
function parseISODateLocal(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Formats remaining milliseconds until a task deadline into a dynamic countdown string.
 */
function formatTaskCountdown(deadlineISO: string, nowMs: number): {
  text: string;
  isOverdue: boolean;
  isUrgent: boolean;
} {
  const targetMs = new Date(deadlineISO).getTime();
  if (isNaN(targetMs)) {
    return { text: 'Invalid date', isOverdue: false, isUrgent: false };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    const overdueMins = Math.floor(Math.abs(diffMs) / 60000);
    const overdueDays = Math.floor(overdueMins / (60 * 24));
    const overdueHours = Math.floor((overdueMins % (60 * 24)) / 60);
    return {
      text:
        overdueDays > 0
          ? `Overdue by ${overdueDays}d ${overdueHours}h`
          : `Overdue by ${overdueHours}h ${overdueMins % 60}m`,
      isOverdue: true,
      isUrgent: true,
    };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  const isUrgent = days < 2;
  if (days > 0) {
    return {
      text: `${days}d ${hours}h ${minutes}m left`,
      isOverdue: false,
      isUrgent,
    };
  }
  return {
    text: `${hours}h ${minutes}m left`,
    isOverdue: false,
    isUrgent: true,
  };
}

interface PeekScheduleButtonProps {
  accessibilityLabel: string;
  isDark: boolean;
  baseStyle: any;
  pressedStyle: any;
  onPeekStart: () => void;
  onPeekEnd: (immediate?: boolean) => void;
}

/**
 * Press-and-hold "Peek on Schedule" button engineered for Mobile Web/PWA (Android Chrome & iOS Safari),
 * Desktop Web, and Native Android APK:
 * - Contains zero text/emoji DOM nodes (uses a pure View vector eye icon) so mobile browsers never
 *   trigger "Touch to Search" or text-selection callouts.
 * - On Web, intercepts `touchstart` with `{ passive: false }` + `preventDefault()` and `touch-action: none`
 *   to completely suppress the ~500ms browser long-press haptic vibration, context menu, and `pointercancel`,
 *   keeping the preview open continuously until the tracked finger (`touchend`) or mouse (`mouseup`) is lifted.
 * - On Native Android, locks the View responder (`onResponderTerminationRequest={() => false}`) so parent
 *   `ScrollView`s never steal the hold gesture.
 */
const PeekScheduleButton: React.FC<PeekScheduleButtonProps> = ({
  accessibilityLabel,
  isDark,
  baseStyle,
  pressedStyle,
  onPeekStart,
  onPeekEnd,
}) => {
  const [localPressed, setLocalPressed] = useState(false);
  const hostRef = useRef<any>(null);
  const onPeekStartRef = useRef(onPeekStart);
  const onPeekEndRef = useRef(onPeekEnd);
  onPeekStartRef.current = onPeekStart;
  onPeekEndRef.current = onPeekEnd;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const el = hostRef.current as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;

    el.style.touchAction = 'none';
    el.style.userSelect = 'none';
    (el.style as any).webkitUserSelect = 'none';
    (el.style as any).webkitTouchCallout = 'none';
    (el.style as any).webkitTapHighlightColor = 'transparent';
    el.style.cursor = 'pointer';

    let activeMode: 'touch' | 'mouse' | null = null;
    let activeTouchId: number | null = null;
    let lastTouchTimestamp = 0;

    const swallowBrowserGesture = (ev: Event) => {
      if (ev.cancelable) {
        ev.preventDefault();
      }
    };

    const cleanupWindowSession = () => {
      window.removeEventListener('touchend', handleWindowTouchEnd, true);
      window.removeEventListener('touchcancel', handleWindowTouchCancel, true);
      window.removeEventListener('mouseup', handleWindowMouseUp, true);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('contextmenu', swallowBrowserGesture, true);
      window.removeEventListener('selectstart', swallowBrowserGesture, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };

    const finishSession = (immediate: boolean) => {
      if (!activeMode) return;
      activeMode = null;
      activeTouchId = null;
      cleanupWindowSession();
      setLocalPressed(false);
      onPeekEndRef.current(immediate);
    };

    const handleWindowTouchEnd = (ev: TouchEvent) => {
      if (activeMode !== 'touch') return;
      const remaining = ev.touches ? Array.from(ev.touches) : [];
      const stillDown =
        activeTouchId !== null
          ? remaining.some((t) => t.identifier === activeTouchId)
          : remaining.length > 0;
      if (!stillDown) {
        finishSession(false);
      }
    };

    const handleWindowTouchCancel = (ev: TouchEvent) => {
      if (activeMode !== 'touch') return;
      const remaining = ev.touches ? Array.from(ev.touches) : [];
      const stillDown =
        activeTouchId !== null
          ? remaining.some((t) => t.identifier === activeTouchId)
          : remaining.length > 0;
      if (!stillDown) {
        finishSession(false);
      }
    };

    const handleWindowMouseUp = () => {
      if (activeMode !== 'mouse') return;
      finishSession(false);
    };

    const handleWindowBlur = () => {
      finishSession(true);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        finishSession(true);
      }
    };

    const attachWindowSession = () => {
      window.addEventListener('touchend', handleWindowTouchEnd, true);
      window.addEventListener('touchcancel', handleWindowTouchCancel, true);
      window.addEventListener('mouseup', handleWindowMouseUp, true);
      window.addEventListener('blur', handleWindowBlur);
      window.addEventListener('contextmenu', swallowBrowserGesture, true);
      window.addEventListener('selectstart', swallowBrowserGesture, true);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    };

    const handleTouchStart = (ev: TouchEvent) => {
      lastTouchTimestamp = Date.now();
      if (ev.cancelable) {
        ev.preventDefault();
      }
      ev.stopPropagation();
      if (activeMode) {
        cleanupWindowSession();
      }
      activeMode = 'touch';
      activeTouchId =
        ev.changedTouches && ev.changedTouches.length > 0
          ? ev.changedTouches[0].identifier
          : null;
      setLocalPressed(true);
      attachWindowSession();
      onPeekStartRef.current();
    };

    const handleMouseDown = (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      if (Date.now() - lastTouchTimestamp < 800) return;
      if (ev.cancelable) {
        ev.preventDefault();
      }
      ev.stopPropagation();
      if (activeMode) {
        cleanupWindowSession();
      }
      activeMode = 'mouse';
      activeTouchId = null;
      setLocalPressed(true);
      attachWindowSession();
      onPeekStartRef.current();
    };

    const handleElementContextMenu = (ev: Event) => {
      if (ev.cancelable) {
        ev.preventDefault();
      }
      ev.stopPropagation();
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: false });
    el.addEventListener('mousedown', handleMouseDown);
    el.addEventListener('contextmenu', handleElementContextMenu);
    el.addEventListener('dragstart', handleElementContextMenu);

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('mousedown', handleMouseDown);
      el.removeEventListener('contextmenu', handleElementContextMenu);
      el.removeEventListener('dragstart', handleElementContextMenu);
      cleanupWindowSession();
    };
  }, []);

  const strokeColor = localPressed
    ? '#FFFFFF'
    : isDark
    ? '#E5E7EB'
    : '#334155';

  return (
    <View
      ref={hostRef}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[baseStyle, localPressed && pressedStyle]}
      {...(Platform.OS !== 'web'
        ? {
            onStartShouldSetResponder: () => true,
            onStartShouldSetResponderCapture: () => true,
            onMoveShouldSetResponder: () => true,
            onResponderTerminationRequest: () => false,
            onResponderGrant: () => {
              setLocalPressed(true);
              onPeekStartRef.current();
            },
            onResponderRelease: () => {
              setLocalPressed(false);
              onPeekEndRef.current(false);
            },
            onResponderTerminate: () => {
              setLocalPressed(false);
              onPeekEndRef.current(false);
            },
          }
        : {})}
    >
      {/* Pure View Eye Icon (zero Text/emoji nodes so mobile browsers never invoke text-selection) */}
      <View
        pointerEvents="none"
        style={{
          width: 19,
          height: 12,
          borderRadius: 7,
          borderWidth: 1.7,
          borderColor: strokeColor,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 5.4,
            height: 5.4,
            borderRadius: 2.7,
            backgroundColor: strokeColor,
          }}
        />
      </View>
    </View>
  );
};

export default function App() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const systemColorScheme = useColorScheme();

  const [catalog, setCatalog] = useState<CourseCatalogItem[]>([]);
  const [loadingLiveCatalog, setLoadingLiveCatalog] = useState(false);
  const [expandedCourseId, setExpandedCourseId] = useState<string | null>(null);

  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [tasks, setTasks] = useState<CourseTask[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<ScheduleEvent | null>(null);
  const [selectedTask, setSelectedTask] = useState<CourseTask | null>(null);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [isHydratingStorage, setIsHydratingStorage] = useState<boolean>(true);

  // Live Real-World Clock for Current Time Indicator & Task Countdowns
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => {
      setNowDate(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  // Date-Aware Calendar State: Sunday of the currently viewed real-world week + Monthly View toggle
  const [currentWeekSunday, setCurrentWeekSunday] = useState<Date>(() =>
    getStartOfWeekSunday(new Date())
  );
  const [calendarViewMode, setCalendarViewMode] = useState<'week' | 'month'>(
    'week'
  );
  const [currentMonthStart, setCurrentMonthStart] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Vertical Pinch-to-Zoom State (`pixelsPerHour`)
  const [pixelsPerHour, setPixelsPerHour] = useState<number>(DEFAULT_PIXELS_PER_HOUR);
  const [isPinching, setIsPinching] = useState<boolean>(false);
  const pixelsPerHourRef = useRef<number>(DEFAULT_PIXELS_PER_HOUR);
  pixelsPerHourRef.current = pixelsPerHour;

  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartHeightRef = useRef<number>(DEFAULT_PIXELS_PER_HOUR);

  // Smooth horizontal slide animation state for Week Navigation (Swipe & Buttons)
  const weekSlideAnim = useRef(new Animated.Value(0)).current;
  const weekOpacityAnim = useRef(new Animated.Value(1)).current;
  const shiftWeekRef = useRef<(deltaWeeks: number) => void>(() => {});

  // PanResponder for Vertical Pinch-to-Zoom (2 fingers) AND Horizontal Week Swipe (1 finger)
  const pinchPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) =>
        evt.nativeEvent.touches.length >= 2,
      onStartShouldSetPanResponderCapture: (evt) =>
        evt.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        if (evt.nativeEvent.touches.length >= 2) return true;
        return (
          Math.abs(gestureState.dx) > 28 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.6
        );
      },
      onMoveShouldSetPanResponderCapture: (evt, gestureState) => {
        if (evt.nativeEvent.touches.length >= 2) return true;
        return (
          Math.abs(gestureState.dx) > 36 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.8
        );
      },
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          setIsPinching(true);
          const dy = Math.abs(touches[0].pageY - touches[1].pageY);
          pinchStartDistanceRef.current = Math.max(dy, 20);
          pinchStartHeightRef.current = pixelsPerHourRef.current;
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const currentDy = Math.abs(touches[0].pageY - touches[1].pageY);
          if (pinchStartDistanceRef.current === null) {
            setIsPinching(true);
            pinchStartDistanceRef.current = Math.max(currentDy, 20);
            pinchStartHeightRef.current = pixelsPerHourRef.current;
            return;
          }

          const scaleMultiplier =
            Math.max(currentDy, 10) / pinchStartDistanceRef.current;
          const nextPixelsPerHour = Math.round(
            Math.min(
              MAX_PIXELS_PER_HOUR,
              Math.max(
                MIN_PIXELS_PER_HOUR,
                pinchStartHeightRef.current * scaleMultiplier
              )
            )
          );
          setPixelsPerHour(nextPixelsPerHour);
        } else if (
          touches.length === 1 &&
          pinchStartDistanceRef.current === null &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.4
        ) {
          // Live drag feedback during horizontal swipe
          weekSlideAnim.setValue(gestureState.dx * 0.35);
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        const wasPinching = pinchStartDistanceRef.current !== null;
        pinchStartDistanceRef.current = null;
        setIsPinching(false);

        if (
          !wasPinching &&
          Math.abs(gestureState.dx) > 50 &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.4
        ) {
          // Swipe left (dx < 0) -> next week (+1); Swipe right (dx > 0) -> prev week (-1)
          shiftWeekRef.current(gestureState.dx < 0 ? 1 : -1);
        } else {
          Animated.spring(weekSlideAnim, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 6,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        pinchStartDistanceRef.current = null;
        setIsPinching(false);
        Animated.spring(weekSlideAnim, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
      onShouldBlockNativeResponder: () => true,
    })
  ).current;

  // Double-tap tracking ref for "My Courses" items
  const lastTapRef = useRef<{ key: string; time: number }>({ key: '', time: 0 });
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Special Group Filters State (false = excluded, true = included)
  const [includedSpecialGroups, setIncludedSpecialGroups] = useState<
    Record<string, boolean>
  >({
    '70-79': false,
    '80-89': true,
    '90-99': false,
    '50-69': true,
    '40-49': true,
    '00-01': false,
  });

  // Modals & Platform Moodle Sync State
  const [spoonMenuVisible, setSpoonMenuVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [moodleModalVisible, setMoodleModalVisible] = useState(false);
  const [moodleOptionsModalVisible, setMoodleOptionsModalVisible] =
    useState(false);
  const [primaryColorModalVisible, setPrimaryColorModalVisible] =
    useState(false);
  const [customPaletteModalVisible, setCustomPaletteModalVisible] =
    useState(false);
  const [calendarSkinModalVisible, setCalendarSkinModalVisible] =
    useState(false);
  const [examBarColorModalVisible, setExamBarColorModalVisible] =
    useState(false);
  const [examsSettingsModalVisible, setExamsSettingsModalVisible] =
    useState(false);
  const [legacyBackupModalVisible, setLegacyBackupModalVisible] =
    useState(false);
  const [groupFilterModalVisible, setGroupFilterModalVisible] = useState(false);
  const [iosWidgetModalVisible, setIosWidgetModalVisible] = useState(false);
  const [iosWidgetHelpOpen, setIosWidgetHelpOpen] = useState(false);
  const [iosWidgetSyncing, setIosWidgetSyncing] = useState(false);
  const [widgetToken, setWidgetToken] = useState<string>('');
  const [autoOpenMoodleLogin, setAutoOpenMoodleLogin] = useState<boolean>(true);
  const [autoOpenWebworkLogin, setAutoOpenWebworkLogin] =
    useState<boolean>(true);
  const [moodleIcalUrl, setMoodleIcalUrl] = useState<string>('');
  const [floatingFreeTime, setFloatingFreeTime] = useState<boolean>(false);
  const [floatingMyTasks, setFloatingMyTasks] = useState<boolean>(false);
  const [freeTimeDuration, setFreeTimeDuration] = useState<number>(2);
  const [freeTimeDurationDropdownOpen, setFreeTimeDurationDropdownOpen] =
    useState<boolean>(false);
  const [widgetShowTimeAxis, setWidgetShowTimeAxis] = useState<boolean>(false);
  const [widgetFitToLength, setWidgetFitToLength] = useState<boolean>(false);
  const [myCoursesPinned, setMyCoursesPinned] = useState<boolean>(true);
  const [dismissedTaskIds, setDismissedTaskIds] = useState<string[]>([]);
  const [myTasksModalVisible, setMyTasksModalVisible] = useState<boolean>(false);
  const [showDoneTasks, setShowDoneTasks] = useState<boolean>(true);
  const [groupTasksByCourse, setGroupTasksByCourse] = useState<boolean>(false);
  const [minimizedBundleKeys, setMinimizedBundleKeys] = useState<
    Record<string, boolean>
  >({});
  const [minimizedTaskIds, setMinimizedTaskIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedFutureTaskIds, setExpandedFutureTaskIds] = useState<
    Record<string, boolean>
  >({});
  const [showExamBar, setShowExamBar] = useState<boolean>(true);
  const [showExamsOnCalendar, setShowExamsOnCalendar] = useState<boolean>(true);
  const [examNameMode, setExamNameMode] = useState<ExamNameMode>('number');
  const [examColor, setExamColor] = useState<string>('');
  const [examColorInput, setExamColorInput] = useState<string>(
    DEFAULT_EXAM_OUTLINE_COLOR
  );
  const [clockPickerTarget, setClockPickerTarget] = useState<
    'start' | 'end' | null
  >(null);
  const [customPaletteEnabled, setCustomPaletteEnabled] =
    useState<boolean>(false);
  const [customPaletteMode, setCustomPaletteMode] =
    useState<PaletteMode>('analog');
  const [customPaletteBaseHex, setCustomPaletteBaseHex] = useState<string>('');
  const [customPaletteInput, setCustomPaletteInput] = useState<string>('#3B82F6');
  const [customPalette, setCustomPalette] = useState<string[] | null>(null);
  const [primaryColor, setPrimaryColor] = useState<string>(
    DEFAULT_PRIMARY_COLOR
  );
  const [primaryColorInput, setPrimaryColorInput] = useState<string>(
    DEFAULT_PRIMARY_COLOR
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [calendarSkin, setCalendarSkin] = useState<CalendarSkin>('default');
  const [appLanguage, setAppLanguage] = useState<AppLanguage>('en');
  const t = useMemo(() => getAppStrings(appLanguage), [appLanguage]);

  const appTheme = useMemo(
    () => resolveAppTheme(primaryColor, themeMode, systemColorScheme),
    [primaryColor, themeMode, systemColorScheme]
  );
  const skinChrome = useMemo(
    () => getCalendarSkinChromeOverrides(calendarSkin, appTheme),
    [calendarSkin, appTheme]
  );
  const styles = useMemo(
    () => createAppStyles(appTheme, skinChrome),
    [appTheme, skinChrome]
  );

  // Firebase Auth & Cloud Sync State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'offline'
  >('idle');
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const isInitialCloudSyncDoneRef = useRef<boolean>(false);
  const isApplyingCloudDataRef = useRef<boolean>(false);
  const hasPendingLocalChangesRef = useRef<boolean>(false);
  const cloudSyncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const buildLocalBackupPayloadRef = useRef<
    (overrides?: Partial<LocalBackupPayload>) => LocalBackupPayload
  >(() => ({} as LocalBackupPayload));

  const activeColorPalette = useMemo(
    () =>
      customPaletteEnabled && customPalette && customPalette.length === 8
        ? customPalette
        : DEFAULT_COLOR_PALETTE,
    [customPaletteEnabled, customPalette]
  );

  const [toastBanner, setToastBanner] = useState<{
    message: string;
    variant: 'success' | 'warning';
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [webworkModalVisible, setWebworkModalVisible] = useState(false);
  const [webworkCurrentUrl, setWebworkCurrentUrl] = useState(WEBWORK_LOGIN_URL);
  const [webworkSyncing, setWebworkSyncing] = useState(false);
  const webworkWebViewRef = useRef<WebView<{}> | null>(null);
  const [aboutModalVisible, setAboutModalVisible] = useState(false);
  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [isPeekingSchedule, setIsPeekingSchedule] = useState(false);
  const [peekGroupPreview, setPeekGroupPreview] = useState<{
    courseId: string;
    courseName: string;
    group: CourseCatalogItem['groups'][0];
    baseColor: string;
  } | null>(null);
  const isPeekingRef = useRef<boolean>(false);
  const peekAnimSessionIdRef = useRef<number>(0);
  const peekAnim = useRef(new Animated.Value(0)).current;
  const peekModalOpacity = useMemo(
    () =>
      peekAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0],
      }),
    [peekAnim]
  );
  const calendarGridScrollRef =
    useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [taskModalVisible, setTaskModalVisible] = useState(false);
  const [backupModalVisible, setBackupModalVisible] = useState(false);
  const [autoBuilderModalVisible, setAutoBuilderModalVisible] = useState(false);
  const [freeTimeModalVisible, setFreeTimeModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Platform-Specific Back Button Handling across all menus & modals (Native APK & Web PWA)
  useMenuBackHandler(spoonMenuVisible, () => setSpoonMenuVisible(false));
  useMenuBackHandler(settingsModalVisible, () => setSettingsModalVisible(false));
  useMenuBackHandler(searchModalVisible, () => {
    stopPeekSchedulePreview(true);
    setSearchModalVisible(false);
  });
  useMenuBackHandler(!!selectedEvent, () => setSelectedEvent(null));
  useMenuBackHandler(customModalVisible, () => setCustomModalVisible(false));
  useMenuBackHandler(autoBuilderModalVisible, () =>
    setAutoBuilderModalVisible(false)
  );
  useMenuBackHandler(freeTimeModalVisible, () =>
    setFreeTimeModalVisible(false)
  );
  useMenuBackHandler(myTasksModalVisible, () =>
    setMyTasksModalVisible(false)
  );
  useMenuBackHandler(clockPickerTarget !== null, () =>
    setClockPickerTarget(null)
  );
  useMenuBackHandler(taskModalVisible, () => setTaskModalVisible(false));
  useMenuBackHandler(!!selectedTask, () => setSelectedTask(null));
  useMenuBackHandler(backupModalVisible, () => setBackupModalVisible(false));
  useMenuBackHandler(aboutModalVisible, () => setAboutModalVisible(false));
  useMenuBackHandler(webworkModalVisible, () => setWebworkModalVisible(false));
  useMenuBackHandler(primaryColorModalVisible, () =>
    setPrimaryColorModalVisible(false)
  );
  useMenuBackHandler(customPaletteModalVisible, () =>
    setCustomPaletteModalVisible(false)
  );
  useMenuBackHandler(calendarSkinModalVisible, () =>
    setCalendarSkinModalVisible(false)
  );
  useMenuBackHandler(examBarColorModalVisible, () =>
    setExamBarColorModalVisible(false)
  );
  useMenuBackHandler(examsSettingsModalVisible, () =>
    setExamsSettingsModalVisible(false)
  );
  useMenuBackHandler(moodleOptionsModalVisible, () =>
    setMoodleOptionsModalVisible(false)
  );
  useMenuBackHandler(legacyBackupModalVisible, () =>
    setLegacyBackupModalVisible(false)
  );
  useMenuBackHandler(groupFilterModalVisible, () =>
    setGroupFilterModalVisible(false)
  );
  useMenuBackHandler(iosWidgetModalVisible, () =>
    setIosWidgetModalVisible(false)
  );

  // Web/PWA Pinch-to-Zoom guard: prevents browser page zoom while keeping calendar pinch-scaling smooth
  useCalendarWebPinchGuard({
    enabled: !isHydratingStorage,
    containerId: 'meatspoon-calendar-area',
    scrollContainerId: 'meatspoon-calendar-scroll',
    onTrackpadPinch: (deltaY) => {
      setPixelsPerHour((prev) =>
        Math.round(
          Math.min(
            MAX_PIXELS_PER_HOUR,
            Math.max(MIN_PIXELS_PER_HOUR, prev - deltaY * 0.35)
          )
        )
      );
    },
  });

  // "Free Time" Spontaneous Finder State
  const [spontaneousEvents, setSpontaneousEvents] = useState<SpontaneousEventItem[]>([]);
  const [freeTimeCheckedAt, setFreeTimeCheckedAt] = useState<Date | null>(null);

  // Draggable & 4-Corner Magnetized Floating "Free Time" Button State
  const [calendarAreaSize, setCalendarAreaSize] = useState<{
    width: number;
    height: number;
  }>({ width: 0, height: 0 });
  const calendarAreaSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const floatingCornerRef = useRef<FloatingCorner>('bottom-right');
  const floatingPos = useRef(
    new Animated.ValueXY({ x: FLOATING_EDGE_PADDING, y: FLOATING_EDGE_PADDING })
  ).current;
  const floatingCurrentXYRef = useRef<{ x: number; y: number }>({
    x: FLOATING_EDGE_PADDING,
    y: FLOATING_EDGE_PADDING,
  });
  const floatingDragOriginRef = useRef<{ x: number; y: number }>({
    x: FLOATING_EDGE_PADDING,
    y: FLOATING_EDGE_PADDING,
  });
  const floatingHasInitializedRef = useRef<boolean>(false);
  const handleOpenFreeTimeFinderRef = useRef<() => void>(() => {});
  const floatingFreeTimeEnabledRef = useRef<boolean>(floatingFreeTime);
  floatingFreeTimeEnabledRef.current = floatingFreeTime;

  // Draggable & 4-Corner Magnetized Floating "My Tasks" Button State (Non-Overlapping with Free Time)
  const floatingTasksCornerRef = useRef<FloatingCorner>('bottom-left');
  const floatingTasksPos = useRef(
    new Animated.ValueXY({ x: FLOATING_EDGE_PADDING, y: FLOATING_EDGE_PADDING })
  ).current;
  const floatingTasksCurrentXYRef = useRef<{ x: number; y: number }>({
    x: FLOATING_EDGE_PADDING,
    y: FLOATING_EDGE_PADDING,
  });
  const floatingTasksDragOriginRef = useRef<{ x: number; y: number }>({
    x: FLOATING_EDGE_PADDING,
    y: FLOATING_EDGE_PADDING,
  });
  const floatingTasksHasInitializedRef = useRef<boolean>(false);
  const handleOpenMyTasksModalRef = useRef<() => void>(() => {
    setMyTasksModalVisible(true);
  });
  const floatingMyTasksEnabledRef = useRef<boolean>(floatingMyTasks);
  floatingMyTasksEnabledRef.current = floatingMyTasks;

  useEffect(() => {
    const subId = floatingPos.addListener((val) => {
      floatingCurrentXYRef.current = { x: val.x, y: val.y };
    });
    return () => {
      floatingPos.removeListener(subId);
    };
  }, [floatingPos]);

  useEffect(() => {
    const subId = floatingTasksPos.addListener((val) => {
      floatingTasksCurrentXYRef.current = { x: val.x, y: val.y };
    });
    return () => {
      floatingTasksPos.removeListener(subId);
    };
  }, [floatingTasksPos]);

  const getCornerCoordinates = (
    corner: FloatingCorner,
    areaW: number,
    areaH: number,
    stackSlotIndex = 0
  ): { x: number; y: number } => {
    const maxX = Math.max(
      FLOATING_EDGE_PADDING,
      areaW - FLOATING_BTN_SIZE - FLOATING_EDGE_PADDING
    );
    const maxY = Math.max(
      FLOATING_EDGE_PADDING,
      areaH - FLOATING_BTN_SIZE - FLOATING_EDGE_PADDING
    );
    const stackStep = stackSlotIndex * (FLOATING_BTN_SIZE + 12);
    switch (corner) {
      case 'top-left':
        return {
          x: FLOATING_EDGE_PADDING,
          y: Math.min(maxY, FLOATING_EDGE_PADDING + stackStep),
        };
      case 'top-right':
        return {
          x: maxX,
          y: Math.min(maxY, FLOATING_EDGE_PADDING + stackStep),
        };
      case 'bottom-left':
        return {
          x: FLOATING_EDGE_PADDING,
          y: Math.max(FLOATING_EDGE_PADDING, maxY - stackStep),
        };
      case 'bottom-right':
      default:
        return {
          x: maxX,
          y: Math.max(FLOATING_EDGE_PADDING, maxY - stackStep),
        };
    }
  };

  // Enforces minimum distance between the two floating buttons during active drag so they never overlap
  const resolveDragCollision = (
    candidateX: number,
    candidateY: number,
    otherX: number,
    otherY: number,
    otherActive: boolean,
    areaW: number,
    areaH: number
  ): { x: number; y: number } => {
    if (!otherActive) return { x: candidateX, y: candidateY };
    const minSep = FLOATING_BTN_SIZE + 10;
    const dx = candidateX - otherX;
    const dy = candidateY - otherY;
    const dist = Math.hypot(dx, dy);
    if (dist >= minSep) return { x: candidateX, y: candidateY };

    const angle = dist > 0.001 ? Math.atan2(dy, dx) : -Math.PI / 2;
    const minX = 4;
    const minY = 4;
    const maxX = Math.max(minX, areaW - FLOATING_BTN_SIZE - 4);
    const maxY = Math.max(minY, areaH - FLOATING_BTN_SIZE - 4);

    let pushedX = Math.max(
      minX,
      Math.min(maxX, otherX + Math.cos(angle) * minSep)
    );
    let pushedY = Math.max(
      minY,
      Math.min(maxY, otherY + Math.sin(angle) * minSep)
    );

    // If clamping near a corner kept them too close, offset vertically
    if (Math.hypot(pushedX - otherX, pushedY - otherY) < minSep - 2) {
      pushedY =
        otherY >= areaH / 2
          ? Math.max(minY, otherY - minSep)
          : Math.min(maxY, otherY + minSep);
    }
    return { x: pushedX, y: pushedY };
  };

  useEffect(() => {
    if (calendarAreaSize.width <= 0 || calendarAreaSize.height <= 0) return;
    calendarAreaSizeRef.current = calendarAreaSize;
    const sameCorner =
      floatingFreeTime &&
      floatingMyTasks &&
      floatingCornerRef.current === floatingTasksCornerRef.current;

    const freeTimeTarget = getCornerCoordinates(
      floatingCornerRef.current,
      calendarAreaSize.width,
      calendarAreaSize.height,
      0
    );
    const myTasksTarget = getCornerCoordinates(
      floatingTasksCornerRef.current,
      calendarAreaSize.width,
      calendarAreaSize.height,
      sameCorner ? 1 : 0
    );

    if (!floatingHasInitializedRef.current) {
      floatingHasInitializedRef.current = true;
      floatingPos.setValue(freeTimeTarget);
      floatingCurrentXYRef.current = freeTimeTarget;
    } else {
      Animated.spring(floatingPos, {
        toValue: freeTimeTarget,
        useNativeDriver: false,
        bounciness: 5,
        speed: 18,
      }).start();
    }

    if (!floatingTasksHasInitializedRef.current) {
      floatingTasksHasInitializedRef.current = true;
      floatingTasksPos.setValue(myTasksTarget);
      floatingTasksCurrentXYRef.current = myTasksTarget;
    } else {
      Animated.spring(floatingTasksPos, {
        toValue: myTasksTarget,
        useNativeDriver: false,
        bounciness: 5,
        speed: 18,
      }).start();
    }
  }, [
    calendarAreaSize.width,
    calendarAreaSize.height,
    floatingFreeTime,
    floatingMyTasks,
  ]);

  const floatingBtnPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderGrant: () => {
        floatingPos.stopAnimation((val) => {
          floatingCurrentXYRef.current = { x: val.x, y: val.y };
        });
        floatingDragOriginRef.current = { ...floatingCurrentXYRef.current };
      },
      onPanResponderMove: (_, gestureState) => {
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;
        const minX = 4;
        const minY = 4;
        const maxX = Math.max(minX, areaW - FLOATING_BTN_SIZE - 4);
        const maxY = Math.max(minY, areaH - FLOATING_BTN_SIZE - 4);

        const rawX = Math.max(
          minX,
          Math.min(maxX, floatingDragOriginRef.current.x + gestureState.dx)
        );
        const rawY = Math.max(
          minY,
          Math.min(maxY, floatingDragOriginRef.current.y + gestureState.dy)
        );
        const safeCoords = resolveDragCollision(
          rawX,
          rawY,
          floatingTasksCurrentXYRef.current.x,
          floatingTasksCurrentXYRef.current.y,
          floatingMyTasksEnabledRef.current,
          areaW,
          areaH
        );
        floatingPos.setValue(safeCoords);
      },
      onPanResponderRelease: (_, gestureState) => {
        const movedDistance = Math.hypot(gestureState.dx, gestureState.dy);
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;

        const projectedX =
          floatingCurrentXYRef.current.x + gestureState.vx * 35;
        const projectedY =
          floatingCurrentXYRef.current.y + gestureState.vy * 35;

        const corners: FloatingCorner[] = [
          'top-left',
          'top-right',
          'bottom-left',
          'bottom-right',
        ];
        let bestCorner: FloatingCorner = floatingCornerRef.current;
        let bestDist = Infinity;

        for (const c of corners) {
          const coords = getCornerCoordinates(c, areaW, areaH, 0);
          const d = Math.hypot(coords.x - projectedX, coords.y - projectedY);
          if (d < bestDist) {
            bestDist = d;
            bestCorner = c;
          }
        }

        floatingCornerRef.current = bestCorner;
        const bestCoords = getCornerCoordinates(bestCorner, areaW, areaH, 0);
        Animated.spring(floatingPos, {
          toValue: bestCoords,
          useNativeDriver: false,
          bounciness: 6,
          speed: 16,
        }).start();

        // If My Tasks button is in the same corner, shift it to stack slot 1 so they never overlap
        if (floatingMyTasksEnabledRef.current) {
          const sameCorner = bestCorner === floatingTasksCornerRef.current;
          const tasksTarget = getCornerCoordinates(
            floatingTasksCornerRef.current,
            areaW,
            areaH,
            sameCorner ? 1 : 0
          );
          Animated.spring(floatingTasksPos, {
            toValue: tasksTarget,
            useNativeDriver: false,
            bounciness: 6,
            speed: 16,
          }).start();
        }

        if (movedDistance < 8) {
          handleOpenFreeTimeFinderRef.current();
        }
      },
      onPanResponderTerminate: () => {
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;
        const coords = getCornerCoordinates(
          floatingCornerRef.current,
          areaW,
          areaH,
          0
        );
        Animated.spring(floatingPos, {
          toValue: coords,
          useNativeDriver: false,
          bounciness: 6,
          speed: 16,
        }).start();
      },
      onShouldBlockNativeResponder: () => true,
    })
  ).current;

  const floatingTasksBtnPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderGrant: () => {
        floatingTasksPos.stopAnimation((val) => {
          floatingTasksCurrentXYRef.current = { x: val.x, y: val.y };
        });
        floatingTasksDragOriginRef.current = {
          ...floatingTasksCurrentXYRef.current,
        };
      },
      onPanResponderMove: (_, gestureState) => {
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;
        const minX = 4;
        const minY = 4;
        const maxX = Math.max(minX, areaW - FLOATING_BTN_SIZE - 4);
        const maxY = Math.max(minY, areaH - FLOATING_BTN_SIZE - 4);

        const rawX = Math.max(
          minX,
          Math.min(maxX, floatingTasksDragOriginRef.current.x + gestureState.dx)
        );
        const rawY = Math.max(
          minY,
          Math.min(maxY, floatingTasksDragOriginRef.current.y + gestureState.dy)
        );
        const safeCoords = resolveDragCollision(
          rawX,
          rawY,
          floatingCurrentXYRef.current.x,
          floatingCurrentXYRef.current.y,
          floatingFreeTimeEnabledRef.current,
          areaW,
          areaH
        );
        floatingTasksPos.setValue(safeCoords);
      },
      onPanResponderRelease: (_, gestureState) => {
        const movedDistance = Math.hypot(gestureState.dx, gestureState.dy);
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;

        const projectedX =
          floatingTasksCurrentXYRef.current.x + gestureState.vx * 35;
        const projectedY =
          floatingTasksCurrentXYRef.current.y + gestureState.vy * 35;

        const corners: FloatingCorner[] = [
          'top-left',
          'top-right',
          'bottom-left',
          'bottom-right',
        ];
        let bestCorner: FloatingCorner = floatingTasksCornerRef.current;
        let bestDist = Infinity;

        for (const c of corners) {
          const sameAsFreeTime =
            floatingFreeTimeEnabledRef.current &&
            c === floatingCornerRef.current;
          const coords = getCornerCoordinates(
            c,
            areaW,
            areaH,
            sameAsFreeTime ? 1 : 0
          );
          const d = Math.hypot(coords.x - projectedX, coords.y - projectedY);
          if (d < bestDist) {
            bestDist = d;
            bestCorner = c;
          }
        }

        floatingTasksCornerRef.current = bestCorner;
        const sameCorner =
          floatingFreeTimeEnabledRef.current &&
          bestCorner === floatingCornerRef.current;
        const bestCoords = getCornerCoordinates(
          bestCorner,
          areaW,
          areaH,
          sameCorner ? 1 : 0
        );
        Animated.spring(floatingTasksPos, {
          toValue: bestCoords,
          useNativeDriver: false,
          bounciness: 6,
          speed: 16,
        }).start();

        if (movedDistance < 8) {
          handleOpenMyTasksModalRef.current();
        }
      },
      onPanResponderTerminate: () => {
        const areaW = calendarAreaSizeRef.current.width || 320;
        const areaH = calendarAreaSizeRef.current.height || 480;
        const sameCorner =
          floatingFreeTimeEnabledRef.current &&
          floatingTasksCornerRef.current === floatingCornerRef.current;
        const coords = getCornerCoordinates(
          floatingTasksCornerRef.current,
          areaW,
          areaH,
          sameCorner ? 1 : 0
        );
        Animated.spring(floatingTasksPos, {
          toValue: coords,
          useNativeDriver: false,
          bounciness: 6,
          speed: 16,
        }).start();
      },
      onShouldBlockNativeResponder: () => true,
    })
  ).current;

  // Auto-Builder State
  const [autoSearchQuery, setAutoSearchQuery] = useState('');
  const [desiredCourseIds, setDesiredCourseIds] = useState<string[]>([]);
  const [lockedEvents, setLockedEvents] = useState<ScheduleEvent[]>([]);
  const [lockTitle, setLockTitle] = useState('');
  const [lockDay, setLockDay] = useState<DayOfWeek>(0);
  const [lockStart, setLockStart] = useState('14');
  const [lockEnd, setLockEnd] = useState('17');
  const [generatedOptions, setGeneratedOptions] = useState<
    GeneratedScheduleOption[]
  >([]);
  const [hasRunAutoBuilder, setHasRunAutoBuilder] = useState(false);

  // Custom Event Form State
  const [customTitle, setCustomTitle] = useState('');
  const [customDay, setCustomDay] = useState<DayOfWeek>(0);
  const [customStart, setCustomStart] = useState('14');
  const [customEnd, setCustomEnd] = useState('17');
  const [customColor, setCustomColor] = useState(DEFAULT_COLOR_PALETTE[3]);
  // null = "Create New Group"
  const [customAssignedRelationKey, setCustomAssignedRelationKey] = useState<
    string | null
  >(null);
  const [groupDropdownOpen, setGroupDropdownOpen] = useState(false);

  // Feature 4: Tasks/Assignments Tracker ("מטלות") Form State
  const [taskTitle, setTaskTitle] = useState('');
  const [taskRelationKey, setTaskRelationKey] = useState<string | null>(null);
  const [taskDropdownOpen, setTaskDropdownOpen] = useState(false);
  const [taskDateStr, setTaskDateStr] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toFullDayMonthYear(d);
  });
  const [taskTimeStr, setTaskTimeStr] = useState('23:59');
  const [taskStartDateStr, setTaskStartDateStr] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskUrl, setTaskUrl] = useState('');

  // Feature 6: Clipboard & Text-Input Schedule Export/Import State
  const [backupBusy, setBackupBusy] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');

  // Load saved schedule data (courses, custom events, tasks, filters) from AsyncStorage on mount
  useEffect(() => {
    let isMounted = true;
    const loadPersistedSchedule = async () => {
      try {
        const savedJson = await AsyncStorage.getItem(ASYNC_STORAGE_KEY);
        if (savedJson && isMounted) {
          const parsed = JSON.parse(savedJson) as Partial<LocalBackupPayload>;
          if (Array.isArray(parsed.events)) {
            setEvents(parsed.events);
          }
          if (Array.isArray(parsed.tasks)) {
            setTasks(parsed.tasks);
          }
          if (Array.isArray(parsed.desiredCourseIds)) {
            setDesiredCourseIds(parsed.desiredCourseIds);
          }
          if (Array.isArray(parsed.lockedEvents)) {
            setLockedEvents(parsed.lockedEvents);
          }
          if (parsed.hiddenKeys && typeof parsed.hiddenKeys === 'object') {
            setHiddenKeys(parsed.hiddenKeys);
          }
          if (
            parsed.includedSpecialGroups &&
            typeof parsed.includedSpecialGroups === 'object'
          ) {
            setIncludedSpecialGroups((prev) => ({
              ...prev,
              ...parsed.includedSpecialGroups,
            }));
          }
          if (typeof parsed.autoOpenMoodleLogin === 'boolean') {
            setAutoOpenMoodleLogin(parsed.autoOpenMoodleLogin);
          }
          if (typeof parsed.autoOpenWebworkLogin === 'boolean') {
            setAutoOpenWebworkLogin(parsed.autoOpenWebworkLogin);
          }
          if (typeof parsed.moodleIcalUrl === 'string') {
            setMoodleIcalUrl(parsed.moodleIcalUrl);
          }
          if (typeof parsed.floatingFreeTime === 'boolean') {
            setFloatingFreeTime(parsed.floatingFreeTime);
          }
          if (typeof parsed.floatingMyTasks === 'boolean') {
            setFloatingMyTasks(parsed.floatingMyTasks);
          }
          if (
            typeof parsed.freeTimeDuration === 'number' &&
            parsed.freeTimeDuration >= 1 &&
            parsed.freeTimeDuration <= 8
          ) {
            setFreeTimeDuration(Math.round(parsed.freeTimeDuration));
          }
          if (typeof parsed.widgetShowTimeAxis === 'boolean') {
            setWidgetShowTimeAxis(parsed.widgetShowTimeAxis);
          }
          if (typeof parsed.widgetFitToLength === 'boolean') {
            setWidgetFitToLength(parsed.widgetFitToLength);
          }
          if (typeof parsed.myCoursesPinned === 'boolean') {
            setMyCoursesPinned(parsed.myCoursesPinned);
          }
          if (typeof parsed.groupTasksByCourse === 'boolean') {
            setGroupTasksByCourse(parsed.groupTasksByCourse);
          }
          if (Array.isArray(parsed.dismissedTaskIds)) {
            const loadedDismissed = Array.from(
              new Set(
                parsed.dismissedTaskIds
                  .filter((id): id is string => typeof id === 'string')
                  .map((id) => normalizeMoodleTaskId(id))
                  .filter(Boolean)
              )
            );
            setDismissedTaskIds(loadedDismissed);
          }
          if (Array.isArray(parsed.minimizedTaskIds)) {
            const loadedMinimized: Record<string, boolean> = {};
            for (const id of parsed.minimizedTaskIds) {
              if (typeof id === 'string' && id.trim()) {
                loadedMinimized[id] = true;
              }
            }
            setMinimizedTaskIds(loadedMinimized);
          }
          if (Array.isArray(parsed.expandedFutureTaskIds)) {
            const loadedExpandedFuture: Record<string, boolean> = {};
            for (const id of parsed.expandedFutureTaskIds) {
              if (typeof id === 'string' && id.trim()) {
                loadedExpandedFuture[id] = true;
              }
            }
            setExpandedFutureTaskIds(loadedExpandedFuture);
          }
          if (typeof parsed.showExamBar === 'boolean') {
            setShowExamBar(parsed.showExamBar);
          } else if (typeof parsed.hideExams === 'boolean') {
            setShowExamBar(!parsed.hideExams);
          } else if (typeof parsed.hideExamDatesBar === 'boolean') {
            setShowExamBar(!parsed.hideExamDatesBar);
          }
          if (typeof parsed.showExamsOnCalendar === 'boolean') {
            setShowExamsOnCalendar(parsed.showExamsOnCalendar);
          } else if (typeof parsed.hideExams === 'boolean') {
            setShowExamsOnCalendar(!parsed.hideExams);
          }
          if (
            parsed.examNameMode === 'number' ||
            parsed.examNameMode === 'name'
          ) {
            setExamNameMode(parsed.examNameMode);
          }
          if (typeof parsed.examColor === 'string') {
            const trimmed = parsed.examColor.trim();
            if (!trimmed) {
              setExamColor('');
              setExamColorInput(DEFAULT_EXAM_OUTLINE_COLOR);
            } else {
              const normExamCol = normalizeHexColor(trimmed);
              if (normExamCol) {
                setExamColor(normExamCol);
                setExamColorInput(normExamCol);
              }
            }
          } else if (typeof parsed.examBarColor === 'string') {
            const normLegacy = normalizeHexColor(parsed.examBarColor);
            if (
              normLegacy &&
              normLegacy.toUpperCase() !== LEGACY_DEFAULT_EXAM_BAR_COLOR
            ) {
              setExamColor(normLegacy);
              setExamColorInput(normLegacy);
            }
          }
          const loadedMode: PaletteMode = isValidPaletteMode(
            parsed.customPaletteMode
          )
            ? parsed.customPaletteMode
            : 'analog';
          setCustomPaletteMode(loadedMode);

          const loadedBaseHex =
            typeof parsed.customPaletteBaseHex === 'string'
              ? normalizeHexColor(parsed.customPaletteBaseHex) || ''
              : '';
          if (loadedBaseHex) {
            setCustomPaletteBaseHex(loadedBaseHex);
            setCustomPaletteInput(loadedBaseHex);
          }

          const loadedPaletteArr =
            Array.isArray(parsed.customPalette) &&
            parsed.customPalette.length === 8
              ? parsed.customPalette
              : loadedBaseHex
              ? generateCustomPaletteFromHex(loadedBaseHex, loadedMode)
              : null;
          if (loadedPaletteArr) {
            setCustomPalette(loadedPaletteArr);
          }

          const loadedEnabled =
            typeof parsed.customPaletteEnabled === 'boolean'
              ? parsed.customPaletteEnabled
              : Boolean(loadedPaletteArr);
          setCustomPaletteEnabled(loadedEnabled);

          if (loadedEnabled && loadedPaletteArr) {
            setCustomColor(
              loadedPaletteArr[getBaseColorSwatchIndex(loadedMode)] ||
                loadedPaletteArr[0]
            );
          }

          if (typeof parsed.primaryColor === 'string') {
            const normPrimary = normalizeHexColor(parsed.primaryColor);
            if (normPrimary) {
              setPrimaryColor(normPrimary);
              setPrimaryColorInput(normPrimary);
            }
          }
          if (isValidThemeMode(parsed.themeMode)) {
            setThemeMode(parsed.themeMode);
          }
          if (isValidCalendarSkin(parsed.calendarSkin)) {
            setCalendarSkin(parsed.calendarSkin);
          }
          if (isValidAppLanguage(parsed.appLanguage)) {
            setAppLanguage(parsed.appLanguage);
          }
          if (typeof parsed.widgetToken === 'string' && parsed.widgetToken.trim()) {
            setWidgetToken(parsed.widgetToken.trim());
          }
        }
      } catch (err) {
        console.warn('Failed to load schedule state from AsyncStorage:', err);
      } finally {
        if (isMounted) {
          setIsHydratingStorage(false);
        }
      }
    };

    loadPersistedSchedule();
    return () => {
      isMounted = false;
    };
  }, []);

  const buildLocalBackupPayload = (
    overrides?: Partial<LocalBackupPayload>
  ): LocalBackupPayload => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    events,
    tasks,
    dismissedTaskIds,
    minimizedTaskIds: Object.keys(minimizedTaskIds).filter(
      (id) => minimizedTaskIds[id]
    ),
    expandedFutureTaskIds: Object.keys(expandedFutureTaskIds).filter(
      (id) => expandedFutureTaskIds[id]
    ),
    showExamBar,
    showExamsOnCalendar,
    examNameMode,
    examColor,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    autoOpenWebworkLogin,
    moodleIcalUrl,
    floatingFreeTime,
    floatingMyTasks,
    freeTimeDuration,
    widgetShowTimeAxis,
    widgetFitToLength,
    myCoursesPinned,
    customPaletteEnabled,
    customPaletteBaseHex,
    customPaletteMode,
    customPalette: customPalette || undefined,
    primaryColor,
    themeMode,
    groupTasksByCourse,
    calendarSkin,
    appLanguage,
    widgetToken: widgetToken || undefined,
    ...overrides,
  });

  buildLocalBackupPayloadRef.current = buildLocalBackupPayload;

  // Save schedule data back to AsyncStorage whenever courses, custom events, tasks, or settings change
  useEffect(() => {
    if (isHydratingStorage) return;

    const persistSchedule = async () => {
      try {
        const payload = buildLocalBackupPayload();
        await AsyncStorage.setItem(ASYNC_STORAGE_KEY, JSON.stringify(payload));
        await refreshAllWidgets();
      } catch (err) {
        console.warn('Failed to save schedule state to AsyncStorage:', err);
      }
    };

    persistSchedule();
  }, [
    isHydratingStorage,
    events,
    tasks,
    dismissedTaskIds,
    minimizedTaskIds,
    expandedFutureTaskIds,
    showExamBar,
    showExamsOnCalendar,
    examNameMode,
    examColor,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    autoOpenWebworkLogin,
    moodleIcalUrl,
    floatingFreeTime,
    floatingMyTasks,
    freeTimeDuration,
    widgetShowTimeAxis,
    widgetFitToLength,
    myCoursesPinned,
    customPaletteEnabled,
    customPaletteBaseHex,
    customPaletteMode,
    customPalette,
    primaryColor,
    themeMode,
    groupTasksByCourse,
    calendarSkin,
    appLanguage,
    widgetToken,
  ]);

  // Refresh Android Home Screen Widgets on app launch/resume
  useEffect(() => {
    if (isHydratingStorage) return;
    refreshAllWidgets();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshAllWidgets();
      }
    });
    return () => {
      sub.remove();
    };
  }, [isHydratingStorage]);

  // Deep-link listener for `meatspoon://free-time` (triggered by the 1x1 FreeTimeWidget)
  const initialDeepLinkHandledRef = useRef<boolean>(false);
  useEffect(() => {
    if (isHydratingStorage) return;

    const handleDeepLinkUrl = (url?: string | null) => {
      if (!url) return;
      const lower = url.toLowerCase();
      if (lower.includes('free-time')) {
        handleOpenFreeTimeFinderRef.current();
      } else if (lower.includes('my-tasks')) {
        handleOpenMyTasksModalRef.current();
      }
    };

    if (!initialDeepLinkHandledRef.current) {
      initialDeepLinkHandledRef.current = true;
      Linking.getInitialURL()
        .then((initialUrl) => {
          handleDeepLinkUrl(initialUrl);
        })
        .catch(() => {});
    }

    const linkSub = Linking.addEventListener('url', (event) => {
      handleDeepLinkUrl(event.url);
    });

    return () => {
      linkSub.remove();
    };
  }, [isHydratingStorage]);

  // Feature 1: Automatic Startup Course Data Sync & Offline Caching
  useEffect(() => {
    let isMounted = true;

    const initCourseCatalog = async () => {
      try {
        // 1. Immediately hydrate from local cache if available for instant startup/offline access
        const cachedCourses = await loadCachedCheeseforkCatalog();
        if (isMounted && cachedCourses.length > 0) {
          setCatalog(cachedCourses);
        }

        // 2. Fetch latest live catalog in the background and update cache
        if (isMounted) {
          setLoadingLiveCatalog(true);
        }
        const { courses } = await syncCheeseforkCatalogWithCache();
        if (isMounted && courses.length > 0) {
          setCatalog(courses);
        }
      } catch (err) {
        // Offline with no cache yet: fail gracefully without crashing or showing blocking alerts
        console.warn(
          'Offline or unable to reach Cheesefork on startup; using cached catalog if available.',
          err
        );
      } finally {
        if (isMounted) {
          setLoadingLiveCatalog(false);
        }
      }
    };

    initCourseCatalog();
    return () => {
      isMounted = false;
    };
  }, []);

  // Automatically reconcile scheduled events in-place whenever live catalog data arrives or schedule hydrates
  useEffect(() => {
    if (isHydratingStorage || catalog.length === 0 || events.length === 0) {
      return;
    }
    const { updatedEvents, updatedCount } = reconcileScheduledEventsWithCatalog(
      events,
      catalog
    );
    if (updatedCount > 0) {
      setEvents(updatedEvents);
      setSelectedEvent((prev) =>
        prev ? updatedEvents.find((e) => e.id === prev.id) || prev : null
      );
    }
  }, [isHydratingStorage, catalog, events]);

  // Also ensure catalog is synced if user opens Courses or Auto-Builder and catalog is still empty
  useEffect(() => {
    if (
      (searchModalVisible || autoBuilderModalVisible) &&
      catalog.length === 0 &&
      !loadingLiveCatalog
    ) {
      handleSyncCheesefork(true);
    }
  }, [searchModalVisible, autoBuilderModalVisible]);

  // Clear highlight if all events for the highlighted course are removed
  useEffect(() => {
    if (
      highlightedKey &&
      !events.some((ev) => getEventRelationKey(ev) === highlightedKey)
    ) {
      setHighlightedKey(null);
    }
  }, [events, highlightedKey]);

  // Compute the 5 real-world dates (Sun - Thu) for the currently viewed week
  const currentWeekDates = useMemo(() => {
    return DAYS.map((_, dayIdx) => {
      const d = new Date(currentWeekSunday);
      d.setDate(currentWeekSunday.getDate() + dayIdx);
      return {
        date: d,
        dateISO: toLocalDateISO(d),
        shortLabel: toShortDayMonth(d),
      };
    });
  }, [currentWeekSunday]);

  const todayISO = toLocalDateISO(nowDate);
  const currentDecimalHour =
    nowDate.getHours() + nowDate.getMinutes() / 60 + nowDate.getSeconds() / 3600;
  const showCurrentTimeIndicator =
    currentDecimalHour >= START_HOUR && currentDecimalHour <= END_HOUR;
  const currentTimeTopPx = (currentDecimalHour - START_HOUR) * pixelsPerHour;
  const currentTimeFormatted = `${String(nowDate.getHours()).padStart(
    2,
    '0'
  )}:${String(nowDate.getMinutes()).padStart(2, '0')}`;

  // Shift current week forward or backward with smooth horizontal slide animation
  const shiftWeek = (deltaWeeks: number) => {
    const slideOutX = deltaWeeks > 0 ? -width * 0.45 : width * 0.45;
    const slideInStartX = deltaWeeks > 0 ? width * 0.45 : -width * 0.45;

    Animated.parallel([
      Animated.timing(weekSlideAnim, {
        toValue: slideOutX,
        duration: 130,
        useNativeDriver: true,
      }),
      Animated.timing(weekOpacityAnim, {
        toValue: 0.25,
        duration: 130,
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (calendarViewMode === 'month') {
        setCurrentMonthStart((prev) =>
          new Date(prev.getFullYear(), prev.getMonth() + deltaWeeks, 1)
        );
      } else {
        setCurrentWeekSunday((prev) => {
          const next = new Date(prev);
          next.setDate(prev.getDate() + deltaWeeks * 7);
          return next;
        });
      }

      weekSlideAnim.setValue(slideInStartX);
      Animated.parallel([
        Animated.spring(weekSlideAnim, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 5,
          speed: 18,
        }),
        Animated.timing(weekOpacityAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    });
  };
  shiftWeekRef.current = shiftWeek;

  // Jump calendar to the week containing a specific "YYYY-MM-DD" date
  const jumpToDateISO = (dateISO: string) => {
    const targetDate = parseISODateLocal(dateISO);
    setCalendarViewMode('week');
    setCurrentWeekSunday(getStartOfWeekSunday(targetDate));
    setCurrentMonthStart(
      new Date(targetDate.getFullYear(), targetDate.getMonth(), 1)
    );
  };

  // Collect all tracked/followed course IDs from user's schedule state (`events`, `desiredCourseIds`, and `tasks`)
  const trackedCourseIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ev of events) {
      if (ev.courseId) {
        ids.add(ev.courseId);
      } else if (ev.type !== 'Custom' && ev.title) {
        const byTitle = catalog.find(
          (c) => c.name.trim().toLowerCase() === ev.title.trim().toLowerCase()
        );
        if (byTitle) ids.add(byTitle.courseId);
      }
    }
    for (const cid of desiredCourseIds) {
      if (cid) ids.add(cid);
    }
    for (const tsk of tasks) {
      if (tsk.courseId) {
        ids.add(tsk.courseId);
      } else if (tsk.relationKey && tsk.relationKey.startsWith('course:')) {
        const rawCid = tsk.relationKey.slice('course:'.length).trim();
        if (rawCid) ids.add(rawCid);
      }
    }
    return Array.from(ids);
  }, [events, desiredCourseIds, tasks, catalog]);

  // Extract all exams (Moed A, Moed B, etc.) for tracked courses from the Cheesefork catalog
  const trackedExams = useMemo(() => {
    const examList: (CourseExam & { color: string })[] = [];
    const seenCourseIds = new Set<string>();
    for (const cid of trackedCourseIds) {
      const catalogCourse = catalog.find((c) =>
        doesCourseIdMatch(c.courseId, cid)
      );
      if (
        !catalogCourse ||
        !catalogCourse.exams ||
        seenCourseIds.has(catalogCourse.courseId)
      ) {
        continue;
      }
      seenCourseIds.add(catalogCourse.courseId);

      const courseEvent = events.find((e) =>
        doesCourseIdMatch(e.courseId, catalogCourse.courseId)
      );
      const color = courseEvent
        ? courseEvent.color
        : activeColorPalette[seenCourseIds.size % activeColorPalette.length] ||
          '#3B82F6';

      for (const ex of catalogCourse.exams) {
        examList.push({
          ...ex,
          color,
        });
      }
    }
    return examList.sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  }, [trackedCourseIds, catalog, events, activeColorPalette]);

  // Filter out past exams strictly before today (`dateISO < todayISO`) for the top exam dates strip
  const upcomingTrackedExams = useMemo(
    () => trackedExams.filter((ex) => ex.dateISO >= todayISO),
    [trackedExams, todayISO]
  );

  // Convert tracked exams that fall within the currently viewed week into ScheduleEvent blocks
  const currentWeekExamEvents = useMemo(() => {
    if (!showExamsOnCalendar) return [];
    const examEvents: ScheduleEvent[] = [];
    const fridayDate = new Date(currentWeekSunday);
    fridayDate.setDate(currentWeekSunday.getDate() + 5);
    const fridayISO = toLocalDateISO(fridayDate);

    for (const ex of trackedExams) {
      const displayLabel =
        examNameMode === 'name'
          ? ex.courseName || ex.courseId
          : ex.courseId || ex.courseName;
      // Match Sun - Thu columns directly
      const matchedDayIdx = currentWeekDates.findIndex(
        (wd) => wd.dateISO === ex.dateISO
      );

      if (matchedDayIdx !== -1) {
        examEvents.push({
          id: ex.id,
          courseId: ex.courseId,
          title: `📝 EXAM: ${displayLabel}`,
          type: 'Exam',
          lecturer: ex.moedLabel,
          location: `${ex.displayDate}`,
          day: matchedDayIdx as DayOfWeek,
          startHour: ex.startHour,
          endHour: ex.endHour,
          color: ex.color,
          examDateISO: ex.dateISO,
        });
      } else if (ex.dateISO === fridayISO) {
        // If an exam falls on Friday of the viewed week, display it in Thursday's column (leftmost in RTL) with a Friday tag
        examEvents.push({
          id: ex.id,
          courseId: ex.courseId,
          title: `📝 EXAM (Fri): ${displayLabel}`,
          type: 'Exam',
          lecturer: ex.moedLabel,
          location: `Fri ${ex.displayDate}`,
          day: 4,
          startHour: ex.startHour,
          endHour: ex.endHour,
          color: ex.color,
          examDateISO: ex.dateISO,
        });
      }
    }
    return examEvents;
  }, [
    trackedExams,
    currentWeekDates,
    currentWeekSunday,
    showExamsOnCalendar,
    examNameMode,
  ]);

  // Build unique active groups for the "My Courses" section, Custom Event group picker, and Task group picker
  const activeCourseItems = useMemo(() => {
    const map = new Map<
      string,
      {
        relationKey: string;
        courseId?: string;
        groupId?: string;
        title: string;
        color: string;
        typesSummary: string[];
        sessionCount: number;
        isHidden: boolean;
      }
    >();

    for (const ev of events) {
      const key = getEventRelationKey(ev);
      const badgeLabel =
        ev.type === 'Custom'
          ? ev.title
          : ev.groupId
          ? `${ev.type} ${ev.groupId}`
          : ev.type;

      if (!map.has(key)) {
        map.set(key, {
          relationKey: key,
          courseId: ev.courseId,
          groupId: ev.groupId,
          title: ev.courseId ? ev.title : ev.lecturer || ev.title,
          color: ev.color,
          typesSummary: [badgeLabel],
          sessionCount: 1,
          isHidden: Boolean(hiddenKeys[key]),
        });
      } else {
        const entry = map.get(key)!;
        entry.sessionCount += 1;
        if (!entry.typesSummary.includes(badgeLabel)) {
          entry.typesSummary.push(badgeLabel);
        }
      }
    }

    // Ensure courses/groups that only have synced Moodle/Webwork tasks also appear in "My Courses"
    let fallbackColorIdx = 0;
    for (const tsk of tasks) {
      if (!map.has(tsk.relationKey)) {
        const matchedEv = tsk.courseId
          ? events.find((e) => doesCourseIdMatch(e.courseId, tsk.courseId))
          : undefined;
        const assignedColor = matchedEv
          ? matchedEv.color
          : activeColorPalette[fallbackColorIdx++ % activeColorPalette.length];
        map.set(tsk.relationKey, {
          relationKey: tsk.relationKey,
          courseId: tsk.courseId,
          title: tsk.courseTitle || tsk.groupTitle || 'Course Tasks',
          color: assignedColor,
          typesSummary: [tsk.source ? `${tsk.source} Tasks` : 'Tasks'],
          sessionCount: 0,
          isHidden: Boolean(hiddenKeys[tsk.relationKey]),
        });
      }
    }

    return Array.from(map.values());
  }, [events, tasks, hiddenKeys, activeColorPalette]);

  // Helper to resolve the exact Course color for any task (matching its associated Course)
  const getTaskCourseColor = (tsk: CourseTask): string => {
    const byRelation = activeCourseItems.find(
      (item) => item.relationKey === tsk.relationKey
    );
    if (byRelation) return byRelation.color;

    if (tsk.courseId) {
      const byCourseId = activeCourseItems.find((item) =>
        doesCourseIdMatch(item.courseId, tsk.courseId)
      );
      if (byCourseId) return byCourseId.color;

      const evByCourse = events.find((e) =>
        doesCourseIdMatch(e.courseId, tsk.courseId)
      );
      if (evByCourse) return evByCourse.color;
    }

    return activeColorPalette[0];
  };

  // Helper to check if a task is marked DONE (completed) and compute active (incomplete) tasks
  const isTaskMarkedDone = (tsk: CourseTask): boolean =>
    dismissedTaskIds.includes(tsk.id) ||
    isTaskDismissed(tsk, dismissedTaskIds);

  const activeTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !dismissedTaskIds.includes(t.id) &&
          !isTaskDismissed(t, dismissedTaskIds)
      ),
    [tasks, dismissedTaskIds]
  );

  // Active tasks visible in the bottom "My Courses / Tasks" drawer, Floating My Tasks badge, and Spoon menu
  // (strictly excludes completed, dismissed, manually minimized "-", and unstarted future-start tasks)
  const visibleDrawerTasks = useMemo(() => {
    const nowMs = nowDate.getTime();
    return activeTasks.filter(
      (tsk) =>
        !isTaskEffectivelyMinimized(
          tsk,
          nowMs,
          minimizedTaskIds,
          expandedFutureTaskIds
        )
    );
  }, [activeTasks, nowDate, minimizedTaskIds, expandedFutureTaskIds]);

  // Compute active tasks falling within the currently viewed week (pinned at top of day column & on grid)
  const { currentWeekTasksByDay, currentWeekTaskEvents } = useMemo(() => {
    const byDay: Record<
      number,
      (CourseTask & { color: string; dayTag?: string })[]
    > = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
    };
    const taskGridEvents: ScheduleEvent[] = [];

    const fridayDate = new Date(currentWeekSunday);
    fridayDate.setDate(currentWeekSunday.getDate() + 5);
    const fridayISO = toLocalDateISO(fridayDate);

    const saturdayDate = new Date(currentWeekSunday);
    saturdayDate.setDate(currentWeekSunday.getDate() + 6);
    const saturdayISO = toLocalDateISO(saturdayDate);

    for (const tsk of activeTasks) {
      if (hiddenKeys[tsk.relationKey]) continue;

      const d = new Date(tsk.deadlineISO);
      if (isNaN(d.getTime())) continue;
      const taskDateISO = toLocalDateISO(d);
      const courseColor = getTaskCourseColor(tsk);

      let targetDayIdx = currentWeekDates.findIndex(
        (wd) => wd.dateISO === taskDateISO
      );
      let dayTag: string | undefined = undefined;

      if (targetDayIdx === -1) {
        if (taskDateISO === fridayISO) {
          targetDayIdx = 4;
          dayTag = 'Fri';
        } else if (taskDateISO === saturdayISO) {
          targetDayIdx = 4;
          dayTag = 'Sat';
        }
      }

      if (targetDayIdx !== -1) {
        byDay[targetDayIdx].push({
          ...tsk,
          color: courseColor,
          dayTag,
        });

        const dueDecHour = d.getHours() + d.getMinutes() / 60;
        // Render on time grid at due hour (clamped into visible 8:00-20:00 range if due during the day)
        if (dueDecHour >= START_HOUR && dueDecHour < END_HOUR) {
          const startH = Math.max(START_HOUR, Math.min(END_HOUR - 1, dueDecHour - 0.5));
          const endH = Math.min(END_HOUR, startH + 1);
          taskGridEvents.push({
            id: `cal-task-${tsk.id}`,
            taskId: tsk.id,
            courseId: tsk.courseId,
            groupId: tsk.relationKey.replace(/^custom:/, ''),
            title: `📌 ${tsk.title}`,
            type: 'Task',
            lecturer: tsk.courseTitle || tsk.groupTitle || 'Task Due',
            location: `${dayTag ? `${dayTag} ` : ''}Due ${formatHour(dueDecHour)}`,
            day: targetDayIdx as DayOfWeek,
            startHour: startH,
            endHour: endH,
            color: courseColor,
          });
        }
      }
    }

    return {
      currentWeekTasksByDay: byDay,
      currentWeekTaskEvents: taskGridEvents,
    };
  }, [
    activeTasks,
    hiddenKeys,
    currentWeekDates,
    currentWeekSunday,
    activeCourseItems,
    events,
  ]);

  // Feature 3: Tap-to-Create Custom Event on empty calendar slot
  const handleEmptySlotTap = (
    dayIndex: DayOfWeek,
    hourSlot: number,
    evt: GestureResponderEvent
  ) => {
    const locationY = evt.nativeEvent.locationY ?? 0;
    const isBottomHalf = locationY >= pixelsPerHour / 2;
    const startHour = isBottomHalf ? hourSlot + 0.5 : hourSlot;
    const endHour = Math.min(END_HOUR, startHour + 1);

    setCustomDay(dayIndex);
    setCustomStart(String(startHour));
    setCustomEnd(String(endHour));
    setGroupDropdownOpen(false);
    setCustomModalVisible(true);
  };

  // Feature 4: Tasks/Assignments Tracker ("מטלות") Creation & Removal
  const applyTaskPresetDays = (daysFromNow: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    setTaskDateStr(toFullDayMonthYear(d));
  };

  const handleOpenTaskModal = (defaultRelationKey?: string) => {
    if (activeCourseItems.length === 0) {
      Alert.alert(
        'No Active Course Groups',
        'Add a course or custom group to your schedule first so you can link a task (מטלה) to it.'
      );
      return;
    }
    const chosenKey =
      defaultRelationKey ||
      (taskRelationKey &&
      activeCourseItems.some((i) => i.relationKey === taskRelationKey)
        ? taskRelationKey
        : activeCourseItems[0].relationKey);
    setTaskRelationKey(chosenKey);
    setTaskDropdownOpen(false);
    setTaskModalVisible(true);
  };

  const handleAddTask = () => {
    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle) {
      Alert.alert('Missing Title', 'Please enter a task/assignment title (שם מטלה).');
      return;
    }
    const targetGroup =
      activeCourseItems.find((i) => i.relationKey === taskRelationKey) ||
      activeCourseItems[0];
    if (!targetGroup) {
      Alert.alert('Missing Course Group', 'Please select a course group for this task.');
      return;
    }

    // Parse DD/MM/YYYY or YYYY-MM-DD
    const dmyMatch = taskDateStr
      .trim()
      .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
    const ymdMatch = taskDateStr
      .trim()
      .match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);

    let year = 0;
    let month = 0;
    let day = 0;

    if (dmyMatch) {
      day = parseInt(dmyMatch[1], 10);
      month = parseInt(dmyMatch[2], 10);
      year = parseInt(dmyMatch[3], 10);
      if (year < 100) year += 2000;
    } else if (ymdMatch) {
      year = parseInt(ymdMatch[1], 10);
      month = parseInt(ymdMatch[2], 10);
      day = parseInt(ymdMatch[3], 10);
    } else {
      Alert.alert(
        'Invalid Date Format',
        'Please enter the deadline date as DD/MM/YYYY (e.g. 25/12/2026).'
      );
      return;
    }

    const timeMatch = taskTimeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
    const hours = timeMatch ? parseInt(timeMatch[1], 10) : 23;
    const minutes = timeMatch ? parseInt(timeMatch[2], 10) : 59;

    const deadlineDate = new Date(year, month - 1, day, hours, minutes, 0, 0);
    if (isNaN(deadlineDate.getTime())) {
      Alert.alert('Invalid Date', 'Could not parse deadline date/time.');
      return;
    }

    // Optional Start Date (DD/MM/YYYY or YYYY-MM-DD)
    let startISO: string | undefined = undefined;
    if (taskStartDateStr.trim()) {
      const sDmy = taskStartDateStr
        .trim()
        .match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
      const sYmd = taskStartDateStr
        .trim()
        .match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
      let sY = 0;
      let sM = 0;
      let sD = 0;
      if (sDmy) {
        sD = parseInt(sDmy[1], 10);
        sM = parseInt(sDmy[2], 10);
        sY = parseInt(sDmy[3], 10);
        if (sY < 100) sY += 2000;
      } else if (sYmd) {
        sY = parseInt(sYmd[1], 10);
        sM = parseInt(sYmd[2], 10);
        sD = parseInt(sYmd[3], 10);
      } else {
        Alert.alert(
          'Invalid Start Date',
          'Please enter the start date as DD/MM/YYYY (or leave empty).'
        );
        return;
      }
      const parsedStartDate = new Date(sY, sM - 1, sD, 0, 0, 0, 0);
      if (!isNaN(parsedStartDate.getTime())) {
        startISO = parsedStartDate.toISOString();
      }
    }

    const newTask: CourseTask = {
      id: `task-${Date.now()}`,
      relationKey: targetGroup.relationKey,
      courseId: targetGroup.courseId,
      courseTitle: targetGroup.title,
      groupTitle: targetGroup.title,
      title: trimmedTitle,
      startISO,
      deadlineISO: deadlineDate.toISOString(),
      description: taskDescription.trim() || undefined,
      url: taskUrl.trim() || undefined,
      source: 'Manual',
      createdAtISO: new Date().toISOString(),
    };

    setTasks((prev) =>
      [...prev, newTask].sort((a, b) =>
        a.deadlineISO.localeCompare(b.deadlineISO)
      )
    );
    setTaskTitle('');
    setTaskStartDateStr('');
    setTaskDescription('');
    setTaskUrl('');
    setTaskModalVisible(false);
  };

  const handleCompleteTask = (taskOrId: CourseTask | string) => {
    const rawId = typeof taskOrId === 'string' ? taskOrId : taskOrId.id;
    const stableDismissId = normalizeMoodleTaskId(rawId);
    const idsToAdd = Array.from(
      new Set([rawId, stableDismissId].filter(Boolean))
    );
    if (idsToAdd.length > 0) {
      setDismissedTaskIds((prev) =>
        Array.from(new Set([...prev, ...idsToAdd]))
      );
    }
    showToastNotification(t.toastTaskMarkedDone, 'success');
  };

  const handleUndoneTask = (taskOrId: CourseTask | string) => {
    const rawId = typeof taskOrId === 'string' ? taskOrId : taskOrId.id;
    const stableDismissId = normalizeMoodleTaskId(rawId);
    setDismissedTaskIds((prev) =>
      prev.filter(
        (id) =>
          id !== rawId &&
          id !== stableDismissId &&
          normalizeMoodleTaskId(id) !== stableDismissId
      )
    );
    showToastNotification(t.toastTaskRestoredActive, 'success');
  };

  const handleDeleteTask = (taskId: string) => {
    const stableDismissId = normalizeMoodleTaskId(taskId);
    if (stableDismissId) {
      setDismissedTaskIds((prev) =>
        prev.includes(stableDismissId) ? prev : [...prev, stableDismissId]
      );
    }
    setTasks((prev) =>
      prev.filter(
        (t) =>
          t.id !== taskId &&
          normalizeMoodleTaskId(t.id) !== stableDismissId
      )
    );
    setSelectedTask((prev) =>
      prev &&
      (prev.id === taskId ||
        normalizeMoodleTaskId(prev.id) === stableDismissId)
        ? null
        : prev
    );
  };

  const handleMoodleTasksSynced = (
    incomingTasks: CourseTask[],
    updatedDismissedIds?: string[]
  ) => {
    if (incomingTasks.length === 0) return;
    const baseDismissed = Array.isArray(updatedDismissedIds)
      ? updatedDismissedIds
      : dismissedTaskIds;
    const reconciled = reconcileMoodleTasksWithDismissed(
      tasks,
      incomingTasks,
      baseDismissed
    );
    setDismissedTaskIds(reconciled.updatedDismissedIds);
    setTasks(reconciled.mergedTasks);
  };

  // Non-blocking Toast helper (native ToastAndroid on Android + floating in-app toast banner)
  const showToastNotification = (
    message: string,
    variant: 'success' | 'warning'
  ) => {
    if (Platform.OS === 'android') {
      ToastAndroid.show(
        message,
        variant === 'warning' ? ToastAndroid.LONG : ToastAndroid.SHORT
      );
    }
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastBanner({ message, variant });
    toastTimerRef.current = setTimeout(() => {
      setToastBanner(null);
      toastTimerRef.current = null;
    }, 4500);
  };

  // Shared floating toast banner renderer (visible both on main screen and inside Settings modal)
  const renderFloatingToast = () => {
    if (!toastBanner) return null;
    return (
      <View
        style={[
          styles.floatingToastBanner,
          toastBanner.variant === 'warning'
            ? styles.floatingToastWarning
            : styles.floatingToastSuccess,
        ]}
      >
        <Text style={styles.floatingToastText}>{toastBanner.message}</Text>
        {toastBanner.variant === 'warning' && !settingsModalVisible && (
          <TouchableOpacity
            style={styles.floatingToastActionBtn}
            onPress={() => {
              setToastBanner(null);
              setSettingsModalVisible(true);
            }}
          >
            <Text style={styles.floatingToastActionText}>{t.toastSettingsAction}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const moodleSyncSharedProps = {
    events,
    catalog,
    tasks,
    dismissedTaskIds,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    autoOpenWebworkLogin,
    moodleIcalUrl,
    onChangeMoodleIcalUrl: setMoodleIcalUrl,
    isHydratingStorage,
    modalVisible: moodleModalVisible,
    onChangeModalVisible: setMoodleModalVisible,
    onCloseSettings: () => {
      setMoodleOptionsModalVisible(false);
      setSettingsModalVisible(false);
    },
    onTasksSynced: handleMoodleTasksSynced,
    onShowToast: showToastNotification,
    isDark: appTheme.isDark,
    primaryHeaderBg: appTheme.primaryHeaderBg,
    onPrimaryText: appTheme.onPrimaryText,
    onPrimarySubText: appTheme.onPrimarySubText,
    appLanguage,
    onOpenWebworkLogin: () => {
      if (Platform.OS !== 'web') {
        setWebworkSyncing(false);
        setWebworkCurrentUrl(WEBWORK_LOGIN_URL);
        setWebworkModalVisible(true);
      }
    },
  };

  // Silent background WebWork session expiration check on Android when user has WebWork tasks
  const [bgWebworkCheckActive, setBgWebworkCheckActive] = useState(true);
  const bgWebworkHandledRef = useRef(false);
  const firstWebworkTaskUrl = useMemo(() => {
    const wwTask = tasks.find(
      (t) =>
        t.source === 'Webwork' &&
        typeof t.url === 'string' &&
        isWebworkAuthenticatedUrl(t.url)
    );
    return wwTask?.url || null;
  }, [tasks]);

  const triggerBgWebworkExpiredNotice = () => {
    if (bgWebworkHandledRef.current) return;
    bgWebworkHandledRef.current = true;
    setBgWebworkCheckActive(false);

    if (autoOpenWebworkLogin) {
      setWebworkSyncing(false);
      setWebworkCurrentUrl(WEBWORK_LOGIN_URL);
      setWebworkModalVisible(true);
    } else {
      showToastNotification(
        t.webworkExpiredToast,
        'warning'
      );
    }
  };

  // WebView Webwork Task Sync Handlers (Moodle SSO -> Course -> Webwork Domain)
  const handleWebworkNavigationStateChange = (navState: WebViewNavigation) => {
    const url = navState.url || '';
    setWebworkCurrentUrl(url);

    if (navState.loading) return;

    const lower = url.toLowerCase();

    // 1. If the user is on Moodle (login, dashboard, or course page), DO NOT close or extract;
    //    inject only the navigation helper so LTI / target="_blank" Webwork links open in-place.
    if (lower.includes('moodle.technion')) {
      setWebworkSyncing(false);
      webworkWebViewRef.current?.injectJavaScript(
        WEBWORK_MOODLE_NAVIGATION_HELPER_SCRIPT
      );
      return;
    }

    // 2. ONLY when the WebView lands on a Webwork domain ("webwork.technion", "ww", "/webwork2"),
    //    inject the Webwork assignment extraction script.
    if (isWebworkAuthenticatedUrl(url)) {
      setWebworkSyncing(true);
      webworkWebViewRef.current?.injectJavaScript(WEBWORK_INJECTED_SYNC_SCRIPT);
    }
  };

  const handleWebworkWebViewMessage = async (event: WebViewMessageEvent) => {
    const rawData = event.nativeEvent.data;
    if (!rawData) return;

    setWebworkSyncing(false);

    let parsedPayload: any = null;
    try {
      parsedPayload = JSON.parse(rawData);
    } catch {
      parsedPayload = null;
    }

    const syncedTasks = parseWebworkSyncPayload(rawData, events, catalog);
    if (syncedTasks.length === 0) {
      if (parsedPayload && parsedPayload.manual) {
        Alert.alert(
          'Webwork Sync',
          'No open Webwork problem sets were found on this page yet. Navigate to your course problem sets page in Webwork and tap "Sync Now".'
        );
      }
      return;
    }

    let newlyAddedCount = 0;
    let updatedTasksSnapshot: CourseTask[] = tasks;

    setTasks((prev) => {
      const existingSignatures = new Set(
        prev.map(
          (t) =>
            `${t.title.trim().toLowerCase()}__${Math.floor(
              new Date(t.deadlineISO).getTime() / 60000
            )}`
        )
      );

      const merged = [...prev];
      for (const incoming of syncedTasks) {
        const sig = `${incoming.title.trim().toLowerCase()}__${Math.floor(
          new Date(incoming.deadlineISO).getTime() / 60000
        )}`;
        if (!existingSignatures.has(sig)) {
          existingSignatures.add(sig);
          merged.push(incoming);
          newlyAddedCount += 1;
        }
      }

      updatedTasksSnapshot = merged.sort((a, b) =>
        a.deadlineISO.localeCompare(b.deadlineISO)
      );
      return updatedTasksSnapshot;
    });

    // Explicitly persist the newly extracted Webwork tasks to AsyncStorage before closing
    try {
      const payload = buildLocalBackupPayload({ tasks: updatedTasksSnapshot });
      await AsyncStorage.setItem(ASYNC_STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn('Failed to persist Webwork tasks to AsyncStorage:', err);
    }

    // Close the Webwork WebView modal ONLY after tasks are extracted and saved
    setWebworkModalVisible(false);

    Alert.alert(
      '💻 Webwork Sync Successful',
      `Synced ${syncedTasks.length} open assignment(s) from Webwork (${newlyAddedCount} new added to your local schedule).`
    );
  };

  // Feature 6: PWA-Compatible Schedule Export/Import via Clipboard & TextInput
  const handleExportLocalState = async () => {
    try {
      setBackupBusy(true);
      const payload = buildLocalBackupPayload();

      const jsonText = JSON.stringify(payload, null, 2);
      await Clipboard.setStringAsync(jsonText);

      showToastNotification(
        t.toastBackupCopied,
        'success'
      );
      Alert.alert(
        t.alertBackupCopiedTitle,
        t.alertBackupCopiedBody
      );
    } catch (err: any) {
      Alert.alert(
        t.alertExportErrorTitle,
        err?.message || 'Failed to copy schedule backup JSON to clipboard.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const applyBackupPayloadToState = async (
    parsed: Partial<LocalBackupPayload>
  ): Promise<LocalBackupPayload> => {
    const incomingEvents = Array.isArray(parsed.events) ? parsed.events : [];
    const incomingTasks = Array.isArray(parsed.tasks) ? parsed.tasks : [];
    const incomingDesired = Array.isArray(parsed.desiredCourseIds)
      ? parsed.desiredCourseIds
      : [];
    const incomingLocked = Array.isArray(parsed.lockedEvents)
      ? parsed.lockedEvents
      : [];
    const nextHiddenKeys =
      parsed.hiddenKeys && typeof parsed.hiddenKeys === 'object'
        ? parsed.hiddenKeys
        : {};
    const nextSpecialGroups =
      parsed.includedSpecialGroups &&
      typeof parsed.includedSpecialGroups === 'object'
        ? { ...includedSpecialGroups, ...parsed.includedSpecialGroups }
        : includedSpecialGroups;
    const nextAutoOpenMoodle =
      typeof parsed.autoOpenMoodleLogin === 'boolean'
        ? parsed.autoOpenMoodleLogin
        : autoOpenMoodleLogin;
    const nextAutoOpenWebwork =
      typeof parsed.autoOpenWebworkLogin === 'boolean'
        ? parsed.autoOpenWebworkLogin
        : autoOpenWebworkLogin;
    const nextMoodleIcalUrl =
      typeof parsed.moodleIcalUrl === 'string'
        ? parsed.moodleIcalUrl
        : moodleIcalUrl;
    const nextFloatingFreeTime =
      typeof parsed.floatingFreeTime === 'boolean'
        ? parsed.floatingFreeTime
        : floatingFreeTime;
    const nextFloatingMyTasks =
      typeof parsed.floatingMyTasks === 'boolean'
        ? parsed.floatingMyTasks
        : floatingMyTasks;
    const nextFreeTimeDuration =
      typeof parsed.freeTimeDuration === 'number' &&
      parsed.freeTimeDuration >= 1 &&
      parsed.freeTimeDuration <= 8
        ? Math.round(parsed.freeTimeDuration)
        : freeTimeDuration;
    const nextWidgetShowTimeAxis =
      typeof parsed.widgetShowTimeAxis === 'boolean'
        ? parsed.widgetShowTimeAxis
        : widgetShowTimeAxis;
    const nextWidgetFitToLength =
      typeof parsed.widgetFitToLength === 'boolean'
        ? parsed.widgetFitToLength
        : widgetFitToLength;
    const nextMyCoursesPinned =
      typeof parsed.myCoursesPinned === 'boolean'
        ? parsed.myCoursesPinned
        : myCoursesPinned;
    const nextGroupTasksByCourse =
      typeof parsed.groupTasksByCourse === 'boolean'
        ? parsed.groupTasksByCourse
        : groupTasksByCourse;
    const nextDismissedTaskIds = Array.isArray(parsed.dismissedTaskIds)
      ? Array.from(
          new Set(
            parsed.dismissedTaskIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => normalizeMoodleTaskId(id))
              .filter(Boolean)
          )
        )
      : dismissedTaskIds;
    const nextMinimizedTaskIdsList = Array.isArray(parsed.minimizedTaskIds)
      ? Array.from(
          new Set(
            parsed.minimizedTaskIds.filter(
              (id): id is string => typeof id === 'string' && Boolean(id.trim())
            )
          )
        )
      : Object.keys(minimizedTaskIds).filter((id) => minimizedTaskIds[id]);
    const nextMinimizedTaskIdsMap: Record<string, boolean> = {};
    for (const id of nextMinimizedTaskIdsList) {
      nextMinimizedTaskIdsMap[id] = true;
    }
    const nextExpandedFutureTaskIdsList = Array.isArray(
      parsed.expandedFutureTaskIds
    )
      ? Array.from(
          new Set(
            parsed.expandedFutureTaskIds.filter(
              (id): id is string => typeof id === 'string' && Boolean(id.trim())
            )
          )
        )
      : Object.keys(expandedFutureTaskIds).filter(
          (id) => expandedFutureTaskIds[id]
        );
    const nextExpandedFutureTaskIdsMap: Record<string, boolean> = {};
    for (const id of nextExpandedFutureTaskIdsList) {
      nextExpandedFutureTaskIdsMap[id] = true;
    }
    const nextShowExamBar =
      typeof parsed.showExamBar === 'boolean'
        ? parsed.showExamBar
        : typeof parsed.hideExams === 'boolean'
        ? !parsed.hideExams
        : typeof parsed.hideExamDatesBar === 'boolean'
        ? !parsed.hideExamDatesBar
        : showExamBar;
    const nextShowExamsOnCalendar =
      typeof parsed.showExamsOnCalendar === 'boolean'
        ? parsed.showExamsOnCalendar
        : typeof parsed.hideExams === 'boolean'
        ? !parsed.hideExams
        : showExamsOnCalendar;
    const nextExamNameMode: ExamNameMode =
      parsed.examNameMode === 'number' || parsed.examNameMode === 'name'
        ? parsed.examNameMode
        : examNameMode;
    const nextExamColor = (() => {
      if (typeof parsed.examColor === 'string') {
        const trimmed = parsed.examColor.trim();
        if (!trimmed) return '';
        return normalizeHexColor(trimmed) || examColor;
      }
      if (typeof parsed.examBarColor === 'string') {
        const normLegacy = normalizeHexColor(parsed.examBarColor);
        if (
          normLegacy &&
          normLegacy.toUpperCase() !== LEGACY_DEFAULT_EXAM_BAR_COLOR
        ) {
          return normLegacy;
        }
        return '';
      }
      return examColor;
    })();
    const filteredIncomingTasks = incomingTasks;

    const nextPrimaryColor =
      typeof parsed.primaryColor === 'string'
        ? normalizeHexColor(parsed.primaryColor) || primaryColor
        : primaryColor;
    const nextThemeMode: ThemeMode = isValidThemeMode(parsed.themeMode)
      ? parsed.themeMode
      : themeMode;
    const nextCalendarSkin: CalendarSkin = isValidCalendarSkin(
      parsed.calendarSkin
    )
      ? parsed.calendarSkin
      : calendarSkin;
    const nextAppLanguage: AppLanguage = isValidAppLanguage(parsed.appLanguage)
      ? parsed.appLanguage
      : appLanguage;
    const nextWidgetToken =
      typeof parsed.widgetToken === 'string' && parsed.widgetToken.trim()
        ? parsed.widgetToken.trim()
        : widgetToken;

    // Backwards-compatible restoration of Color/Palette settings
    const hasPaletteFields =
      typeof parsed.customPaletteEnabled === 'boolean' ||
      typeof parsed.customPaletteBaseHex === 'string' ||
      isValidPaletteMode(parsed.customPaletteMode) ||
      (Array.isArray(parsed.customPalette) &&
        parsed.customPalette.length === 8);

    let nextCustomPaletteMode = customPaletteMode;
    let nextCustomPaletteBaseHex = customPaletteBaseHex;
    let nextCustomPalette = customPalette;
    let nextCustomPaletteEnabled = customPaletteEnabled;

    if (hasPaletteFields) {
      nextCustomPaletteMode = isValidPaletteMode(parsed.customPaletteMode)
        ? parsed.customPaletteMode
        : 'analog';

      const parsedBase =
        typeof parsed.customPaletteBaseHex === 'string'
          ? normalizeHexColor(parsed.customPaletteBaseHex) || ''
          : '';

      const parsedExplicitPalette =
        Array.isArray(parsed.customPalette) &&
        parsed.customPalette.length === 8 &&
        parsed.customPalette.every((c) => typeof c === 'string')
          ? parsed.customPalette
          : null;

      nextCustomPaletteEnabled =
        typeof parsed.customPaletteEnabled === 'boolean'
          ? parsed.customPaletteEnabled
          : Boolean(parsedExplicitPalette || parsedBase);

      if (nextCustomPaletteEnabled) {
        const baseForGeneration =
          parsedBase ||
          (parsedExplicitPalette &&
            normalizeHexColor(
              parsedExplicitPalette[
                getBaseColorSwatchIndex(nextCustomPaletteMode)
              ]
            )) ||
          DEFAULT_COLOR_PALETTE[0];
        nextCustomPaletteBaseHex = baseForGeneration;
        nextCustomPalette =
          parsedExplicitPalette ||
          generateCustomPaletteFromHex(
            baseForGeneration,
            nextCustomPaletteMode
          );
      } else {
        nextCustomPaletteBaseHex = parsedBase;
        nextCustomPalette = parsedBase
          ? parsedExplicitPalette ||
            generateCustomPaletteFromHex(parsedBase, nextCustomPaletteMode)
          : parsedExplicitPalette;
      }
    }

    const appliedEvents = (() => {
      if (!hasPaletteFields) return incomingEvents;
      if (nextCustomPaletteEnabled && nextCustomPalette) {
        const paletteSet = new Set(
          nextCustomPalette.map((c) => c.toUpperCase())
        );
        const nonExamEvents = incomingEvents.filter((e) => e.type !== 'Exam');
        const alreadyUsesPalette =
          nonExamEvents.length === 0 ||
          nonExamEvents.some((e) =>
            paletteSet.has((e.color || '').toUpperCase())
          );
        return alreadyUsesPalette
          ? incomingEvents
          : remapEventsToPalette(incomingEvents, nextCustomPalette);
      }
      return incomingEvents;
    })();

    setEvents(appliedEvents);
    setTasks(filteredIncomingTasks);
    setDismissedTaskIds(nextDismissedTaskIds);
    setMinimizedTaskIds(nextMinimizedTaskIdsMap);
    setExpandedFutureTaskIds(nextExpandedFutureTaskIdsMap);
    setShowExamBar(nextShowExamBar);
    setShowExamsOnCalendar(nextShowExamsOnCalendar);
    setExamNameMode(nextExamNameMode);
    setExamColor(nextExamColor);
    setExamColorInput(nextExamColor || DEFAULT_EXAM_OUTLINE_COLOR);
    setDesiredCourseIds(incomingDesired);
    setLockedEvents(incomingLocked);
    setHiddenKeys(nextHiddenKeys);
    setIncludedSpecialGroups(nextSpecialGroups);
    setAutoOpenMoodleLogin(nextAutoOpenMoodle);
    setAutoOpenWebworkLogin(nextAutoOpenWebwork);
    setMoodleIcalUrl(nextMoodleIcalUrl);
    setFloatingFreeTime(nextFloatingFreeTime);
    setFloatingMyTasks(nextFloatingMyTasks);
    setFreeTimeDuration(nextFreeTimeDuration);
    setWidgetShowTimeAxis(nextWidgetShowTimeAxis);
    setWidgetFitToLength(nextWidgetFitToLength);
    setMyCoursesPinned(nextMyCoursesPinned);
    setGroupTasksByCourse(nextGroupTasksByCourse);
    setCustomPaletteEnabled(nextCustomPaletteEnabled);
    setCustomPaletteMode(nextCustomPaletteMode);
    setCustomPaletteBaseHex(nextCustomPaletteBaseHex);
    setCustomPaletteInput(nextCustomPaletteBaseHex || '#3B82F6');
    setCustomPalette(nextCustomPalette);
    setPrimaryColor(nextPrimaryColor);
    setPrimaryColorInput(nextPrimaryColor);
    setThemeMode(nextThemeMode);
    setCalendarSkin(nextCalendarSkin);
    setAppLanguage(nextAppLanguage);
    if (nextWidgetToken) {
      setWidgetToken(nextWidgetToken);
    }

    if (nextCustomPaletteEnabled && nextCustomPalette) {
      setCustomColor(
        nextCustomPalette[getBaseColorSwatchIndex(nextCustomPaletteMode)] ||
          nextCustomPalette[0]
      );
    } else if (hasPaletteFields && !nextCustomPaletteEnabled) {
      setCustomColor(DEFAULT_COLOR_PALETTE[3]);
    }

    const restoredPayload = buildLocalBackupPayloadRef.current({
      events: appliedEvents,
      tasks: filteredIncomingTasks,
      dismissedTaskIds: nextDismissedTaskIds,
      minimizedTaskIds: nextMinimizedTaskIdsList,
      expandedFutureTaskIds: nextExpandedFutureTaskIdsList,
      showExamBar: nextShowExamBar,
      showExamsOnCalendar: nextShowExamsOnCalendar,
      examNameMode: nextExamNameMode,
      examColor: nextExamColor,
      desiredCourseIds: incomingDesired,
      lockedEvents: incomingLocked,
      hiddenKeys: nextHiddenKeys,
      includedSpecialGroups: nextSpecialGroups,
      autoOpenMoodleLogin: nextAutoOpenMoodle,
      autoOpenWebworkLogin: nextAutoOpenWebwork,
      moodleIcalUrl: nextMoodleIcalUrl,
      floatingFreeTime: nextFloatingFreeTime,
      floatingMyTasks: nextFloatingMyTasks,
      freeTimeDuration: nextFreeTimeDuration,
      widgetShowTimeAxis: nextWidgetShowTimeAxis,
      widgetFitToLength: nextWidgetFitToLength,
      myCoursesPinned: nextMyCoursesPinned,
      customPaletteEnabled: nextCustomPaletteEnabled,
      customPaletteBaseHex: nextCustomPaletteBaseHex,
      customPaletteMode: nextCustomPaletteMode,
      customPalette: nextCustomPalette || undefined,
      primaryColor: nextPrimaryColor,
      themeMode: nextThemeMode,
      groupTasksByCourse: nextGroupTasksByCourse,
      calendarSkin: nextCalendarSkin,
      appLanguage: nextAppLanguage,
      widgetToken: nextWidgetToken || undefined,
    });
    await AsyncStorage.setItem(
      ASYNC_STORAGE_KEY,
      JSON.stringify(restoredPayload)
    );
    await refreshAllWidgets();
    return restoredPayload;
  };

  // Listen to Firebase Auth state changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (!user) {
        isInitialCloudSyncDoneRef.current = false;
        isApplyingCloudDataRef.current = false;
        hasPendingLocalChangesRef.current = false;
        if (cloudSyncDebounceRef.current) {
          clearTimeout(cloudSyncDebounceRef.current);
          cloudSyncDebounceRef.current = null;
        }
        setCloudSyncStatus('idle');
      }
    });
    return () => unsubscribe();
  }, []);

  // On Sign-In / Login: Check if users/{uid} exists in Firestore -> download or upload initial local data
  useEffect(() => {
    if (isHydratingStorage || !currentUser) return;

    let isCancelled = false;
    const performInitialCloudSync = async () => {
      isInitialCloudSyncDoneRef.current = false;
      setCloudSyncStatus('syncing');
      try {
        const cloudData = await fetchUserScheduleFromCloud(currentUser.uid);
        if (isCancelled) return;

        if (
          cloudData &&
          (Array.isArray(cloudData.events) || Array.isArray(cloudData.tasks))
        ) {
          isApplyingCloudDataRef.current = true;
          await applyBackupPayloadToState(cloudData);
          if (!isCancelled) {
            setCloudSyncStatus('synced');
          }
        } else {
          // First-time user in Firestore: automatically upload current local AsyncStorage data
          const localPayload = buildLocalBackupPayloadRef.current();
          await saveUserScheduleToCloud(currentUser.uid, localPayload);
          if (!isCancelled) {
            setCloudSyncStatus('synced');
          }
        }
      } catch (err) {
        console.warn('Initial cloud sync failed (offline fallback active):', err);
        if (!isCancelled) {
          setCloudSyncStatus('offline');
        }
      } finally {
        if (!isCancelled) {
          isInitialCloudSyncDoneRef.current = true;
        }
      }
    };

    performInitialCloudSync();
    return () => {
      isCancelled = true;
    };
  }, [currentUser?.uid, isHydratingStorage]);

  // Auto-Save on Changes: 2-second debounced Firestore push whenever signed-in user modifies schedule/tasks/settings
  useEffect(() => {
    if (isHydratingStorage || !currentUser) return;
    if (!isInitialCloudSyncDoneRef.current) return;

    if (isApplyingCloudDataRef.current) {
      isApplyingCloudDataRef.current = false;
      return;
    }

    hasPendingLocalChangesRef.current = true;
    setCloudSyncStatus('syncing');

    if (cloudSyncDebounceRef.current) {
      clearTimeout(cloudSyncDebounceRef.current);
    }

    const uid = currentUser.uid;
    cloudSyncDebounceRef.current = setTimeout(async () => {
      try {
        const latestPayload = buildLocalBackupPayloadRef.current();
        await saveUserScheduleToCloud(uid, latestPayload);
        hasPendingLocalChangesRef.current = false;
        setCloudSyncStatus('synced');
      } catch (err) {
        console.warn('Cloud auto-save failed (offline mode):', err);
        setCloudSyncStatus('offline');
      }
    }, 2000);

    return () => {
      if (cloudSyncDebounceRef.current) {
        clearTimeout(cloudSyncDebounceRef.current);
      }
    };
  }, [
    isHydratingStorage,
    currentUser?.uid,
    events,
    tasks,
    dismissedTaskIds,
    minimizedTaskIds,
    expandedFutureTaskIds,
    showExamBar,
    showExamsOnCalendar,
    examNameMode,
    examColor,
    desiredCourseIds,
    lockedEvents,
    hiddenKeys,
    includedSpecialGroups,
    autoOpenMoodleLogin,
    autoOpenWebworkLogin,
    moodleIcalUrl,
    floatingFreeTime,
    floatingMyTasks,
    freeTimeDuration,
    widgetShowTimeAxis,
    widgetFitToLength,
    myCoursesPinned,
    customPaletteEnabled,
    customPaletteBaseHex,
    customPaletteMode,
    customPalette,
    primaryColor,
    themeMode,
    groupTasksByCourse,
    calendarSkin,
    appLanguage,
    widgetToken,
  ]);

  // Auto-generate a unique widgetToken for signed-in users once initial cloud sync finishes
  useEffect(() => {
    if (isHydratingStorage || !currentUser) return;
    if (!isInitialCloudSyncDoneRef.current) return;
    if (!widgetToken) {
      setWidgetToken(generateWidgetToken());
    }
  }, [isHydratingStorage, currentUser?.uid, cloudSyncStatus, widgetToken]);

  // Helper to ensure widgetToken exists and immediately sync the sanitized display-only feed to `widgetFeeds/{widgetToken}`
  const syncWidgetFeedNow = async (overrideToken?: string): Promise<string> => {
    let activeToken = (overrideToken || widgetToken || '').trim();
    if (!activeToken) {
      activeToken = generateWidgetToken();
      setWidgetToken(activeToken);
    }
    try {
      setIosWidgetSyncing(true);
      const feed = buildSanitizedWidgetFeed({
        events,
        hiddenKeys,
        calendarSkin,
        primaryColor,
        themeMode,
        appLanguage,
      });
      await saveWidgetFeedToCloud(activeToken, feed);
    } catch (err) {
      console.warn('Failed to write sanitized widget feed:', err);
    } finally {
      setIosWidgetSyncing(false);
    }
    return activeToken;
  };

  // Automatically sync sanitized display-only feed to `widgetFeeds/{widgetToken}` when schedule or appearance changes
  const widgetFeedSyncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  useEffect(() => {
    if (isHydratingStorage || !widgetToken) return;
    if (widgetFeedSyncDebounceRef.current) {
      clearTimeout(widgetFeedSyncDebounceRef.current);
    }
    const tokenSnapshot = widgetToken;
    widgetFeedSyncDebounceRef.current = setTimeout(() => {
      const feed = buildSanitizedWidgetFeed({
        events,
        hiddenKeys,
        calendarSkin,
        primaryColor,
        themeMode,
        appLanguage,
      });
      saveWidgetFeedToCloud(tokenSnapshot, feed).catch((err) =>
        console.warn('Background widget feed sync failed:', err)
      );
    }, 1800);

    return () => {
      if (widgetFeedSyncDebounceRef.current) {
        clearTimeout(widgetFeedSyncDebounceRef.current);
      }
    };
  }, [
    isHydratingStorage,
    widgetToken,
    events,
    hiddenKeys,
    calendarSkin,
    primaryColor,
    themeMode,
    appLanguage,
  ]);

  const handleOpenIosWidgetModal = () => {
    setIosWidgetHelpOpen(false);
    setIosWidgetModalVisible(true);
    syncWidgetFeedNow();
  };

  const handleDownloadIosWidgetScript = async () => {
    const activeToken = await syncWidgetFeedNow();
    const code = generateScriptableWidgetCode(FIREBASE_PROJECT_ID, activeToken);
    const downloaded = downloadScriptableFileWeb(code, 'MeatSpoon.js');
    if (downloaded) {
      showToastNotification(t.iosWidgetDownloadedToast, 'success');
    } else {
      await Clipboard.setStringAsync(code);
      showToastNotification(t.iosWidgetCopiedToast, 'success');
    }
  };

  const handleCopyIosWidgetScript = async () => {
    const activeToken = await syncWidgetFeedNow();
    const code = generateScriptableWidgetCode(FIREBASE_PROJECT_ID, activeToken);
    await Clipboard.setStringAsync(code);
    showToastNotification(t.iosWidgetCopiedToast, 'success');
  };

  const handleGoogleSignIn = async () => {
    try {
      setAuthBusy(true);
      await signInWithGoogle();
      showToastNotification(t.toastSignedInGoogle, 'success');
    } catch (err: any) {
      const code = String(err?.code || '');
      const isCancelled =
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/cancelled' ||
        code === 'SIGN_IN_CANCELLED' ||
        code === '12501';
      if (!isCancelled) {
        console.warn('Google Sign-In error:', err);
        showToastNotification(t.toastGoogleSignInFailed, 'warning');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      setAuthBusy(true);
      if (cloudSyncDebounceRef.current) {
        clearTimeout(cloudSyncDebounceRef.current);
        cloudSyncDebounceRef.current = null;
      }
      await signOutFromGoogle();
      showToastNotification(t.toastSignedOutCloud, 'success');
    } catch (err) {
      console.warn('Sign-Out error:', err);
      showToastNotification(t.toastSignOutFailed, 'warning');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualCloudSyncNow = async () => {
    if (!currentUser) return;
    try {
      if (cloudSyncDebounceRef.current) {
        clearTimeout(cloudSyncDebounceRef.current);
        cloudSyncDebounceRef.current = null;
      }
      setCloudSyncStatus('syncing');

      if (hasPendingLocalChangesRef.current) {
        const latestPayload = buildLocalBackupPayloadRef.current();
        await saveUserScheduleToCloud(currentUser.uid, latestPayload);
        hasPendingLocalChangesRef.current = false;
      } else {
        const cloudData = await fetchUserScheduleFromCloud(currentUser.uid);
        if (
          cloudData &&
          (Array.isArray(cloudData.events) || Array.isArray(cloudData.tasks))
        ) {
          isApplyingCloudDataRef.current = true;
          await applyBackupPayloadToState(cloudData);
        } else {
          await saveUserScheduleToCloud(
            currentUser.uid,
            buildLocalBackupPayloadRef.current()
          );
        }
      }

      setCloudSyncStatus('synced');
      if (widgetToken) {
        const feed = buildSanitizedWidgetFeed({
          events,
          hiddenKeys,
          calendarSkin,
          primaryColor,
          themeMode,
          appLanguage,
        });
        saveWidgetFeedToCloud(widgetToken, feed).catch((err) =>
          console.warn('Widget feed sync failed:', err)
        );
      }
      showToastNotification(t.toastCloudScheduleSynced, 'success');
    } catch (err) {
      console.warn('Manual cloud sync failed:', err);
      setCloudSyncStatus('offline');
      showToastNotification(t.toastOfflineSavedLocally, 'warning');
    }
  };

  const handleLoadBackupFromText = async () => {
    const rawText = importJsonText.trim();
    if (!rawText) {
      Alert.alert(
        t.alertInvalidBackupTitle,
        t.alertPasteBackupPrompt
      );
      return;
    }

    try {
      setBackupBusy(true);
      const parsed = JSON.parse(rawText) as Partial<LocalBackupPayload>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        (!Array.isArray(parsed.events) && !Array.isArray(parsed.tasks))
      ) {
        throw new Error('Missing valid schedule or tasks arrays.');
      }

      const restoredPayload = await applyBackupPayloadToState(parsed);

      setImportJsonText('');
      setBackupModalVisible(false);

      showToastNotification(t.toastBackupRestored, 'success');
      Alert.alert(
        t.alertBackupLoadedTitle,
        t.alertBackupLoadedBody(
          restoredPayload.events.length,
          restoredPayload.tasks.length
        )
      );
    } catch {
      Alert.alert(
        t.alertInvalidBackupTitle,
        t.alertInvalidBackupBody
      );
    } finally {
      setBackupBusy(false);
    }
  };

  // Feature 2: "Free Time" Spontaneous Finder ("יש לי זמן פנוי")
  // Automatically includes ALL session components (lectures, tutorials/recitations, labs)
  // of every followed course, even if the user only follows a single lecture or tutorial.
  const computeSpontaneousEventsForCatalog = (
    activeCatalog: CourseCatalogItem[],
    refDate: Date,
    durationHours: number = freeTimeDuration
  ): SpontaneousEventItem[] => {
    const currentDay = refDate.getDay(); // 0 = Sun .. 6 = Sat
    const currentDecHour = refDate.getHours() + refDate.getMinutes() / 60;
    const safeDuration = Math.max(1, Math.min(8, Math.round(durationHours || 2)));
    const windowEndHour = currentDecHour + safeDuration;

    const results: SpontaneousEventItem[] = [];
    const seenKeys = new Set<string>();

    // Resolve all followed catalog courses (matched by courseId, 6/8-digit variants, or course title)
    const followedCoursesMap = new Map<string, CourseCatalogItem>();
    for (const cid of trackedCourseIds) {
      const matched = activeCatalog.find((c) =>
        doesCourseIdMatch(c.courseId, cid)
      );
      if (matched) {
        followedCoursesMap.set(matched.courseId, matched);
      }
    }
    for (const ev of events) {
      if (ev.type === 'Custom' && !ev.courseId) continue;
      const matched = activeCatalog.find(
        (c) =>
          doesCourseIdMatch(c.courseId, ev.courseId) ||
          (ev.title &&
            c.name.trim().toLowerCase() === ev.title.trim().toLowerCase())
      );
      if (matched) {
        followedCoursesMap.set(matched.courseId, matched);
      }
    }

    // 1. For every followed course, inspect ALL associated session types (Lecture, Tutorial, Lab)
    for (const course of followedCoursesMap.values()) {
      const userEvForCourse = events.find(
        (e) =>
          doesCourseIdMatch(e.courseId, course.courseId) ||
          (e.title &&
            e.title.trim().toLowerCase() === course.name.trim().toLowerCase())
      );
      const color = userEvForCourse
        ? userEvForCourse.color
        : activeColorPalette[0];

      // Include all session types (Lectures, Tutorials/Recitations, Labs);
      // apply special group filters per session type, falling back to unfiltered groups
      // of that type if filters would otherwise hide all tutorials/lectures.
      const sessionTypes: Array<'Lecture' | 'Tutorial' | 'Lab'> = [
        'Lecture',
        'Tutorial',
        'Lab',
      ];
      const candidateGroups: CourseCatalogItem['groups'] = [];
      for (const sType of sessionTypes) {
        const groupsOfType = course.groups.filter((g) => g.type === sType);
        if (groupsOfType.length === 0) continue;
      const allowedOfType = groupsOfType.filter((g) =>
        isGroupAllowedByFilters(g.groupId, includedSpecialGroups)
      );
      candidateGroups.push(...allowedOfType);
      }

      const mergedGroups = mergeIdenticalCourseGroups(candidateGroups);

      for (const grp of mergedGroups) {
        for (const sess of grp.sessions) {
          if (
            sess.day === currentDay &&
            sess.startHour >= currentDecHour &&
            sess.startHour <= windowEndHour
          ) {
            const dedupeKey = `${course.courseId}-${grp.type}-${grp.groupId}-${sess.day}-${sess.startHour}`;
            if (seenKeys.has(dedupeKey)) continue;
            seenKeys.add(dedupeKey);

            const minsUntil = Math.max(
              0,
              Math.round((sess.startHour - currentDecHour) * 60)
            );
            results.push({
              key: dedupeKey,
              courseId: course.courseId,
              courseName: course.name,
              type: grp.type,
              groupId: grp.groupId,
              lecturer: grp.lecturer,
              location: sess.location || 'TBA',
              startHour: sess.startHour,
              endHour: sess.endHour,
              minutesUntilStart: minsUntil,
              color,
            });
          }
        }
      }
    }

    // 2. Also check events directly in the user's schedule state (in case offline with no catalog)
    for (const ev of events) {
      if (ev.type === 'Custom' || ev.type === 'Exam' || ev.type === 'Task') {
        continue;
      }
      if (
        ev.day === currentDay &&
        ev.startHour >= currentDecHour &&
        ev.startHour <= windowEndHour
      ) {
        const matchedCatalogCourse = activeCatalog.find((c) =>
          doesCourseIdMatch(c.courseId, ev.courseId)
        );
        const canonicalCid =
          matchedCatalogCourse?.courseId || ev.courseId || ev.title;
        const dedupeKey = `${canonicalCid}-${ev.type}-${ev.groupId || ''}-${
          ev.day
        }-${ev.startHour}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        const minsUntil = Math.max(
          0,
          Math.round((ev.startHour - currentDecHour) * 60)
        );
        results.push({
          key: dedupeKey,
          courseId: ev.courseId || '',
          courseName: ev.title,
          type: ev.type,
          groupId: ev.groupId || '—',
          lecturer: ev.lecturer || 'TBA',
          location: ev.location || 'TBA',
          startHour: ev.startHour,
          endHour: ev.endHour,
          minutesUntilStart: minsUntil,
          color: ev.color,
        });
      }
    }

    results.sort((a, b) => a.minutesUntilStart - b.minutesUntilStart);
    return results;
  };

  const handleOpenFreeTimeFinder = async () => {
    const now = new Date();
    setFreeTimeCheckedAt(now);

    let activeCatalog = catalog;
    if (activeCatalog.length === 0) {
      const cached = await loadCachedCheeseforkCatalog();
      if (cached.length > 0) {
        activeCatalog = cached;
        setCatalog(cached);
      } else {
        handleSyncCheesefork(true);
      }
    }

    setSpontaneousEvents(computeSpontaneousEventsForCatalog(activeCatalog, now));
    setFreeTimeModalVisible(true);
  };
  handleOpenFreeTimeFinderRef.current = handleOpenFreeTimeFinder;

  // Re-compute Free Time results automatically if catalog finishes loading while modal is open
  useEffect(() => {
    if (!freeTimeModalVisible || !freeTimeCheckedAt) return;
    setSpontaneousEvents(
      computeSpontaneousEventsForCatalog(
        catalog,
        freeTimeCheckedAt,
        freeTimeDuration
      )
    );
  }, [
    freeTimeModalVisible,
    catalog,
    events,
    trackedCourseIds,
    includedSpecialGroups,
    freeTimeDuration,
  ]);

  // Handle Single Tap (Highlight) vs Double Tap (Visibility Toggle: isHidden) on "My Courses" items
  const handleMyCourseItemPress = (relationKey: string) => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 280;

    if (
      lastTapRef.current.key === relationKey &&
      now - lastTapRef.current.time < DOUBLE_TAP_DELAY
    ) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { key: '', time: 0 };

      setHiddenKeys((prev) => ({
        ...prev,
        [relationKey]: !prev[relationKey],
      }));
    } else {
      lastTapRef.current = { key: relationKey, time: now };
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = setTimeout(() => {
        setHighlightedKey((prev) => (prev === relationKey ? null : relationKey));
        singleTapTimerRef.current = null;
      }, DOUBLE_TAP_DELAY);
    }
  };

  // Toggle Special Group Filter Chip
  const toggleSpecialGroupFilter = (filterId: string) => {
    setIncludedSpecialGroups((prev) => ({
      ...prev,
      [filterId]: !prev[filterId],
    }));
  };

  // Fetch, parse & cache https://sap.cheesefork.cf/courses_2026_200.min.js with offline fallback
  // and update existing scheduled events in-place (locations/instructors) without re-adding deleted sessions
  const handleSyncCheesefork = async (silent = false) => {
    try {
      setLoadingLiveCatalog(true);
      const { courses: syncedCourses, fromCache } =
        await syncCheeseforkCatalogWithCache(true);
      setCatalog(syncedCourses);

      const { updatedEvents, updatedCount } =
        reconcileScheduledEventsWithCatalog(events, syncedCourses);

      if (updatedCount > 0) {
        setEvents(updatedEvents);
        setSelectedEvent((prev) =>
          prev ? updatedEvents.find((e) => e.id === prev.id) || prev : null
        );

        const nextPayload = buildLocalBackupPayloadRef.current({
          events: updatedEvents,
        });
        await AsyncStorage.setItem(
          ASYNC_STORAGE_KEY,
          JSON.stringify(nextPayload)
        );
        if (currentUser) {
          saveUserScheduleToCloud(currentUser.uid, nextPayload).catch((err) =>
            console.warn('Cloud sync after Cheesefork reconcile failed:', err)
          );
        }
      }
      await refreshAllWidgets();

      if (!silent) {
        if (fromCache) {
          Alert.alert(
            t.alertLoadedOfflineCacheTitle,
            t.alertLoadedOfflineCacheBody(syncedCourses.length)
          );
        } else {
          Alert.alert(
            t.alertCheeseforkSyncedTitle,
            t.alertCheeseforkSyncedBody(syncedCourses.length, updatedCount)
          );
        }
      }
    } catch (err: any) {
      if (!silent) {
        Alert.alert(
          t.alertSyncErrorTitle,
          err?.message || 'Could not fetch Cheesefork JS course data.'
        );
      }
    } finally {
      setLoadingLiveCatalog(false);
    }
  };

  // Feature 6: Custom Palette Generator (Analog / Golden Angle / Balanced Polychromatic)
  const remapEventsToPalette = (
    sourceEvents: ScheduleEvent[],
    nextPalette: string[]
  ): ScheduleEvent[] => {
    if (!nextPalette || nextPalette.length === 0) return sourceEvents;
    const keyColorMap = new Map<string, string>();
    let colorCounter = 0;
    return sourceEvents.map((ev) => {
      if (ev.type === 'Exam') return ev;
      const key = getEventRelationKey(ev);
      if (!keyColorMap.has(key)) {
        keyColorMap.set(key, nextPalette[colorCounter % nextPalette.length]);
        colorCounter += 1;
      }
      return {
        ...ev,
        color: keyColorMap.get(key)!,
      };
    });
  };

  const applyPaletteToScheduleEvents = (
    nextPalette: string[],
    modeForBase: PaletteMode = customPaletteMode
  ) => {
    if (!nextPalette || nextPalette.length === 0) return;
    setEvents((prev) => remapEventsToPalette(prev, nextPalette));
    setCustomColor(
      nextPalette[getBaseColorSwatchIndex(modeForBase)] || nextPalette[0]
    );
  };

  const handleApplyCustomPaletteBase = (
    rawHex: string,
    modeOverride?: PaletteMode,
    showFeedback = true
  ) => {
    const modeToUse = modeOverride || customPaletteMode;
    setCustomPaletteInput(rawHex);
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) {
      if (showFeedback) {
        showToastNotification(
          'Please enter a valid HEX color (e.g. #3B82F6).',
          'warning'
        );
      }
      return;
    }
    const generated = generateCustomPaletteFromHex(normalized, modeToUse);
    if (!generated || generated.length !== 8) return;

    setCustomPaletteEnabled(true);
    setCustomPaletteMode(modeToUse);
    setCustomPaletteBaseHex(normalized);
    setCustomPaletteInput(normalized);
    setCustomPalette(generated);
    applyPaletteToScheduleEvents(generated, modeToUse);
    if (showFeedback) {
      showToastNotification(
        `Applied ${PALETTE_MODE_OPTIONS.find((m) => m.id === modeToUse)?.label || 'custom'} palette from ${normalized}`,
        'success'
      );
    }
  };

  const handleSelectPaletteMode = (nextMode: PaletteMode) => {
    setCustomPaletteMode(nextMode);
    const effectiveBase =
      normalizeHexColor(customPaletteInput) ||
      normalizeHexColor(customPaletteBaseHex) ||
      DEFAULT_COLOR_PALETTE[0];
    const generated = generateCustomPaletteFromHex(effectiveBase, nextMode);
    if (!generated || generated.length !== 8) return;

    setCustomPaletteEnabled(true);
    setCustomPaletteBaseHex(effectiveBase);
    setCustomPaletteInput(effectiveBase);
    setCustomPalette(generated);
    applyPaletteToScheduleEvents(generated, nextMode);
  };

  const handleToggleCustomPaletteEnabled = (enabled: boolean) => {
    if (!enabled) {
      setCustomPaletteEnabled(false);
      applyPaletteToScheduleEvents(DEFAULT_COLOR_PALETTE, customPaletteMode);
      showToastNotification('Switched to default 8-color palette', 'success');
      return;
    }
    const effectiveBase =
      normalizeHexColor(customPaletteInput) ||
      normalizeHexColor(customPaletteBaseHex) ||
      DEFAULT_COLOR_PALETTE[0];
    handleApplyCustomPaletteBase(effectiveBase, customPaletteMode, true);
  };

  const handleCustomPaletteTextChange = (text: string) => {
    setCustomPaletteInput(text);
    const cleaned = text.trim().replace(/^#/, '');
    if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
      const normalized = `#${cleaned.toUpperCase()}`;
      const generated = generateCustomPaletteFromHex(
        normalized,
        customPaletteMode
      );
      if (generated && generated.length === 8) {
        setCustomPaletteEnabled(true);
        setCustomPaletteBaseHex(normalized);
        setCustomPalette(generated);
        applyPaletteToScheduleEvents(generated, customPaletteMode);
      }
    }
  };

  const handleResetCustomPalette = () => {
    setCustomPaletteEnabled(false);
    setCustomPaletteBaseHex('');
    setCustomPaletteMode('analog');
    setCustomPalette(null);
    setCustomPaletteInput('#3B82F6');
    applyPaletteToScheduleEvents(DEFAULT_COLOR_PALETTE, 'analog');
    showToastNotification('Reset to default 8-color palette', 'success');
  };

  // Feature: Primary App Color & Theme Mode handlers
  const handleApplyPrimaryColor = (rawHex: string, showFeedback = true) => {
    setPrimaryColorInput(rawHex);
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) {
      if (showFeedback) {
        showToastNotification(
          'Please enter a valid HEX color (e.g. #1E2436).',
          'warning'
        );
      }
      return;
    }
    setPrimaryColor(normalized);
    setPrimaryColorInput(normalized);
    if (showFeedback) {
      showToastNotification(`Primary color updated to ${normalized}`, 'success');
    }
  };

  const handlePrimaryColorTextChange = (text: string) => {
    setPrimaryColorInput(text);
    const cleaned = text.trim().replace(/^#/, '');
    if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
      const normalized = `#${cleaned.toUpperCase()}`;
      setPrimaryColor(normalized);
    }
  };

  const handleResetPrimaryColor = () => {
    setPrimaryColor(DEFAULT_PRIMARY_COLOR);
    setPrimaryColorInput(DEFAULT_PRIMARY_COLOR);
    showToastNotification(
      `Reset primary color to default (${DEFAULT_PRIMARY_COLOR})`,
      'success'
    );
  };

  // Feature: Exam Color Customization handlers (controls BOTH top Exam Bar & calendar Exam Card outlines)
  const handleApplyExamBarColor = (rawHex: string, showFeedback = true) => {
    setExamColorInput(rawHex);
    const normalized = normalizeHexColor(rawHex);
    if (!normalized) {
      if (showFeedback) {
        showToastNotification(
          'Please enter a valid HEX color (e.g. #DC2626).',
          'warning'
        );
      }
      return;
    }
    setExamColor(normalized);
    setExamColorInput(normalized);
    if (showFeedback) {
      showToastNotification(t.toastExamBarColorUpdated(normalized), 'success');
    }
  };

  const handleExamBarColorTextChange = (text: string) => {
    setExamColorInput(text);
    const cleaned = text.trim().replace(/^#/, '');
    if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
      const normalized = `#${cleaned.toUpperCase()}`;
      setExamColor(normalized);
    }
  };

  const handleResetExamBarColor = () => {
    setExamColor('');
    setExamColorInput(DEFAULT_EXAM_OUTLINE_COLOR);
    showToastNotification(
      t.toastExamBarColorReset(DEFAULT_EXAM_OUTLINE_COLOR),
      'success'
    );
  };

  const examBarResolvedColors = useMemo(() => {
    const customHex = examColor ? normalizeHexColor(examColor) : null;
    const outline = customHex || DEFAULT_EXAM_OUTLINE_COLOR;
    const outlineLight = isLightColor(outline);
    return {
      isCustom: Boolean(customHex),
      outline,
      swatchBg: outline,
      swatchBorder: adjustHexLightness(outline, outlineLight ? -0.25 : 0.25),
      // Neutral/theme pill fill so `examColor` styles ONLY the pill outline/border
      pillBg: appTheme.isDark ? appTheme.cardBg : '#FFFFFF',
      pillText: appTheme.isDark ? appTheme.textPrimary : '#111827',
      activePillBg: appTheme.isDark ? appTheme.surfaceBg : '#F3F4F6',
      activePillText: appTheme.isDark ? '#FFFFFF' : '#000000',
    };
  }, [examColor, appTheme]);

  // Shared Exam Color Picker controls rendered inside both the unified Exams modal & Appearance Exam Color modal
  const renderExamColorPickerControls = () => (
    <View style={styles.settingsPaletteContainer}>
      <View style={styles.settingsPaletteInputRow}>
        <BaseColorPicker
          color={
            normalizeHexColor(examColorInput) ||
            examBarResolvedColors.outline ||
            DEFAULT_EXAM_OUTLINE_COLOR
          }
          onSelectColor={(pickedHex) =>
            handleApplyExamBarColor(pickedHex, false)
          }
        />
        <TextInput
          style={styles.settingsPaletteHexInput}
          value={examColorInput}
          onChangeText={handleExamBarColorTextChange}
          placeholder={DEFAULT_EXAM_OUTLINE_COLOR}
          placeholderTextColor={appTheme.textMuted}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
        />
        <TouchableOpacity
          style={styles.settingsPaletteApplyBtn}
          onPress={() => handleApplyExamBarColor(examColorInput, true)}
        >
          <Text style={styles.settingsPaletteApplyBtnText}>{t.btnApply}</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.settingsPaletteTapHint}>{t.colorCircleTapHint}</Text>

      {examBarResolvedColors.isCustom && (
        <TouchableOpacity
          style={[
            styles.settingsPaletteResetBtn,
            { alignSelf: 'flex-start', marginTop: 4 },
          ]}
          onPress={handleResetExamBarColor}
        >
          <Text style={styles.settingsPaletteResetText}>
            {t.btnResetToDefault}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  // Precompute Monthly View weeks, active non-minimized tasks, and exam events (including Fridays)
  const monthViewData = useMemo(() => {
    const year = currentMonthStart.getFullYear();
    const month = currentMonthStart.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const gridStartSunday = getStartOfWeekSunday(firstOfMonth);

    const tasksByISO: Record<
      string,
      (CourseTask & { resolvedColor: string; dueHHMM: string })[]
    > = {};

    for (const tsk of visibleDrawerTasks) {
      if (hiddenKeys[tsk.relationKey]) continue;
      const d = new Date(tsk.deadlineISO);
      if (Number.isNaN(d.getTime())) continue;
      const iso = toLocalDateISO(d);
      const dueHHMM = `${String(d.getHours()).padStart(2, '0')}:${String(
        d.getMinutes()
      ).padStart(2, '0')}`;
      const resolvedColor = getTaskCourseColor(tsk);
      if (!tasksByISO[iso]) {
        tasksByISO[iso] = [];
      }
      tasksByISO[iso].push({
        ...tsk,
        resolvedColor,
        dueHHMM,
      });
    }

    for (const iso of Object.keys(tasksByISO)) {
      tasksByISO[iso].sort((a, b) =>
        a.deadlineISO.localeCompare(b.deadlineISO)
      );
    }

    const examsByISO: Record<string, (CourseExam & { color: string })[]> = {};
    if (showExamsOnCalendar) {
      for (const ex of trackedExams) {
        if (!ex.dateISO) continue;
        if (hiddenKeys[`course:${ex.courseId}`]) continue;
        const matchedHiddenCourseEv = events.find(
          (e) =>
            doesCourseIdMatch(e.courseId, ex.courseId) &&
            hiddenKeys[getEventRelationKey(e)]
        );
        if (matchedHiddenCourseEv) continue;

        if (!examsByISO[ex.dateISO]) {
          examsByISO[ex.dateISO] = [];
        }
        examsByISO[ex.dateISO].push(ex);
      }
      for (const iso of Object.keys(examsByISO)) {
        examsByISO[iso].sort(
          (a, b) => a.startHour - b.startHour || a.endHour - b.endHour
        );
      }
    }

    const weeks: {
      weekKey: string;
      days: {
        date: Date;
        dateISO: string;
        dayOfMonth: number;
        inCurrentMonth: boolean;
      }[];
    }[] = [];

    const cursor = new Date(gridStartSunday);
    while (cursor <= lastOfMonth || weeks.length < 5) {
      const weekDays: {
        date: Date;
        dateISO: string;
        dayOfMonth: number;
        inCurrentMonth: boolean;
      }[] = [];
      for (let dIdx = 0; dIdx < 7; dIdx++) {
        const cellDate = new Date(cursor);
        cellDate.setDate(cursor.getDate() + dIdx);
        weekDays.push({
          date: cellDate,
          dateISO: toLocalDateISO(cellDate),
          dayOfMonth: cellDate.getDate(),
          inCurrentMonth: cellDate.getMonth() === month,
        });
      }
      weeks.push({
        weekKey: weekDays[0].dateISO,
        days: weekDays,
      });
      cursor.setDate(cursor.getDate() + 7);
      if (weeks.length >= 6 || cursor > lastOfMonth) {
        break;
      }
    }

    return { weeks, tasksByISO, examsByISO };
  }, [
    currentMonthStart,
    visibleDrawerTasks,
    trackedExams,
    showExamsOnCalendar,
    hiddenKeys,
    events,
    activeColorPalette,
  ]);

  const handleToggleCalendarViewMode = () => {
    setCalendarViewMode((prev) => {
      if (prev === 'week') {
        setCurrentMonthStart(
          new Date(
            currentWeekSunday.getFullYear(),
            currentWeekSunday.getMonth(),
            1
          )
        );
        return 'month';
      }
      return 'week';
    });
  };

  const toggleExpandCourse = (courseId: string) => {
    setExpandedCourseId((prev) => (prev === courseId ? null : courseId));
  };

  const startPeekSchedulePreview = (preview: {
    courseId: string;
    courseName: string;
    group: CourseCatalogItem['groups'][0];
    baseColor: string;
  }) => {
    peekAnimSessionIdRef.current += 1;
    isPeekingRef.current = true;
    setIsPeekingSchedule(true);
    setPeekGroupPreview(preview);
    peekAnim.stopAnimation();
    Animated.timing(peekAnim, {
      toValue: 1,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const stopPeekSchedulePreview = (immediate = false) => {
    if (!isPeekingRef.current && !immediate) {
      return;
    }
    const animId = ++peekAnimSessionIdRef.current;
    isPeekingRef.current = false;
    setIsPeekingSchedule(false);
    peekAnim.stopAnimation();

    if (immediate) {
      peekAnim.setValue(0);
      setPeekGroupPreview(null);
      return;
    }

    Animated.timing(peekAnim, {
      toValue: 0,
      duration: 170,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (peekAnimSessionIdRef.current === animId && !isPeekingRef.current) {
        if (!finished) {
          peekAnim.setValue(0);
        }
        setPeekGroupPreview(null);
      }
    });
  };

  // Safety guards so press-and-hold "Peek on Schedule" can never get stuck transparent or half-faded
  useEffect(() => {
    if (!searchModalVisible && (isPeekingRef.current || peekGroupPreview)) {
      stopPeekSchedulePreview(true);
    }
  }, [searchModalVisible, peekGroupPreview]);

  useEffect(() => {
    if (!peekGroupPreview) return;

    // Auto-scroll Weekly Schedule grid so the previewed group's session(s) are clearly visible in the viewport
    if (isPeekingSchedule && peekGroupPreview.group.sessions.length > 0) {
      const minStart = Math.max(
        START_HOUR,
        Math.min(...peekGroupPreview.group.sessions.map((s) => s.startHour))
      );
      const maxEnd = Math.min(
        END_HOUR,
        Math.max(...peekGroupPreview.group.sessions.map((s) => s.endHour))
      );
      const midPx = ((minStart + maxEnd) / 2 - START_HOUR) * pixelsPerHour;
      const viewportH = Math.max(240, (calendarAreaSize.height || 460) - 56);
      const targetScrollY = Math.max(0, midPx - viewportH / 2);
      requestAnimationFrame(() => {
        calendarGridScrollRef.current?.scrollTo({
          y: targetScrollY,
          animated: false,
        });
      });
    }

    if (!isPeekingSchedule) return;

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        stopPeekSchedulePreview(true);
      }
    });

    return () => {
      appStateSub.remove();
    };
  }, [
    isPeekingSchedule,
    peekGroupPreview,
    pixelsPerHour,
    calendarAreaSize.height,
  ]);

  // Check whether a specific (possibly merged) course group is currently in the user's schedule
  const isCourseGroupAdded = (
    courseId: string,
    group: CourseCatalogItem['groups'][0]
  ): boolean => {
    const rawIds = group.rawGroupIds || [];
    return events.some((e) => {
      if (!doesCourseIdMatch(e.courseId, courseId) || e.type !== group.type) {
        return false;
      }
      if (e.groupId === group.groupId) return true;
      const cleanEventGroup = (e.groupId || '').replace(/[\[\]]/g, '').trim();
      return rawIds.includes(cleanEventGroup);
    });
  };

  // Active recurring weekly schedule events used for overlap / conflict checks
  const activeWeeklyScheduleEvents = useMemo(
    () =>
      events.filter(
        (e) =>
          e.type !== 'Exam' &&
          e.type !== 'Task' &&
          !hiddenKeys[getEventRelationKey(e)]
      ),
    [events, hiddenKeys]
  );

  // Strict time-range overlap check (`startA < endB && startB < endA`; exact boundary touches are NOT conflicts)
  const doesSessionConflictWithSchedule = (
    day: DayOfWeek,
    startHour: number,
    endHour: number,
    ignoreGroup?: {
      courseId: string;
      type: CourseCatalogItem['groups'][0]['type'];
      groupId: string;
      rawGroupIds?: string[];
    }
  ): boolean => {
    return activeWeeklyScheduleEvents.some((ev) => {
      if (ev.day !== day) return false;
      if (ignoreGroup) {
        const sameCourseAndType =
          doesCourseIdMatch(ev.courseId, ignoreGroup.courseId) &&
          ev.type === ignoreGroup.type;
        if (sameCourseAndType) {
          if (ev.groupId === ignoreGroup.groupId) return false;
          const cleanEvGroup = (ev.groupId || '')
            .replace(/[\[\]]/g, '')
            .trim();
          if ((ignoreGroup.rawGroupIds || []).includes(cleanEvGroup)) {
            return false;
          }
        }
      }
      return (
        startHour < ev.endHour - CONFLICT_TIME_EPS &&
        ev.startHour < endHour - CONFLICT_TIME_EPS
      );
    });
  };

  const hasCourseGroupScheduleConflict = (
    group: CourseCatalogItem['groups'][0]
  ): boolean =>
    group.sessions.some((s) =>
      doesSessionConflictWithSchedule(s.day, s.startHour, s.endHour)
    );

  // Persistent Toggle: Add or Remove a Course Group without confirmation alerts or duplicates
  const toggleCourseGroup = (
    course: CourseCatalogItem,
    group: CourseCatalogItem['groups'][0],
    defaultColor: string
  ) => {
    const alreadyAdded = isCourseGroupAdded(course.courseId, group);
    const rawIds = group.rawGroupIds || [];

    const matchesGroupEvent = (e: ScheduleEvent) => {
      if (!doesCourseIdMatch(e.courseId, course.courseId) || e.type !== group.type) {
        return false;
      }
      if (e.groupId === group.groupId) return true;
      const cleanEventGroup = (e.groupId || '').replace(/[\[\]]/g, '').trim();
      return rawIds.includes(cleanEventGroup);
    };

    if (alreadyAdded) {
      setEvents((prev) => prev.filter((e) => !matchesGroupEvent(e)));
    } else {
      const existingCourseEvent = events.find(
        (e) => e.courseId === course.courseId
      );
      const syncedColor = existingCourseEvent
        ? existingCourseEvent.color
        : defaultColor;

      setEvents((prev) => {
        const filtered = prev.filter((e) => !matchesGroupEvent(e));
        const newInstances: ScheduleEvent[] = group.sessions.map((s, idx) => ({
          id: `${course.courseId}-${group.type}-${group.groupId}-${s.day}-${s.startHour}-${idx}`,
          courseId: course.courseId,
          title: course.name,
          type: group.type,
          groupId: group.groupId,
          lecturer: group.lecturer,
          location: s.location,
          day: s.day,
          startHour: s.startHour,
          endHour: s.endHour,
          color: syncedColor,
        }));
        return [...filtered, ...newInstances];
      });
    }
  };

  // Option 1: Remove ONLY the tapped event instance
  const deleteSingleEventInstance = (eventId: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    setSelectedEvent(null);
  };

  // Option 2: Remove ALL related events sharing the same courseId or custom groupId
  const deleteAllRelatedEvents = (targetEvent: ScheduleEvent) => {
    const targetKey = getEventRelationKey(targetEvent);
    setEvents((prev) =>
      prev.filter((e) => getEventRelationKey(e) !== targetKey)
    );
    if (highlightedKey === targetKey) {
      setHighlightedKey(null);
    }
    setSelectedEvent(null);
  };

  // Color Sync — Apply new color to ALL related events sharing the same course/group relation key
  const updateEventColor = (targetEvent: ScheduleEvent, newColor: string) => {
    const targetKey = getEventRelationKey(targetEvent);
    setEvents((prev) =>
      prev.map((e) =>
        getEventRelationKey(e) === targetKey ? { ...e, color: newColor } : e
      )
    );
    setSelectedEvent((prev) => (prev ? { ...prev, color: newColor } : null));
  };

  // Custom Event Creation with explicit "Create New Group" vs existing group assignment
  const handleAddCustomEvent = () => {
    const start = timeValueToDecimalHour(customStart);
    const end = timeValueToDecimalHour(customEnd);
    const trimmedTitle = customTitle.trim();
    if (!trimmedTitle || isNaN(start) || isNaN(end) || end <= start) {
      Alert.alert(
        'Invalid Input',
        'Please enter a valid title and ensure End Time is after Start Time.'
      );
      return;
    }

    const assignedGroup = activeCourseItems.find(
      (item) => item.relationKey === customAssignedRelationKey
    );

    let eventCourseId: string | undefined = undefined;
    let eventGroupId: string;
    let eventColor: string;
    let groupDisplayName: string;

    if (assignedGroup) {
      eventCourseId = assignedGroup.courseId;
      eventGroupId =
        assignedGroup.groupId ||
        assignedGroup.relationKey.replace(/^custom:/, '');
      eventColor = assignedGroup.color;
      groupDisplayName = assignedGroup.title;
    } else {
      eventCourseId = undefined;
      eventGroupId = `custom-group-${Date.now()}`;
      eventColor = customColor;
      groupDisplayName = trimmedTitle;
    }

    const customEv: ScheduleEvent = {
      id: `custom-ev-${Date.now()}`,
      courseId: eventCourseId,
      groupId: eventGroupId,
      title: trimmedTitle,
      type: 'Custom',
      lecturer: groupDisplayName,
      location: 'Custom',
      day: customDay,
      startHour: start,
      endHour: end,
      color: eventColor,
    };

    setEvents((prev) => [...prev, customEv]);
    setCustomTitle('');
    setCustomAssignedRelationKey(null);
    setGroupDropdownOpen(false);
    setCustomModalVisible(false);
  };

  // Auto-Builder: Toggle desired course selection
  const toggleDesiredCourse = (courseId: string) => {
    setDesiredCourseIds((prev) =>
      prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId]
    );
    setHasRunAutoBuilder(false);
  };

  // Auto-Builder: Add a mandatory locked event block
  const handleAddLockedEvent = () => {
    const start = parseFloat(lockStart);
    const end = parseFloat(lockEnd);
    const trimmed = lockTitle.trim() || 'Locked Block';
    if (isNaN(start) || isNaN(end) || end <= start) {
      Alert.alert('Invalid Time', 'Please enter valid start and end hours.');
      return;
    }

    const newLock: ScheduleEvent = {
      id: `locked-${Date.now()}`,
      groupId: `locked-group-${Date.now()}`,
      title: trimmed,
      type: 'Custom',
      lecturer: 'Mandatory Locked',
      location: 'Locked',
      day: lockDay,
      startHour: start,
      endHour: end,
      color: '#374151',
    };

    setLockedEvents((prev) => [...prev, newLock]);
    setLockTitle('');
    setHasRunAutoBuilder(false);
  };

  // Auto-Builder: Import existing custom events from main schedule as locked events
  const handleImportCurrentCustomAsLocked = () => {
    const customFromSchedule = events.filter((e) => e.type === 'Custom');
    if (customFromSchedule.length === 0) {
      Alert.alert(
        'No Custom Events',
        'You have no custom events on your main calendar to lock.'
      );
      return;
    }
    setLockedEvents((prev) => {
      const existingIds = new Set(prev.map((e) => e.id));
      const toAdd = customFromSchedule.filter((e) => !existingIds.has(e.id));
      return [...prev, ...toAdd];
    });
    setHasRunAutoBuilder(false);
  };

  // Auto-Builder: Run deterministic backtracking solver (using merged identical groups)
  const handleRunAutoBuilder = () => {
    if (desiredCourseIds.length === 0) {
      Alert.alert(
        'Select Courses',
        'Please select at least 1 desired course to build a schedule.'
      );
      return;
    }

    const selectedCourses: CourseCatalogItem[] = desiredCourseIds
      .map((id) => catalog.find((c) => c.courseId === id))
      .filter((c): c is CourseCatalogItem => Boolean(c))
      .map((course) => {
        const allowed = course.groups.filter((g) =>
          isGroupAllowedByFilters(g.groupId, includedSpecialGroups)
        );
        return {
          ...course,
          groups: mergeIdenticalCourseGroups(allowed),
        };
      });

    const options = generateAutoSchedules(
      selectedCourses,
      lockedEvents,
      activeColorPalette,
      2
    );
    setGeneratedOptions(options);
    setHasRunAutoBuilder(true);
  };

  // Auto-Builder: Apply chosen option to main calendar state
  const handleSelectGeneratedSchedule = (option: GeneratedScheduleOption) => {
    setEvents(option.events);
    setHighlightedKey(null);
    setHiddenKeys({});
    setAutoBuilderModalVisible(false);
  };

  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

  // Feature 2: Filter catalog by search query, apply special group filters, AND merge identical groups
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog
      .map((course) => {
        const matchesQuery =
          !q ||
          course.name.toLowerCase().includes(q) ||
          course.courseId.toLowerCase().includes(q);
        if (!matchesQuery) return null;

        const filteredGroups = course.groups.filter((g) =>
          isGroupAllowedByFilters(g.groupId, includedSpecialGroups)
        );

        if (course.groups.length > 0 && filteredGroups.length === 0) {
          return null;
        }

        // Merge groups sharing the exact same instructor, session times, and room into "[10], [11], [12]"
        const mergedGroups = mergeIdenticalCourseGroups(filteredGroups);

        return {
          ...course,
          groups: mergedGroups,
        };
      })
      .filter((c): c is CourseCatalogItem => c !== null);
  }, [catalog, searchQuery, includedSpecialGroups]);

  // Filter catalog inside Auto-Builder search
  const autoFilteredCatalog = useMemo(() => {
    const q = autoSearchQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 30);
    return catalog
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.courseId.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [catalog, autoSearchQuery]);

  const selectedAssignedGroup = activeCourseItems.find(
    (item) => item.relationKey === customAssignedRelationKey
  );

  const selectedTaskGroup =
    activeCourseItems.find((item) => item.relationKey === taskRelationKey) ||
    activeCourseItems[0] ||
    null;

  const weekStartLabel = currentWeekDates[0]?.shortLabel || '';
  const weekEndLabel = currentWeekDates[4]?.shortLabel || '';
  const weekYearLabel = currentWeekSunday.getFullYear();

  if (isHydratingStorage) {
    return (
      <SafeAreaProvider>
        <SafeAreaView
          style={[
            styles.container,
            { justifyContent: 'center', alignItems: 'center' },
          ]}
          edges={['top', 'left', 'right', 'bottom']}
        >
          <StatusBar style={isLightColor(appTheme.primaryColor) ? 'dark' : 'light'} />
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={{ color: appTheme.onPrimaryText, marginTop: 12, fontSize: 13 }}>
            {t.loadingSavedSchedule}
          </Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style={isLightColor(appTheme.primaryColor) ? 'dark' : 'light'} />
        {/* TOP ACTION BAR: SINGLE SPOON ("🥄") MENU BUTTON */}
        <View style={styles.header}>
          {pixelsPerHour !== DEFAULT_PIXELS_PER_HOUR && (
            <TouchableOpacity
              style={styles.zoomResetBadge}
              onPress={() => setPixelsPerHour(DEFAULT_PIXELS_PER_HOUR)}
            >
              <Text style={styles.zoomResetText}>
                {Math.round((pixelsPerHour / DEFAULT_PIXELS_PER_HOUR) * 100)}% ↺
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.spoonMenuBtn}
            activeOpacity={0.8}
            onPress={() => setSpoonMenuVisible((prev) => !prev)}
          >
            <Text style={styles.spoonMenuEmoji}>🥄</Text>
          </TouchableOpacity>
        </View>

        {/* SPOON DROPDOWN MENU */}
        <Modal
          visible={spoonMenuVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSpoonMenuVisible(false)}
        >
          <TouchableOpacity
            style={styles.spoonMenuBackdrop}
            activeOpacity={1}
            onPress={() => setSpoonMenuVisible(false)}
          >
            <View style={styles.spoonDropdownMenu}>
              <TouchableOpacity
                style={styles.spoonMenuItem}
                onPress={() => {
                  setSpoonMenuVisible(false);
                  setAutoBuilderModalVisible(true);
                }}
              >
                <Text style={styles.spoonMenuItemText}>{t.menuAuto}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.spoonMenuItem}
                onPress={() => {
                  setSpoonMenuVisible(false);
                  setSearchModalVisible(true);
                }}
              >
                <Text style={styles.spoonMenuItemText}>{t.menuCourses}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.spoonMenuItem}
                onPress={() => {
                  setSpoonMenuVisible(false);
                  setGroupDropdownOpen(false);
                  setCustomModalVisible(true);
                }}
              >
                <Text style={styles.spoonMenuItemText}>{t.menuCustom}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.spoonMenuItem}
                onPress={() => {
                  setSpoonMenuVisible(false);
                  handleOpenTaskModal();
                }}
              >
                <Text style={styles.spoonMenuItemText}>{t.menuTask}</Text>
              </TouchableOpacity>

              {!floatingMyTasks && (
                <TouchableOpacity
                  style={styles.spoonMenuItem}
                  onPress={() => {
                    setSpoonMenuVisible(false);
                    setMyTasksModalVisible(true);
                  }}
                >
                  <Text style={styles.spoonMenuItemText}>
                    {t.menuMyTasks}
                    {visibleDrawerTasks.length > 0
                      ? ` (${visibleDrawerTasks.length})`
                      : ''}
                  </Text>
                </TouchableOpacity>
              )}

              {!floatingFreeTime && (
                <TouchableOpacity
                  style={styles.spoonMenuItem}
                  onPress={() => {
                    setSpoonMenuVisible(false);
                    handleOpenFreeTimeFinder();
                  }}
                >
                  <Text style={styles.spoonMenuItemText}>{t.menuFreeTime}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.spoonMenuItem, { borderBottomWidth: 0 }]}
                onPress={() => {
                  setSpoonMenuVisible(false);
                  setSettingsModalVisible(true);
                }}
              >
                <Text style={styles.spoonMenuItemText}>{t.menuSettings}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* UNIFIED "⚙️ SETTINGS" MODAL (OPENED FROM THE 🥄 DROPDOWN MENU) */}
        <Modal
          visible={settingsModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setSettingsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              {/* Settings Modal Header */}
              <View style={styles.settingsHeaderRow}>
                <View>
                  <Text style={styles.settingsHeaderTitle}>{t.settingsTitle}</Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.settingsSubtitle}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setSettingsModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 440 }}
                showsVerticalScrollIndicator={false}
              >
                {/* SECTION 1: ACCOUNT & CLOUD SYNC */}
                <Text style={styles.settingsSectionLabel}>
                  {t.sectionAccountCloud}
                </Text>
                <View style={styles.settingsGroupBox}>
                  {currentUser ? (
                    <View style={styles.cloudAccountCard}>
                      <View style={styles.cloudAccountHeaderRow}>
                        <View style={styles.cloudAccountIdentity}>
                          {currentUser.displayName ? (
                            <Text
                              style={styles.cloudAccountNameText}
                              numberOfLines={1}
                            >
                              {currentUser.displayName}
                            </Text>
                          ) : null}
                          <Text
                            style={styles.cloudAccountEmailText}
                            numberOfLines={1}
                          >
                            {currentUser.email || t.signedInWithGoogle}
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.cloudStatusBadge,
                            cloudSyncStatus === 'synced' &&
                              styles.cloudStatusBadgeSynced,
                            cloudSyncStatus === 'syncing' &&
                              styles.cloudStatusBadgeSyncing,
                            cloudSyncStatus === 'offline' &&
                              styles.cloudStatusBadgeOffline,
                          ]}
                        >
                          <View
                            style={[
                              styles.cloudStatusDot,
                              cloudSyncStatus === 'synced' &&
                                styles.cloudStatusDotSynced,
                              cloudSyncStatus === 'syncing' &&
                                styles.cloudStatusDotSyncing,
                              cloudSyncStatus === 'offline' &&
                                styles.cloudStatusDotOffline,
                            ]}
                          />
                          <Text style={styles.cloudStatusBadgeText}>
                            {cloudSyncStatus === 'syncing'
                              ? t.statusSyncing
                              : cloudSyncStatus === 'offline'
                              ? t.statusOffline
                              : t.statusSynced}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.cloudAccountActionsRow}>
                        <TouchableOpacity
                          style={[
                            styles.cloudActionBtn,
                            styles.cloudSyncNowBtn,
                            cloudSyncStatus === 'syncing' &&
                              styles.cloudActionBtnDisabled,
                          ]}
                          disabled={cloudSyncStatus === 'syncing' || authBusy}
                          onPress={handleManualCloudSyncNow}
                        >
                          <Text style={styles.cloudSyncNowBtnText}>
                            {cloudSyncStatus === 'syncing'
                              ? t.btnSyncing
                              : t.btnSyncNow}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.cloudActionBtn, styles.cloudSignOutBtn]}
                          disabled={authBusy}
                          onPress={handleGoogleSignOut}
                        >
                          <Text style={styles.cloudSignOutBtnText}>
                            {t.btnSignOut}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.cloudSignInContainer}>
                      <TouchableOpacity
                        style={[
                          styles.cloudGoogleSignInBtn,
                          authBusy && styles.cloudActionBtnDisabled,
                        ]}
                        disabled={authBusy}
                        onPress={handleGoogleSignIn}
                      >
                        <Text style={styles.cloudGoogleSignInBtnText}>
                          {authBusy
                            ? t.btnSigningIn
                            : t.btnSignInWithGoogle}
                        </Text>
                      </TouchableOpacity>
                      <Text style={styles.cloudSignInSubText}>
                        {t.signInSubText}
                      </Text>
                    </View>
                  )}
                </View>

                {/* SECTION 2: APPEARANCE */}
                <Text style={styles.settingsSectionLabel}>{t.sectionAppearance}</Text>
                <View style={styles.settingsGroupBox}>
                  {/* 1. App Theme Mode: Single 3-Way Cycling Button/Switch (Light -> Dark -> System -> Light) */}
                  <View style={styles.settingsOptionRow}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.settingsOptionText}>
                        {t.appThemeModeLabel}
                      </Text>
                      <Text style={styles.settingsPaletteSubText}>
                        {t.themeModeSubText(themeMode, appTheme.isDark)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsThemeCycleBtn}
                      onPress={() => {
                        const nextMode: ThemeMode =
                          themeMode === 'light'
                            ? 'dark'
                            : themeMode === 'dark'
                            ? 'system'
                            : 'light';
                        setThemeMode(nextMode);
                      }}
                    >
                      <Text style={styles.settingsThemeCycleBtnText}>
                        {
                          THEME_MODE_OPTIONS.find((o) => o.id === themeMode)
                            ?.icon
                        }{' '}
                        {t.themeModeButtonLabel(themeMode)}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 2. Three Compact Buttons in One Row: Primary Color | Custom Palette | Calendar Skin */}
                  <View style={styles.settingsCompactRowContainer}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactThirdBtn}
                      onPress={() => setPrimaryColorModalVisible(true)}
                    >
                      <Text
                        style={styles.settingsCompactBtnText}
                        numberOfLines={1}
                      >
                        {t.btnPrimaryColor}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactThirdBtn}
                      onPress={() => setCustomPaletteModalVisible(true)}
                    >
                      <Text
                        style={styles.settingsCompactBtnText}
                        numberOfLines={1}
                      >
                        {t.btnCustomPalette}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactThirdBtn}
                      onPress={() => setCalendarSkinModalVisible(true)}
                    >
                      <Text
                        style={styles.settingsCompactBtnText}
                        numberOfLines={1}
                      >
                        {t.btnCalendarSkin}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 3. Exam Bar Color Customization Row */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[
                      styles.settingsOptionRow,
                      styles.settingsOptionRowLast,
                      {
                        borderTopWidth: 1,
                        borderTopColor: appTheme.settingsRowBorder,
                      },
                    ]}
                    onPress={() => setExamBarColorModalVisible(true)}
                  >
                    <Text style={styles.settingsOptionText}>
                      {t.btnExamBarColor}
                    </Text>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          backgroundColor: examBarResolvedColors.swatchBg,
                          borderWidth: 1.5,
                          borderColor: examBarResolvedColors.swatchBorder,
                        }}
                      />
                      <Text style={styles.settingsOptionChevron}>›</Text>
                    </View>
                  </TouchableOpacity>
                </View>

                {/* SECTION 3: INTERFACE */}
                <Text style={styles.settingsSectionLabel}>{t.sectionInterface}</Text>
                <View style={styles.settingsGroupBox}>
                  {/* App Language Switcher (EN / HE) */}
                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.appLanguageLabel}
                    </Text>
                    <View style={styles.settingsLanguageSegmentWrap}>
                      {(['en', 'he'] as AppLanguage[]).map((langOpt) => {
                        const isSelected = appLanguage === langOpt;
                        return (
                          <TouchableOpacity
                            key={langOpt}
                            activeOpacity={0.8}
                            style={[
                              styles.settingsLanguageSegmentBtn,
                              isSelected &&
                                styles.settingsLanguageSegmentBtnActive,
                            ]}
                            onPress={() => setAppLanguage(langOpt)}
                          >
                            <Text
                              style={[
                                styles.settingsLanguageSegmentText,
                                isSelected &&
                                  styles.settingsLanguageSegmentTextActive,
                              ]}
                            >
                              {langOpt.toUpperCase()}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* Global Special Group Filter Button */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.settingsOptionRow}
                    onPress={() => setGroupFilterModalVisible(true)}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.settingsOptionText}>
                        {t.groupFilterBtnLabel}
                      </Text>
                      <Text style={styles.settingsPaletteSubText}>
                        {t.groupFilterBtnSub(
                          SPECIAL_GROUP_FILTERS.filter(
                            (f) => includedSpecialGroups[f.id]
                          ).length,
                          SPECIAL_GROUP_FILTERS.length
                        )}
                      </Text>
                    </View>
                    <Text style={styles.settingsOptionChevron}>›</Text>
                  </TouchableOpacity>

                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.floatingFreeTimeLabel}
                    </Text>
                    <Switch
                      value={floatingFreeTime}
                      onValueChange={setFloatingFreeTime}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={floatingFreeTime ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>

                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.floatingMyTasksLabel}
                    </Text>
                    <Switch
                      value={floatingMyTasks}
                      onValueChange={setFloatingMyTasks}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={floatingMyTasks ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>

                  {/* Unified "Exams" Settings Button */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.settingsOptionRow}
                    onPress={() => setExamsSettingsModalVisible(true)}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.settingsOptionText}>
                        {t.examsSettingsBtnLabel}
                      </Text>
                      <Text style={styles.settingsPaletteSubText}>
                        {t.examsSettingsBtnSub(
                          showExamBar,
                          showExamsOnCalendar,
                          examNameMode
                        )}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <View
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 8,
                          backgroundColor: examBarResolvedColors.pillBg,
                          borderWidth: 2.5,
                          borderColor: examBarResolvedColors.outline,
                        }}
                      />
                      <Text style={styles.settingsOptionChevron}>›</Text>
                    </View>
                  </TouchableOpacity>

                  {Platform.OS === 'android' && (
                    <>
                      <View style={styles.settingsOptionRow}>
                        <Text
                          style={[
                            styles.settingsOptionText,
                            styles.settingsToggleLabelText,
                          ]}
                        >
                          {t.widgetSideTimeAxisLabel}
                        </Text>
                        <Switch
                          value={widgetShowTimeAxis}
                          onValueChange={setWidgetShowTimeAxis}
                          trackColor={{ false: '#374151', true: '#2563EB' }}
                          thumbColor={
                            widgetShowTimeAxis ? '#FFFFFF' : '#9CA3AF'
                          }
                        />
                      </View>

                      <View style={styles.settingsOptionRow}>
                        <Text
                          style={[
                            styles.settingsOptionText,
                            styles.settingsToggleLabelText,
                          ]}
                        >
                          {t.fitScheduleToWidgetLabel}
                        </Text>
                        <Switch
                          value={widgetFitToLength}
                          onValueChange={setWidgetFitToLength}
                          trackColor={{ false: '#374151', true: '#2563EB' }}
                          thumbColor={
                            widgetFitToLength ? '#FFFFFF' : '#9CA3AF'
                          }
                        />
                      </View>
                    </>
                  )}

                  {/* Free Time Duration Dropdown/Picker (1h - 8h) */}
                  <View
                    style={[
                      styles.settingsDurationContainer,
                      styles.settingsOptionRowLast,
                    ]}
                  >
                    <View style={styles.settingsDurationHeaderRow}>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={styles.settingsOptionText}>
                          {t.freeTimeDurationLabel}
                        </Text>
                        <Text style={styles.settingsPaletteSubText}>
                          {t.freeTimeDurationSub}
                        </Text>
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.settingsDurationDropdownBtn}
                        onPress={() =>
                          setFreeTimeDurationDropdownOpen((prev) => !prev)
                        }
                      >
                        <Text style={styles.settingsDurationDropdownBtnText}>
                          {freeTimeDuration}h
                        </Text>
                        <Text style={styles.settingsDurationDropdownArrow}>
                          {freeTimeDurationDropdownOpen ? '▲' : '▼'}
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {freeTimeDurationDropdownOpen && (
                      <View style={styles.settingsDurationChipsGrid}>
                        {FREE_TIME_DURATION_OPTIONS.map((hrs) => {
                          const isSelected = freeTimeDuration === hrs;
                          return (
                            <TouchableOpacity
                              key={`ft-dur-${hrs}`}
                              activeOpacity={0.8}
                              style={[
                                styles.settingsDurationOptionChip,
                                isSelected &&
                                  styles.settingsDurationOptionChipActive,
                              ]}
                              onPress={() => {
                                setFreeTimeDuration(hrs);
                                setFreeTimeDurationDropdownOpen(false);
                              }}
                            >
                              <Text
                                style={[
                                  styles.settingsDurationOptionChipText,
                                  isSelected &&
                                    styles.settingsDurationOptionChipTextActive,
                                ]}
                              >
                                {hrs}h
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                </View>

                {/* SECTION 4: ASSIGNMENTS SYNC */}
                <Text style={styles.settingsSectionLabel}>
                  {t.sectionAssignmentsSync}
                </Text>
                <View style={styles.settingsGroupBox}>
                  {/* Two compact buttons side-by-side: Moodle | WebWork */}
                  <View
                    style={[
                      styles.settingsCompactRowContainer,
                      {
                        borderBottomWidth: 1,
                        borderBottomColor: appTheme.settingsRowBorder,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactHalfBtn}
                      onPress={() => setMoodleOptionsModalVisible(true)}
                    >
                      <Text style={styles.settingsCompactBtnText}>{t.btnMoodle}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[
                        styles.settingsCompactHalfBtn,
                        Platform.OS === 'web' &&
                          styles.settingsCompactBtnDisabled,
                      ]}
                      onPress={() => {
                        if (Platform.OS === 'web') {
                          showToastNotification(
                            t.androidOnlyOptionToast,
                            'warning'
                          );
                          return;
                        }
                        setSettingsModalVisible(false);
                        setWebworkSyncing(false);
                        setWebworkCurrentUrl(WEBWORK_LOGIN_URL);
                        setWebworkModalVisible(true);
                      }}
                    >
                      <Text
                        style={[
                          styles.settingsCompactBtnText,
                          Platform.OS === 'web' &&
                            styles.settingsDisabledOptionText,
                        ]}
                      >
                        {t.btnWebwork}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Toggle 1: Auto-open Moodle login when expired */}
                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.autoOpenMoodleLabel}
                    </Text>
                    <Switch
                      value={autoOpenMoodleLogin}
                      onValueChange={setAutoOpenMoodleLogin}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={autoOpenMoodleLogin ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>

                  {/* Toggle 2: Auto-open WebWork login when expired */}
                  <View
                    style={[
                      styles.settingsOptionRow,
                      styles.settingsOptionRowLast,
                    ]}
                  >
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.autoOpenWebworkLabel}
                    </Text>
                    <Switch
                      value={autoOpenWebworkLogin}
                      onValueChange={setAutoOpenWebworkLogin}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={autoOpenWebworkLogin ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>
                </View>

                {/* SECTION 5: BACKUP & ABOUT */}
                <Text style={styles.settingsSectionLabel}>{t.sectionBackupAbout}</Text>
                <View style={styles.settingsGroupBox}>
                  <View style={styles.settingsCompactRowContainer}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactHalfBtn}
                      onPress={() => setLegacyBackupModalVisible(true)}
                    >
                      <Text style={styles.settingsCompactIconBtnText}>📥</Text>
                    </TouchableOpacity>

                    {Platform.OS === 'web' && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.settingsCompactHalfBtn}
                        onPress={handleOpenIosWidgetModal}
                      >
                        <Text style={styles.settingsCompactIconBtnText}>🍎</Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={styles.settingsCompactHalfBtn}
                      onPress={() => {
                        setSettingsModalVisible(false);
                        setAboutModalVisible(true);
                      }}
                    >
                      <Text style={styles.settingsCompactIconBtnText}>ℹ️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>

              {/* Prominent Close Button */}
              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setSettingsModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnClose}</Text>
              </TouchableOpacity>
            </View>
            {settingsModalVisible && renderFloatingToast()}
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 1: PRIMARY COLOR */}
        <Modal
          visible={primaryColorModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPrimaryColorModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.primaryColorModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.primaryColorModalSub(appTheme.primaryColor)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setPrimaryColorModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.settingsGroupBox}>
                <View style={styles.settingsPaletteContainer}>
                  <View style={styles.settingsPaletteInputRow}>
                    <BaseColorPicker
                      color={
                        normalizeHexColor(primaryColorInput) ||
                        appTheme.primaryColor ||
                        DEFAULT_PRIMARY_COLOR
                      }
                      onSelectColor={(pickedHex) =>
                        handleApplyPrimaryColor(pickedHex, false)
                      }
                    />
                    <TextInput
                      style={styles.settingsPaletteHexInput}
                      value={primaryColorInput}
                      onChangeText={handlePrimaryColorTextChange}
                      placeholder={DEFAULT_PRIMARY_COLOR}
                      placeholderTextColor={appTheme.textMuted}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={7}
                    />
                    <TouchableOpacity
                      style={styles.settingsPaletteApplyBtn}
                      onPress={() =>
                        handleApplyPrimaryColor(primaryColorInput, true)
                      }
                    >
                      <Text style={styles.settingsPaletteApplyBtnText}>
                        {t.btnApply}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.settingsPaletteTapHint}>
                    {t.colorCircleTapHint}
                  </Text>

                  {appTheme.primaryColor !== DEFAULT_PRIMARY_COLOR && (
                    <TouchableOpacity
                      style={[
                        styles.settingsPaletteResetBtn,
                        { alignSelf: 'flex-start', marginTop: 4 },
                      ]}
                      onPress={handleResetPrimaryColor}
                    >
                      <Text style={styles.settingsPaletteResetText}>
                        {t.btnResetToDefault}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setPrimaryColorModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 2: CUSTOM PALETTE (Without top-right toggle switch) */}
        <Modal
          visible={customPaletteModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setCustomPaletteModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.customPaletteModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {customPaletteEnabled
                      ? `${
                          PALETTE_MODE_OPTIONS.find(
                            (m) => m.id === customPaletteMode
                          )?.label
                        } (${
                          PALETTE_MODE_OPTIONS.find(
                            (m) => m.id === customPaletteMode
                          )?.formulaDesc
                        })`
                      : t.usingDefaultPaletteSub}
                  </Text>
                </View>
                <View style={styles.settingsPaletteHeaderRight}>
                  {(customPaletteEnabled || Boolean(customPaletteBaseHex)) && (
                    <TouchableOpacity
                      style={styles.settingsPaletteResetBtn}
                      onPress={handleResetCustomPalette}
                    >
                      <Text style={styles.settingsPaletteResetText}>{t.btnReset}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => setCustomPaletteModalVisible(false)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.settingsGroupBox}>
                <View style={styles.settingsPaletteContainer}>
                  {/* 3 Palette Generation Mode Selector */}
                  <View style={styles.settingsPaletteModeRow}>
                    {PALETTE_MODE_OPTIONS.map((modeOpt) => {
                      const isModeSelected = customPaletteMode === modeOpt.id;
                      return (
                        <TouchableOpacity
                          key={modeOpt.id}
                          activeOpacity={0.8}
                          onPress={() => handleSelectPaletteMode(modeOpt.id)}
                          style={[
                            styles.settingsPaletteModeBtn,
                            isModeSelected &&
                              styles.settingsPaletteModeBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.settingsPaletteModeTitle,
                              isModeSelected && { color: '#FFFFFF' },
                            ]}
                            numberOfLines={1}
                          >
                            {modeOpt.label}
                          </Text>
                          <Text
                            style={[
                              styles.settingsPaletteModeDesc,
                              isModeSelected && { color: '#DBEAFE' },
                            ]}
                            numberOfLines={1}
                          >
                            {modeOpt.formulaDesc}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={styles.settingsPaletteInputRow}>
                    <BaseColorPicker
                      color={
                        normalizeHexColor(customPaletteInput) ||
                        customPaletteBaseHex ||
                        activeColorPalette[
                          getBaseColorSwatchIndex(customPaletteMode)
                        ] ||
                        '#3B82F6'
                      }
                      onSelectColor={(pickedHex) =>
                        handleApplyCustomPaletteBase(
                          pickedHex,
                          customPaletteMode,
                          false
                        )
                      }
                    />
                    <TextInput
                      style={styles.settingsPaletteHexInput}
                      value={customPaletteInput}
                      onChangeText={handleCustomPaletteTextChange}
                      placeholder="#3B82F6"
                      placeholderTextColor="#6B7280"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={7}
                    />
                    <TouchableOpacity
                      style={styles.settingsPaletteApplyBtn}
                      onPress={() =>
                        handleApplyCustomPaletteBase(
                          customPaletteInput,
                          customPaletteMode,
                          true
                        )
                      }
                    >
                      <Text style={styles.settingsPaletteApplyBtnText}>
                        {t.btnGenerate}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.settingsPaletteTapHint}>
                    {t.colorCircleTapHint}
                  </Text>

                  {/* Quick Base Color Presets */}
                  <View style={styles.settingsPaletteQuickRow}>
                    {DEFAULT_COLOR_PALETTE.map((presetHex) => (
                      <TouchableOpacity
                        key={`preset-${presetHex}`}
                        onPress={() =>
                          handleApplyCustomPaletteBase(
                            presetHex,
                            customPaletteMode,
                            true
                          )
                        }
                        style={[
                          styles.settingsPaletteQuickDot,
                          { backgroundColor: presetHex },
                          customPaletteEnabled &&
                            customPaletteBaseHex === presetHex &&
                            styles.settingsPaletteQuickDotSelected,
                        ]}
                      />
                    ))}
                  </View>

                  {/* Live 8-Color Generated Palette Preview */}
                  <Text style={styles.settingsPalettePreviewTitle}>
                    {t.livePalettePreviewTitle}
                  </Text>
                  <View style={styles.settingsPalettePreviewRow}>
                    {(() => {
                      const stepLabels =
                        getPaletteStepLabels(customPaletteMode);
                      const baseIdx =
                        getBaseColorSwatchIndex(customPaletteMode);
                      return activeColorPalette.map((hex, idx) => (
                        <View
                          key={`${hex}-${idx}`}
                          style={styles.settingsPalettePreviewItem}
                        >
                          <View
                            style={[
                              styles.settingsPalettePreviewSwatch,
                              { backgroundColor: hex },
                              idx === baseIdx &&
                                customPaletteEnabled &&
                                styles.settingsPalettePreviewSwatchBase,
                            ]}
                          />
                          <Text
                            style={styles.settingsPalettePreviewDeg}
                            numberOfLines={1}
                          >
                            {customPaletteEnabled
                              ? stepLabels[idx]
                              : `#${idx + 1}`}
                          </Text>
                          <Text
                            style={styles.settingsPalettePreviewHex}
                            numberOfLines={1}
                          >
                            {hex}
                          </Text>
                        </View>
                      ));
                    })()}
                  </View>
                </View>
              </View>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setCustomPaletteModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 3: CALENDAR SKIN */}
        <Modal
          visible={calendarSkinModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setCalendarSkinModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.calendarSkinModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.calendarSkinModalSub}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setCalendarSkinModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.settingsSkinsGrid}>
                {CALENDAR_SKIN_OPTIONS.map((opt) => (
                  <CalendarSkinPreviewChip
                    key={`cal-skin-${opt.id}`}
                    option={{
                      ...opt,
                      label: t.skinOptionLabel(opt.id),
                      subtitle: t.skinOptionSubtitle(opt.id),
                    }}
                    isSelected={calendarSkin === opt.id}
                    isDark={appTheme.isDark}
                    sampleColor={
                      activeColorPalette[0] || DEFAULT_COLOR_PALETTE[0]
                    }
                    onSelect={() => setCalendarSkin(opt.id)}
                  />
                ))}
              </View>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setCalendarSkinModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 3B: EXAM BAR COLOR */}
        <Modal
          visible={examBarColorModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setExamBarColorModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.examBarColorModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.examBarColorModalSub(examBarResolvedColors.outline)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setExamBarColorModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.settingsGroupBox}>
                {renderExamColorPickerControls()}
              </View>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setExamBarColorModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 3C: UNIFIED "EXAMS" SETTINGS MODAL */}
        <Modal
          visible={examsSettingsModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setExamsSettingsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.examsModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.examsModalSub}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setExamsSettingsModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 420 }}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.settingsGroupBox}>
                  {/* 1. Show Exam Bar Toggle */}
                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.showExamBarLabel}
                    </Text>
                    <Switch
                      value={showExamBar}
                      onValueChange={setShowExamBar}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={showExamBar ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>

                  {/* 2. Show Exams on Calendar Toggle */}
                  <View style={styles.settingsOptionRow}>
                    <Text
                      style={[
                        styles.settingsOptionText,
                        styles.settingsToggleLabelText,
                      ]}
                    >
                      {t.showExamsOnCalendarLabel}
                    </Text>
                    <Switch
                      value={showExamsOnCalendar}
                      onValueChange={setShowExamsOnCalendar}
                      trackColor={{ false: '#374151', true: '#2563EB' }}
                      thumbColor={showExamsOnCalendar ? '#FFFFFF' : '#9CA3AF'}
                    />
                  </View>

                  {/* 3. Exam Name Segmented Toggle (Course Number | Course Name) */}
                  <View
                    style={[
                      styles.settingsPaletteContainer,
                      {
                        borderBottomWidth: 1,
                        borderBottomColor: appTheme.settingsRowBorder,
                      },
                    ]}
                  >
                    <Text style={styles.settingsOptionText}>
                      {t.examNameLabel}
                    </Text>
                    <View style={styles.settingsThemeModeRow}>
                      {(
                        [
                          { id: 'number', label: t.examNameCourseNumber },
                          { id: 'name', label: t.examNameCourseName },
                        ] as { id: ExamNameMode; label: string }[]
                      ).map((opt) => {
                        const isSelected = examNameMode === opt.id;
                        return (
                          <TouchableOpacity
                            key={opt.id}
                            activeOpacity={0.8}
                            style={[
                              styles.settingsThemeModeBtn,
                              isSelected && styles.settingsThemeModeBtnActive,
                            ]}
                            onPress={() => setExamNameMode(opt.id)}
                          >
                            <Text
                              style={[
                                styles.settingsThemeModeBtnText,
                                isSelected &&
                                  styles.settingsThemeModeBtnTextActive,
                              ]}
                              numberOfLines={1}
                            >
                              {opt.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>

                  {/* 4. Exam Color (Outline color for top exam bar & calendar exam cards) */}
                  <View
                    style={{
                      paddingHorizontal: 14,
                      paddingTop: 12,
                      paddingBottom: 2,
                    }}
                  >
                    <Text style={styles.settingsOptionText}>
                      {t.examColorLabel}
                    </Text>
                    <Text style={styles.settingsPaletteSubText}>
                      {t.examBarColorModalSub(examBarResolvedColors.outline)}
                    </Text>
                  </View>
                  {renderExamColorPickerControls()}
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setExamsSettingsModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 4: MOODLE SYNC OPTIONS */}
        <Modal
          visible={moodleOptionsModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setMoodleOptionsModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>{t.moodleSyncModalTitle}</Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.moodleSyncModalSub}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setMoodleOptionsModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <MoodleSync mode="settings" {...moodleSyncSharedProps} />

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setMoodleOptionsModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnClose}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* SETTINGS SUB-MODAL 5: LEGACY BACKUP (JSON IMPORT / EXPORT) */}
        <Modal
          visible={legacyBackupModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setLegacyBackupModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.legacyBackupModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.legacyBackupModalSub}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setLegacyBackupModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.settingsGroupBox}>
                <TouchableOpacity
                  style={styles.settingsOptionRow}
                  disabled={backupBusy}
                  onPress={() => {
                    setLegacyBackupModalVisible(false);
                    setSettingsModalVisible(false);
                    setImportJsonText('');
                    setBackupModalVisible(true);
                  }}
                >
                  <Text style={styles.settingsOptionText}>
                    {t.btnImportSchedule}
                  </Text>
                  <Text style={styles.settingsOptionChevron}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.settingsOptionRow,
                    styles.settingsOptionRowLast,
                  ]}
                  disabled={backupBusy}
                  onPress={() => {
                    setLegacyBackupModalVisible(false);
                    setSettingsModalVisible(false);
                    handleExportLocalState();
                  }}
                >
                  <Text style={styles.settingsOptionText}>
                    {t.btnExportSchedule}
                  </Text>
                  <Text style={styles.settingsOptionChevron}>›</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setLegacyBackupModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnClose}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* REAL-DATE WEEK BAR & TRACKED EXAM DATES JUMP BAR */}
        <View style={styles.dateNavigationBar}>
          <View style={styles.dateNavRow}>
            <TouchableOpacity
              style={styles.weekNavBtn}
              onPress={() => shiftWeek(-1)}
            >
              <Text style={styles.weekNavBtnText}>{t.prevWeek}</Text>
            </TouchableOpacity>

            <View style={styles.weekRangeCenter}>
              <Text style={styles.weekRangeTitle}>
                {calendarViewMode === 'month' && !peekGroupPreview
                  ? `📅 ${
                      t.monthNames[currentMonthStart.getMonth()] || ''
                    } ${currentMonthStart.getFullYear()} ${t.rtlMonthIndicator}`
                  : `📅 ${weekStartLabel} – ${weekEndLabel}/${weekYearLabel} ${t.rtlIndicator}`}
              </Text>
              <TouchableOpacity
                style={styles.todayChip}
                onPress={() => {
                  const now = new Date();
                  setCurrentWeekSunday(getStartOfWeekSunday(now));
                  setCurrentMonthStart(
                    new Date(now.getFullYear(), now.getMonth(), 1)
                  );
                }}
              >
                <Text style={styles.todayChipText}>{t.todayBtn}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.weekNavBtn}
              onPress={() => shiftWeek(1)}
            >
              <Text style={styles.weekNavBtnText}>{t.nextWeek}</Text>
            </TouchableOpacity>
          </View>

          {/* Tracked Course Exams Strip (Future & Today exams only; neutral pill fill + examColor outline ONLY) */}
          {showExamBar && upcomingTrackedExams.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.examChipsRow}
            >
              {upcomingTrackedExams.map((ex) => {
                const isThisWeek =
                  calendarViewMode === 'week' &&
                  currentWeekExamEvents.some((e) => e.id === ex.id);
                const examDisplayLabel =
                  examNameMode === 'name'
                    ? ex.courseName || ex.courseId
                    : ex.courseId || ex.courseName;
                return (
                  <TouchableOpacity
                    key={ex.id}
                    onPress={() => jumpToDateISO(ex.dateISO)}
                    style={[
                      styles.examJumpChip,
                      {
                        backgroundColor: isThisWeek
                          ? examBarResolvedColors.activePillBg
                          : examBarResolvedColors.pillBg,
                        borderWidth: isThisWeek ? 2.5 : 2,
                        borderColor: examBarResolvedColors.outline,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.examJumpChipText,
                        {
                          color: isThisWeek
                            ? examBarResolvedColors.activePillText
                            : examBarResolvedColors.pillText,
                        },
                      ]}
                    >
                      📝 {examDisplayLabel} {ex.moedLabel}: {ex.displayDate}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* RESPONSIVE MAIN BODY: Column in Portrait, Row in Landscape */}
        <View
          style={[
            styles.contentContainer,
            isLandscape && styles.contentContainerLandscape,
          ]}
        >
          {/* CALENDAR VIEWPORT WRAPPER (Holds week-sliding calendar + optional magnetized floating Free Time button) */}
          <View
            style={styles.calendarViewportWrapper}
            onLayout={(e) => {
              const { width: w, height: h } = e.nativeEvent.layout;
              if (
                w > 0 &&
                h > 0 &&
                (Math.abs(w - calendarAreaSize.width) > 1 ||
                  Math.abs(h - calendarAreaSize.height) > 1)
              ) {
                setCalendarAreaSize({ width: w, height: h });
              }
            }}
          >
            {/* MAIN CALENDAR AREA WITH SWIPE GESTURES, SLIDE ANIMATION & VERTICAL PINCH-TO-ZOOM */}
            <Animated.View
              nativeID="meatspoon-calendar-area"
              style={[
                styles.calendarMainArea,
                Platform.OS === 'web' && ({ touchAction: 'none' } as any),
                {
                  transform: [{ translateX: weekSlideAnim }],
                  opacity: weekOpacityAnim,
                },
              ]}
              {...pinchPanResponder.panHandlers}
            >
            {calendarViewMode === 'week' || Boolean(peekGroupPreview) ? (
              <>
                {/* FEATURE 1: RTL DATE-AWARE DAY HEADERS + TOP-LEFT VIEW TOGGLE + PINNED ALL-DAY COURSE TASKS */}
                <View style={styles.dayHeaderRow}>
                  <View style={styles.timeGutterHeader}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      style={styles.calendarViewToggleBtn}
                      onPress={handleToggleCalendarViewMode}
                      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    >
                      <Text style={styles.calendarViewToggleIcon}>🗓️</Text>
                    </TouchableOpacity>
                  </View>
                  {RTL_DAY_INDICES.map((dayIndex) => {
                    const dayName = t.days5[dayIndex] || DAYS[dayIndex];
                    const colDate = currentWeekDates[dayIndex];
                    const isToday = colDate?.dateISO === todayISO;
                    const hasExamOnDay = currentWeekExamEvents.some(
                      (e) => e.day === dayIndex
                    );
                    const dayTasks = (
                      currentWeekTasksByDay[dayIndex] || []
                    ).filter((t) => !hiddenKeys[t.relationKey]);

                    return (
                      <View
                        key={dayName}
                        style={[
                          styles.dayHeaderCell,
                          isToday && styles.dayHeaderCellToday,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayHeaderText,
                            isToday && styles.dayHeaderTextToday,
                          ]}
                        >
                          {dayName} {hasExamOnDay ? '📝' : ''}
                        </Text>
                        <Text
                          style={[
                            styles.dayDateSubText,
                            isToday && styles.dayHeaderTextToday,
                          ]}
                        >
                          {colDate?.shortLabel}
                        </Text>

                        {/* Pinned all-day tasks at the top of the day column matching course color */}
                        {dayTasks.length > 0 && (
                          <View style={styles.pinnedDayTasksContainer}>
                            {dayTasks.map((tsk) => {
                              const dueDate = new Date(tsk.deadlineISO);
                              const dueTimeStr = !Number.isNaN(
                                dueDate.getTime()
                              )
                                ? `${dueDate
                                    .getHours()
                                    .toString()
                                    .padStart(2, '0')}:${dueDate
                                    .getMinutes()
                                    .toString()
                                    .padStart(2, '0')}`
                                : '';
                              return (
                                <TouchableOpacity
                                  key={tsk.id}
                                  activeOpacity={0.85}
                                  onPress={() => setSelectedTask(tsk)}
                                  style={[
                                    styles.pinnedDayTaskChip,
                                    { backgroundColor: tsk.color },
                                  ]}
                                >
                                  <Text
                                    style={styles.pinnedDayTaskChipText}
                                    numberOfLines={1}
                                  >
                                    📌 {tsk.title}
                                    {dueTimeStr ? ` (${dueTimeStr})` : ''}
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>

                {/* WEEKLY SCHEDULE GRID WITH RTL COLUMNS, TAP-TO-CREATE & CURRENT TIME INDICATOR */}
                <ScrollView
                  ref={calendarGridScrollRef}
                  nativeID="meatspoon-calendar-scroll"
                  style={styles.gridScroll}
                  scrollEnabled={!isPinching}
                >
                  <View style={styles.gridContainer}>
                    {/* Skin Background Overlay Layer (Corkboard, Lego Baseplate, Comics, Lined Notebook, Paper-cuts) */}
                    <SkinnedCalendarBackground
                      skin={calendarSkin}
                      appTheme={appTheme}
                      hoursCount={hours.length}
                      pixelsPerHour={pixelsPerHour}
                    />

                    {/* Left Time Column */}
                    <View style={styles.timeGutter}>
                      {hours.map((h) => (
                        <View
                          key={h}
                          style={[styles.timeCell, { height: pixelsPerHour }]}
                        >
                          <Text style={styles.timeText}>{`${h}:00`}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Feature 1: 5 Day Columns rendered RTL (Thursday = 4 on left, Sunday = 0 on far right) */}
                    {RTL_DAY_INDICES.map((dayIndex) => {
                      const visibleRegularEvents = events.filter(
                        (e) =>
                          e.day === dayIndex &&
                          !hiddenKeys[getEventRelationKey(e)]
                      );
                      const visibleExamEvents = currentWeekExamEvents.filter(
                        (e) =>
                          e.day === dayIndex &&
                          !hiddenKeys[getEventRelationKey(e)]
                      );
                      const visibleTaskEvents = currentWeekTaskEvents.filter(
                        (e) =>
                          e.day === dayIndex &&
                          !hiddenKeys[getEventRelationKey(e)]
                      );

                      const combinedDayEvents = [
                        ...visibleRegularEvents,
                        ...visibleExamEvents,
                        ...visibleTaskEvents,
                      ];
                      const positionedEvents =
                        layoutDayEvents(combinedDayEvents);

                      return (
                        <View key={dayIndex} style={styles.dayColumn}>
                          {/* Feature 3: Pressable empty hour slots to open Custom Event modal with pre-filled times */}
                          {hours.map((h) => (
                            <TouchableOpacity
                              key={h}
                              activeOpacity={0.6}
                              onPress={(evt) =>
                                handleEmptySlotTap(dayIndex, h, evt)
                              }
                              style={[
                                styles.gridCell,
                                { height: pixelsPerHour },
                              ]}
                            />
                          ))}

                          {/* Rendered Schedule, Exam & Task Blocks in 4-Line Format via SkinnedEventCard */}
                          {positionedEvents.map((ev) => {
                            const top =
                              (ev.startHour - START_HOUR) * pixelsPerHour;
                            const height =
                              (ev.endHour - ev.startHour) * pixelsPerHour;
                            const widthPct = 100 / ev.totalCols;
                            const leftPct = ev.colIndex * widthPct;

                            const relationKey = getEventRelationKey(ev);
                            const isHighlighted =
                              highlightedKey !== null &&
                              highlightedKey === relationKey;
                            const isDimmed =
                              highlightedKey !== null &&
                              highlightedKey !== relationKey;
                            const isExam = ev.type === 'Exam';
                            const isTask = ev.type === 'Task';

                            return (
                              <SkinnedEventCard
                                key={ev.id}
                                skin={calendarSkin}
                                event={ev}
                                typeLabel={t.formatEventTypeLabel(ev.type)}
                                top={top}
                                height={height}
                                widthPct={widthPct}
                                leftPct={leftPct}
                                isHighlighted={isHighlighted}
                                isDimmed={isDimmed}
                                isExam={isExam}
                                examOutlineColor={examBarResolvedColors.outline}
                                isTask={isTask}
                                isDarkTheme={appTheme.isDark}
                                onPress={() => {
                                  if (isTask && ev.taskId) {
                                    const foundTask = tasks.find(
                                      (t) => t.id === ev.taskId
                                    );
                                    if (foundTask) {
                                      setSelectedTask(foundTask);
                                      return;
                                    }
                                  }
                                  setSelectedEvent(ev);
                                }}
                              />
                            );
                          })}

                          {/* Press-and-Hold "Peek on Schedule" Dashed Preview Overlay */}
                          {peekGroupPreview &&
                            peekGroupPreview.group.sessions
                              .filter((s) => s.day === dayIndex)
                              .map((s, pIdx) => {
                                const clampedStart = Math.max(
                                  START_HOUR,
                                  Math.min(END_HOUR - 0.5, s.startHour)
                                );
                                const clampedEnd = Math.max(
                                  clampedStart + 0.5,
                                  Math.min(END_HOUR, s.endHour)
                                );
                                const previewTop =
                                  (clampedStart - START_HOUR) * pixelsPerHour;
                                const previewHeight = Math.max(
                                  26,
                                  (clampedEnd - clampedStart) * pixelsPerHour
                                );
                                const isConflicting =
                                  doesSessionConflictWithSchedule(
                                    s.day,
                                    s.startHour,
                                    s.endHour,
                                    {
                                      courseId: peekGroupPreview.courseId,
                                      type: peekGroupPreview.group.type,
                                      groupId: peekGroupPreview.group.groupId,
                                      rawGroupIds:
                                        peekGroupPreview.group.rawGroupIds,
                                    }
                                  );
                                const borderCol = isConflicting
                                  ? '#EF4444'
                                  : adjustHexLightness(
                                      peekGroupPreview.baseColor,
                                      appTheme.isDark ? 0.14 : -0.16
                                    );
                                const fillCol = isConflicting
                                  ? appTheme.isDark
                                    ? 'rgba(239, 68, 68, 0.40)'
                                    : 'rgba(239, 68, 68, 0.28)'
                                  : hexToRgbaAlpha(
                                      peekGroupPreview.baseColor,
                                      appTheme.isDark ? 0.38 : 0.30
                                    );
                                const chipBgCol = isConflicting
                                  ? 'rgba(153, 27, 27, 0.90)'
                                  : 'rgba(15, 23, 42, 0.84)';

                                return (
                                  <Animated.View
                                    key={`peek-${peekGroupPreview.courseId}-${peekGroupPreview.group.type}-${peekGroupPreview.group.groupId}-${dayIndex}-${pIdx}`}
                                    pointerEvents="none"
                                    style={[
                                      styles.peekOverlayBlock,
                                      {
                                        top: previewTop,
                                        height: previewHeight,
                                        backgroundColor: fillCol,
                                        borderColor: borderCol,
                                        opacity: peekAnim,
                                      },
                                    ]}
                                  >
                                    <View
                                      style={[
                                        styles.peekOverlayLabelBox,
                                        { backgroundColor: chipBgCol },
                                      ]}
                                    >
                                      <Text
                                        style={styles.peekOverlayTitleText}
                                        numberOfLines={1}
                                      >
                                        {isConflicting
                                          ? `${t.peekConflictTag} • `
                                          : ''}
                                        {peekGroupPreview.courseName}
                                      </Text>
                                      <Text
                                        style={styles.peekOverlayTimeText}
                                        numberOfLines={1}
                                      >
                                        {t.formatEventTypeLabel(
                                          peekGroupPreview.group.type
                                        )}{' '}
                                        {peekGroupPreview.group.groupId} •{' '}
                                        {formatHour(s.startHour)}–
                                        {formatHour(s.endHour)}
                                      </Text>
                                    </View>
                                  </Animated.View>
                                );
                              })}
                        </View>
                      );
                    })}

                    {/* Feature 5: Current Real-World Time Horizontal Timeline Indicator */}
                    {showCurrentTimeIndicator && (
                      <View
                        pointerEvents="none"
                        style={[
                          styles.currentTimeLineContainer,
                          { top: currentTimeTopPx },
                        ]}
                      >
                        <View style={styles.currentTimeBadge}>
                          <Text style={styles.currentTimeBadgeText}>
                            {currentTimeFormatted}
                          </Text>
                        </View>
                        <View style={styles.currentTimeDot} />
                        <View style={styles.currentTimeHorizontalBar} />
                      </View>
                    )}
                  </View>
                </ScrollView>
              </>
            ) : (
              <>
                {/* MONTHLY CALENDAR VIEW (TASKS ONLY — RTL Sat on left ... Sun on right) */}
                <View style={styles.dayHeaderRow}>
                  <View style={styles.timeGutterHeader}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      style={[
                        styles.calendarViewToggleBtn,
                        styles.calendarViewToggleBtnActive,
                      ]}
                      onPress={handleToggleCalendarViewMode}
                      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                    >
                      <Text style={styles.calendarViewToggleIcon}>📊</Text>
                    </TouchableOpacity>
                  </View>
                  {RTL_MONTH_DAY_INDICES.map((dayIdx) => (
                    <View key={`m-hdr-${dayIdx}`} style={styles.dayHeaderCell}>
                      <Text style={styles.dayHeaderText} numberOfLines={1}>
                        {t.daysFull[dayIdx]}
                      </Text>
                    </View>
                  ))}
                </View>

                <ScrollView
                  nativeID="meatspoon-calendar-scroll"
                  style={styles.gridScroll}
                >
                  <View style={styles.monthGridContainer}>
                    <SkinnedCalendarBackground
                      skin={calendarSkin}
                      appTheme={appTheme}
                      hoursCount={Math.max(10, monthViewData.weeks.length * 2)}
                      pixelsPerHour={58}
                    />

                    {/* Left Gutter Column (keeps 7 day columns aligned with header & notebook margin line) */}
                    <View style={styles.monthLeftGutter} />

                    <View style={styles.monthWeeksColumn}>
                      {monthViewData.weeks.map((wk) => (
                        <View key={wk.weekKey} style={styles.monthWeekRow}>
                          {RTL_MONTH_DAY_INDICES.map((colDayIdx) => {
                            const cell = wk.days[colDayIdx];
                            const isToday = cell.dateISO === todayISO;
                            const dayExams =
                              monthViewData.examsByISO[cell.dateISO] || [];
                            const dayTasks =
                              monthViewData.tasksByISO[cell.dateISO] || [];

                            return (
                              <View
                                key={cell.dateISO}
                                style={[
                                  styles.monthDayCell,
                                  isToday && styles.monthDayCellToday,
                                  !cell.inCurrentMonth &&
                                    styles.monthDayCellOutside,
                                ]}
                              >
                                <View style={styles.monthDayTopRow}>
                                  <View
                                    style={[
                                      styles.monthDayNumberBadge,
                                      isToday &&
                                        styles.monthDayNumberBadgeToday,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.monthDayNumberText,
                                        isToday &&
                                          styles.monthDayNumberTextToday,
                                      ]}
                                    >
                                      {cell.dayOfMonth}
                                    </Text>
                                  </View>
                                </View>

                                <View style={styles.monthTasksList}>
                                  {dayExams.map((ex) => {
                                    const isNotebook =
                                      calendarSkin === 'notebook';
                                    const isComics = calendarSkin === 'comics';
                                    const isCork =
                                      calendarSkin === 'corkboard';
                                    const lightColor = isLightColor(ex.color);
                                    const examTextCol = isNotebook
                                      ? '#14141F'
                                      : lightColor
                                      ? '#111827'
                                      : '#FFFFFF';
                                    const examDayIdx = cell.date.getDay();

                                    return (
                                      <TouchableOpacity
                                        key={ex.id}
                                        activeOpacity={0.82}
                                        onPress={() =>
                                          setSelectedEvent({
                                            id: ex.id,
                                            courseId: ex.courseId,
                                            title: `📝 EXAM: ${ex.courseName}`,
                                            type: 'Exam',
                                            lecturer: ex.moedLabel,
                                            location: ex.displayDate,
                                            day: Math.min(
                                              4,
                                              Math.max(0, examDayIdx)
                                            ) as DayOfWeek,
                                            startHour: ex.startHour,
                                            endHour: ex.endHour,
                                            color: ex.color,
                                            examDateISO: ex.dateISO,
                                          })
                                        }
                                        style={[
                                          styles.monthTaskPill,
                                          {
                                            backgroundColor: isNotebook
                                              ? `${ex.color}6B`
                                              : ex.color,
                                            borderRadius: isCork
                                              ? 2
                                              : isComics
                                              ? 3
                                              : 5,
                                            borderWidth: 2.5,
                                            borderTopWidth: 2.5,
                                            borderBottomWidth: 2.5,
                                            borderLeftWidth: 2.5,
                                            borderRightWidth: 2.5,
                                            borderColor:
                                              examBarResolvedColors.outline,
                                            borderTopColor:
                                              examBarResolvedColors.outline,
                                            borderBottomColor:
                                              examBarResolvedColors.outline,
                                            borderLeftColor:
                                              examBarResolvedColors.outline,
                                            borderRightColor:
                                              examBarResolvedColors.outline,
                                          },
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.monthTaskPillText,
                                            {
                                              color: examTextCol,
                                              fontWeight: '800',
                                            },
                                          ]}
                                          numberOfLines={2}
                                        >
                                          📝{' '}
                                          {examNameMode === 'name'
                                            ? ex.courseName || ex.courseId
                                            : ex.courseId || ex.courseName}
                                        </Text>
                                        <Text
                                          style={[
                                            styles.monthTaskPillText,
                                            {
                                              color: examTextCol,
                                              fontSize: 8.5,
                                              opacity: 0.92,
                                            },
                                          ]}
                                          numberOfLines={1}
                                        >
                                          {ex.moedLabel}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}

                                  {dayTasks.map((tsk) => {
                                    const isNotebook =
                                      calendarSkin === 'notebook';
                                    const isComics = calendarSkin === 'comics';
                                    const isCork =
                                      calendarSkin === 'corkboard';
                                    const lightColor = isLightColor(
                                      tsk.resolvedColor
                                    );
                                    const pillTextCol = isNotebook
                                      ? '#14141F'
                                      : lightColor
                                      ? '#111827'
                                      : '#FFFFFF';

                                    return (
                                      <TouchableOpacity
                                        key={tsk.id}
                                        activeOpacity={0.82}
                                        onPress={() =>
                                          setSelectedTask({
                                            ...tsk,
                                            color: tsk.resolvedColor,
                                          })
                                        }
                                        style={[
                                          styles.monthTaskPill,
                                          {
                                            backgroundColor: isNotebook
                                              ? `${tsk.resolvedColor}66`
                                              : tsk.resolvedColor,
                                            borderRadius: isCork
                                              ? 2
                                              : isComics
                                              ? 3
                                              : 5,
                                            borderWidth: isComics
                                              ? 1.5
                                              : isNotebook
                                              ? 0
                                              : 1,
                                            borderColor: isComics
                                              ? '#000000'
                                              : 'rgba(255,255,255,0.35)',
                                            borderLeftWidth: isNotebook
                                              ? 3
                                              : isComics
                                              ? 1.5
                                              : 1,
                                            borderLeftColor: isNotebook
                                              ? tsk.resolvedColor
                                              : isComics
                                              ? '#000000'
                                              : 'rgba(255,255,255,0.35)',
                                          },
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.monthTaskPillText,
                                            { color: pillTextCol },
                                          ]}
                                          numberOfLines={2}
                                        >
                                          📌 {tsk.title}
                                        </Text>
                                      </TouchableOpacity>
                                    );
                                  })}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ))}
                    </View>
                  </View>
                </ScrollView>
              </>
            )}
            </Animated.View>

            {/* Feature 3: Draggable & 4-Corner Magnetized Floating "Free Time" Button (Clock Emoji Only) */}
            {floatingFreeTime && (
              <Animated.View
                {...floatingBtnPanResponder.panHandlers}
                style={[
                  styles.floatingFreeTimeBtn,
                  {
                    transform: [
                      { translateX: floatingPos.x },
                      { translateY: floatingPos.y },
                    ],
                  },
                ]}
              >
                <Text style={styles.floatingFreeTimeEmoji}>🕒</Text>
              </Animated.View>
            )}

            {/* Feature: Draggable & Non-Overlapping Floating "My Tasks" Button */}
            {floatingMyTasks && (
              <Animated.View
                {...floatingTasksBtnPanResponder.panHandlers}
                style={[
                  styles.floatingFreeTimeBtn,
                  styles.floatingMyTasksBtn,
                  {
                    transform: [
                      { translateX: floatingTasksPos.x },
                      { translateY: floatingTasksPos.y },
                    ],
                  },
                ]}
              >
                <Text style={styles.floatingFreeTimeEmoji}>📋</Text>
                {visibleDrawerTasks.length > 0 && (
                  <View style={styles.floatingTasksCountBadge}>
                    <Text style={styles.floatingTasksCountBadgeText}>
                      {visibleDrawerTasks.length > 99
                        ? '99+'
                        : visibleDrawerTasks.length}
                    </Text>
                  </View>
                )}
              </Animated.View>
            )}
          </View>

          {/* MY COURSES SECTION (Bottom in Portrait, Side Panel in Landscape) */}
          <View
            style={[
              styles.myCoursesSection,
              !myCoursesPinned && !isLandscape && styles.myCoursesSectionCompact,
              isLandscape && styles.myCoursesSectionLandscape,
            ]}
          >
            <View style={styles.myCoursesHeader}>
              <View style={styles.myCoursesTitleRow}>
                <TouchableOpacity
                  style={[
                    styles.pinToggleBtn,
                    myCoursesPinned
                      ? styles.pinToggleBtnActive
                      : styles.pinToggleBtnInactive,
                  ]}
                  activeOpacity={0.75}
                  onPress={() => setMyCoursesPinned((prev) => !prev)}
                >
                  <Text
                    style={[
                      styles.pinToggleIcon,
                      !myCoursesPinned && styles.pinToggleIconUnpinned,
                    ]}
                  >
                    📌
                  </Text>
                </TouchableOpacity>
                <Text style={styles.myCoursesTitle}>
                  {t.myCoursesTitle(
                    activeCourseItems.length,
                    visibleDrawerTasks.length
                  )}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {activeCourseItems.length > 0 && (
                  <TouchableOpacity onPress={() => handleOpenTaskModal()}>
                    <Text style={styles.addTaskHeaderLink}>{t.addTaskHeaderLink}</Text>
                  </TouchableOpacity>
                )}
                {highlightedKey ? (
                  <TouchableOpacity onPress={() => setHighlightedKey(null)}>
                    <Text style={styles.clearHighlightText}>{t.clearHighlightText}</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.myCoursesHint}>
                    {t.myCoursesHint}
                  </Text>
                )}
              </View>
            </View>

            {activeCourseItems.length === 0 ? (
              <Text style={styles.emptyMyCoursesText}>
                {t.emptyMyCoursesText}
              </Text>
            ) : (
              <ScrollView
                horizontal={!isLandscape}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={isLandscape}
                contentContainerStyle={
                  isLandscape
                    ? styles.myCoursesListLandscape
                    : styles.myCoursesList
                }
              >
                {activeCourseItems.map((item) => {
                  const isSelected = highlightedKey === item.relationKey;
                  const courseExams = item.courseId
                    ? trackedExams.filter((ex) =>
                        doesCourseIdMatch(ex.courseId, item.courseId)
                      )
                    : [];
                  const courseTasks = visibleDrawerTasks.filter(
                    (t) =>
                      t.relationKey === item.relationKey ||
                      (item.courseId &&
                        doesCourseIdMatch(t.courseId, item.courseId))
                  );

                  if (!myCoursesPinned) {
                    // Unpinned Minimal View: Course/Group Name + Number of Tasks only
                    return (
                      <TouchableOpacity
                        key={item.relationKey}
                        activeOpacity={0.8}
                        onPress={() => handleMyCourseItemPress(item.relationKey)}
                        style={[
                          styles.myCoursePill,
                          styles.myCoursePillMinimal,
                          isLandscape && styles.myCoursePillLandscape,
                          { borderLeftColor: item.color },
                          isSelected && styles.myCoursePillSelected,
                          item.isHidden && styles.myCoursePillHidden,
                        ]}
                      >
                        <View style={styles.myCourseMinimalRow}>
                          <Text
                            style={[
                              styles.myCourseName,
                              isSelected && { color: '#1D4ED8' },
                              item.isHidden && styles.textStrikethrough,
                            ]}
                            numberOfLines={1}
                          >
                            {item.title}
                          </Text>
                          <View
                            style={[
                              styles.myCourseTaskCountBadge,
                              courseTasks.length > 0 && {
                                backgroundColor: '#DBEAFE',
                                borderColor: '#93C5FD',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.myCourseTaskCountText,
                                courseTasks.length > 0 && { color: '#1D4ED8' },
                              ]}
                            >
                              {t.taskCountBadge(courseTasks.length)}
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  }

                  return (
                    <TouchableOpacity
                      key={item.relationKey}
                      activeOpacity={0.8}
                      onPress={() => handleMyCourseItemPress(item.relationKey)}
                      style={[
                        styles.myCoursePill,
                        isLandscape && styles.myCoursePillLandscape,
                        { borderLeftColor: item.color },
                        isSelected && styles.myCoursePillSelected,
                        item.isHidden && styles.myCoursePillHidden,
                      ]}
                    >
                      <View style={styles.myCoursePillTop}>
                        {item.courseId && (
                          <Text
                            style={[
                              styles.myCourseCode,
                              item.isHidden && styles.textStrikethrough,
                            ]}
                          >
                            {item.courseId}
                          </Text>
                        )}
                        <Text
                          style={[
                            styles.myCourseName,
                            isSelected && { color: '#1D4ED8' },
                            item.isHidden && styles.textStrikethrough,
                          ]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        <TouchableOpacity
                          style={styles.quickAddTaskIconBtn}
                          onPress={() => handleOpenTaskModal(item.relationKey)}
                        >
                          <Text style={styles.quickAddTaskIconText}>{t.quickAddTaskIconText}</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.myCourseSub} numberOfLines={1}>
                        {item.isHidden
                          ? t.hiddenCourseSubText
                          : `${item.typesSummary
                              .map((tp) => t.formatEventTypeLabel(tp))
                              .join(' • ')} (${item.sessionCount})`}
                      </Text>
                      {(showExamBar || showExamsOnCalendar) &&
                        courseExams.length > 0 && (
                        <Text style={styles.myCourseExamsText} numberOfLines={1}>
                          📝{' '}
                          {courseExams
                            .map(
                              (e) =>
                                `${e.moedLabel.split(' ')[0]} ${
                                  e.moedLabel.split(' ')[1] || ''
                                }: ${e.displayDate}`
                            )
                            .join(' | ')}
                        </Text>
                      )}

                      {/* Feature 4: Tasks/Assignments (מטלות) list with dynamic countdown — Touchable to open Task Details Modal */}
                      {courseTasks.length > 0 && (
                        <View style={styles.courseTasksList}>
                          {courseTasks.map((tsk) => {
                            const countdown = t.formatTaskCountdown(
                              tsk.deadlineISO,
                              nowDate.getTime()
                            );
                            const taskColor = getTaskCourseColor(tsk);
                            return (
                              <TouchableOpacity
                                key={tsk.id}
                                activeOpacity={0.75}
                                onPress={() =>
                                  setSelectedTask({ ...tsk, color: taskColor })
                                }
                                style={[
                                  styles.courseTaskItem,
                                  { borderLeftColor: taskColor },
                                ]}
                              >
                                <View style={{ flex: 1, marginRight: 4 }}>
                                  <Text
                                    style={styles.courseTaskTitle}
                                    numberOfLines={1}
                                  >
                                    📌 {tsk.title}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.courseTaskCountdown,
                                      countdown.isUrgent && {
                                        color: '#DC2626',
                                        fontWeight: '800',
                                      },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    ⏳ {countdown.text}
                                  </Text>
                                </View>
                                <TouchableOpacity
                                  onPress={() => handleDeleteTask(tsk.id)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                >
                                  <Text style={styles.deleteTaskBtnText}>✕</Text>
                                </TouchableOpacity>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>

        {/* MODAL 1: COURSE SEARCH, MERGED IDENTICAL GROUPS, SPECIAL FILTERS & AI RATINGS */}
        <Modal
          visible={searchModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => {
            stopPeekSchedulePreview(true);
            setSearchModalVisible(false);
          }}
        >
          <SafeAreaProvider style={{ backgroundColor: 'transparent' }}>
            <Animated.View style={{ flex: 1, opacity: peekModalOpacity }}>
              <SafeAreaView
                style={styles.modalContainer}
                edges={['top', 'left', 'right', 'bottom']}
              >
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{t.addTechnionCoursesTitle}</Text>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <TouchableOpacity
                      style={[styles.btn, { backgroundColor: '#F59E0B' }]}
                      onPress={() => handleSyncCheesefork(false)}
                      disabled={loadingLiveCatalog}
                    >
                      <Text style={styles.btnText}>
                        {loadingLiveCatalog ? t.syncingCheesefork : t.btnSyncCheesefork}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        stopPeekSchedulePreview(true);
                        setSearchModalVisible(false);
                      }}
                    >
                      <Text style={styles.closeText}>{t.btnClose}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

              <TextInput
                style={styles.searchInput}
                placeholder={t.searchCoursesPlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />

              {/* Global Special Group Filter Trigger Button */}
              <TouchableOpacity
                activeOpacity={0.82}
                style={styles.coursesGroupFilterBtn}
                onPress={() => setGroupFilterModalVisible(true)}
              >
                <Text style={styles.coursesGroupFilterBtnText}>
                  {t.coursesSpecialGroupFilterBtn}
                </Text>
                <View style={styles.coursesGroupFilterCountBadge}>
                  <Text style={styles.coursesGroupFilterCountText}>
                    {
                      SPECIAL_GROUP_FILTERS.filter(
                        (f) => includedSpecialGroups[f.id]
                      ).length
                    }
                    /{SPECIAL_GROUP_FILTERS.length}
                  </Text>
                </View>
              </TouchableOpacity>

              {loadingLiveCatalog ? (
                <View style={styles.centerLoading}>
                  <ActivityIndicator size="large" color="#3B82F6" />
                  <Text style={styles.loadingSubText}>
                    {t.fetchingCheeseforkSub(CHEESEFORK_JS_URL)}
                  </Text>
                </View>
              ) : filteredCatalog.length === 0 ? (
                <View style={styles.centerLoading}>
                  <Text style={styles.loadingSubText}>
                    {catalog.length === 0
                      ? t.noCoursesLoadedYet
                      : t.noCoursesMatchSearch}
                  </Text>
                </View>
              ) : (
                <ScrollView scrollEnabled={!isPeekingSchedule}>
                  {filteredCatalog.slice(0, 100).map((course, cIdx) => {
                    const isExpanded = expandedCourseId === course.courseId;

                    return (
                      <View key={course.courseId} style={styles.courseCard}>
                        <TouchableOpacity
                          style={styles.courseHeaderRow}
                          onPress={() => toggleExpandCourse(course.courseId)}
                        >
                          <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.courseTitle}>
                              {course.courseId} — {course.name}
                            </Text>
                            {course.exams && course.exams.length > 0 && (
                              <Text style={styles.courseExamSubText}>
                                📝{' '}
                                {course.exams
                                  .map((ex) => `${ex.moedLabel}: ${ex.displayDate}`)
                                  .join('  •  ')}
                              </Text>
                            )}
                          </View>
                          <Text style={styles.expandActionText}>
                            {isExpanded
                              ? t.hideGroupsBtn
                              : t.showGroupsBtn(course.groups.length)}
                          </Text>
                        </TouchableOpacity>

                        

                        {isExpanded &&
                          (course.groups.length === 0 ? (
                            <Text style={styles.groupSessions}>
                              {t.noScheduleSessionsMatch}
                            </Text>
                          ) : (
                            GROUP_SECTIONS.map((section) => {
                              const sectionGroups = course.groups.filter(
                                (g) => g.type === section.type
                              );
                              if (sectionGroups.length === 0) return null;

                              return (
                                <View
                                  key={section.type}
                                  style={[
                                    styles.groupCategoryContainer,
                                    {
                                      borderLeftColor: section.accentColor,
                                      backgroundColor: appTheme.isDark
                                        ? 'rgba(255,255,255,0.03)'
                                        : section.bgColor,
                                    },
                                  ]}
                                >
                                  <View
                                    style={[
                                      styles.groupCategoryHeader,
                                      { backgroundColor: section.accentColor },
                                    ]}
                                  >
                                    <Text style={styles.groupCategoryTitle}>
                                      {section.label} ({sectionGroups.length})
                                    </Text>
                                  </View>

                                  {sectionGroups.map((grp, gIdx) => {
                                    const isAdded = isCourseGroupAdded(
                                      course.courseId,
                                      grp
                                    );
                                    const hasConflict =
                                      !isAdded &&
                                      hasCourseGroupScheduleConflict(grp);
                                    const statusDotColor = isAdded
                                      ? '#3B82F6'
                                      : hasConflict
                                      ? '#EF4444'
                                      : '#22C55E';
                                    const existingCourseEvent = events.find(
                                      (e) =>
                                        doesCourseIdMatch(
                                          e.courseId,
                                          course.courseId
                                        )
                                    );
                                    const previewBaseColor =
                                      existingCourseEvent?.color ||
                                      activeColorPalette[
                                        cIdx % activeColorPalette.length
                                      ] ||
                                      section.accentColor;

                                    return (
                                      <View
                                        key={`${grp.type}_${grp.groupId}_${gIdx}`}
                                        style={[
                                          styles.groupRow,
                                          gIdx === 0 && {
                                            borderTopWidth: 0,
                                            marginTop: 0,
                                          },
                                        ]}
                                      >
                                        <View style={{ flex: 1 }}>
                                          {/* Live 3-State Status Dot (Blue = added, Red = conflict, Green = free) + Group Title */}
                                          <View style={styles.groupTitleRow}>
                                            <View
                                              style={[
                                                styles.groupStatusDot,
                                                {
                                                  backgroundColor:
                                                    statusDotColor,
                                                },
                                              ]}
                                            />
                                            <Text
                                              style={[
                                                styles.groupTitle,
                                                { flex: 1 },
                                              ]}
                                            >
                                              {t.groupRowTitle(
                                                grp.groupId,
                                                grp.lecturer
                                              )}
                                            </Text>
                                          </View>
                                          <Text style={styles.groupSessions}>
                                            {grp.sessions
                                              .map(
                                                (s) =>
                                                  `${t.daysFull[s.day] || DAYS[s.day]} ${formatHour(
                                                    s.startHour
                                                  )}-${formatHour(s.endHour)} (${
                                                    s.location || 'TBA'
                                                  })`
                                              )
                                              .join(', ')}
                                          </Text>
                                        </View>

                                        <View style={styles.groupRowActions}>
                                          <PeekScheduleButton
                                            accessibilityLabel={
                                              t.peekScheduleA11y
                                            }
                                            isDark={appTheme.isDark}
                                            baseStyle={styles.peekGroupBtn}
                                            pressedStyle={
                                              styles.peekGroupBtnPressed
                                            }
                                            onPeekStart={() =>
                                              startPeekSchedulePreview({
                                                courseId: course.courseId,
                                                courseName: course.name,
                                                group: grp,
                                                baseColor: previewBaseColor,
                                              })
                                            }
                                            onPeekEnd={(immediate) =>
                                              stopPeekSchedulePreview(
                                                Boolean(immediate)
                                              )
                                            }
                                          />

                                          <TouchableOpacity
                                            style={[
                                              styles.toggleGroupBtn,
                                              isAdded
                                                ? styles.removeGroupBtn
                                                : styles.addGroupBtn,
                                            ]}
                                            onPress={() =>
                                              toggleCourseGroup(
                                                course,
                                                grp,
                                                activeColorPalette[
                                                  cIdx %
                                                    activeColorPalette.length
                                                ]
                                              )
                                            }
                                          >
                                            <Text
                                              style={[
                                                styles.btnText,
                                                isAdded && styles.removeBtnText,
                                              ]}
                                            >
                                              {isAdded
                                                ? t.btnRemoveGroup
                                                : t.btnAddGroup}
                                            </Text>
                                          </TouchableOpacity>
                                        </View>
                                      </View>
                                    );
                                  })}
                                </View>
                              );
                            })
                          ))}
                      </View>
                    );
                  })}
                </ScrollView>
              )}
              </SafeAreaView>
            </Animated.View>
          </SafeAreaProvider>
        </Modal>

        {/* MODAL 2: EVENT INSPECTOR (COLOR SYNC + TWO DISTINCT REMOVAL OPTIONS) */}
        <Modal
          visible={!!selectedEvent}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedEvent(null)}
        >
          <View style={styles.modalBackdrop}>
            {selectedEvent && (
              <View style={styles.inspectorCard}>
                <Text style={styles.inspectorTitle}>
                  {selectedEvent.type === 'Exam' && selectedEvent.courseId
                    ? (() => {
                        const matchedCat = catalog.find((c) =>
                          doesCourseIdMatch(c.courseId, selectedEvent.courseId)
                        );
                        return matchedCat
                          ? `📝 EXAM: ${matchedCat.name}`
                          : selectedEvent.title;
                      })()
                    : selectedEvent.title}
                </Text>
                {selectedEvent.courseId && (
                  <Text style={styles.inspectorMeta}>
                    {t.inspectorCourseId(selectedEvent.courseId)}
                  </Text>
                )}
                {selectedEvent.groupId && (
                  <Text style={styles.inspectorMeta}>
                    {t.inspectorGroup(selectedEvent.groupId)}
                  </Text>
                )}
                <Text style={styles.inspectorMeta}>
                  {t.formatEventTypeLabel(selectedEvent.type)} •{' '}
                  {(() => {
                    const realDayIdx = selectedEvent.examDateISO
                      ? parseISODateLocal(selectedEvent.examDateISO).getDay()
                      : selectedEvent.day;
                    return (
                      t.daysFull[realDayIdx] ||
                      DAYS[selectedEvent.day] ||
                      ''
                    );
                  })()}{' '}
                  {formatHour(selectedEvent.startHour)} -{' '}
                  {formatHour(selectedEvent.endHour)}
                </Text>
                {selectedEvent.lecturer && (
                  <Text style={styles.inspectorMeta}>
                    {selectedEvent.type === 'Exam' ? t.inspectorExamLabel : t.inspectorInstructorLabel}{' '}
                    {selectedEvent.lecturer}
                  </Text>
                )}
                {selectedEvent.location && (
                  <View style={styles.inspectorLocationRow}>
                    <Text style={[styles.inspectorMeta, styles.inspectorLocationText]}>
                      {selectedEvent.type === 'Exam' ? t.inspectorDateLabel : t.inspectorLocationLabel}{' '}
                      {selectedEvent.location}
                    </Text>
                    {selectedEvent.type !== 'Exam' &&
                      (() => {
                        const mapsUrl = getBuildingMapsUrl(
                          selectedEvent.location
                        );
                        if (!mapsUrl) return null;
                        return (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            style={[
                              styles.navigateBuildingBtn,
                              {
                                borderColor:
                                  selectedEvent.color ||
                                  activeColorPalette[0] ||
                                  '#2563EB',
                              },
                            ]}
                            onPress={() => {
                              if (
                                Platform.OS === 'web' &&
                                typeof window !== 'undefined' &&
                                typeof window.open === 'function'
                              ) {
                                window.open(
                                  mapsUrl,
                                  '_blank',
                                  'noopener,noreferrer'
                                );
                              } else {
                                Linking.openURL(mapsUrl).catch(() =>
                                  Alert.alert(
                                    t.cannotOpenMapsTitle,
                                    t.cannotOpenMapsBody
                                  )
                                );
                              }
                            }}
                          >
                            <Text
                              style={[
                                styles.navigateBuildingBtnText,
                                {
                                  color:
                                    selectedEvent.color ||
                                    activeColorPalette[0] ||
                                    '#2563EB',
                                },
                              ]}
                            >
                              {t.btnNavigateBuilding}
                            </Text>
                          </TouchableOpacity>
                        );
                      })()}
                  </View>
                )}

                {selectedEvent.type !== 'Exam' && (
                  <>
                    <Text style={styles.sectionLabel}>
                      {t.inspectorBlockColorLabel}
                    </Text>
                    <View style={styles.colorRow}>
                      {activeColorPalette.map((hex) => (
                        <TouchableOpacity
                          key={hex}
                          onPress={() => updateEventColor(selectedEvent, hex)}
                          style={[
                            styles.colorSwatch,
                            { backgroundColor: hex },
                            selectedEvent.color === hex && styles.colorSwatchSelected,
                          ]}
                        />
                      ))}
                    </View>
                  </>
                )}

                <View style={styles.inspectorActionsColumn}>
                  {selectedEvent.type !== 'Exam' && (
                    <TouchableOpacity
                      style={[styles.inspectorOptionBtn, { backgroundColor: '#EF4444' }]}
                      onPress={() => deleteSingleEventInstance(selectedEvent.id)}
                    >
                      <Text style={styles.btnText}>{t.btnRemoveSpecificEvent}</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.inspectorOptionBtn, { backgroundColor: '#991B1B' }]}
                    onPress={() => deleteAllRelatedEvents(selectedEvent)}
                  >
                    <Text style={styles.btnText}>{t.btnRemoveAllRelatedEvents}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.inspectorOptionBtn, { backgroundColor: '#6B7280' }]}
                    onPress={() => setSelectedEvent(null)}
                  >
                    <Text style={styles.btnText}>{t.btnCancelDone}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </Modal>

        {/* MODAL 3: ADD CUSTOM EVENT (PRE-FILLED BY TAP-TO-CREATE OR MANUAL) */}
        <Modal
          visible={customModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setCustomModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.inspectorCard}>
              <Text style={styles.inspectorTitle}>{t.addCustomEventTitle}</Text>

              <TextInput
                style={styles.searchInput}
                placeholder={t.customEventTitlePlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={customTitle}
                onChangeText={setCustomTitle}
              />

              <Text style={styles.sectionLabel}>{t.groupAssignmentLabel}</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setGroupDropdownOpen((prev) => !prev)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <View
                    style={[
                      styles.dropdownColorDot,
                      {
                        backgroundColor: selectedAssignedGroup
                          ? selectedAssignedGroup.color
                          : customColor,
                      },
                    ]}
                  />
                  <Text style={styles.dropdownSelectorText} numberOfLines={1}>
                    {selectedAssignedGroup
                      ? `${selectedAssignedGroup.courseId ? `${selectedAssignedGroup.courseId} — ` : ''}${selectedAssignedGroup.title}`
                      : t.createNewGroupOption}
                  </Text>
                </View>
                <Text style={styles.dropdownArrow}>
                  {groupDropdownOpen ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {groupDropdownOpen && (
                <View style={styles.dropdownList}>
                  <TouchableOpacity
                    style={[
                      styles.dropdownOption,
                      customAssignedRelationKey === null &&
                        styles.dropdownOptionSelected,
                    ]}
                    onPress={() => {
                      setCustomAssignedRelationKey(null);
                      setGroupDropdownOpen(false);
                    }}
                  >
                    <Text style={[styles.dropdownOptionText, { fontWeight: '700' }]}>
                      {t.createNewGroupOption}
                    </Text>
                  </TouchableOpacity>

                  {activeCourseItems.map((item) => (
                    <TouchableOpacity
                      key={item.relationKey}
                      style={[
                        styles.dropdownOption,
                        customAssignedRelationKey === item.relationKey &&
                          styles.dropdownOptionSelected,
                      ]}
                      onPress={() => {
                        setCustomAssignedRelationKey(item.relationKey);
                        setCustomColor(item.color);
                        setGroupDropdownOpen(false);
                      }}
                    >
                      <View
                        style={[
                          styles.dropdownColorDot,
                          { backgroundColor: item.color },
                        ]}
                      />
                      <Text style={styles.dropdownOptionText} numberOfLines={1}>
                        {item.courseId ? `${item.courseId} — ` : `${t.customGroupPrefix} `}
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={styles.sectionLabel}>{t.dayOfWeekLabel}</Text>
              <View style={styles.daySelectorRow}>
                {DAYS.map((d, idx) => (
                  <TouchableOpacity
                    key={d}
                    onPress={() => setCustomDay(idx as DayOfWeek)}
                    style={[
                      styles.dayChip,
                      customDay === idx && { backgroundColor: '#3B82F6' },
                    ]}
                  >
                    <Text
                      style={{
                        color:
                          customDay === idx ? '#fff' : appTheme.textPrimary,
                        fontWeight: '600',
                      }}
                    >
                      {t.days5[idx] || d}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionLabel}>{t.startTimeLabel}</Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.timePickerTriggerBtn}
                    onPress={() => setClockPickerTarget('start')}
                  >
                    <Text style={styles.timePickerTriggerIcon}>🕒</Text>
                    <Text style={styles.timePickerTriggerText}>
                      {formatDecimalHourToHHMM(customStart)}
                    </Text>
                  </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionLabel}>{t.endTimeLabel}</Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.timePickerTriggerBtn}
                    onPress={() => setClockPickerTarget('end')}
                  >
                    <Text style={styles.timePickerTriggerIcon}>🕒</Text>
                    <Text style={styles.timePickerTriggerText}>
                      {formatDecimalHourToHHMM(customEnd)}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <ClockTimePickerModal
                visible={clockPickerTarget !== null}
                isDark={appTheme.isDark}
                label={
                  clockPickerTarget === 'end'
                    ? t.selectEndTime24h
                    : t.selectStartTime24h
                }
                initialDecimalHour={
                  clockPickerTarget === 'end'
                    ? timeValueToDecimalHour(customEnd)
                    : timeValueToDecimalHour(customStart)
                }
                accentColor={
                  (selectedAssignedGroup
                    ? selectedAssignedGroup.color
                    : customColor) ||
                  activeColorPalette[0] ||
                  '#3B82F6'
                }
                onCancel={() => setClockPickerTarget(null)}
                onConfirm={(decimalHour) => {
                  if (clockPickerTarget === 'start') {
                    setCustomStart(String(decimalHour));
                    const currentEndDec = timeValueToDecimalHour(customEnd);
                    if (currentEndDec <= decimalHour) {
                      setCustomEnd(String(Math.min(23.75, decimalHour + 1)));
                    }
                  } else if (clockPickerTarget === 'end') {
                    setCustomEnd(String(decimalHour));
                  }
                  setClockPickerTarget(null);
                }}
              />

              {!selectedAssignedGroup && (
                <>
                  <Text style={styles.sectionLabel}>{t.newGroupColorLabel}</Text>
                  <View style={styles.colorRow}>
                    {activeColorPalette.map((hex) => (
                      <TouchableOpacity
                        key={hex}
                        onPress={() => setCustomColor(hex)}
                        style={[
                          styles.colorSwatch,
                          { backgroundColor: hex },
                          customColor === hex && styles.colorSwatchSelected,
                        ]}
                      />
                    ))}
                  </View>
                </>
              )}

              <View style={styles.inspectorActions}>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#10B981' }]}
                  onPress={handleAddCustomEvent}
                >
                  <Text style={styles.btnText}>{t.btnAddToSchedule}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#6B7280' }]}
                  onPress={() => setCustomModalVisible(false)}
                >
                  <Text style={styles.btnText}>{t.btnCancel}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 4: AUTOMATIC SCHEDULE BUILDER (BACKTRACKING SOLVER) */}
        <Modal
          visible={autoBuilderModalVisible}
          animationType="slide"
          onRequestClose={() => setAutoBuilderModalVisible(false)}
        >
          <SafeAreaProvider>
            <SafeAreaView
              style={styles.modalContainer}
              edges={['top', 'left', 'right', 'bottom']}
            >
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{t.autoBuilderTitle}</Text>
                <TouchableOpacity onPress={() => setAutoBuilderModalVisible(false)}>
                  <Text style={styles.closeText}>{t.btnClose}</Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                {/* STEP 1: SELECT DESIRED COURSES */}
                <View style={styles.autoSectionCard}>
                  <Text style={styles.autoSectionTitle}>
                    {t.autoStep1SelectCourses(desiredCourseIds.length)}
                  </Text>

                  {desiredCourseIds.length > 0 && (
                    <View style={styles.selectedCoursesWrap}>
                      {desiredCourseIds.map((cid) => {
                        const cObj = catalog.find((c) => c.courseId === cid);
                        return (
                          <TouchableOpacity
                            key={cid}
                            style={styles.selectedCourseChip}
                            onPress={() => toggleDesiredCourse(cid)}
                          >
                            <Text style={styles.selectedCourseChipText}>
                              {cid} {cObj ? `• ${cObj.name}` : ''} ✕
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  <TextInput
                    style={styles.searchInput}
                    placeholder={t.autoSearchPlaceholder}
                    placeholderTextColor={appTheme.textMuted}
                    value={autoSearchQuery}
                    onChangeText={setAutoSearchQuery}
                  />

                  {loadingLiveCatalog ? (
                    <ActivityIndicator size="small" color="#3B82F6" />
                  ) : (
                    <View style={styles.autoCourseListBox}>
                      {autoFilteredCatalog.slice(0, 8).map((course) => {
                        const isSelected = desiredCourseIds.includes(course.courseId);
                        return (
                          <TouchableOpacity
                            key={course.courseId}
                            style={styles.autoCourseRow}
                            onPress={() => toggleDesiredCourse(course.courseId)}
                          >
                            <Text
                              style={styles.autoCourseRowText}
                              numberOfLines={1}
                            >
                              {course.courseId} — {course.name}
                            </Text>
                            <View
                              style={[
                                styles.autoSelectBadge,
                                isSelected && styles.autoSelectBadgeActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.autoSelectBadgeText,
                                  isSelected && { color: '#fff' },
                                ]}
                              >
                                {isSelected ? t.autoSelectedBadge : t.autoSelectBadge}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* STEP 2: MANDATORY LOCKED EVENTS */}
                <View style={styles.autoSectionCard}>
                  <View style={styles.autoSectionHeaderRow}>
                    <Text style={styles.autoSectionTitle}>
                      {t.autoStep2LockedEvents(lockedEvents.length)}
                    </Text>
                    <TouchableOpacity onPress={handleImportCurrentCustomAsLocked}>
                      <Text style={styles.importLinkText}>
                        {t.autoLockCurrentCustom}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {lockedEvents.length > 0 && (
                    <View style={{ marginBottom: 10, gap: 6 }}>
                      {lockedEvents.map((lockEv) => (
                        <View key={lockEv.id} style={styles.lockedItemRow}>
                          <Text style={styles.lockedItemText}>
                            🔒 {lockEv.title} • {t.daysFull[lockEv.day] || DAYS[lockEv.day]}{' '}
                            {formatHour(lockEv.startHour)}-{formatHour(lockEv.endHour)}
                          </Text>
                          <TouchableOpacity
                            onPress={() => {
                              setLockedEvents((prev) =>
                                prev.filter((e) => e.id !== lockEv.id)
                              );
                              setHasRunAutoBuilder(false);
                            }}
                          >
                            <Text style={styles.removeLockText}>{t.btnRemoveLock}</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <TextInput
                      style={[styles.searchInput, { flex: 1.5, marginBottom: 0 }]}
                      placeholder={t.lockedEventPlaceholder}
                      placeholderTextColor={appTheme.textMuted}
                      value={lockTitle}
                      onChangeText={setLockTitle}
                    />
                    <TextInput
                      style={[styles.searchInput, { flex: 0.7, marginBottom: 0 }]}
                      placeholder={t.lockedStartPlaceholder}
                      placeholderTextColor={appTheme.textMuted}
                      keyboardType="numeric"
                      value={lockStart}
                      onChangeText={setLockStart}
                    />
                    <TextInput
                      style={[styles.searchInput, { flex: 0.7, marginBottom: 0 }]}
                      placeholder={t.lockedEndPlaceholder}
                      placeholderTextColor={appTheme.textMuted}
                      keyboardType="numeric"
                      value={lockEnd}
                      onChangeText={setLockEnd}
                    />
                  </View>

                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {DAYS.map((d, idx) => (
                        <TouchableOpacity
                          key={d}
                          onPress={() => setLockDay(idx as DayOfWeek)}
                          style={[
                            styles.dayChip,
                            lockDay === idx && { backgroundColor: '#3B82F6' },
                          ]}
                        >
                          <Text
                            style={{
                              color:
                                lockDay === idx ? '#fff' : appTheme.textPrimary,
                              fontSize: 11,
                              fontWeight: '600',
                            }}
                          >
                            {t.days5[idx] || d}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <TouchableOpacity
                      style={[styles.btn, { backgroundColor: '#374151' }]}
                      onPress={handleAddLockedEvent}
                    >
                      <Text style={styles.btnText}>{t.btnLockSlot}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* STEP 3: GENERATE COMBINATIONS BUTTON */}
                <TouchableOpacity
                  style={styles.generateBtn}
                  onPress={handleRunAutoBuilder}
                >
                  <Text style={styles.generateBtnText}>
                    {t.btnGenerateCombinations}
                  </Text>
                </TouchableOpacity>

                {/* STEP 4: RESULTS PREVIEW (UP TO 2 COMBINATIONS) */}
                {hasRunAutoBuilder && (
                  <View style={{ marginTop: 14, marginBottom: 30 }}>
                    <Text style={styles.autoSectionTitle}>
                      {t.generatedOptionsTitle(generatedOptions.length)}
                    </Text>

                    {generatedOptions.length === 0 ? (
                      <Text style={styles.emptyMyCoursesText}>
                        {t.noCombinationsGenerated}
                      </Text>
                    ) : (
                      generatedOptions.map((opt) => (
                        <View key={opt.optionIndex} style={styles.optionResultCard}>
                          <View style={styles.optionHeaderRow}>
                            <Text style={styles.optionTitle}>
                              {t.optionCardTitle(opt.optionIndex)}
                            </Text>
                            <Text style={styles.optionFitBadge}>
                              {t.coursesFitBadge(
                                opt.includedCourses.length,
                                opt.includedCourses.length + opt.omittedCourses.length
                              )}
                            </Text>
                          </View>

                          <Text style={styles.optionSubHeading}>
                            {t.includedCoursesHeading(opt.includedCourses.length)}
                          </Text>
                          {opt.includedCourses.length === 0 ? (
                            <Text style={styles.optionItemText}>
                              {t.noneCouldFit}
                            </Text>
                          ) : (
                            opt.includedCourses.map((inc) => (
                              <View key={inc.courseId} style={styles.includedCourseRow}>
                                <Text style={styles.includedCourseTitle}>
                                  • {inc.courseId} — {inc.courseName}
                                </Text>
                                <Text style={styles.includedCourseGroups}>
                                  {[
                                    inc.lectureGroupId
                                      ? `${t.eventTypeLecture} ${inc.lectureGroupId}`
                                      : null,
                                    inc.tutorialGroupId
                                      ? `${t.eventTypeTutorial} ${inc.tutorialGroupId}`
                                      : null,
                                    inc.labGroupId
                                      ? `${t.eventTypeLab} ${inc.labGroupId}`
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' | ')}
                                </Text>
                              </View>
                            ))
                          )}

                          <Text
                            style={[
                              styles.optionSubHeading,
                              { marginTop: 8, color: '#B91C1C' },
                            ]}
                          >
                            {t.omittedCoursesHeading(opt.omittedCourses.length)}
                          </Text>
                          {opt.omittedCourses.length === 0 ? (
                            <Text style={styles.noOmittedText}>
                              {t.noneOmitted}
                            </Text>
                          ) : (
                            opt.omittedCourses.map((om) => (
                              <View key={om.courseId} style={styles.omittedCourseRow}>
                                <Text style={styles.omittedCourseTitle}>
                                  ✕ {om.courseId} — {om.courseName}
                                </Text>
                                <Text style={styles.omittedCourseReason}>
                                  {om.reason}
                                </Text>
                              </View>
                            ))
                          )}

                          <TouchableOpacity
                            style={styles.selectOptionBtn}
                            onPress={() => handleSelectGeneratedSchedule(opt)}
                          >
                            <Text style={styles.selectOptionBtnText}>
                              {t.btnSelectSchedule}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))
                    )}
                  </View>
                )}
              </ScrollView>
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>

        {/* MODAL 5: "I HAVE FREE TIME" (יש לי זמן פנוי) SPONTANEOUS FINDER */}
        <Modal
          visible={freeTimeModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setFreeTimeModalVisible(false)}
        >
          <View style={styles.bottomSheetBackdrop}>
            <View style={styles.bottomSheetCard}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {t.freeTimeModalTitle}
                  </Text>
                  {freeTimeCheckedAt && (
                    <Text style={styles.freeTimeSubHeader}>
                      {t.freeTimeSubHeader(
                        freeTimeDuration,
                        t.daysFull[freeTimeCheckedAt.getDay()] ||
                          DAYS[freeTimeCheckedAt.getDay()] ||
                          t.todayBtn,
                        formatHour(
                          freeTimeCheckedAt.getHours() +
                            freeTimeCheckedAt.getMinutes() / 60
                        )
                      )}
                    </Text>
                  )}
                </View>
                <TouchableOpacity onPress={() => setFreeTimeModalVisible(false)}>
                  <Text style={styles.closeText}>{t.btnClose}</Text>
                </TouchableOpacity>
              </View>

              {/* Inline Free Time Duration Selector (1h - 8h) synced with Settings -> Interface */}
              <View style={styles.freeTimeDurationInlineBar}>
                <Text style={styles.freeTimeDurationInlineLabel}>
                  {t.freeTimeDurationInlineLabel}
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.freeTimeDurationInlineChipsRow}
                >
                  {FREE_TIME_DURATION_OPTIONS.map((hrs) => {
                    const isSelected = freeTimeDuration === hrs;
                    return (
                      <TouchableOpacity
                        key={`ft-inline-${hrs}`}
                        activeOpacity={0.8}
                        style={[
                          styles.freeTimeDurationInlineChip,
                          isSelected && styles.freeTimeDurationInlineChipActive,
                        ]}
                        onPress={() => setFreeTimeDuration(hrs)}
                      >
                        <Text
                          style={[
                            styles.freeTimeDurationInlineChipText,
                            isSelected &&
                              styles.freeTimeDurationInlineChipTextActive,
                          ]}
                        >
                          {hrs}h
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {trackedCourseIds.length === 0 ? (
                <View style={styles.emptyFreeTimeBox}>
                  <Text style={styles.emptyFreeTimeTitle}>
                    {t.noTrackedCoursesTitle}
                  </Text>
                  <Text style={styles.emptyFreeTimeSub}>
                    {t.noTrackedCoursesSub}
                  </Text>
                </View>
              ) : spontaneousEvents.length === 0 ? (
                <View style={styles.emptyFreeTimeBox}>
                  <Text style={styles.emptyFreeTimeTitle}>
                    {t.noSessionsStartingTitle(freeTimeDuration)}
                  </Text>
                  <Text style={styles.emptyFreeTimeSub}>
                    {t.noSessionsStartingSub(
                      trackedCourseIds.length,
                      freeTimeDuration
                    )}
                  </Text>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 380 }}>
                  {spontaneousEvents.map((item) => (
                    <View
                      key={item.key}
                      style={[
                        styles.spontaneousCard,
                        { borderLeftColor: item.color },
                      ]}
                    >
                      <View style={styles.spontaneousTopRow}>
                        <Text style={styles.spontaneousCourseTitle} numberOfLines={1}>
                          {item.courseId ? `${item.courseId} — ` : ''}
                          {item.courseName}
                        </Text>
                        <View style={styles.startsInBadge}>
                          <Text style={styles.startsInBadgeText}>
                            {item.minutesUntilStart === 0
                              ? t.startingNowBadge
                              : t.inMinutesBadge(item.minutesUntilStart)}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.spontaneousTypeText}>
                        {t.spontaneousTypeGroupLine(
                          t.formatEventTypeLabel(item.type),
                          item.groupId,
                          item.lecturer
                        )}
                      </Text>

                      <View style={styles.spontaneousBottomRow}>
                        <Text style={styles.spontaneousTimeText}>
                          🕒 {formatHour(item.startHour)} – {formatHour(item.endHour)}
                        </Text>
                        <Text style={styles.spontaneousRoomText}>
                          {t.roomPrefix} {item.location}
                        </Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {/* MODAL 6: FEATURE 4 — CREATE TASK / ASSIGNMENT (מטלה) LINKED TO COURSE GROUP */}
        <Modal
          visible={taskModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setTaskModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.inspectorCard}>
              <Text style={styles.inspectorTitle}>{t.addCourseTaskTitle}</Text>

              <TextInput
                style={styles.searchInput}
                placeholder={t.taskTitlePlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={taskTitle}
                onChangeText={setTaskTitle}
              />

              <Text style={styles.sectionLabel}>{t.linkToCourseGroupLabel}</Text>
              <TouchableOpacity
                style={styles.dropdownSelector}
                onPress={() => setTaskDropdownOpen((prev) => !prev)}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    flex: 1,
                  }}
                >
                  <View
                    style={[
                      styles.dropdownColorDot,
                      {
                        backgroundColor: selectedTaskGroup
                          ? selectedTaskGroup.color
                          : '#3B82F6',
                      },
                    ]}
                  />
                  <Text style={styles.dropdownSelectorText} numberOfLines={1}>
                    {selectedTaskGroup
                      ? `${
                          selectedTaskGroup.courseId
                            ? `${selectedTaskGroup.courseId} — `
                            : ''
                        }${selectedTaskGroup.title}`
                      : t.selectCourseGroupOption}
                  </Text>
                </View>
                <Text style={styles.dropdownArrow}>
                  {taskDropdownOpen ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {taskDropdownOpen && (
                <View style={styles.dropdownList}>
                  {activeCourseItems.map((item) => (
                    <TouchableOpacity
                      key={item.relationKey}
                      style={[
                        styles.dropdownOption,
                        taskRelationKey === item.relationKey &&
                          styles.dropdownOptionSelected,
                      ]}
                      onPress={() => {
                        setTaskRelationKey(item.relationKey);
                        setTaskDropdownOpen(false);
                      }}
                    >
                      <View
                        style={[
                          styles.dropdownColorDot,
                          { backgroundColor: item.color },
                        ]}
                      />
                      <Text style={styles.dropdownOptionText} numberOfLines={1}>
                        {item.courseId ? `${item.courseId} — ` : ''}
                        {item.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={styles.sectionLabel}>
                {t.quickDeadlinePresetsLabel}
              </Text>
              <View style={styles.presetChipsRow}>
                {[
                  { label: t.preset3Days, days: 3 },
                  { label: t.preset1Week, days: 7 },
                  { label: t.preset2Weeks, days: 14 },
                  { label: t.preset1Month, days: 30 },
                ].map((preset) => (
                  <TouchableOpacity
                    key={preset.label}
                    style={styles.presetChip}
                    onPress={() => applyTaskPresetDays(preset.days)}
                  >
                    <Text style={styles.presetChipText}>{preset.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1.4 }}>
                  <Text style={styles.sectionLabel}>{t.deadlineDateLabel}</Text>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="25/12/2026"
                    placeholderTextColor={appTheme.textMuted}
                    value={taskDateStr}
                    onChangeText={setTaskDateStr}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionLabel}>{t.deadlineTimeLabel}</Text>
                  <TextInput
                    style={styles.searchInput}
                    placeholder="23:59"
                    placeholderTextColor={appTheme.textMuted}
                    value={taskTimeStr}
                    onChangeText={setTaskTimeStr}
                  />
                </View>
              </View>

              <Text style={styles.sectionLabel}>{t.taskStartDateLabel}</Text>
              <TextInput
                style={styles.searchInput}
                placeholder={t.taskStartDatePlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={taskStartDateStr}
                onChangeText={setTaskStartDateStr}
              />

              <TextInput
                style={styles.searchInput}
                placeholder={t.taskDescriptionPlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={taskDescription}
                onChangeText={setTaskDescription}
              />

              <TextInput
                style={styles.searchInput}
                placeholder={t.taskUrlPlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={taskUrl}
                onChangeText={setTaskUrl}
                autoCapitalize="none"
              />

              <View style={styles.inspectorActions}>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#EC4899' }]}
                  onPress={handleAddTask}
                >
                  <Text style={styles.btnText}>{t.btnSaveTask}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: '#6B7280' }]}
                  onPress={() => setTaskModalVisible(false)}
                >
                  <Text style={styles.btnText}>{t.btnCancel}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* MODAL 6B: TASK DETAILS MODAL (LARGE FORMAT VIEW OF SELECTED TASK) */}
        <Modal
          visible={!!selectedTask}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedTask(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.taskDetailCard}>
              {selectedTask && (
                <>
                  <View style={styles.taskDetailHeaderRow}>
                    <View
                      style={[
                        styles.taskDetailCourseBadge,
                        { backgroundColor: getTaskCourseColor(selectedTask) },
                      ]}
                    >
                      <Text style={styles.taskDetailCourseBadgeText}>
                        {selectedTask.courseId
                          ? `${selectedTask.courseId} • ${
                              selectedTask.courseTitle ||
                              selectedTask.groupTitle ||
                              t.fallbackCourseLabel
                            }`
                          : selectedTask.courseTitle ||
                            selectedTask.groupTitle ||
                            t.fallbackCourseLabel}
                      </Text>
                    </View>
                    {selectedTask.source && (
                      <View style={styles.taskDetailSourceChip}>
                        <Text style={styles.taskDetailSourceText}>
                          {selectedTask.source === 'Moodle'
                            ? t.sourceMoodle
                            : selectedTask.source === 'Webwork'
                            ? t.sourceWebwork
                            : t.sourceManual}
                        </Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.taskDetailTitle}>
                    📌 {selectedTask.title}
                  </Text>

                  <View style={styles.taskDetailMetaBox}>
                    {selectedTask.startISO ? (
                      <View style={{ marginBottom: 8 }}>
                        <Text style={styles.taskDetailMetaLabel}>
                          {t.taskOpensAtLabel}
                        </Text>
                        <Text style={styles.taskDetailMetaValue}>
                          {(() => {
                            const sd = new Date(selectedTask.startISO);
                            if (Number.isNaN(sd.getTime())) {
                              return selectedTask.startISO;
                            }
                            const dayLbl =
                              t.daysFull[sd.getDay()] ||
                              DAYS[sd.getDay()] ||
                              '';
                            const dd = String(sd.getDate()).padStart(2, '0');
                            const mm = String(sd.getMonth() + 1).padStart(
                              2,
                              '0'
                            );
                            const yyyy = sd.getFullYear();
                            return `${dayLbl}, ${dd}/${mm}/${yyyy}`;
                          })()}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={styles.taskDetailMetaLabel}>
                      {t.dueDateAndTimeLabel}
                    </Text>
                    <Text style={styles.taskDetailMetaValue}>
                      {(() => {
                        const d = new Date(selectedTask.deadlineISO);
                        if (Number.isNaN(d.getTime())) {
                          return selectedTask.deadlineISO;
                        }
                        const dayLabel = t.daysFull[d.getDay()] || DAYS[d.getDay()] || '';
                        const dd = d.getDate().toString().padStart(2, '0');
                        const mm = (d.getMonth() + 1).toString().padStart(2, '0');
                        const yyyy = d.getFullYear();
                        const hh = d.getHours().toString().padStart(2, '0');
                        const min = d.getMinutes().toString().padStart(2, '0');
                        return `${dayLabel}, ${dd}/${mm}/${yyyy} ${t.atTimeWord} ${hh}:${min}`;
                      })()}
                    </Text>
                    <Text
                      style={[
                        styles.taskDetailCountdownText,
                        t.formatTaskCountdown(
                          selectedTask.deadlineISO,
                          nowDate.getTime()
                        ).isUrgent && { color: '#DC2626' },
                      ]}
                    >
                      ⏳{' '}
                      {
                        t.formatTaskCountdown(
                          selectedTask.deadlineISO,
                          nowDate.getTime()
                        ).text
                      }
                    </Text>
                  </View>

                  {selectedTask.description ? (
                    <View style={styles.taskDetailDescBox}>
                      <Text style={styles.taskDetailMetaLabel}>
                        {t.descriptionLabel}
                      </Text>
                      <ScrollView style={{ maxHeight: 140 }}>
                        <Text style={styles.taskDetailDescText}>
                          {selectedTask.description}
                        </Text>
                      </ScrollView>
                    </View>
                  ) : null}

                  {selectedTask.url ? (
                    <TouchableOpacity
                      style={[
                        styles.inspectorOptionBtn,
                        { backgroundColor: '#0284C7', marginTop: 10 },
                      ]}
                      onPress={() => {
                        if (selectedTask.url) {
                          Linking.openURL(selectedTask.url).catch(() =>
                            Alert.alert(
                              t.cannotOpenLinkTitle,
                              selectedTask.url || ''
                            )
                          );
                        }
                      }}
                    >
                      <Text style={styles.btnText} numberOfLines={1}>
                        {t.btnOpenAssignmentLink}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <View
                    style={[
                      styles.inspectorActions,
                      { marginTop: 14, gap: 8 },
                    ]}
                  >
                    <TouchableOpacity
                      style={[
                        styles.btn,
                        {
                          backgroundColor: isTaskMarkedDone(selectedTask)
                            ? '#6B7280'
                            : '#10B981',
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                        },
                      ]}
                      onPress={() => {
                        const targetTask = selectedTask;
                        setSelectedTask(null);
                        if (isTaskMarkedDone(targetTask)) {
                          handleUndoneTask(targetTask);
                        } else {
                          handleCompleteTask(targetTask);
                        }
                      }}
                    >
                      <Text style={styles.btnText}>
                        {isTaskMarkedDone(selectedTask)
                          ? t.btnTaskUndone
                          : t.btnTaskDone}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.btn,
                        {
                          backgroundColor: '#EF4444',
                          paddingVertical: 10,
                          paddingHorizontal: 14,
                        },
                      ]}
                      onPress={() => {
                        const idToRemove = selectedTask.id;
                        setSelectedTask(null);
                        handleDeleteTask(idToRemove);
                      }}
                    >
                      <Text style={styles.btnText}>{t.btnTaskDelete}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.btn,
                        {
                          backgroundColor: '#374151',
                          paddingVertical: 10,
                          paddingHorizontal: 18,
                        },
                      ]}
                      onPress={() => setSelectedTask(null)}
                    >
                      <Text style={styles.btnText}>{t.btnClose}</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </View>
        </Modal>

        {/* MODAL 6C: "MY TASKS" MODAL (ALL TASKS SORTED BY URGENCY WITH OVERDUE HIGHLIGHT, SHOW DONE TOGGLE & DONE/UNDONE) */}
        <Modal
          visible={myTasksModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setMyTasksModalVisible(false)}
        >
          <View style={styles.bottomSheetBackdrop}>
            <View style={styles.bottomSheetCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.modalTitle}>
                    {t.myTasksModalTitle(
                      activeTasks.length,
                      tasks.length - activeTasks.length
                    )}
                  </Text>
                  <Text style={styles.freeTimeSubHeader}>
                    {t.myTasksModalSub}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {activeCourseItems.length > 0 && (
                    <TouchableOpacity
                      style={[styles.btn, { backgroundColor: '#EC4899' }]}
                      onPress={() => {
                        setMyTasksModalVisible(false);
                        handleOpenTaskModal();
                      }}
                    >
                      <Text style={styles.btnText}>{t.btnPlusTask}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={() => setMyTasksModalVisible(false)}>
                    <Text style={styles.closeText}>{t.btnClose}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Header Controls Bar: "Show Done" & "Group Courses" Toggles */}
              <View style={styles.myTasksShowDoneBar}>
                <View style={styles.myTasksToggleControlItem}>
                  <Text
                    style={styles.myTasksShowDoneLabel}
                    numberOfLines={1}
                  >
                    {t.showDoneLabel(tasks.length - activeTasks.length)}
                  </Text>
                  <Switch
                    value={showDoneTasks}
                    onValueChange={setShowDoneTasks}
                    trackColor={{ false: '#D1D5DB', true: '#10B981' }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                <View style={styles.myTasksToggleDivider} />

                <View style={styles.myTasksToggleControlItem}>
                  <Text
                    style={styles.myTasksShowDoneLabel}
                    numberOfLines={1}
                  >
                    {t.groupCoursesLabel}
                  </Text>
                  <Switch
                    value={groupTasksByCourse}
                    onValueChange={setGroupTasksByCourse}
                    trackColor={{ false: '#D1D5DB', true: '#3B82F6' }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </View>

              {(() => {
                const compareTasksByDeadline = (
                  a: CourseTask,
                  b: CourseTask
                ) => {
                  const tA = new Date(a.deadlineISO).getTime();
                  const tB = new Date(b.deadlineISO).getTime();
                  if (Number.isNaN(tA) && Number.isNaN(tB)) return 0;
                  if (Number.isNaN(tA)) return 1;
                  if (Number.isNaN(tB)) return -1;
                  return tA - tB;
                };

                const visibleTasks = tasks
                  .filter((tsk) => showDoneTasks || !isTaskMarkedDone(tsk))
                  .sort((a, b) => {
                    const doneA = isTaskMarkedDone(a);
                    const doneB = isTaskMarkedDone(b);
                    // Active (incomplete) tasks always render first; completed tasks pushed to the bottom
                    if (doneA !== doneB) {
                      return doneA ? 1 : -1;
                    }
                    return compareTasksByDeadline(a, b);
                  });

                if (visibleTasks.length === 0) {
                  return (
                    <View style={styles.emptyFreeTimeBox}>
                      <Text style={styles.emptyFreeTimeTitle}>
                        {t.noPendingTasksTitle}
                      </Text>
                      <Text style={styles.emptyFreeTimeSub}>
                        {tasks.length > 0 && !showDoneTasks
                          ? t.allTasksCompletedShowDoneHint
                          : t.allAssignmentsDoneHint}
                      </Text>
                    </View>
                  );
                }

                const nowMs = nowDate.getTime();

                const formatFullDue = (deadlineISO: string): string => {
                  const d = new Date(deadlineISO);
                  const ms = d.getTime();
                  if (Number.isNaN(ms)) return deadlineISO;
                  const dayLabel = t.daysFull[d.getDay()] || DAYS[d.getDay()] || '';
                  const dd = String(d.getDate()).padStart(2, '0');
                  const mm = String(d.getMonth() + 1).padStart(2, '0');
                  const yyyy = d.getFullYear();
                  const hh = String(d.getHours()).padStart(2, '0');
                  const min = String(d.getMinutes()).padStart(2, '0');
                  return `${dayLabel} ${dd}/${mm}/${yyyy} • ${hh}:${min}`;
                };

                const formatCompactDue = (deadlineISO: string): string => {
                  const d = new Date(deadlineISO);
                  const ms = d.getTime();
                  if (Number.isNaN(ms)) return deadlineISO;
                  const dayLabel = t.daysFull[d.getDay()] || DAYS[d.getDay()] || '';
                  const dd = String(d.getDate()).padStart(2, '0');
                  const mm = String(d.getMonth() + 1).padStart(2, '0');
                  const hh = String(d.getHours()).padStart(2, '0');
                  const min = String(d.getMinutes()).padStart(2, '0');
                  return `${dayLabel} ${dd}/${mm} • ${hh}:${min}`;
                };

                const toggleTaskMinimized = (tsk: CourseTask) => {
                  const currentlyMinimized = isTaskEffectivelyMinimized(
                    tsk,
                    nowMs,
                    minimizedTaskIds,
                    expandedFutureTaskIds
                  );
                  const startMs = tsk.startISO
                    ? new Date(tsk.startISO).getTime()
                    : NaN;
                  const isFutureStart =
                    !Number.isNaN(startMs) && startMs > nowMs;

                  if (currentlyMinimized) {
                    // User manually expands/restores this task
                    setMinimizedTaskIds((prev) => {
                      if (!prev[tsk.id]) return prev;
                      const next = { ...prev };
                      delete next[tsk.id];
                      return next;
                    });
                    if (isFutureStart) {
                      setExpandedFutureTaskIds((prev) => ({
                        ...prev,
                        [tsk.id]: true,
                      }));
                    }
                  } else {
                    // User manually minimizes ("-") this task
                    setMinimizedTaskIds((prev) => ({
                      ...prev,
                      [tsk.id]: true,
                    }));
                    if (expandedFutureTaskIds[tsk.id]) {
                      setExpandedFutureTaskIds((prev) => {
                        const next = { ...prev };
                        delete next[tsk.id];
                        return next;
                      });
                    }
                  }
                };

                const toggleBundleMinimized = (bundleKey: string) => {
                  setMinimizedBundleKeys((prev) => ({
                    ...prev,
                    [bundleKey]: !prev[bundleKey],
                  }));
                };

                const renderTaskCardOrMinimizedRow = (tsk: CourseTask) => {
                  const isDone = isTaskMarkedDone(tsk);
                  const deadlineDate = new Date(tsk.deadlineISO);
                  const deadlineMs = deadlineDate.getTime();
                  const isOverdue =
                    !isDone && !Number.isNaN(deadlineMs) && deadlineMs < nowMs;
                  const countdown = t.formatTaskCountdown(tsk.deadlineISO, nowMs);
                  const taskColor = getTaskCourseColor(tsk);
                  const isMinimized =
                    !isDone &&
                    isTaskEffectivelyMinimized(
                      tsk,
                      nowMs,
                      minimizedTaskIds,
                      expandedFutureTaskIds
                    );
                  const startMs = tsk.startISO
                    ? new Date(tsk.startISO).getTime()
                    : NaN;
                  const isFutureStart =
                    !Number.isNaN(startMs) && startMs > nowMs;
                  const futureStartShortLabel = isFutureStart
                    ? (() => {
                        const sd = new Date(startMs);
                        return `${String(sd.getDate()).padStart(
                          2,
                          '0'
                        )}/${String(sd.getMonth() + 1).padStart(2, '0')}`;
                      })()
                    : '';
                  const accentColor = isDone
                    ? '#9CA3AF'
                    : isOverdue
                    ? '#DC2626'
                    : taskColor;

                  if (isMinimized) {
                    return (
                      <TouchableOpacity
                        key={tsk.id}
                        activeOpacity={0.78}
                        onPress={() => toggleTaskMinimized(tsk)}
                        style={[
                          styles.myTasksItemMinimizedRow,
                          { borderLeftColor: accentColor },
                          isOverdue && styles.myTasksItemCardOverdue,
                          isDone && styles.myTasksItemCardDone,
                        ]}
                      >
                        <Text
                          style={[
                            styles.myTasksItemMinimizedTitle,
                            isDone && styles.myTasksItemTitleDone,
                          ]}
                          numberOfLines={1}
                        >
                          {tsk.title}
                        </Text>
                        <View style={styles.myTasksItemMinimizedRight}>
                          <Text
                            style={[
                              styles.myTasksItemMinimizedDue,
                              isOverdue && {
                                color: appTheme.isDark ? '#F87171' : '#DC2626',
                                fontWeight: '800',
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {isFutureStart
                              ? `${t.taskOpensFutureHint(
                                  futureStartShortLabel
                                )} • `
                              : ''}
                            {formatCompactDue(tsk.deadlineISO)}
                          </Text>
                          <Text style={styles.myTasksMinimizedChevron}>▾</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  }

                  const formattedDue = formatFullDue(tsk.deadlineISO);

                  return (
                    <View
                      key={tsk.id}
                      style={[
                        styles.myTasksItemCard,
                        { borderLeftColor: accentColor },
                        isOverdue && styles.myTasksItemCardOverdue,
                        isDone && styles.myTasksItemCardDone,
                      ]}
                    >
                      <TouchableOpacity
                        style={{ flex: 1, marginRight: 10 }}
                        activeOpacity={0.75}
                        onPress={() => {
                          setMyTasksModalVisible(false);
                          setSelectedTask({ ...tsk, color: taskColor });
                        }}
                      >
                        <View style={styles.myTasksItemHeaderRow}>
                          <View
                            style={[
                              styles.myTasksCourseBadge,
                              { backgroundColor: taskColor },
                            ]}
                          >
                            <Text
                              style={styles.myTasksCourseBadgeText}
                              numberOfLines={1}
                            >
                              {tsk.courseId
                                ? `${tsk.courseId} • ${
                                    tsk.courseTitle ||
                                    tsk.groupTitle ||
                                    t.fallbackCourseLabel
                                  }`
                                : tsk.courseTitle ||
                                  tsk.groupTitle ||
                                  t.generalBundleLabel}
                            </Text>
                          </View>

                          {isDone ? (
                            <View style={styles.myTasksCompletedBadge}>
                              <Text style={styles.myTasksCompletedBadgeText}>
                                {t.completedBadge}
                              </Text>
                            </View>
                          ) : (
                            isOverdue && (
                              <View style={styles.myTasksOverdueBadge}>
                                <Text style={styles.myTasksOverdueBadgeText}>
                                  {t.overdueBadge}
                                </Text>
                              </View>
                            )
                          )}

                          {tsk.source && (
                            <Text style={styles.myTasksSourceLabel}>
                              {tsk.source === 'Moodle'
                                ? t.sourceMoodle
                                : tsk.source === 'Webwork'
                                ? t.sourceWebwork
                                : t.sourceManual}
                            </Text>
                          )}
                        </View>

                        <Text
                          style={[
                            styles.myTasksItemTitle,
                            isDone && styles.myTasksItemTitleDone,
                          ]}
                          numberOfLines={2}
                        >
                          {tsk.title}
                        </Text>

                        <Text style={styles.myTasksItemDueText}>
                          📅 {formattedDue}
                        </Text>

                        <Text
                          style={[
                            styles.myTasksItemCountdown,
                            !isDone &&
                              (isOverdue || countdown.isUrgent) &&
                              styles.myTasksItemCountdownUrgent,
                            isDone && { color: '#6B7280' },
                          ]}
                        >
                          {isDone
                            ? t.markedAsDoneText
                            : `${isOverdue ? '🚨 ' : '⏳ '}${countdown.text}`}
                        </Text>
                      </TouchableOpacity>

                      <View style={styles.myTasksActionButtonsRow}>
                        {isDone ? (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            style={styles.myTasksUndoneBtn}
                            onPress={() => handleUndoneTask(tsk)}
                          >
                            <Text style={styles.myTasksUndoneBtnText}>
                              {t.btnUndoneShort}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <TouchableOpacity
                            activeOpacity={0.8}
                            style={styles.myTasksDoneBtn}
                            onPress={() => handleCompleteTask(tsk)}
                          >
                            <Text style={styles.myTasksDoneBtnText}>
                              {t.btnTaskDone}
                            </Text>
                          </TouchableOpacity>
                        )}

                        <TouchableOpacity
                          activeOpacity={0.8}
                          style={styles.myTasksMinimizeBtn}
                          onPress={() => toggleTaskMinimized(tsk)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        >
                          <Text style={styles.myTasksMinimizeBtnText}>–</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                };

                if (!groupTasksByCourse) {
                  return (
                    <ScrollView
                      style={{ maxHeight: 420 }}
                      showsVerticalScrollIndicator={false}
                    >
                      {visibleTasks.map((tsk) =>
                        renderTaskCardOrMinimizedRow(tsk)
                      )}
                    </ScrollView>
                  );
                }

                // Grouped View ("Group Courses" === true):
                // 1. Group active (incomplete) tasks by course into visual course bundles.
                // 2. Sort tasks inside each bundle by earliest due date first.
                // 3. Sort course bundles by the earliest due date of any active task in that course.
                // 4. Keep completed ("DONE") tasks at the bottom of the list when "Show Done" is ON.
                const activeVisibleTasks = visibleTasks.filter(
                  (t) => !isTaskMarkedDone(t)
                );
                const doneVisibleTasks = visibleTasks.filter((t) =>
                  isTaskMarkedDone(t)
                );

                type CourseTaskBundle = {
                  key: string;
                  courseId?: string;
                  courseName: string;
                  label: string;
                  color: string;
                  tasks: CourseTask[];
                  earliestDeadlineMs: number;
                  earliestTask: CourseTask;
                  hasOverdue: boolean;
                };

                const bundleMap = new Map<
                  string,
                  {
                    key: string;
                    courseId?: string;
                    courseName: string;
                    color: string;
                    tasks: CourseTask[];
                  }
                >();

                for (const tsk of activeVisibleTasks) {
                  const rawCourseId = (tsk.courseId || '').trim();
                  const normCourseId = rawCourseId
                    ? rawCourseId.replace(/^0+/, '') || rawCourseId
                    : '';
                  const rawTitle = (
                    tsk.courseTitle ||
                    tsk.groupTitle ||
                    ''
                  ).trim();
                  const isGenericTitle =
                    !rawTitle ||
                    rawTitle.toLowerCase() === 'course' ||
                    rawTitle.toLowerCase() === 'course tasks' ||
                    rawTitle.toLowerCase() === 'general';

                  const bundleKey = normCourseId
                    ? `course:${normCourseId}`
                    : !isGenericTitle
                    ? `title:${rawTitle.toLowerCase()}`
                    : 'general';

                  const taskColor = getTaskCourseColor(tsk);

                  if (!bundleMap.has(bundleKey)) {
                    const matchedActiveCourse = rawCourseId
                      ? activeCourseItems.find((item) =>
                          doesCourseIdMatch(item.courseId, rawCourseId)
                        )
                      : !isGenericTitle
                      ? activeCourseItems.find(
                          (item) =>
                            item.relationKey === tsk.relationKey ||
                            item.title.toLowerCase() === rawTitle.toLowerCase()
                        )
                      : undefined;

                    const resolvedCourseId =
                      matchedActiveCourse?.courseId || rawCourseId || undefined;
                    const resolvedName =
                      matchedActiveCourse?.title ||
                      (!isGenericTitle ? rawTitle : t.generalBundleLabel);

                    bundleMap.set(bundleKey, {
                      key: bundleKey,
                      courseId: resolvedCourseId,
                      courseName: resolvedName,
                      color:
                        bundleKey === 'general' && isGenericTitle
                          ? '#6B7280'
                          : matchedActiveCourse?.color || taskColor,
                      tasks: [tsk],
                    });
                  } else {
                    bundleMap.get(bundleKey)!.tasks.push(tsk);
                  }
                }

                const sortedBundles: CourseTaskBundle[] = Array.from(
                  bundleMap.values()
                )
                  .map((entry) => {
                    const sortedCourseTasks = [...entry.tasks].sort(
                      compareTasksByDeadline
                    );
                    const earliestTask = sortedCourseTasks[0];
                    const earliestMs = new Date(
                      earliestTask.deadlineISO
                    ).getTime();
                    const earliestDeadlineMs = Number.isNaN(earliestMs)
                      ? Number.MAX_SAFE_INTEGER
                      : earliestMs;
                    const hasOverdue = sortedCourseTasks.some((t) => {
                      const ms = new Date(t.deadlineISO).getTime();
                      return !Number.isNaN(ms) && ms < nowMs;
                    });
                    const label = entry.courseId
                      ? `${entry.courseId} • ${entry.courseName}`
                      : entry.courseName;

                    return {
                      key: entry.key,
                      courseId: entry.courseId,
                      courseName: entry.courseName,
                      label,
                      color: entry.color,
                      tasks: sortedCourseTasks,
                      earliestDeadlineMs,
                      earliestTask,
                      hasOverdue,
                    };
                  })
                  .sort((a, b) => a.earliestDeadlineMs - b.earliestDeadlineMs);

                return (
                  <ScrollView
                    style={{ maxHeight: 420 }}
                    showsVerticalScrollIndicator={false}
                  >
                    {sortedBundles.map((bundle) => {
                      const isBundleMinimized = Boolean(
                        minimizedBundleKeys[bundle.key]
                      );
                      const nextDueCompact = formatCompactDue(
                        bundle.earliestTask.deadlineISO
                      );
                      const nextCountdown = t.formatTaskCountdown(
                        bundle.earliestTask.deadlineISO,
                        nowMs
                      );

                      if (isBundleMinimized) {
                        return (
                          <TouchableOpacity
                            key={bundle.key}
                            activeOpacity={0.8}
                            onPress={() => toggleBundleMinimized(bundle.key)}
                            style={[
                              styles.myTasksBundleMinimizedRow,
                              {
                                borderLeftColor: bundle.hasOverdue
                                  ? '#DC2626'
                                  : bundle.color,
                              },
                              bundle.hasOverdue &&
                                styles.myTasksItemCardOverdue,
                            ]}
                          >
                            <View style={styles.myTasksBundleMinimizedLeft}>
                              <View
                                style={[
                                  styles.myTasksBundleColorDot,
                                  { backgroundColor: bundle.color },
                                ]}
                              />
                              <Text
                                style={styles.myTasksBundleMinimizedTitle}
                                numberOfLines={1}
                              >
                                {bundle.label}
                              </Text>
                            </View>

                            <View style={styles.myTasksBundleMinimizedRight}>
                              <View style={styles.myTasksBundleCountBadge}>
                                <Text
                                  style={styles.myTasksBundleCountBadgeText}
                                >
                                  {t.taskCountBadge(bundle.tasks.length)}
                                </Text>
                              </View>
                              <Text
                                style={[
                                  styles.myTasksBundleMinimizedDue,
                                  (bundle.hasOverdue ||
                                    nextCountdown.isUrgent) && {
                                    color: appTheme.isDark
                                      ? '#F87171'
                                      : '#DC2626',
                                    fontWeight: '800',
                                  },
                                ]}
                                numberOfLines={1}
                              >
                                {nextDueCompact}
                              </Text>
                              <Text style={styles.myTasksMinimizedChevron}>
                                ▸
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      }

                      return (
                        <View
                          key={bundle.key}
                          style={[
                            styles.myTasksBundleContainer,
                            {
                              borderLeftColor: bundle.hasOverdue
                                ? '#DC2626'
                                : bundle.color,
                            },
                          ]}
                        >
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => toggleBundleMinimized(bundle.key)}
                            style={styles.myTasksBundleHeader}
                          >
                            <View style={styles.myTasksBundleHeaderLeft}>
                              <View
                                style={[
                                  styles.myTasksBundleColorDot,
                                  { backgroundColor: bundle.color },
                                ]}
                              />
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={styles.myTasksBundleHeaderTitle}
                                  numberOfLines={1}
                                >
                                  {bundle.label}
                                </Text>
                                <Text
                                  style={[
                                    styles.myTasksBundleHeaderSub,
                                    (bundle.hasOverdue ||
                                      nextCountdown.isUrgent) && {
                                      color: appTheme.isDark
                                        ? '#F87171'
                                        : '#DC2626',
                                      fontWeight: '700',
                                    },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {bundle.hasOverdue ? '🚨 ' : '⏳ '}
                                  {t.nextDuePrefix(nextDueCompact, nextCountdown.text)}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.myTasksBundleHeaderRight}>
                              <View style={styles.myTasksBundleCountBadge}>
                                <Text
                                  style={styles.myTasksBundleCountBadgeText}
                                >
                                  {t.taskCountBadge(bundle.tasks.length)}
                                </Text>
                              </View>
                              <Text style={styles.myTasksMinimizedChevron}>
                                ▾
                              </Text>
                            </View>
                          </TouchableOpacity>

                          <View style={styles.myTasksBundleBody}>
                            {bundle.tasks.map((tsk) =>
                              renderTaskCardOrMinimizedRow(tsk)
                            )}
                          </View>
                        </View>
                      );
                    })}

                    {doneVisibleTasks.length > 0 && (
                      <View style={styles.myTasksDoneSectionWrap}>
                        {sortedBundles.length > 0 && (
                          <Text style={styles.myTasksDoneSectionHeader}>
                            {t.completedTasksSectionHeader(doneVisibleTasks.length)}
                          </Text>
                        )}
                        {doneVisibleTasks.map((tsk) =>
                          renderTaskCardOrMinimizedRow(tsk)
                        )}
                      </View>
                    )}
                  </ScrollView>
                );
              })()}
            </View>
          </View>
        </Modal>

        {/* MODAL 7: FEATURE 6 — IMPORT SCHEDULE FROM PASTED BACKUP JSON */}
        <Modal
          visible={backupModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setBackupModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.inspectorCard}>
              <Text style={styles.inspectorTitle}>{t.importScheduleModalTitle}</Text>
              <Text style={styles.inspectorMeta}>
                {t.importScheduleModalSub}
              </Text>

              <TextInput
                style={[
                  styles.searchInput,
                  {
                    minHeight: 150,
                    maxHeight: 240,
                    textAlignVertical: 'top',
                    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                    fontSize: 12,
                    marginTop: 8,
                  },
                ]}
                multiline
                placeholder={t.pasteBackupPlaceholder}
                placeholderTextColor={appTheme.textMuted}
                value={importJsonText}
                onChangeText={setImportJsonText}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {backupBusy ? (
                <View style={{ paddingVertical: 16, alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#2563EB" />
                </View>
              ) : (
                <View style={styles.inspectorActionsColumn}>
                  <TouchableOpacity
                    style={[
                      styles.inspectorOptionBtn,
                      { backgroundColor: '#2563EB' },
                    ]}
                    onPress={handleLoadBackupFromText}
                  >
                    <Text style={styles.btnText}>{t.btnLoadBackup}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.inspectorOptionBtn,
                      { backgroundColor: '#6B7280' },
                    ]}
                    onPress={() => {
                      setImportJsonText('');
                      setBackupModalVisible(false);
                    }}
                  >
                    <Text style={styles.btnText}>{t.btnCancel}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {/* MODAL 8: ABOUT / CREDITS */}
        <Modal
          visible={aboutModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setAboutModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.inspectorCard}>
              <Text style={styles.inspectorTitle}>{t.aboutModalTitle}</Text>
              <Text style={[styles.inspectorMeta, { marginBottom: 8 }]}>
                {t.isHe ? 'גרסה' : 'Version'} {appConfig.expo.version}
              </Text>
              <Text style={styles.aboutBodyText}>
                {t.aboutBodyText}
              </Text>
              <TouchableOpacity
                style={[
                  styles.inspectorOptionBtn,
                  { backgroundColor: '#2563EB', marginTop: 14 },
                ]}
                onPress={() => setAboutModalVisible(false)}
              >
                <Text style={styles.btnText}>{t.btnClose}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* MODAL 9: GLOBAL SPECIAL GROUP FILTER (OPENED FROM SETTINGS -> INTERFACE OR COURSES) */}
        <Modal
          visible={groupFilterModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setGroupFilterModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.groupFilterModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.groupFilterModalSub}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setGroupFilterModalVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                style={{ maxHeight: 400 }}
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.settingsGroupBox}>
                  {SPECIAL_GROUP_FILTERS.map((f, fIdx) => {
                    const included = Boolean(includedSpecialGroups[f.id]);
                    const info = t.specialGroupRangeInfo(f.id);
                    const isLast = fIdx === SPECIAL_GROUP_FILTERS.length - 1;
                    return (
                      <View
                        key={f.id}
                        style={[
                          styles.settingsOptionRow,
                          isLast && styles.settingsOptionRowLast,
                        ]}
                      >
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.settingsOptionText}>
                            {info.title}
                          </Text>
                          <Text style={styles.settingsPaletteSubText}>
                            {info.description}
                          </Text>
                        </View>
                        <Switch
                          value={included}
                          onValueChange={() => toggleSpecialGroupFilter(f.id)}
                          trackColor={{ false: '#374151', true: '#2563EB' }}
                          thumbColor={included ? '#FFFFFF' : '#9CA3AF'}
                        />
                      </View>
                    );
                  })}
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setGroupFilterModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnDone}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* MODAL 9B: iOS HOME SCREEN WIDGET GENERATOR (SCRIPTABLE MeatSpoon.js) */}
        <Modal
          visible={iosWidgetModalVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setIosWidgetModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.settingsModalCard}>
              <View style={styles.settingsHeaderRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.settingsHeaderTitle}>
                    {t.iosWidgetModalTitle}
                  </Text>
                  <Text style={styles.settingsHeaderSubtitle}>
                    {t.iosWidgetModalSub}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[
                      styles.iosWidgetHelpIconBtn,
                      iosWidgetHelpOpen && styles.iosWidgetHelpIconBtnActive,
                    ]}
                    onPress={() => setIosWidgetHelpOpen((prev) => !prev)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Text
                      style={[
                        styles.iosWidgetHelpIconText,
                        iosWidgetHelpOpen && { color: '#FFFFFF' },
                      ]}
                    >
                      ?
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setIosWidgetModalVisible(false)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.settingsHeaderCloseIcon}>✕</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <ScrollView
                style={{ maxHeight: 420 }}
                showsVerticalScrollIndicator={false}
              >
                {iosWidgetHelpOpen && (
                  <View style={styles.iosWidgetHelpCard}>
                    <Text style={styles.iosWidgetHelpCardTitle}>
                      {t.iosWidgetHelpTitle}
                    </Text>
                    {t.iosWidgetHelpSteps.map((step, idx) => (
                      <Text
                        key={`ios-step-${idx}`}
                        style={[
                          styles.iosWidgetHelpStepText,
                          t.isHe && { textAlign: 'right' },
                        ]}
                      >
                        {step}
                      </Text>
                    ))}
                  </View>
                )}

                <View style={styles.settingsGroupBox}>
                  <View style={styles.iosWidgetBodyBox}>
                    <Text style={styles.iosWidgetStatusText}>
                      {iosWidgetSyncing
                        ? t.iosWidgetSyncingText
                        : t.iosWidgetReadyText}
                    </Text>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.iosWidgetPrimaryBtn}
                      disabled={iosWidgetSyncing}
                      onPress={handleDownloadIosWidgetScript}
                    >
                      <Text style={styles.iosWidgetPrimaryBtnText}>
                        {t.iosWidgetDownloadBtn}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.iosWidgetSecondaryBtn}
                      disabled={iosWidgetSyncing}
                      onPress={handleCopyIosWidgetScript}
                    >
                      <Text style={styles.iosWidgetSecondaryBtnText}>
                        {t.iosWidgetCopyBtn}
                      </Text>
                    </TouchableOpacity>

                    {!currentUser && (
                      <Text style={styles.iosWidgetSignInHintText}>
                        {t.iosWidgetSignInHint}
                      </Text>
                    )}
                  </View>
                </View>
              </ScrollView>

              <TouchableOpacity
                style={styles.settingsCloseBtn}
                activeOpacity={0.85}
                onPress={() => setIosWidgetModalVisible(false)}
              >
                <Text style={styles.settingsCloseBtnText}>{t.btnClose}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* PLATFORM MOODLE SYNC RUNTIME (NATIVE WEBVIEW MODAL + SILENT BACKGROUND SYNC) */}
        <MoodleSync mode="runtime" {...moodleSyncSharedProps} />

        {/* SILENT BACKGROUND WEBWORK SESSION CHECK ON ANDROID */}
        {Platform.OS !== 'web' &&
          !isHydratingStorage &&
          bgWebworkCheckActive &&
          Boolean(firstWebworkTaskUrl) &&
          !webworkModalVisible &&
          !moodleModalVisible && (
            <View
              style={{
                position: 'absolute',
                width: 0,
                height: 0,
                opacity: 0,
                overflow: 'hidden',
              }}
              pointerEvents="none"
            >
              <WebView<{}>
                source={{ uri: firstWebworkTaskUrl! }}
                style={{ width: 0, height: 0, opacity: 0 }}
                javaScriptEnabled
                domStorageEnabled
                sharedCookiesEnabled
                thirdPartyCookiesEnabled
                injectedJavaScript={WEBWORK_INJECTED_SYNC_SCRIPT}
                onNavigationStateChange={(navState) => {
                  if (bgWebworkHandledRef.current) return;
                  const u = navState.url || '';
                  if (isWebworkLoginRedirectUrl(u)) {
                    triggerBgWebworkExpiredNotice();
                  }
                }}
                onMessage={(evt) => {
                  if (bgWebworkHandledRef.current) return;
                  try {
                    const msg = JSON.parse(evt.nativeEvent.data || '{}');
                    if (msg && msg.type === 'WEBWORK_AUTH_EXPIRED') {
                      triggerBgWebworkExpiredNotice();
                      return;
                    }
                  } catch {}
                  bgWebworkHandledRef.current = true;
                  setBgWebworkCheckActive(false);
                }}
                onError={triggerBgWebworkExpiredNotice}
                onHttpError={triggerBgWebworkExpiredNotice}
              />
            </View>
          )}

        {/* MODAL 10: SMART WEBVIEW TECHNION WEBWORK TASK SYNC */}
        <Modal
          visible={webworkModalVisible}
          animationType="slide"
          onRequestClose={() => setWebworkModalVisible(false)}
        >
          <SafeAreaProvider>
            <SafeAreaView
              style={styles.moodleModalContainer}
              edges={['top', 'left', 'right', 'bottom']}
            >
              <View style={styles.moodleHeader}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.moodleHeaderTitle}>
                    {t.webworkSyncTitle}
                  </Text>
                  <Text style={styles.moodleHeaderSub} numberOfLines={1}>
                    {webworkSyncing
                      ? t.webworkScanningSub
                      : webworkCurrentUrl}
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.btn, { backgroundColor: '#7C3AED' }]}
                    onPress={() => {
                      setWebworkSyncing(true);
                      webworkWebViewRef.current?.injectJavaScript(`
                        window.__meatSpoonForceWebworkScan = true;
                        window.__meatSpoonWebworkSyncRunning = false;
                        ${WEBWORK_INJECTED_SYNC_SCRIPT}
                      `);
                    }}
                  >
                    <Text style={styles.btnText}>{t.btnWebworkSyncNow}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => setWebworkModalVisible(false)}>
                    <Text style={styles.closeText}>{t.btnClose}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {webworkSyncing ? (
                <View
                  style={[
                    styles.moodleSyncBanner,
                    { backgroundColor: '#7C3AED' },
                  ]}
                >
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.moodleSyncBannerText}>
                    {t.webworkExtractingBanner}
                  </Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.moodleSyncBanner,
                    { backgroundColor: '#374151' },
                  ]}
                >
                  <Text style={styles.moodleSyncBannerText}>
                    {t.webworkIdleBanner}
                  </Text>
                </View>
              )}

              {Platform.OS !== 'web' && (
                <WebView<{}>
                  ref={webworkWebViewRef}
                  source={{ uri: WEBWORK_LOGIN_URL }}
                  style={{ flex: 1 }}
                  javaScriptEnabled
                  domStorageEnabled
                  sharedCookiesEnabled
                  thirdPartyCookiesEnabled
                  cacheEnabled
                  incognito={false}
                  saveFormDataDisabled={false}
                  keyboardDisplayRequiresUserAction={false}
                  setSupportMultipleWindows={false}
                  onNavigationStateChange={handleWebworkNavigationStateChange}
                  onMessage={handleWebworkWebViewMessage}
                />
              )}
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>

        {/* FLOATING NON-BLOCKING TOAST BANNER */}
        {!settingsModalVisible && renderFloatingToast()}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function formatHour(dec: number): string {
  const h = Math.floor(dec);
  const m = Math.round((dec - h) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

function createAppStyles(
  theme: ResolvedAppTheme,
  skinChrome: CalendarSkinChromeOverrides
) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.primaryHeaderBg },
    contentContainer: {
      flex: 1,
      flexDirection: 'column',
      backgroundColor: skinChrome.calendarBg,
    },
    contentContainerLandscape: {
      flexDirection: 'row',
    },
    calendarViewportWrapper: {
      flex: 1,
      position: 'relative',
      overflow: 'hidden',
    },
    calendarMainArea: {
      flex: 1,
      position: 'relative',
    },
    floatingFreeTimeBtn: {
      position: 'absolute',
      top: 0,
      left: 0,
      width: FLOATING_BTN_SIZE,
      height: FLOATING_BTN_SIZE,
      borderRadius: FLOATING_BTN_SIZE / 2,
      backgroundColor: theme.primaryHeaderBg,
      borderWidth: 2,
      borderColor: '#3B82F6',
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 6,
      zIndex: 50,
    },
    floatingFreeTimeEmoji: {
      fontSize: 24,
    },
    floatingMyTasksBtn: {
      borderColor: '#10B981',
    },
    floatingTasksCountBadge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#EF4444',
      borderWidth: 1.5,
      borderColor: theme.primaryHeaderBg,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    floatingTasksCountBadgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '800',
    },
    timePickerTriggerBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: theme.cardAltBg,
      borderWidth: 1.5,
      borderColor: theme.borderColor,
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 12,
      marginBottom: 10,
    },
    timePickerTriggerIcon: {
      fontSize: 16,
    },
    timePickerTriggerText: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    myTasksShowDoneBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 5,
      marginBottom: 10,
      gap: 8,
    },
    myTasksToggleControlItem: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 6,
    },
    myTasksToggleDivider: {
      width: 1,
      height: 22,
      backgroundColor: theme.borderColor,
    },
    myTasksShowDoneLabel: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
      flexShrink: 1,
    },
    myTasksActionButtonsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    myTasksMinimizeBtn: {
      width: 32,
      height: 36,
      borderRadius: 9,
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      alignItems: 'center',
      justifyContent: 'center',
    },
    myTasksMinimizeBtnText: {
      color: theme.textSecondary,
      fontSize: 16,
      fontWeight: '900',
      lineHeight: 18,
    },
    myTasksItemMinimizedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 9,
      paddingVertical: 8,
      paddingHorizontal: 11,
      marginBottom: 7,
      gap: 8,
    },
    myTasksItemMinimizedTitle: {
      flex: 1,
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    myTasksItemMinimizedRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    myTasksItemMinimizedDue: {
      color: theme.textSecondary,
      fontSize: 11.5,
      fontWeight: '600',
    },
    myTasksMinimizedChevron: {
      color: theme.textMuted,
      fontSize: 13,
      fontWeight: '800',
    },
    myTasksBundleContainer: {
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 12,
      marginBottom: 12,
      overflow: 'hidden',
    },
    myTasksBundleHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: theme.cardBg,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderColor,
      gap: 8,
    },
    myTasksBundleHeaderLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    myTasksBundleColorDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
    myTasksBundleHeaderTitle: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '800',
    },
    myTasksBundleHeaderSub: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '600',
      marginTop: 1,
    },
    myTasksBundleHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    myTasksBundleCountBadge: {
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2.5,
    },
    myTasksBundleCountBadgeText: {
      color: theme.textSecondary,
      fontSize: 10.5,
      fontWeight: '800',
    },
    myTasksBundleBody: {
      paddingHorizontal: 8,
      paddingTop: 8,
      paddingBottom: 2,
    },
    myTasksBundleMinimizedRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 10,
      paddingVertical: 9,
      paddingHorizontal: 12,
      marginBottom: 8,
      gap: 8,
    },
    myTasksBundleMinimizedLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    myTasksBundleMinimizedTitle: {
      flex: 1,
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '800',
    },
    myTasksBundleMinimizedRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    myTasksBundleMinimizedDue: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    myTasksDoneSectionWrap: {
      marginTop: 4,
    },
    myTasksDoneSectionHeader: {
      color: theme.textMuted,
      fontSize: 11.5,
      fontWeight: '800',
      marginBottom: 6,
      marginLeft: 2,
    },
    myTasksItemCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 12,
      padding: 12,
      marginBottom: 10,
    },
    myTasksItemCardOverdue: {
      backgroundColor: theme.isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
      borderColor: theme.isDark ? '#EF4444' : '#FCA5A5',
    },
    myTasksItemCardDone: {
      opacity: 0.55,
      backgroundColor: theme.cardAltBg,
    },
    myTasksItemHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 5,
    },
    myTasksCourseBadge: {
      paddingHorizontal: 8,
      paddingVertical: 2.5,
      borderRadius: 6,
      maxWidth: '72%',
    },
    myTasksCourseBadgeText: {
      color: '#FFFFFF',
      fontSize: 10.5,
      fontWeight: '700',
    },
    myTasksOverdueBadge: {
      backgroundColor: '#DC2626',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
    },
    myTasksOverdueBadgeText: {
      color: '#FFFFFF',
      fontSize: 9.5,
      fontWeight: '800',
    },
    myTasksCompletedBadge: {
      backgroundColor: theme.cardAltBg,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 5,
    },
    myTasksCompletedBadgeText: {
      color: theme.textSecondary,
      fontSize: 9.5,
      fontWeight: '800',
    },
    myTasksSourceLabel: {
      color: theme.textMuted,
      fontSize: 10.5,
      fontWeight: '700',
    },
    myTasksItemTitle: {
      color: theme.textPrimary,
      fontSize: 14.5,
      fontWeight: '800',
      marginBottom: 3,
    },
    myTasksItemTitleDone: {
      textDecorationLine: 'line-through',
      color: theme.textMuted,
    },
    myTasksItemDueText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '600',
      marginBottom: 2,
    },
    myTasksItemCountdown: {
      color: theme.isDark ? '#60A5FA' : '#2563EB',
      fontSize: 12,
      fontWeight: '700',
    },
    myTasksItemCountdownUrgent: {
      color: theme.isDark ? '#F87171' : '#DC2626',
      fontWeight: '800',
    },
    myTasksDoneBtn: {
      backgroundColor: '#10B981',
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 13,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 2,
    },
    myTasksDoneBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    myTasksUndoneBtn: {
      backgroundColor: '#6B7280',
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 1,
    },
    myTasksUndoneBtnText: {
      color: '#FFFFFF',
      fontSize: 11.5,
      fontWeight: '800',
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 6,
      backgroundColor: theme.primaryHeaderBg,
      gap: 8,
    },
    zoomResetBadge: {
      backgroundColor: theme.primaryButtonBg,
      borderWidth: 1,
      borderColor: theme.primaryBorder,
      paddingHorizontal: 7,
      paddingVertical: 5,
      borderRadius: 6,
    },
    zoomResetText: {
      color: theme.onPrimaryText,
      fontSize: 11,
      fontWeight: '600',
    },
    spoonMenuBtn: {
      backgroundColor: theme.primaryButtonBg,
      borderWidth: 1,
      borderColor: theme.primaryBorder,
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
    },
    spoonMenuEmoji: {
      fontSize: 20,
    },
    spoonMenuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.25)',
      alignItems: 'flex-end',
      paddingTop: 52,
      paddingRight: 12,
    },
    spoonDropdownMenu: {
      backgroundColor: theme.settingsCardBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      minWidth: 210,
      paddingVertical: 4,
      elevation: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
    },
    spoonMenuItem: {
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.settingsBorder,
    },
    spoonMenuItemText: {
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    settingsModalCard: {
      backgroundColor: theme.settingsCardBg,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      padding: 18,
      elevation: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 10,
    },
    settingsHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      borderBottomWidth: 1,
      borderBottomColor: theme.settingsBorder,
      paddingBottom: 12,
      marginBottom: 8,
    },
    settingsHeaderTitle: {
      color: theme.textPrimary,
      fontSize: 20,
      fontWeight: '800',
    },
    settingsHeaderSubtitle: {
      color: theme.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
    settingsHeaderCloseIcon: {
      color: theme.textSecondary,
      fontSize: 18,
      fontWeight: '700',
      paddingHorizontal: 4,
    },
    settingsSectionLabel: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.6,
      marginTop: 10,
      marginBottom: 6,
    },
    settingsGroupBox: {
      backgroundColor: theme.settingsGroupBg,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      overflow: 'hidden',
    },
    settingsOptionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 13,
      borderBottomWidth: 1,
      borderBottomColor: theme.settingsRowBorder,
    },
    settingsOptionRowLast: {
      borderBottomWidth: 0,
    },
    settingsOptionText: {
      color: theme.textPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    settingsDisabledOptionText: {
      color: theme.textMuted,
    },
    settingsToggleLabelText: {
      flex: 1,
      fontSize: 13.5,
      lineHeight: 18,
      marginRight: 10,
    },
    settingsOptionChevron: {
      color: theme.textMuted,
      fontSize: 18,
      fontWeight: '700',
    },
    settingsThemeCycleBtn: {
      backgroundColor: '#2563EB',
      borderWidth: 1,
      borderColor: '#60A5FA',
      borderRadius: 8,
      paddingVertical: 7,
      paddingHorizontal: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsThemeCycleBtnText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '800',
    },
    settingsCompactRowContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 10,
    },
    settingsCompactThirdBtn: {
      flex: 1,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 9,
      paddingVertical: 10,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsCompactHalfBtn: {
      flex: 1,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 9,
      paddingVertical: 10,
      paddingHorizontal: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsCompactBtnDisabled: {
      opacity: 0.45,
    },
    settingsCompactBtnText: {
      color: theme.textPrimary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    settingsCompactIconBtnText: {
      fontSize: 18,
    },
    settingsThemeModeRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 4,
    },
    settingsThemeModeBtn: {
      flex: 1,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsThemeModeBtnActive: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    settingsThemeModeBtnText: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    settingsThemeModeBtnTextActive: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    settingsLanguageSegmentWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.settingsControlBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      padding: 2,
      gap: 2,
    },
    settingsLanguageSegmentBtn: {
      paddingVertical: 5,
      paddingHorizontal: 12,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsLanguageSegmentBtnActive: {
      backgroundColor: '#2563EB',
    },
    settingsLanguageSegmentText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    settingsLanguageSegmentTextActive: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    coursesGroupFilterBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 10,
    },
    coursesGroupFilterBtnText: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '700',
    },
    coursesGroupFilterCountBadge: {
      backgroundColor: '#2563EB',
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 2.5,
    },
    coursesGroupFilterCountText: {
      color: '#FFFFFF',
      fontSize: 11.5,
      fontWeight: '800',
    },
    freeTimeDurationInlineBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 10,
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
    },
    freeTimeDurationInlineLabel: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    freeTimeDurationInlineChipsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    freeTimeDurationInlineChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
    },
    freeTimeDurationInlineChipActive: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    freeTimeDurationInlineChipText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '700',
    },
    freeTimeDurationInlineChipTextActive: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    iosWidgetHelpIconBtn: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: '#3B82F6',
      backgroundColor: theme.settingsControlBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iosWidgetHelpIconBtnActive: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    iosWidgetHelpIconText: {
      color: '#3B82F6',
      fontSize: 13.5,
      fontWeight: '800',
    },
    iosWidgetHelpCard: {
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: '#3B82F6',
      borderRadius: 10,
      padding: 12,
      marginBottom: 10,
      gap: 6,
    },
    iosWidgetHelpCardTitle: {
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '800',
      marginBottom: 2,
    },
    iosWidgetHelpStepText: {
      color: theme.textSecondary,
      fontSize: 12,
      lineHeight: 17,
    },
    iosWidgetBodyBox: {
      padding: 14,
      gap: 10,
    },
    iosWidgetStatusText: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      textAlign: 'center',
    },
    iosWidgetPrimaryBtn: {
      backgroundColor: '#2563EB',
      borderRadius: 10,
      paddingVertical: 11,
      paddingHorizontal: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iosWidgetPrimaryBtnText: {
      color: '#FFFFFF',
      fontSize: 13.5,
      fontWeight: '800',
    },
    iosWidgetSecondaryBtn: {
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 10,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iosWidgetSecondaryBtnText: {
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    iosWidgetSignInHintText: {
      color: theme.textMuted,
      fontSize: 11,
      lineHeight: 15,
      textAlign: 'center',
      marginTop: 2,
    },
    settingsSkinsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 4,
    },
    cloudAccountCard: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 10,
    },
    cloudAccountHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cloudAccountIdentity: {
      flex: 1,
    },
    cloudAccountNameText: {
      color: theme.textPrimary,
      fontSize: 14,
      fontWeight: '700',
    },
    cloudAccountEmailText: {
      color: theme.textSecondary,
      fontSize: 12,
      marginTop: 1,
    },
    cloudStatusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      backgroundColor: theme.settingsControlBg,
      gap: 5,
    },
    cloudStatusBadgeSynced: {
      backgroundColor: 'rgba(16, 185, 129, 0.14)',
      borderColor: 'rgba(16, 185, 129, 0.45)',
    },
    cloudStatusBadgeSyncing: {
      backgroundColor: 'rgba(59, 130, 246, 0.14)',
      borderColor: 'rgba(59, 130, 246, 0.45)',
    },
    cloudStatusBadgeOffline: {
      backgroundColor: 'rgba(245, 158, 11, 0.14)',
      borderColor: 'rgba(245, 158, 11, 0.45)',
    },
    cloudStatusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: '#9CA3AF',
    },
    cloudStatusDotSynced: {
      backgroundColor: '#10B981',
    },
    cloudStatusDotSyncing: {
      backgroundColor: '#3B82F6',
    },
    cloudStatusDotOffline: {
      backgroundColor: '#F59E0B',
    },
    cloudStatusBadgeText: {
      color: theme.textPrimary,
      fontSize: 11,
      fontWeight: '700',
    },
    cloudAccountActionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    cloudActionBtn: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 8,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cloudActionBtnDisabled: {
      opacity: 0.6,
    },
    cloudSyncNowBtn: {
      flex: 1,
      backgroundColor: '#1D4ED8',
      borderColor: '#3B82F6',
    },
    cloudSyncNowBtnText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '700',
    },
    cloudSignOutBtn: {
      backgroundColor: theme.settingsControlBg,
      borderColor: theme.settingsBorder,
    },
    cloudSignOutBtnText: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    cloudSignInContainer: {
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 6,
    },
    cloudGoogleSignInBtn: {
      backgroundColor: '#2563EB',
      borderColor: '#3B82F6',
      borderWidth: 1,
      borderRadius: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cloudGoogleSignInBtnText: {
      color: '#FFFFFF',
      fontSize: 13.5,
      fontWeight: '800',
    },
    cloudSignInSubText: {
      color: theme.textSecondary,
      fontSize: 11,
      lineHeight: 15,
      textAlign: 'center',
    },
    cloudGoogleSignInBtnNativeDisabled: {
      backgroundColor: theme.settingsControlBg,
      borderColor: theme.settingsBorder,
      opacity: 0.65,
    },
    cloudNativeComingSoonTitle: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
    cloudNativeComingSoonNote: {
      color: theme.textMuted,
      fontSize: 11,
      fontStyle: 'italic',
      textAlign: 'center',
    },
    settingsPaletteContainer: {
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    settingsDurationContainer: {
      paddingHorizontal: 14,
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: theme.settingsRowBorder,
    },
    settingsDurationHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    settingsDurationDropdownBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: '#3B82F6',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 7,
    },
    settingsDurationDropdownBtnText: {
      color: theme.textPrimary,
      fontSize: 13.5,
      fontWeight: '800',
    },
    settingsDurationDropdownArrow: {
      color: '#60A5FA',
      fontSize: 10,
      fontWeight: '700',
    },
    settingsDurationChipsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 10,
    },
    settingsDurationOptionChip: {
      flex: 1,
      minWidth: 52,
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 8,
      paddingVertical: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingsDurationOptionChipActive: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    settingsDurationOptionChipText: {
      color: theme.textSecondary,
      fontSize: 12.5,
      fontWeight: '700',
    },
    settingsDurationOptionChipTextActive: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    settingsPaletteHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    settingsPaletteHeaderRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    settingsPaletteSubText: {
      color: theme.textSecondary,
      fontSize: 11,
      marginTop: 2,
    },
    settingsPaletteModeRow: {
      flexDirection: 'row',
      gap: 6,
      marginBottom: 10,
    },
    settingsPaletteModeBtn: {
      flex: 1,
      backgroundColor: theme.settingsControlBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      paddingHorizontal: 6,
      paddingVertical: 7,
      alignItems: 'center',
    },
    settingsPaletteModeBtnActive: {
      backgroundColor: '#1D4ED8',
      borderColor: '#60A5FA',
    },
    settingsPaletteModeTitle: {
      color: theme.textPrimary,
      fontSize: 11,
      fontWeight: '800',
    },
    settingsPaletteModeDesc: {
      color: theme.textSecondary,
      fontSize: 9.5,
      fontWeight: '600',
      marginTop: 1,
    },
    settingsPaletteResetBtn: {
      backgroundColor: theme.settingsControlBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 6,
    },
    settingsPaletteResetText: {
      color: theme.textPrimary,
      fontSize: 11,
      fontWeight: '700',
    },
    settingsPaletteInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 6,
    },
    settingsPaletteTapHint: {
      color: theme.textMuted,
      fontSize: 10,
      marginBottom: 8,
    },
    settingsPaletteHexInput: {
      flex: 1,
      backgroundColor: theme.settingsControlBg,
      color: theme.textPrimary,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      paddingHorizontal: 10,
      paddingVertical: 7,
      fontSize: 13,
      fontWeight: '700',
    },
    settingsPaletteApplyBtn: {
      backgroundColor: '#2563EB',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    settingsPaletteApplyBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    settingsPaletteQuickRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 10,
      flexWrap: 'wrap',
    },
    settingsPaletteQuickDot: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor: theme.isDark
        ? 'rgba(255,255,255,0.35)'
        : 'rgba(15,23,42,0.25)',
    },
    settingsPaletteQuickDotSelected: {
      borderWidth: 2.5,
      borderColor: theme.textPrimary,
    },
    settingsPalettePreviewTitle: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '700',
      marginBottom: 6,
    },
    settingsPalettePreviewRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 4,
    },
    settingsPalettePreviewItem: {
      flex: 1,
      alignItems: 'center',
    },
    settingsPalettePreviewSwatch: {
      width: '100%',
      height: 26,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: theme.isDark
        ? 'rgba(255,255,255,0.25)'
        : 'rgba(15,23,42,0.2)',
    },
    settingsPalettePreviewSwatchBase: {
      borderWidth: 2,
      borderColor: theme.textPrimary,
    },
    settingsPalettePreviewDeg: {
      color: theme.textSecondary,
      fontSize: 9,
      fontWeight: '700',
      marginTop: 3,
    },
    settingsPalettePreviewHex: {
      color: theme.textSecondary,
      fontSize: 7.5,
      fontWeight: '600',
      marginTop: 1,
    },
    settingsQuickToolsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    settingsQuickToolBtn: {
      backgroundColor: theme.settingsGroupBg,
      borderWidth: 1,
      borderColor: theme.settingsBorder,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },
    settingsQuickToolText: {
      color: theme.textPrimary,
      fontSize: 13,
      fontWeight: '700',
    },
    settingsCloseBtn: {
      backgroundColor: '#2563EB',
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
      marginTop: 16,
    },
    settingsCloseBtnText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    floatingToastBanner: {
      position: 'absolute',
      bottom: 24,
      left: 16,
      right: 16,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      elevation: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 6,
      zIndex: 999,
    },
    floatingToastSuccess: {
      backgroundColor: '#065F46',
      borderWidth: 1,
      borderColor: '#10B981',
    },
    floatingToastWarning: {
      backgroundColor: '#7F1D1D',
      borderWidth: 1,
      borderColor: '#EF4444',
    },
    floatingToastText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
      flex: 1,
      textAlign: 'right',
    },
    floatingToastActionBtn: {
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      marginLeft: 10,
    },
    floatingToastActionText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    btn: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
    btnText: { color: '#fff', fontWeight: '700', fontSize: 11 },
    dateNavigationBar: {
      backgroundColor: theme.primaryNavBarBg,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderColor: theme.primaryBorder,
    },
    dateNavRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    weekNavBtn: {
      backgroundColor: theme.primaryButtonBg,
      borderWidth: 1,
      borderColor: theme.primaryBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 6,
    },
    weekNavBtnText: {
      color: theme.onPrimaryText,
      fontSize: 11,
      fontWeight: '700',
    },
    weekRangeCenter: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    weekRangeTitle: {
      color: theme.onPrimaryText,
      fontSize: 12.5,
      fontWeight: '700',
    },
    todayChip: {
      backgroundColor: '#2563EB',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
    },
    todayChipText: {
      color: '#fff',
      fontSize: 10,
      fontWeight: '700',
    },
    examChipsRow: {
      flexDirection: 'row',
      gap: 8,
      paddingTop: 6,
      paddingBottom: 2,
    },
    examJumpChip: {
      backgroundColor: '#FEF2F2',
      borderWidth: 1,
      borderColor: '#EF4444',
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 12,
    },
    examJumpChipActive: {
      backgroundColor: '#DC2626',
      borderColor: '#991B1B',
    },
    examJumpChipText: {
      color: '#991B1B',
      fontSize: 11,
      fontWeight: '700',
    },
    dayHeaderRow: {
      flexDirection: 'row',
      backgroundColor: skinChrome.dayHeaderBg,
      borderBottomWidth: skinChrome.gridCellBorderBottomWidth,
      borderColor: skinChrome.dayHeaderBorder,
    },
    timeGutterHeader: {
      width: 46,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 3,
    },
    calendarViewToggleBtn: {
      width: 34,
      height: 28,
      borderRadius: 7,
      backgroundColor: theme.isDark
        ? 'rgba(255,255,255,0.12)'
        : 'rgba(15,23,42,0.10)',
      borderWidth: 1,
      borderColor: skinChrome.dayHeaderBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    calendarViewToggleBtnActive: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    calendarViewToggleIcon: {
      fontSize: 14,
    },
    monthGridContainer: {
      flexDirection: 'row',
      position: 'relative',
      minHeight: 540,
    },
    monthLeftGutter: {
      width: 46,
      backgroundColor: skinChrome.timeGutterBg,
      borderRightWidth: skinChrome.dayColumnBorderLeftWidth,
      borderColor: skinChrome.dayColumnBorderColor,
    },
    monthWeeksColumn: {
      flex: 1,
      flexDirection: 'column',
    },
    monthWeekRow: {
      flexDirection: 'row',
      minHeight: 96,
      borderBottomWidth: skinChrome.gridCellBorderBottomWidth,
      borderColor: skinChrome.gridCellBorderColor,
    },
    monthDayCell: {
      flex: 1,
      paddingHorizontal: 3,
      paddingVertical: 4,
      borderLeftWidth: skinChrome.dayColumnBorderLeftWidth,
      borderColor: skinChrome.dayColumnBorderColor,
    },
    monthDayCellToday: {
      backgroundColor: theme.isDark
        ? 'rgba(59, 130, 246, 0.14)'
        : 'rgba(59, 130, 246, 0.11)',
    },
    monthDayCellOutside: {
      opacity: 0.42,
    },
    monthDayTopRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      marginBottom: 3,
    },
    monthDayNumberBadge: {
      minWidth: 20,
      height: 20,
      borderRadius: 10,
      paddingHorizontal: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthDayNumberBadgeToday: {
      backgroundColor: '#2563EB',
    },
    monthDayNumberText: {
      fontSize: 11,
      fontWeight: '700',
      color: skinChrome.dayHeaderText,
    },
    monthDayNumberTextToday: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    monthTasksList: {
      gap: 3,
    },
    monthTaskPill: {
      paddingHorizontal: 4,
      paddingVertical: 2.5,
    },
    monthTaskPillText: {
      fontSize: 9,
      fontWeight: '700',
      lineHeight: 11.5,
    },
    dayHeaderCell: {
      flex: 1,
      paddingVertical: 5,
      alignItems: 'center',
    },
    dayHeaderCellToday: {
      backgroundColor: skinChrome.dayHeaderTodayBg,
    },
    dayHeaderText: {
      fontWeight: '700',
      fontSize: 12,
      color: skinChrome.dayHeaderText,
    },
    dayDateSubText: {
      fontSize: 10,
      color: skinChrome.dayDateSubText,
      marginTop: 1,
    },
    dayHeaderTextToday: {
      color: skinChrome.dayHeaderTodayText,
      fontWeight: '800',
    },
    pinnedDayTasksContainer: {
      width: '94%',
      marginTop: 3,
      gap: 2,
    },
    pinnedDayTaskChip: {
      borderRadius: 4,
      paddingHorizontal: 4,
      paddingVertical: 2,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.45)',
    },
    pinnedDayTaskChipText: {
      color: '#FFFFFF',
      fontSize: 8.5,
      fontWeight: '700',
    },
    gridScroll: { flex: 1 },
    gridContainer: { flexDirection: 'row', position: 'relative' },
    timeGutter: { width: 46, backgroundColor: skinChrome.timeGutterBg },
    timeCell: {
      justifyContent: 'flex-start',
      alignItems: 'center',
      paddingTop: 2,
      borderBottomWidth: skinChrome.gridCellBorderBottomWidth,
      borderColor: skinChrome.timeCellBorderColor,
    },
    timeText: { fontSize: 10, color: skinChrome.timeText, fontWeight: '600' },
    dayColumn: {
      flex: 1,
      position: 'relative',
      borderLeftWidth: skinChrome.dayColumnBorderLeftWidth,
      borderColor: skinChrome.dayColumnBorderColor,
    },
    gridCell: {
      borderBottomWidth: skinChrome.gridCellBorderBottomWidth,
      borderColor: skinChrome.gridCellBorderColor,
    },
    currentTimeLineContainer: {
      position: 'absolute',
      left: 0,
      right: 0,
      flexDirection: 'row',
      alignItems: 'center',
      zIndex: 6,
    },
    currentTimeBadge: {
      width: 44,
      backgroundColor: 'rgba(150, 150, 150, 0.5)',
      paddingVertical: 1.5,
      borderRadius: 4,
      alignItems: 'center',
      justifyContent: 'center',
    },
    currentTimeBadgeText: {
      color: theme.textPrimary,
      fontSize: 9,
      fontWeight: '800',
    },
    currentTimeDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
      backgroundColor: 'rgba(150, 150, 150, 0.5)',
      marginLeft: -2,
    },
    currentTimeHorizontalBar: {
      flex: 1,
      height: 2,
      backgroundColor: 'rgba(150, 150, 150, 0.5)',
    },
    eventBlock: {
      position: 'absolute',
      borderRadius: 5,
      paddingHorizontal: 4,
      paddingVertical: 3,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.4)',
      overflow: 'hidden',
      zIndex: 5,
    },
    examEventBlock: {
      borderWidth: 2,
      borderColor: '#FDE047',
      zIndex: 8,
    },
    taskEventBlock: {
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: '#FFFFFF',
      zIndex: 7,
    },
    eventBlockHighlighted: {
      borderWidth: 2.5,
      borderColor: theme.isDark ? '#FDE047' : '#111827',
      zIndex: 10,
      elevation: 6,
    },
    eventTitle: {
      color: '#fff',
      fontWeight: 'bold',
      fontSize: 9.5,
      lineHeight: 12,
    },
    eventLine: {
      color: '#F3F4F6',
      fontSize: 8.5,
      lineHeight: 11,
    },
    myCoursesSection: {
      backgroundColor: theme.surfaceBg,
      borderTopWidth: 1,
      borderColor: theme.borderColor,
      paddingVertical: 10,
      paddingHorizontal: 12,
    },
    myCoursesSectionCompact: {
      paddingVertical: 6,
    },
    myCoursesSectionLandscape: {
      width: 250,
      borderTopWidth: 0,
      borderLeftWidth: 1,
      borderColor: theme.borderColor,
      paddingVertical: 10,
      paddingHorizontal: 10,
    },
    myCoursesHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    myCoursesTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    pinToggleBtn: {
      width: 26,
      height: 26,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
    },
    pinToggleBtnActive: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.28)' : '#DBEAFE',
      borderColor: '#3B82F6',
    },
    pinToggleBtnInactive: {
      backgroundColor: theme.cardAltBg,
      borderColor: theme.borderColor,
    },
    pinToggleIcon: {
      fontSize: 13,
    },
    pinToggleIconUnpinned: {
      opacity: 0.45,
    },
    myCoursePillMinimal: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      minWidth: 155,
      maxWidth: 230,
    },
    myCourseMinimalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    myCourseTaskCountBadge: {
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 10,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    myCourseTaskCountText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    myCoursesTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    addTaskHeaderLink: {
      fontSize: 11,
      fontWeight: '700',
      color: '#EC4899',
    },
    myCoursesHint: {
      fontSize: 10,
      color: theme.textMuted,
    },
    clearHighlightText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.isDark ? '#60A5FA' : '#2563EB',
    },
    emptyMyCoursesText: {
      fontSize: 12,
      color: theme.textMuted,
      paddingVertical: 4,
    },
    myCoursesList: {
      flexDirection: 'row',
      gap: 10,
      paddingVertical: 2,
    },
    myCoursesListLandscape: {
      flexDirection: 'column',
      gap: 8,
      paddingBottom: 12,
    },
    myCoursePill: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 7,
      minWidth: 185,
      maxWidth: 260,
    },
    myCoursePillLandscape: {
      minWidth: 0,
      maxWidth: '100%',
      width: '100%',
    },
    myCoursePillSelected: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.22)' : '#EFF6FF',
      borderColor: '#2563EB',
      borderWidth: 1.5,
      borderLeftWidth: 5,
    },
    myCoursePillHidden: {
      backgroundColor: theme.cardAltBg,
      opacity: 0.55,
    },
    textStrikethrough: {
      textDecorationLine: 'line-through',
      color: theme.textMuted,
    },
    myCoursePillTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    myCourseCode: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    myCourseName: {
      flex: 1,
      fontSize: 12,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    quickAddTaskIconBtn: {
      backgroundColor: theme.isDark ? 'rgba(236, 72, 153, 0.2)' : '#FCE7F3',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    quickAddTaskIconText: {
      fontSize: 9.5,
      fontWeight: '700',
      color: theme.isDark ? '#F472B6' : '#BE185D',
    },
    myCourseSub: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 2,
    },
    myCourseExamsText: {
      fontSize: 10,
      color: theme.isDark ? '#F87171' : '#B91C1C',
      fontWeight: '600',
      marginTop: 2,
    },
    courseTasksList: {
      marginTop: 5,
      paddingTop: 4,
      borderTopWidth: 1,
      borderTopColor: theme.borderColor,
      gap: 4,
    },
    courseTaskItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.cardAltBg,
      borderLeftWidth: 3.5,
      borderLeftColor: '#3B82F6',
      borderRadius: 5,
      paddingHorizontal: 6,
      paddingVertical: 4,
    },
    courseTaskTitle: {
      fontSize: 10.5,
      fontWeight: '700',
      color: theme.textPrimary,
    },
    courseTaskCountdown: {
      fontSize: 9.5,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    deleteTaskBtnText: {
      fontSize: 11,
      fontWeight: '800',
      color: theme.textMuted,
      paddingHorizontal: 3,
    },
    taskDetailCard: {
      backgroundColor: theme.surfaceBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 14,
      padding: 18,
      elevation: 8,
    },
    taskDetailHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 10,
    },
    taskDetailCourseBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
      maxWidth: '75%',
    },
    taskDetailCourseBadgeText: {
      color: '#FFFFFF',
      fontSize: 11.5,
      fontWeight: '700',
    },
    taskDetailSourceChip: {
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
    },
    taskDetailSourceText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    taskDetailTitle: {
      fontSize: 19,
      fontWeight: '800',
      color: theme.textPrimary,
      marginBottom: 12,
    },
    taskDetailMetaBox: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 10,
      padding: 12,
      marginBottom: 10,
    },
    taskDetailMetaLabel: {
      fontSize: 11.5,
      fontWeight: '700',
      color: theme.textMuted,
      marginBottom: 4,
    },
    taskDetailMetaValue: {
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
      marginBottom: 4,
    },
    taskDetailCountdownText: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.isDark ? '#60A5FA' : '#2563EB',
    },
    taskDetailDescBox: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 10,
      padding: 12,
      marginBottom: 6,
    },
    taskDetailDescText: {
      fontSize: 13,
      lineHeight: 19,
      color: theme.textSecondary,
    },
    presetChipsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 8,
    },
    presetChip: {
      backgroundColor: theme.isDark ? 'rgba(236, 72, 153, 0.2)' : '#FCE7F3',
      borderWidth: 1,
      borderColor: '#F472B6',
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    presetChipText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.isDark ? '#F9A8D4' : '#9D174D',
    },
    modalContainer: {
      flex: 1,
      padding: 16,
      backgroundColor: theme.surfaceBg,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    modalTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: theme.textPrimary,
    },
    closeText: { color: '#3B82F6', fontSize: 16, fontWeight: '600' },
    searchInput: {
      backgroundColor: theme.inputBg,
      color: theme.textPrimary,
      borderWidth: 1,
      borderColor: theme.inputBorderColor,
      borderRadius: 8,
      padding: 10,
      marginBottom: 10,
    },
    filterSection: {
      marginBottom: 12,
    },
    filterSectionLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      marginBottom: 6,
    },
    filterChipsRow: {
      flexDirection: 'row',
      gap: 8,
    },
    filterChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
    },
    filterChipIncluded: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.25)' : '#DBEAFE',
      borderColor: '#2563EB',
    },
    filterChipExcluded: {
      backgroundColor: theme.cardAltBg,
      borderColor: theme.borderColor,
    },
    filterChipText: {
      fontSize: 11,
      fontWeight: '600',
    },
    filterChipTextIncluded: {
      color: theme.isDark ? '#93C5FD' : '#1E40AF',
    },
    filterChipTextExcluded: {
      color: theme.textMuted,
    },
    centerLoading: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 24,
    },
    loadingSubText: {
      marginTop: 10,
      color: theme.textMuted,
      fontSize: 13,
      textAlign: 'center',
    },
    courseCard: {
      backgroundColor: theme.cardBg,
      padding: 12,
      borderRadius: 8,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: theme.borderColor,
    },
    courseHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    courseTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: theme.textPrimary,
    },
    courseExamSubText: {
      fontSize: 11,
      color: theme.isDark ? '#F87171' : '#B91C1C',
      fontWeight: '600',
      marginTop: 3,
    },
    expandActionText: {
      color: theme.isDark ? '#60A5FA' : '#2563EB',
      fontSize: 12,
      fontWeight: '600',
    },
    groupCategoryContainer: {
      marginTop: 10,
      borderRadius: 8,
      borderLeftWidth: 4,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.borderColor,
    },
    groupCategoryHeader: {
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    groupCategoryTitle: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 12,
    },
    groupRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderTopWidth: 1,
      borderColor: theme.borderColor,
    },
    groupTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
    },
    groupStatusDot: {
      width: 9,
      height: 9,
      borderRadius: 4.5,
      borderWidth: 1,
      borderColor: theme.isDark
        ? 'rgba(255,255,255,0.28)'
        : 'rgba(15,23,42,0.16)',
    },
    groupTitle: {
      fontWeight: '600',
      fontSize: 13,
      color: theme.textPrimary,
    },
    groupSessions: {
      fontSize: 12,
      color: theme.textSecondary,
      marginVertical: 2,
    },
    groupRowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginLeft: 8,
    },
    peekGroupBtn: {
      width: 36,
      height: 34,
      borderRadius: 6,
      backgroundColor: theme.cardAltBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      alignItems: 'center',
      justifyContent: 'center',
    },
    peekGroupBtnPressed: {
      backgroundColor: '#2563EB',
      borderColor: '#60A5FA',
    },
    peekGroupBtnIcon: {
      fontSize: 15,
    },
    toggleGroupBtn: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 6,
      minWidth: 74,
      alignItems: 'center',
    },
    peekOverlayBlock: {
      position: 'absolute',
      left: 2,
      right: 2,
      borderRadius: 6,
      borderWidth: 2.5,
      borderStyle: 'dashed',
      padding: 3,
      zIndex: 35,
      elevation: 14,
      overflow: 'hidden',
    },
    peekOverlayLabelBox: {
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 2.5,
    },
    peekOverlayTitleText: {
      color: '#FFFFFF',
      fontSize: 9.5,
      fontWeight: '800',
      lineHeight: 12,
    },
    peekOverlayTimeText: {
      color: '#F3F4F6',
      fontSize: 8.5,
      fontWeight: '700',
      lineHeight: 11,
      fontVariant: ['tabular-nums'],
    },
    addGroupBtn: {
      backgroundColor: '#2563EB',
    },
    removeGroupBtn: {
      backgroundColor: theme.isDark ? 'rgba(220, 38, 38, 0.2)' : '#FEE2E2',
      borderWidth: 1.5,
      borderColor: '#EF4444',
    },
    removeBtnText: {
      color: theme.isDark ? '#FCA5A5' : '#DC2626',
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'center',
      padding: 20,
    },
    bottomSheetBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.55)',
      justifyContent: 'flex-end',
    },
    bottomSheetCard: {
      backgroundColor: theme.surfaceBg,
      borderTopWidth: 1,
      borderColor: theme.borderColor,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
      padding: 18,
      maxHeight: '80%',
    },
    freeTimeSubHeader: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 2,
    },
    emptyFreeTimeBox: {
      paddingVertical: 28,
      paddingHorizontal: 16,
      alignItems: 'center',
    },
    emptyFreeTimeTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.textPrimary,
      marginBottom: 6,
    },
    emptyFreeTimeSub: {
      fontSize: 13,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    spontaneousCard: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderLeftWidth: 5,
      borderRadius: 10,
      padding: 12,
      marginBottom: 10,
    },
    spontaneousTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 4,
    },
    spontaneousCourseTitle: {
      flex: 1,
      fontSize: 14,
      fontWeight: '700',
      color: theme.textPrimary,
      marginRight: 8,
    },
    startsInBadge: {
      backgroundColor: theme.isDark ? 'rgba(124, 58, 237, 0.25)' : '#EDE9FE',
      borderWidth: 1,
      borderColor: '#7C3AED',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 12,
    },
    startsInBadgeText: {
      color: theme.isDark ? '#C4B5FD' : '#5B21B6',
      fontSize: 11,
      fontWeight: '800',
    },
    spontaneousTypeText: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.textSecondary,
      marginBottom: 6,
    },
    spontaneousBottomRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    spontaneousTimeText: {
      fontSize: 12,
      color: theme.textSecondary,
      fontWeight: '600',
    },
    spontaneousRoomText: {
      fontSize: 12,
      color: theme.isDark ? '#60A5FA' : '#1D4ED8',
      fontWeight: '700',
    },
    inspectorCard: {
      backgroundColor: theme.surfaceBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 12,
      padding: 16,
    },
    inspectorTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.textPrimary,
      marginBottom: 4,
    },
    inspectorMeta: {
      fontSize: 13,
      color: theme.textSecondary,
      marginBottom: 2,
    },
    inspectorLocationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 2,
      marginBottom: 4,
    },
    inspectorLocationText: {
      flexShrink: 1,
      marginBottom: 0,
    },
    navigateBuildingBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.cardAltBg,
      borderWidth: 1.5,
      borderColor: '#2563EB',
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    navigateBuildingBtnText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: '#2563EB',
    },
    aboutBodyText: {
      fontSize: 13.5,
      lineHeight: 20,
      color: theme.textSecondary,
      marginTop: 6,
    },
    moodleModalContainer: {
      flex: 1,
      backgroundColor: theme.primaryHeaderBg,
    },
    moodleHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: theme.primaryHeaderBg,
      borderBottomWidth: 1,
      borderBottomColor: theme.primaryBorder,
    },
    moodleHeaderTitle: {
      color: theme.onPrimaryText,
      fontSize: 16,
      fontWeight: '700',
    },
    moodleHeaderSub: {
      color: theme.onPrimarySubText,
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
    sectionLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.textPrimary,
      marginTop: 10,
      marginBottom: 6,
    },
    colorRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    colorSwatch: { width: 30, height: 30, borderRadius: 15 },
    colorSwatchSelected: {
      borderWidth: 3,
      borderColor: theme.textPrimary,
    },
    inspectorActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 14,
    },
    inspectorActionsColumn: {
      flexDirection: 'column',
      gap: 8,
      marginTop: 10,
    },
    inspectorOptionBtn: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 8,
      alignItems: 'center',
    },
    dropdownSelector: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: theme.cardBg,
      marginBottom: 6,
    },
    dropdownSelectorText: {
      fontSize: 13,
      color: theme.textPrimary,
      fontWeight: '500',
    },
    dropdownArrow: {
      fontSize: 12,
      color: theme.textMuted,
    },
    dropdownList: {
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 8,
      backgroundColor: theme.surfaceBg,
      maxHeight: 150,
      marginBottom: 8,
      overflow: 'hidden',
    },
    dropdownOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderColor,
    },
    dropdownOptionSelected: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.22)' : '#EFF6FF',
    },
    dropdownOptionText: {
      fontSize: 13,
      color: theme.textPrimary,
    },
    dropdownColorDot: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    daySelectorRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    dayChip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 6,
      backgroundColor: theme.cardAltBg,
    },
    autoSectionCard: {
      backgroundColor: theme.cardBg,
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 10,
      padding: 12,
      marginBottom: 12,
    },
    autoSectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    autoSectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.textPrimary,
      marginBottom: 8,
    },
    importLinkText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.isDark ? '#60A5FA' : '#2563EB',
    },
    selectedCoursesWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 10,
    },
    selectedCourseChip: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.25)' : '#DBEAFE',
      borderWidth: 1,
      borderColor: '#3B82F6',
      borderRadius: 14,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    selectedCourseChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.isDark ? '#93C5FD' : '#1E40AF',
    },
    autoCourseListBox: {
      borderWidth: 1,
      borderColor: theme.borderColor,
      borderRadius: 8,
      backgroundColor: theme.surfaceBg,
      overflow: 'hidden',
    },
    autoCourseRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.borderColor,
    },
    autoCourseRowText: {
      flex: 1,
      fontSize: 13,
      color: theme.textPrimary,
      marginRight: 8,
    },
    autoSelectBadge: {
      backgroundColor: theme.cardAltBg,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
    },
    autoSelectBadgeActive: {
      backgroundColor: '#2563EB',
    },
    autoSelectBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textSecondary,
    },
    lockedItemRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: theme.cardAltBg,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6,
    },
    lockedItemText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    removeLockText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#EF4444',
    },
    generateBtn: {
      backgroundColor: '#F59E0B',
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: 'center',
    },
    generateBtnText: {
      color: '#fff',
      fontSize: 15,
      fontWeight: '700',
    },
    optionResultCard: {
      backgroundColor: theme.cardBg,
      borderWidth: 1.5,
      borderColor: theme.borderColor,
      borderRadius: 10,
      padding: 12,
      marginTop: 10,
    },
    optionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    optionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.textPrimary,
    },
    optionFitBadge: {
      backgroundColor: theme.isDark ? 'rgba(37, 99, 235, 0.25)' : '#DBEAFE',
      color: theme.isDark ? '#93C5FD' : '#1E40AF',
      fontSize: 12,
      fontWeight: '700',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
    },
    optionSubHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.isDark ? '#34D399' : '#047857',
      marginBottom: 4,
    },
    optionItemText: {
      fontSize: 12,
      color: theme.textSecondary,
    },
    includedCourseRow: {
      paddingVertical: 3,
    },
    includedCourseTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.textPrimary,
    },
    includedCourseGroups: {
      fontSize: 12,
      color: theme.isDark ? '#60A5FA' : '#2563EB',
      marginLeft: 12,
    },
    noOmittedText: {
      fontSize: 12,
      color: theme.isDark ? '#34D399' : '#059669',
      fontStyle: 'italic',
    },
    omittedCourseRow: {
      backgroundColor: theme.isDark ? 'rgba(220, 38, 38, 0.16)' : '#FEF2F2',
      borderLeftWidth: 3,
      borderLeftColor: '#EF4444',
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 4,
      marginTop: 4,
    },
    omittedCourseTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: theme.isDark ? '#FCA5A5' : '#991B1B',
    },
    omittedCourseReason: {
      fontSize: 11,
      color: theme.isDark ? '#F87171' : '#B91C1C',
    },
    selectOptionBtn: {
      backgroundColor: '#2563EB',
      paddingVertical: 10,
      borderRadius: 8,
      alignItems: 'center',
      marginTop: 12,
    },
    selectOptionBtnText: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 14,
    },
  });
}
