// src/utils/iosWidgetGenerator.ts
import type { ScheduleEvent } from '../types/schedule';
import type { WidgetFeedEventItem, WidgetFeedPayload } from '../services/firebase';
import type { CalendarSkin } from '../components/CalendarSkins';
import type { ThemeMode } from './colorPalette';
import type { AppLanguage } from './i18n';

export const MEATSPOON_PWA_URL = 'https://ohmygufti.github.io/MeatSpoon/';

/**
 * Generates a cryptographically strong UUID v4 token for the user's read-only widget feed.
 */
export function generateWidgetToken(): string {
  try {
    const g = globalThis as unknown as {
      crypto?: { randomUUID?: () => string };
    };
    if (g?.crypto && typeof g.crypto.randomUUID === 'function') {
      return g.crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatDecimalHourHHMM(decHour: number): string {
  const clamped = Math.max(0, Math.min(23.99, Number(decHour) || 0));
  let h = Math.floor(clamped);
  let m = Math.round((clamped - h) * 60);
  if (m >= 60) {
    h = Math.min(23, h + 1);
    m = 0;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getRelationKeyForFeed(ev: ScheduleEvent): string {
  if (ev.courseId) return `course:${ev.courseId}`;
  if (ev.groupId) return `custom:${ev.groupId}`;
  return `custom:${ev.title}`;
}

/**
 * Builds a strictly sanitized display-only snapshot for `widgetFeeds/{widgetToken}`.
 * Contains ONLY schedule events (title, type, location, dayOfWeek, startTime, endTime, color)
 * plus display settings (`calendarSkin`, `primaryColor`, `themeMode`, `appLanguage`, `updatedAt`).
 */
export function buildSanitizedWidgetFeed(params: {
  events: ScheduleEvent[];
  hiddenKeys: Record<string, boolean>;
  calendarSkin: CalendarSkin;
  primaryColor: string;
  themeMode: ThemeMode;
  appLanguage: AppLanguage;
}): WidgetFeedPayload {
  const {
    events,
    hiddenKeys,
    calendarSkin,
    primaryColor,
    themeMode,
    appLanguage,
  } = params;

  const sanitizedEvents: WidgetFeedEventItem[] = events
    .filter((ev) => {
      if (ev.type === 'Exam' || ev.type === 'Task') return false;
      const relKey = getRelationKeyForFeed(ev);
      return !hiddenKeys[relKey];
    })
    .map((ev) => ({
      title: String(ev.title || ''),
      type: String(ev.type || 'Lecture'),
      location: String(ev.location || ''),
      dayOfWeek: Number(ev.day) || 0,
      startTime: formatDecimalHourHHMM(ev.startHour),
      endTime: formatDecimalHourHHMM(ev.endHour),
      color: String(ev.color || '#2563EB'),
    }))
    .sort((a, b) => {
      if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
      return a.startTime.localeCompare(b.startTime);
    });

  return {
    events: sanitizedEvents,
    calendarSkin: calendarSkin || 'default',
    primaryColor: primaryColor || '#1E2436',
    themeMode: themeMode || 'system',
    appLanguage: appLanguage === 'he' ? 'he' : 'en',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Triggers a browser file download of `MeatSpoon.js` on Web / iOS Safari.
 */
export function downloadScriptableFileWeb(
  scriptCode: string,
  filename = 'MeatSpoon.js'
): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }
  try {
    const blob = new Blob([scriptCode], {
      type: 'application/javascript;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    }, 300);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generates a personalized, standalone iOS Scriptable (`MeatSpoon.js`) widget script
 * pre-configured with the project's Firebase Project ID and the user's unique widgetToken.
 */
export function generateScriptableWidgetCode(
  firebaseProjectId: string,
  widgetToken: string
): string {
  const safeProjectId = JSON.stringify(firebaseProjectId.trim());
  const safeToken = JSON.stringify(widgetToken.trim());
  const safeAppUrl = JSON.stringify(MEATSPOON_PWA_URL);

  return `// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: calendar-alt;

// ============================================================
// MeatSpoon iOS Home Screen Widget (Powered by Scriptable)
// Personalized & Auto-Synced with your MeatSpoon Schedule
// ============================================================
const FIREBASE_PROJECT_ID = ${safeProjectId};
const WIDGET_TOKEN = ${safeToken};
const MEATSPOON_APP_URL = ${safeAppUrl};

const FEED_URL =
  "https://firestore.googleapis.com/v1/projects/" +
  FIREBASE_PROJECT_ID +
  "/databases/(default)/documents/widgetFeeds/" +
  encodeURIComponent(WIDGET_TOKEN);

// --- Firestore REST JSON Unwrapper ---
function unwrapFirestoreValue(val) {
  if (!val || typeof val !== "object") return null;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return parseInt(val.integerValue, 10);
  if ("doubleValue" in val) return parseFloat(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    const arr = (val.arrayValue && val.arrayValue.values) || [];
    return arr.map(unwrapFirestoreValue);
  }
  if ("mapValue" in val) {
    const out = {};
    const fields = (val.mapValue && val.mapValue.fields) || {};
    for (const k of Object.keys(fields)) {
      out[k] = unwrapFirestoreValue(fields[k]);
    }
    return out;
  }
  return null;
}

function parseFirestoreDoc(json) {
  if (!json || !json.fields) return null;
  const out = {};
  for (const k of Object.keys(json.fields)) {
    out[k] = unwrapFirestoreValue(json.fields[k]);
  }
  return out;
}

function parseTimeToMinutes(hhmm) {
  const parts = String(hhmm || "00:00").split(":");
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}

function isHexLight(hex) {
  const clean = String(hex || "#1E2436").replace(/^#/, "");
  if (clean.length < 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma > 160;
}

function formatTypeLabel(type, isHe) {
  if (!isHe) return type || "";
  if (type === "Lecture") return "הרצאה";
  if (type === "Tutorial") return "תרגול";
  if (type === "Lab") return "מעבדה";
  if (type === "Custom") return "מותאם";
  return type || "";
}

function getDayName(dayIdx, isHe) {
  const en = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const he = ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'", "יום ו'", "שבת"];
  return (isHe ? he : en)[dayIdx] || "";
}

function loadCachedFeed() {
  try {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.cacheDirectory(), "meatspoon_widget_cache.json");
    if (fm.fileExists(path)) {
      return JSON.parse(fm.readString(path));
    }
  } catch (e) {}
  return null;
}

function saveCachedFeed(feed) {
  try {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.cacheDirectory(), "meatspoon_widget_cache.json");
    fm.writeString(path, JSON.stringify(feed));
  } catch (e) {}
}

async function fetchFeed() {
  try {
    const req = new Request(FEED_URL);
    req.timeoutInterval = 12;
    const raw = await req.loadJSON();
    const parsed = parseFirestoreDoc(raw);
    if (parsed && Array.isArray(parsed.events)) {
      saveCachedFeed(parsed);
      return parsed;
    }
  } catch (e) {}
  return loadCachedFeed();
}

function pickDisplayDay(events, now) {
  const todayIdx = now.getDay(); // 0 = Sun .. 6 = Sat
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const sortDay = (day) =>
    events
      .filter((ev) => Number(ev.dayOfWeek) === day)
      .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));

  // 1. Check today's upcoming or ongoing classes
  const todayAll = sortDay(todayIdx);
  const todayRemaining = todayAll.filter(
    (ev) => parseTimeToMinutes(ev.endTime) > nowMins
  );
  if (todayRemaining.length > 0) {
    return {
      dayIdx: todayIdx,
      isToday: true,
      events: todayRemaining,
    };
  }

  // 2. If today's schedule has ended (or Fri/Sat), pick the next active study day
  for (let offset = 1; offset <= 7; offset++) {
    const candidateDay = (todayIdx + offset) % 7;
    const dayEvents = sortDay(candidateDay);
    if (dayEvents.length > 0) {
      return {
        dayIdx: candidateDay,
        isToday: false,
        events: dayEvents,
      };
    }
  }

  return {
    dayIdx: todayIdx,
    isToday: true,
    events: [],
  };
}

function resolveSkinPalette(skin, primaryColor, themeMode) {
  const isLightMode = themeMode === "light";
  const isDarkMode = themeMode === "dark";
  const dyn = (lightHex, darkHex) =>
    isLightMode
      ? new Color(lightHex)
      : isDarkMode
      ? new Color(darkHex)
      : Color.dynamic(new Color(lightHex), new Color(darkHex));

  const headerBg = new Color(primaryColor || "#1E2436");
  const headerText = isHexLight(primaryColor) ? new Color("#111827") : new Color("#FFFFFF");

  if (skin === "corkboard") {
    return {
      bg: new Color("#B58050"),
      headerBg: new Color("#5C3614"),
      headerText: new Color("#FFF8EE"),
      mutedText: new Color("#3B210B"),
      cardCornerRadius: 3,
      cardAlpha: 1,
      cardBorderColor: new Color("#4A280A", 0.45),
      cardBorderWidth: 1,
      forceDarkCardText: false,
      showPinDot: true,
    };
  }

  if (skin === "lego") {
    return {
      bg: dyn("#E2E8F0", "#1E293B"),
      headerBg,
      headerText,
      mutedText: dyn("#475569", "#CBD5E1"),
      cardCornerRadius: 4,
      cardAlpha: 1,
      cardBorderColor: new Color("#000000", 0.35),
      cardBorderWidth: 1.5,
      forceDarkCardText: false,
      showPinDot: false,
    };
  }

  if (skin === "comics") {
    return {
      bg: dyn("#FFFDF5", "#181820"),
      headerBg,
      headerText,
      mutedText: dyn("#374151", "#D1D5DB"),
      cardCornerRadius: 4,
      cardAlpha: 1,
      cardBorderColor: new Color("#000000"),
      cardBorderWidth: 2,
      forceDarkCardText: false,
      showPinDot: false,
    };
  }

  if (skin === "notebook") {
    return {
      bg: new Color("#FAF8F2"),
      headerBg: new Color("#1E3A5F"),
      headerText: new Color("#FFFFFF"),
      mutedText: new Color("#4B5563"),
      cardCornerRadius: 6,
      cardAlpha: 0.36,
      cardBorderColor: new Color("#CBDCEB"),
      cardBorderWidth: 1,
      forceDarkCardText: true,
      showPinDot: false,
    };
  }

  if (skin === "papercuts") {
    return {
      bg: dyn("#EFECE6", "#1E1F26"),
      headerBg,
      headerText,
      mutedText: dyn("#57534E", "#A8A29E"),
      cardCornerRadius: 9,
      cardAlpha: 1,
      cardBorderColor: new Color("#000000", 0.28),
      cardBorderWidth: 1,
      forceDarkCardText: false,
      showPinDot: false,
    };
  }

  return {
    bg: dyn("#F3F4F6", "#161923"),
    headerBg,
    headerText,
    mutedText: dyn("#4B5563", "#9CA3AF"),
    cardCornerRadius: 8,
    cardAlpha: 1,
    cardBorderColor: null,
    cardBorderWidth: 0,
    forceDarkCardText: false,
    showPinDot: false,
  };
}

async function createWidget() {
  const widget = new ListWidget();
  widget.url = MEATSPOON_APP_URL;
  widget.setPadding(10, 10, 10, 10);

  // Refresh roughly every 30 minutes
  const nextRefresh = new Date(Date.now() + 30 * 60 * 1000);
  widget.refreshAfterDate = nextRefresh;

  const feed = await fetchFeed();
  if (!feed) {
    widget.backgroundColor = new Color("#161923");
    const title = widget.addText("🥄 MeatSpoon");
    title.font = Font.boldSystemFont(14);
    title.textColor = new Color("#FFFFFF");
    widget.addSpacer(6);
    const msg = widget.addText("Unable to load schedule. Open MeatSpoon to sync.");
    msg.font = Font.systemFont(11);
    msg.textColor = new Color("#9CA3AF");
    return widget;
  }

  const isHe = feed.appLanguage === "he";
  const skin = feed.calendarSkin || "default";
  const primaryColor = feed.primaryColor || "#1E2436";
  const themeMode = feed.themeMode || "system";
  const palette = resolveSkinPalette(skin, primaryColor, themeMode);

  widget.backgroundColor = palette.bg;

  const now = new Date();
  const display = pickDisplayDay(feed.events || [], now);
  const dayLabel = getDayName(display.dayIdx, isHe);
  const headerDayText = display.isToday
    ? (isHe ? "היום • " + dayLabel : "Today • " + dayLabel)
    : (isHe ? "הבא • " + dayLabel : "Next • " + dayLabel);

  // Header Bar
  const headerStack = widget.addStack();
  headerStack.layoutHorizontally();
  headerStack.centerAlignContent();
  headerStack.backgroundColor = palette.headerBg;
  headerStack.cornerRadius = skin === "comics" ? 4 : 8;
  headerStack.setPadding(5, 8, 5, 8);
  if (skin === "comics") {
    headerStack.borderColor = new Color("#000000");
    headerStack.borderWidth = 1.5;
  }

  const leftHdr = headerStack.addText("🥄 " + headerDayText);
  leftHdr.font = Font.boldSystemFont(12);
  leftHdr.textColor = palette.headerText;
  leftHdr.lineLimit = 1;

  headerStack.addSpacer();

  const rightHdr = headerStack.addText("MeatSpoon");
  rightHdr.font = Font.semiboldSystemFont(10);
  rightHdr.textColor = palette.headerText;
  rightHdr.textOpacity = 0.85;
  rightHdr.lineLimit = 1;

  widget.addSpacer(7);

  if (!display.events || display.events.length === 0) {
    widget.addSpacer();
    const emptyText = widget.addText(
      isHe ? "אין שיעורים מתוכננים" : "No classes scheduled"
    );
    emptyText.font = Font.boldSystemFont(12);
    emptyText.textColor = palette.mutedText;
    emptyText.centerAlignText();
    widget.addSpacer();
    return widget;
  }

  const maxVisible =
    config.widgetFamily === "large"
      ? 6
      : config.widgetFamily === "small"
      ? 2
      : 3;
  const visibleEvents = display.events.slice(0, maxVisible);

  for (let i = 0; i < visibleEvents.length; i++) {
    const ev = visibleEvents[i];
    const baseHex = ev.color || "#2563EB";
    const card = widget.addStack();
    card.layoutVertically();
    card.backgroundColor = new Color(baseHex, palette.cardAlpha);
    card.cornerRadius = palette.cardCornerRadius;
    card.setPadding(5, 8, 5, 8);
    if (palette.cardBorderColor && palette.cardBorderWidth > 0) {
      card.borderColor = palette.cardBorderColor;
      card.borderWidth = palette.cardBorderWidth;
    }

    const useDarkText = palette.forceDarkCardText || isHexLight(baseHex);
    const titleColor = useDarkText ? new Color("#111827") : new Color("#FFFFFF");
    const subColor = useDarkText ? new Color("#374151") : new Color("#F3F4F6");

    const topRow = card.addStack();
    topRow.layoutHorizontally();
    topRow.centerAlignContent();

    const timeText = topRow.addText(ev.startTime + " – " + ev.endTime);
    timeText.font = Font.boldSystemFont(9.5);
    timeText.textColor = subColor;
    timeText.lineLimit = 1;

    topRow.addSpacer();

    if (palette.showPinDot) {
      const pin = topRow.addText("●");
      pin.font = Font.systemFont(8);
      pin.textColor = new Color("#DC2626");
    }

    const titleEl = card.addText(ev.title || "Class");
    titleEl.font = Font.boldSystemFont(11.5);
    titleEl.textColor = titleColor;
    titleEl.lineLimit = 1;

    const typeStr = formatTypeLabel(ev.type, isHe);
    const locStr = ev.location && ev.location !== "—" ? ev.location : "";
    const metaStr = [typeStr, locStr].filter(Boolean).join(" • ");
    if (metaStr) {
      const metaEl = card.addText(metaStr);
      metaEl.font = Font.systemFont(9.5);
      metaEl.textColor = subColor;
      metaEl.lineLimit = 1;
    }

    if (i < visibleEvents.length - 1) {
      widget.addSpacer(5);
    }
  }

  if (display.events.length > visibleEvents.length) {
    widget.addSpacer(3);
    const moreCount = display.events.length - visibleEvents.length;
    const moreEl = widget.addText(
      isHe ? "+" + moreCount + " שיעורים נוספים" : "+" + moreCount + " more"
    );
    moreEl.font = Font.semiboldSystemFont(9.5);
    moreEl.textColor = palette.mutedText;
    moreEl.centerAlignText();
  }

  widget.addSpacer();
  return widget;
}

const w = await createWidget();
if (config.runsInWidget) {
  Script.setWidget(w);
} else {
  await w.presentMedium();
}
Script.complete();
`;
}
