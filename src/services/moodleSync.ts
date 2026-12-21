// src/services/moodleSync.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ASYNC_STORAGE_KEY,
  CourseCatalogItem,
  CourseTask,
  LocalBackupPayload,
  ScheduleEvent,
} from '../types/schedule';
import { refreshAllWidgets } from './widgetUpdater';

export const MOODLE_CORS_PROXY_URL =
  'https://meatspoon-moodle-proxy.meatspoonapp.workers.dev';

/**
 * Computes the active 2-digit Technion Moodle academic year suffix (e.g., "26" for 2026–2027).
 * In Israel, the academic year starts around August/September (`month >= 7` in 0-indexed JS Date).
 */
export function getAcademicMoodleYearSuffix(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth(); // 0 = Jan, 7 = Aug
  const academicStartYear = month >= 7 ? year : year - 1;
  return String(academicStartYear).slice(-2);
}

/**
 * Returns the dynamic Technion Moodle base URL for the current academic year
 * (e.g., `https://moodle26.technion.ac.il`), without hardcoding a specific year.
 */
export function getDynamicMoodleBaseUrl(now: Date = new Date()): string {
  return `https://moodle${getAcademicMoodleYearSuffix(now)}.technion.ac.il`;
}

/**
 * Returns the dynamic Moodle Calendar Export setup page URL (`.../calendar/export.php`).
 */
export function getDynamicMoodleExportPageUrl(now: Date = new Date()): string {
  return `${getDynamicMoodleBaseUrl(now)}/calendar/export.php`;
}

export const MOODLE_LOGIN_URL = `${getDynamicMoodleBaseUrl()}/`;
export const MOODLE_CALENDAR_EXPORT_URL = `${getDynamicMoodleBaseUrl()}/calendar/export_execute.php?preset_what=all&preset_time=recentupcoming`;

const MOODLE_ICAL_URL_REGEX =
  /^https:\/\/moodle\d*\.technion\.ac\.il\/calendar\/export_execute\.php/i;

/**
 * Validates a pasted Technion Moodle iCal export URL:
 * - Must match `^https:\/\/moodle\d*\.technion\.ac\.il\/calendar\/export_execute\.php`
 * - Must contain `authtoken=`
 */
export function validateMoodleIcalExportUrl(rawUrl: string): {
  isValid: boolean;
  normalizedUrl: string;
  errorMessage?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      normalizedUrl: '',
      errorMessage: 'Please paste your Moodle iCal Export URL first.',
    };
  }

  if (!MOODLE_ICAL_URL_REGEX.test(trimmed)) {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      errorMessage:
        'Invalid Moodle URL. It must start with https://moodleXX.technion.ac.il/calendar/export_execute.php',
    };
  }

  if (!/[?&]authtoken=[^&\s]+/i.test(trimmed)) {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      errorMessage:
        'Missing authtoken in URL. In Moodle Calendar Export, click "Get calendar URL" and copy the full link.',
    };
  }

  return {
    isValid: true,
    normalizedUrl: trimmed,
  };
}

/**
 * Checks whether a saved `moodleIcalUrl` belongs to an older academic year's Moodle domain
 * (e.g. `moodle25.technion.ac.il` when the current active Moodle is `moodle26.technion.ac.il`).
 */
export function checkMoodleUrlAcademicYearRollover(
  rawUrl: string,
  now: Date = new Date()
): {
  isOlderYear: boolean;
  urlYearSuffix: string | null;
  currentYearSuffix: string;
  currentBaseUrl: string;
} {
  const currentYearSuffix = getAcademicMoodleYearSuffix(now);
  const currentBaseUrl = getDynamicMoodleBaseUrl(now);
  const match = (rawUrl || '').trim().match(/^https:\/\/moodle(\d{2,4})\.technion\.ac\.il/i);
  if (!match || !match[1]) {
    return {
      isOlderYear: false,
      urlYearSuffix: null,
      currentYearSuffix,
      currentBaseUrl,
    };
  }

  const urlYearSuffix = match[1].slice(-2);
  const urlYearNum = parseInt(urlYearSuffix, 10);
  const currentYearNum = parseInt(currentYearSuffix, 10);
  const isOlderYear =
    !Number.isNaN(urlYearNum) &&
    !Number.isNaN(currentYearNum) &&
    urlYearNum < currentYearNum;

  return {
    isOlderYear,
    urlYearSuffix,
    currentYearSuffix,
    currentBaseUrl,
  };
}

/**
 * Fetches the Moodle `.ics` calendar feed via the MeatSpoon Cloudflare Worker CORS proxy:
 * `${MOODLE_CORS_PROXY_URL}?url=${encodeURIComponent(moodleIcalUrl)}`
 */
export async function fetchMoodleIcsViaProxy(
  moodleIcalUrl: string
): Promise<string> {
  const validation = validateMoodleIcalExportUrl(moodleIcalUrl);
  if (!validation.isValid) {
    throw new Error(validation.errorMessage || 'Invalid Moodle iCal URL.');
  }

  const requestUrl = `${MOODLE_CORS_PROXY_URL}?url=${encodeURIComponent(
    validation.normalizedUrl
  )}`;

  let response: Response;
  try {
    response = await fetch(requestUrl, { cache: 'no-store' });
  } catch {
    response = await fetch(requestUrl);
  }

  if (response.status === 401 || response.status === 403) {
    const err: any = new Error(
      'Moodle authentication token expired (401/403). Please generate and paste a fresh Moodle iCal URL.'
    );
    err.isAuthExpired = true;
    throw err;
  }

  if (!response.ok) {
    throw new Error(
      `Moodle proxy request failed (${response.status} ${response.statusText || ''}).`.trim()
    );
  }

  const text = (await response.text()).trim();
  if (!text.startsWith('BEGIN:VCALENDAR') && !text.includes('BEGIN:VCALENDAR')) {
    const err: any = new Error(
      'Moodle did not return a valid iCal calendar (your authtoken may have expired).'
    );
    err.isAuthExpired = true;
    throw err;
  }

  return text;
}

/**
 * Detects whether a WebView URL indicates a redirect to the Moodle login page
 * or institutional SSO page (meaning the session cookie is missing or expired).
 */
export function isMoodleLoginRedirectUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  if (!lower.startsWith('http')) return false;

  // Redirected outside moodle.technion.ac.il (e.g. Microsoft Entra / Technion SSO)
  const isMoodleHost =
    lower.includes('moodle') && lower.includes('technion.ac.il');
  if (!isMoodleHost) {
    return true;
  }

  return (
    lower.includes('/login/') ||
    lower.includes('login/index.php') ||
    lower.includes('/auth/') ||
    lower.includes('oauth') ||
    lower.includes('saml') ||
    lower.includes('enrol/index.php')
  );
}

/**
 * Determines whether a WebView URL indicates the user has completed login
 * and arrived at the authenticated Technion Moodle dashboard or homepage.
 */
export function isMoodleAuthenticatedUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();

  // Must be on a Technion Moodle host (and not on Microsoft / Technion SSO login pages)
  const isMoodleHost =
    lower.includes('moodle') && lower.includes('technion.ac.il');
  if (!isMoodleHost) return false;

  // Exclude login, auth, and SSO callback pages
  if (
    lower.includes('login') ||
    lower.includes('/auth/') ||
    lower.includes('oauth') ||
    lower.includes('saml') ||
    lower.includes('microsoftonline') ||
    lower.includes('adfs') ||
    lower.includes('idp')
  ) {
    return false;
  }

  // Match dashboard (/my/), homepage (/ or /index.php), course pages, or calendar pages
  const parsedPath = lower.replace(/^https?:\/\/[^/]+/, '');
  return (
    parsedPath === '' ||
    parsedPath === '/' ||
    parsedPath.startsWith('/my') ||
    parsedPath.startsWith('/?redirect=0') ||
    parsedPath.startsWith('/index.php') ||
    parsedPath.startsWith('/course/') ||
    parsedPath.startsWith('/calendar/')
  );
}

/**
 * JavaScript snippet injected into the Moodle WebView after navigation finishes.
 * Strictly verifies that the user is genuinely authenticated (not on a login page
 * or unauthenticated guest homepage) before extracting calendar tasks.
 * If the user is not logged in, it does nothing and leaves the WebView open for login.
 */
export const MOODLE_INJECTED_SYNC_SCRIPT = `
(function() {
  if (window.__meatSpoonMoodleSyncRunning) return true;

  function postToNative(payloadObj) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payloadObj));
    }
  }

  var href = (window.location && window.location.href ? window.location.href : '').toLowerCase();

  // 1. Check URL for any login / SSO / authentication path
  var isLoginUrl =
    href.indexOf('login') !== -1 ||
    href.indexOf('/auth/') !== -1 ||
    href.indexOf('oauth') !== -1 ||
    href.indexOf('saml') !== -1 ||
    href.indexOf('microsoftonline') !== -1 ||
    href.indexOf('adfs') !== -1;

  // 2. Check DOM for unauthenticated or login UI elements
  // Note: On Moodle, unauthenticated pages still have .usermenu and M.cfg.sesskey,
  // so we must explicitly check for login links/buttons, body.notloggedin, and logout link!
  var bodyEl = document.body;
  var isBodyNotLoggedIn =
    !bodyEl ||
    bodyEl.classList.contains('notloggedin') ||
    bodyEl.classList.contains('pagelayout-login');

  var hasLoginUiInDom = !!document.querySelector(
    'form#login, input[name="password"], .loginform, a[href*="login/index.php"], .usermenu .login, [data-region="usermenu"] .login'
  );

  // 3. Check positive authenticated student markers (Moodle guest is userid 1, unauthenticated is 0)
  var moodleUserId =
    window.M && window.M.cfg && window.M.cfg.userid
      ? Number(window.M.cfg.userid)
      : 0;
  var hasLogoutLink = !!document.querySelector('a[href*="login/logout.php"]');
  var isGenuinelyAuthenticated =
    !isLoginUrl &&
    !isBodyNotLoggedIn &&
    !hasLoginUiInDom &&
    (moodleUserId > 1 || hasLogoutLink);

  if (!isGenuinelyAuthenticated) {
    if (window.__meatSpoonManualMoodleSync) {
      window.__meatSpoonManualMoodleSync = false;
      postToNative({
        type: 'MOODLE_MANUAL_SYNC_NOT_LOGGED_IN'
      });
    } else {
      postToNative({
        type: 'MOODLE_NOT_LOGGED_IN'
      });
    }
    return true;
  }

  window.__meatSpoonManualMoodleSync = false;
  window.__meatSpoonMoodleSyncRunning = true;
  postToNative({ type: 'MOODLE_SYNC_STARTED' });

  async function runMoodleCalendarFetch() {
    var origin = window.location.origin;
    var icsText = '';
    var ajaxEvents = [];
    var ajaxAuthenticatedOk = false;

    // 1. Direct fetch to Moodle's calendar export endpoint using active session cookies
    try {
      var directExportUrl = origin + '/calendar/export_execute.php?preset_what=all&preset_time=recentupcoming';
      var directResp = await fetch(directExportUrl, {
        method: 'GET',
        credentials: 'include'
      });
      if (directResp.ok && (!directResp.url || directResp.url.toLowerCase().indexOf('login') === -1)) {
        var text = await directResp.text();
        if (text && text.indexOf('BEGIN:VCALENDAR') !== -1) {
          icsText = text;
        }
      }
    } catch (e) {}

    // 2. Discover permanent authtoken iCal export URL from /calendar/export.php
    var discoveredIcalUrl = '';
    try {
      var exportPageResp = await fetch(origin + '/calendar/export.php', {
        method: 'GET',
        credentials: 'include'
      });
      if (exportPageResp.ok && (!exportPageResp.url || exportPageResp.url.toLowerCase().indexOf('login') === -1)) {
        var exportHtml = await exportPageResp.text();
        if (exportHtml.indexOf('login/index.php') === -1 && exportHtml.indexOf('notloggedin') === -1) {
          var urlMatch = exportHtml.match(/https?:\\/\\/[^"'\\s<>]+export_execute\\.php\\?[^"'\\s<>]+/i);
          if (urlMatch && urlMatch[0]) {
            var tokenUrl = urlMatch[0].replace(/&amp;/g, '&');
            if (tokenUrl.indexOf('authtoken=') !== -1) {
              discoveredIcalUrl = tokenUrl;
            }
            if (!icsText) {
              var tokenResp = await fetch(tokenUrl, {
                method: 'GET',
                credentials: 'include'
              });
              if (tokenResp.ok) {
                var tokenIcs = await tokenResp.text();
                if (tokenIcs && tokenIcs.indexOf('BEGIN:VCALENDAR') !== -1) {
                  icsText = tokenIcs;
                }
              }
            }
          }
        }
      }
    } catch (e) {}

    // 3. Also query Moodle's JSON Calendar Action Events API via active session & sesskey
    try {
      var sesskey = window.M && window.M.cfg && window.M.cfg.sesskey;
      if (sesskey) {
        var nowSec = Math.floor(Date.now() / 1000) - 86400;
        var ajaxUrl = origin + '/lib/ajax/service.php?sesskey=' + encodeURIComponent(sesskey) + '&info=core_calendar_get_action_events_by_timesort';
        var ajaxResp = await fetch(ajaxUrl, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([{
            index: 0,
            methodname: 'core_calendar_get_action_events_by_timesort',
            args: {
              timesortfrom: nowSec,
              limitnum: 50
            }
          }])
        });
        if (ajaxResp.ok) {
          var ajaxJson = await ajaxResp.json();
          if (Array.isArray(ajaxJson) && ajaxJson[0] && !ajaxJson[0].error && ajaxJson[0].data && Array.isArray(ajaxJson[0].data.events)) {
            ajaxAuthenticatedOk = true;
            ajaxEvents = ajaxJson[0].data.events;
          }
        }
      }
    } catch (e) {}

    // If neither iCal export nor authenticated AJAX succeeded, do not close the modal prematurely
    if (!icsText && !ajaxAuthenticatedOk) {
      window.__meatSpoonMoodleSyncRunning = false;
      postToNative({ type: 'MOODLE_NOT_LOGGED_IN' });
      return;
    }

    postToNative({
      type: 'MOODLE_CALENDAR_DATA',
      icsText: icsText,
      ajaxEvents: ajaxEvents,
      discoveredIcalUrl: discoveredIcalUrl,
      sourceUrl: window.location.href
    });
  }

  runMoodleCalendarFetch().catch(function(err) {
    window.__meatSpoonMoodleSyncRunning = false;
    postToNative({
      type: 'MOODLE_SYNC_ERROR',
      message: err && err.message ? err.message : 'Failed to fetch Moodle calendar.'
    });
  });

  return true;
})();
`;

/**
 * Injected script for the silent background WebView that loads on app mount
 * at MOODLE_CALENDAR_EXPORT_URL.
 * - If redirected to login or session cookie is expired, posts `MOODLE_BG_AUTH_EXPIRED`.
 * - If session cookie is valid, fetches the latest calendar tasks and posts `MOODLE_CALENDAR_DATA`.
 */
export const MOODLE_BG_INJECTED_SYNC_SCRIPT = `
(function() {
  if (window.__meatSpoonBgMoodleSyncDone) return true;
  window.__meatSpoonBgMoodleSyncDone = true;

  function postToApp(obj) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(obj));
    }
  }

  var href = (window.location && window.location.href ? window.location.href : '').toLowerCase();
  var bodyText = document.body ? (document.body.innerText || document.body.textContent || '') : '';

  // 1. If the endpoint directly returned raw iCal (.ics) content in the response body
  if (bodyText.indexOf('BEGIN:VCALENDAR') !== -1) {
    postToApp({
      type: 'MOODLE_CALENDAR_DATA',
      icsText: bodyText,
      ajaxEvents: [],
      sourceUrl: window.location.href
    });
    return true;
  }

  // 2. Check if redirected to login page or showing login form / guest prompt
  var isLoginUrl =
    href.indexOf('login') !== -1 ||
    href.indexOf('/auth/') !== -1 ||
    href.indexOf('microsoftonline') !== -1 ||
    href.indexOf('oauth') !== -1 ||
    href.indexOf('saml') !== -1;

  var isBodyNotLoggedIn =
    !document.body ||
    document.body.classList.contains('notloggedin') ||
    document.body.classList.contains('pagelayout-login');

  var isLoginFormPresent = !!document.querySelector(
    'form#login, input[name="password"], .loginform, a[href*="login/index.php"], .usermenu .login'
  );
  var moodleUserId =
    window.M && window.M.cfg && window.M.cfg.userid
      ? Number(window.M.cfg.userid)
      : 0;
  var hasLoggedInMarkers =
    !isBodyNotLoggedIn &&
    !isLoginFormPresent &&
    (moodleUserId > 1 || !!document.querySelector('a[href*="login/logout.php"]'));

  if (isLoginUrl || !hasLoggedInMarkers) {
    postToApp({ type: 'MOODLE_BG_AUTH_EXPIRED' });
    return true;
  }

  async function runSilentFetch() {
    var origin = (window.location && window.location.origin && window.location.origin.indexOf('http') === 0)
      ? window.location.origin
      : '${getDynamicMoodleBaseUrl()}';
    var icsText = '';
    var ajaxEvents = [];
    var discoveredIcalUrl = '';
    var redirectedToLogin = false;

    // Step A: Try direct calendar export_execute endpoint
    try {
      var directResp = await fetch(
        origin + '/calendar/export_execute.php?preset_what=all&preset_time=recentupcoming',
        { method: 'GET', credentials: 'include' }
      );
      if (directResp.url && directResp.url.toLowerCase().indexOf('/login') !== -1) {
        redirectedToLogin = true;
      } else if (directResp.ok) {
        var text = await directResp.text();
        if (text && text.indexOf('BEGIN:VCALENDAR') !== -1) {
          icsText = text;
        } else if (text && (text.indexOf('loginform') !== -1 || text.indexOf('login/index.php') !== -1)) {
          redirectedToLogin = true;
        }
      }
    } catch (e) {}

    // Step B: Discover tokenized export URL from /calendar/export.php if needed
    if (!redirectedToLogin) {
      try {
        var exportPageResp = await fetch(origin + '/calendar/export.php', {
          method: 'GET',
          credentials: 'include'
        });
        if (exportPageResp.url && exportPageResp.url.toLowerCase().indexOf('/login') !== -1) {
          redirectedToLogin = true;
        } else if (exportPageResp.ok) {
          var exportHtml = await exportPageResp.text();
          if (exportHtml.indexOf('loginform') !== -1 && exportHtml.indexOf('logout.php') === -1) {
            redirectedToLogin = true;
          } else {
            var urlMatch = exportHtml.match(/https?:\\/\\/[^"'\\s<>]+export_execute\\.php\\?[^"'\\s<>]+/i);
            if (urlMatch && urlMatch[0]) {
              var tokenUrl = urlMatch[0].replace(/&amp;/g, '&');
              if (tokenUrl.indexOf('authtoken=') !== -1) {
                discoveredIcalUrl = tokenUrl;
              }
              if (!icsText) {
                var tokenResp = await fetch(tokenUrl, {
                  method: 'GET',
                  credentials: 'include'
                });
                if (tokenResp.ok) {
                  var tokenIcs = await tokenResp.text();
                  if (tokenIcs && tokenIcs.indexOf('BEGIN:VCALENDAR') !== -1) {
                    icsText = tokenIcs;
                  }
                }
              }
            }
          }
        }
      } catch (e) {}
    }

    // Step C: Try Moodle AJAX action events API if sesskey is available
    try {
      var sesskey = window.M && window.M.cfg && window.M.cfg.sesskey;
      if (sesskey && !redirectedToLogin) {
        var nowSec = Math.floor(Date.now() / 1000) - 86400;
        var ajaxUrl =
          origin +
          '/lib/ajax/service.php?sesskey=' +
          encodeURIComponent(sesskey) +
          '&info=core_calendar_get_action_events_by_timesort';
        var ajaxResp = await fetch(ajaxUrl, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([
            {
              index: 0,
              methodname: 'core_calendar_get_action_events_by_timesort',
              args: { timesortfrom: nowSec, limitnum: 50 }
            }
          ])
        });
        if (ajaxResp.ok) {
          var ajaxJson = await ajaxResp.json();
          if (
            Array.isArray(ajaxJson) &&
            ajaxJson[0] &&
            !ajaxJson[0].error &&
            ajaxJson[0].data &&
            Array.isArray(ajaxJson[0].data.events)
          ) {
            ajaxEvents = ajaxJson[0].data.events;
          } else if (Array.isArray(ajaxJson) && ajaxJson[0] && ajaxJson[0].error) {
            if (!icsText) redirectedToLogin = true;
          }
        }
      }
    } catch (e) {}

    if (redirectedToLogin || (!icsText && ajaxEvents.length === 0 && !hasLoggedInMarkers)) {
      postToApp({ type: 'MOODLE_BG_AUTH_EXPIRED' });
      return;
    }

    postToApp({
      type: 'MOODLE_CALENDAR_DATA',
      icsText: icsText,
      ajaxEvents: ajaxEvents,
      discoveredIcalUrl: discoveredIcalUrl,
      sourceUrl: window.location.href
    });
  }

  runSilentFetch().catch(function() {
    postToApp({ type: 'MOODLE_BG_AUTH_EXPIRED' });
  });

  return true;
})();
`;

interface RawMoodleTaskCandidate {
  uid: string;
  title: string;
  courseHint: string;
  startDate?: Date;
  deadlineDate: Date;
  isOpenMarker?: boolean;
  description?: string;
  url?: string;
}

/**
 * Determines whether a raw Moodle event summary represents an assignment/quiz "opens" event
 * rather than a deadline ("is due" / "closes"), and extracts the normalized base title.
 */
function classifyMoodleEventSummary(
  rawSummary: string,
  ajaxEventType?: string
): { cleanTitle: string; kind: 'open' | 'due' | 'neutral' } {
  const s = (rawSummary || '').trim();
  const evType = (ajaxEventType || '').trim().toLowerCase();

  const openPatterns = [
    /\s+opens$/i,
    /\s+is\s+open$/i,
    /\s+available\s+from$/i,
    /^opens[:\s]+/i,
    /\s+נפתח(?:ת)?$/,
    /\s+זמין(?:ה)?(?:\s+החל\s+מ.*)?$/,
    /^פתיחת\s+/,
  ];

  const duePatterns = [
    /\s+is\s+due$/i,
    /\s+closes$/i,
    /\s+due$/i,
    /^יש\s+להגיש\s+את\s+/,
    /^מועד\s+הגשה(?:\s+ל)?[-:\s]+/,
    /^תאריך\s+הגשה(?:\s+סופי)?(?:\s+ל)?[-:\s]+/,
    /\s+נסגר(?:ת)?$/,
  ];

  if (evType === 'open' || openPatterns.some((re) => re.test(s))) {
    let cleaned = s;
    for (const re of openPatterns) {
      cleaned = cleaned.replace(re, '');
    }
    return { cleanTitle: cleanMoodleTaskTitle(cleaned) || s, kind: 'open' };
  }

  if (
    evType === 'due' ||
    evType === 'close' ||
    duePatterns.some((re) => re.test(s))
  ) {
    let cleaned = s;
    for (const re of duePatterns) {
      cleaned = cleaned.replace(re, '');
    }
    return { cleanTitle: cleanMoodleTaskTitle(cleaned) || s, kind: 'due' };
  }

  return { cleanTitle: cleanMoodleTaskTitle(s), kind: 'neutral' };
}

/**
 * Pairs any Moodle "opens" event markers with their corresponding "due/closes" task
 * so the resulting task carries `startDate` = open time and `deadlineDate` = due time.
 */
function pairOpenAndDueMoodleCandidates(
  rawCandidates: RawMoodleTaskCandidate[]
): RawMoodleTaskCandidate[] {
  const openMarkers: RawMoodleTaskCandidate[] = [];
  const mainTasks: RawMoodleTaskCandidate[] = [];

  for (const c of rawCandidates) {
    if (c.isOpenMarker) {
      openMarkers.push(c);
    } else {
      mainTasks.push({ ...c });
    }
  }

  const consumedOpenIndices = new Set<number>();

  for (const task of mainTasks) {
    const normTitle = task.title.trim().toLowerCase();
    const courseNums = (task.courseHint.match(/\b\d{6,8}\b/g) || []).join(',');

    let bestIdx = -1;
    for (let i = 0; i < openMarkers.length; i++) {
      if (consumedOpenIndices.has(i)) continue;
      const om = openMarkers[i];
      if (om.title.trim().toLowerCase() !== normTitle) continue;
      const omNums = (om.courseHint.match(/\b\d{6,8}\b/g) || []).join(',');
      if (courseNums && omNums && courseNums !== omNums) continue;

      const openTime = (om.startDate || om.deadlineDate).getTime();
      const dueTime = task.deadlineDate.getTime();
      if (openTime <= dueTime) {
        bestIdx = i;
        break;
      }
    }

    if (bestIdx !== -1) {
      consumedOpenIndices.add(bestIdx);
      const om = openMarkers[bestIdx];
      const openDate = om.startDate || om.deadlineDate;
      if (!task.startDate || openDate.getTime() < task.startDate.getTime()) {
        task.startDate = openDate;
      }
    }
  }

  return mainTasks;
}

/**
 * Parses the message sent from the WebView (`icsText` and/or `ajaxEvents`)
 * into `CourseTask[]` linked to the user's tracked courses.
 */
export function parseMoodleSyncPayload(
  rawMessage: string,
  events: ScheduleEvent[],
  catalog: CourseCatalogItem[]
): CourseTask[] {
  let data: any;
  try {
    data = JSON.parse(rawMessage);
  } catch {
    // If rawMessage is plain iCal text directly
    if (rawMessage.includes('BEGIN:VCALENDAR')) {
      data = { type: 'MOODLE_CALENDAR_DATA', icsText: rawMessage, ajaxEvents: [] };
    } else {
      return [];
    }
  }

  if (!data || data.type === 'MOODLE_SYNC_ERROR') {
    return [];
  }

  const candidates: RawMoodleTaskCandidate[] = [];
  const seenKeys = new Set<string>();

  // 1. Parse iCal (.ics) VEVENT blocks from /calendar/export_execute.php
  if (typeof data.icsText === 'string' && data.icsText.includes('BEGIN:VEVENT')) {
    const icsCandidates = parseIcsEvents(data.icsText);
    for (const c of icsCandidates) {
      const markerTag = c.isOpenMarker ? 'open' : 'due';
      const dedupeKey = `${markerTag}__${c.title.toLowerCase()}__${Math.floor(
        c.deadlineDate.getTime() / 60000
      )}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        candidates.push(c);
      }
    }
  }

  // 2. Parse Moodle JSON action events
  if (Array.isArray(data.ajaxEvents)) {
    for (const ev of data.ajaxEvents) {
      const rawTitle = String(ev?.name || ev?.activityname || '').trim();
      const timeSec = Number(ev?.timesort || ev?.timestart || 0);
      if (!rawTitle || !timeSec) continue;

      const deadlineDate = new Date(timeSec * 1000);
      if (isNaN(deadlineDate.getTime())) continue;

      const classified = classifyMoodleEventSummary(
        rawTitle,
        String(ev?.eventtype || '')
      );
      const isOpenMarker = classified.kind === 'open';

      const courseFullName = String(
        ev?.course?.fullname || ev?.course?.shortname || ev?.course?.idnumber || ''
      ).trim();

      const rawDesc = String(ev?.description || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const eventUrl = String(ev?.url || ev?.action?.url || '').trim();

      const markerTag = isOpenMarker ? 'open' : 'due';
      const dedupeKey = `${markerTag}__${classified.cleanTitle.toLowerCase()}__${Math.floor(
        deadlineDate.getTime() / 60000
      )}`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        candidates.push({
          uid: String(ev?.id || `ajax-${timeSec}`),
          title: classified.cleanTitle,
          courseHint: `${courseFullName} ${rawTitle}`,
          startDate: isOpenMarker ? deadlineDate : undefined,
          deadlineDate,
          isOpenMarker,
          description: rawDesc || (courseFullName ? `Course: ${courseFullName}` : undefined),
          url: eventUrl || undefined,
        });
      }
    }
  }

  const pairedCandidates = pairOpenAndDueMoodleCandidates(candidates);

  // Map candidates to CourseTask items linked to existing courses (or a Moodle course group)
  const usedIds = new Set<string>();
  return pairedCandidates.map((cand, idx) => {
    const matched = matchCourseForMoodleTask(cand.courseHint, events, catalog);
    const cleanUid = String(cand.uid || `${cand.title}-${cand.deadlineDate.getTime()}`).trim();
    let stableId = `moodle-task-${cleanUid}`;
    if (usedIds.has(stableId)) {
      stableId = `${stableId}-${idx}`;
    }
    usedIds.add(stableId);
    return {
      id: stableId,
      relationKey: matched.relationKey,
      courseId: matched.courseId,
      courseTitle: matched.courseTitle,
      groupTitle: matched.courseTitle,
      title: cand.title,
      startISO: cand.startDate ? cand.startDate.toISOString() : undefined,
      deadlineISO: cand.deadlineDate.toISOString(),
      description: cand.description,
      url: cand.url,
      source: 'Moodle',
      createdAtISO: new Date().toISOString(),
    };
  });
}

/**
 * Unfolds RFC 5545 multi-line iCal fields and parses VEVENT blocks.
 */
function parseIcsEvents(icsText: string): RawMoodleTaskCandidate[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const veventBlocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const results: RawMoodleTaskCandidate[] = [];

  for (const rawBlock of veventBlocks) {
    const block = rawBlock.split('END:VEVENT')[0] || '';
    const lines = block.split(/\r?\n/);

    let uid = '';
    let summary = '';
    let categories = '';
    let description = '';
    let url = '';
    let dtEnd = '';
    let dtStart = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawProp = line.slice(0, colonIdx).toUpperCase();
      const propName = rawProp.split(';')[0];
      const val = unescapeIcsValue(line.slice(colonIdx + 1).trim());

      if (propName === 'UID') uid = val;
      else if (propName === 'SUMMARY') summary = val;
      else if (propName === 'CATEGORIES') categories = val;
      else if (propName === 'DESCRIPTION') description = val;
      else if (propName === 'URL') url = val;
      else if (propName === 'DTEND') dtEnd = val;
      else if (propName === 'DTSTART') dtStart = val;
    }

    if (!summary) continue;
    const parsedStart = dtStart ? parseIcsDate(dtStart) : null;
    const parsedEnd = dtEnd ? parseIcsDate(dtEnd) : null;
    const isDateOnlyRange =
      /^\d{8}$/.test(dtStart.trim()) && /^\d{8}$/.test(dtEnd.trim());

    let startDate: Date | undefined = undefined;
    let deadlineDate: Date | null = null;

    if (
      parsedStart &&
      parsedEnd &&
      parsedEnd.getTime() > parsedStart.getTime() + 60 * 1000 &&
      !(
        isDateOnlyRange &&
        parsedEnd.getTime() - parsedStart.getTime() <= 24 * 3600 * 1000
      )
    ) {
      // Multi-hour or multi-day VEVENT window: DTSTART is open/start time, DTEND is due/close time
      startDate = parsedStart;
      deadlineDate = parsedEnd;
    } else {
      deadlineDate = parsedStart || parsedEnd;
    }
    if (!deadlineDate) continue;

    const classified = classifyMoodleEventSummary(summary);
    const isOpenMarker = classified.kind === 'open' && !startDate;

    results.push({
      uid: uid || `${summary}-${deadlineDate.getTime()}`,
      title: classified.cleanTitle,
      courseHint: `${categories} ${summary} ${description}`,
      startDate: isOpenMarker ? deadlineDate : startDate,
      deadlineDate,
      isOpenMarker,
      description: description || (categories ? `Course: ${categories}` : undefined),
      url: url || undefined,
    });
  }

  return results;
}

function unescapeIcsValue(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function cleanMoodleTaskTitle(rawSummary: string): string {
  return rawSummary
    .replace(/\s+is due$/i, '')
    .replace(/^יש להגיש את\s+/i, '')
    .trim();
}

/**
 * Parses an iCal timestamp such as "20261220T215900Z" or "20261220T235900" or "20261220".
 */
function parseIcsDate(icsDateStr: string): Date | null {
  if (!icsDateStr) return null;
  const clean = icsDateStr.trim();

  const fullMatch = clean.match(
    /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i
  );
  if (fullMatch) {
    const [, y, m, d, hh, mm, ss, isUtc] = fullMatch;
    if (isUtc) {
      return new Date(
        Date.UTC(
          parseInt(y, 10),
          parseInt(m, 10) - 1,
          parseInt(d, 10),
          parseInt(hh, 10),
          parseInt(mm, 10),
          parseInt(ss, 10)
        )
      );
    }
    return new Date(
      parseInt(y, 10),
      parseInt(m, 10) - 1,
      parseInt(d, 10),
      parseInt(hh, 10),
      parseInt(mm, 10),
      parseInt(ss, 10)
    );
  }

  const dateOnlyMatch = clean.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(
      parseInt(y, 10),
      parseInt(m, 10) - 1,
      parseInt(d, 10),
      23,
      59,
      0
    );
  }

  return null;
}

/**
 * Matches a Moodle event's course hint (CATEGORIES / course fullname / summary)
 * against the user's active schedule courses and Cheesefork catalog.
 */
export function matchCourseForMoodleTask(
  courseHint: string,
  events: ScheduleEvent[],
  catalog: CourseCatalogItem[],
  fallbackLabel = 'Moodle Assignments (מטלות מודל)',
  fallbackKey = 'custom:moodle-synced'
): {
  relationKey: string;
  courseId?: string;
  courseTitle: string;
} {
  const hint = (courseHint || '').trim();

  // 1. Try matching by 6-to-8 digit Technion course number in hint
  const numberMatches = hint.match(/\b\d{6,8}\b/g) || [];
  for (const rawNum of numberMatches) {
    const padded8 = rawNum.length === 6 ? `0${rawNum}0` : rawNum.padStart(8, '0');

    // Check active schedule events first
    const matchedScheduleEv = events.find(
      (e) =>
        e.courseId &&
        (e.courseId === rawNum ||
          e.courseId === padded8 ||
          e.courseId.includes(rawNum) ||
          rawNum.includes(e.courseId))
    );
    if (matchedScheduleEv && matchedScheduleEv.courseId) {
      return {
        relationKey: `course:${matchedScheduleEv.courseId}`,
        courseId: matchedScheduleEv.courseId,
        courseTitle: matchedScheduleEv.title,
      };
    }

    // Check full Cheesefork catalog
    const matchedCatalog = catalog.find(
      (c) =>
        c.courseId === rawNum ||
        c.courseId === padded8 ||
        c.courseId.includes(rawNum) ||
        rawNum.includes(c.courseId)
    );
    if (matchedCatalog) {
      return {
        relationKey: `course:${matchedCatalog.courseId}`,
        courseId: matchedCatalog.courseId,
        courseTitle: matchedCatalog.name,
      };
    }

    return {
      relationKey: `course:${rawNum}`,
      courseId: rawNum,
      courseTitle: `Course ${rawNum}`,
    };
  }

  // 2. Try matching by active course title substring
  const uniqueScheduleCourses = new Map<string, string>();
  for (const ev of events) {
    if (ev.courseId && ev.title) {
      uniqueScheduleCourses.set(ev.courseId, ev.title);
    }
  }
  for (const [cid, cTitle] of uniqueScheduleCourses.entries()) {
    if (cTitle.length >= 3 && hint.toLowerCase().includes(cTitle.toLowerCase())) {
      return {
        relationKey: `course:${cid}`,
        courseId: cid,
        courseTitle: cTitle,
      };
    }
  }

  // 3. Fallback: assign to first active course if present, or a dedicated "Moodle Tasks" group
  const firstCourseEv = events.find((e) => Boolean(e.courseId));
  if (firstCourseEv && firstCourseEv.courseId) {
    return {
      relationKey: `course:${firstCourseEv.courseId}`,
      courseId: firstCourseEv.courseId,
      courseTitle: firstCourseEv.title,
    };
  }

  return {
    relationKey: fallbackKey,
    courseTitle: fallbackLabel,
  };
}

export function buildMoodleTaskSignature(task: CourseTask): string {
  return `${task.title.trim().toLowerCase()}__${Math.floor(
    new Date(task.deadlineISO).getTime() / 60000
  )}`;
}

/**
 * Normalizes a Moodle task ID so both legacy (`moodle-task-<uid>-<idx>`) and
 * current (`moodle-task-<uid>`) task IDs resolve to the same stable iCal UID key.
 */
export function normalizeMoodleTaskId(rawId: string): string {
  const trimmed = (rawId || '').trim();
  if (!trimmed) return '';
  // Legacy format had `moodle-task-<uid>@<domain>-<idx>`
  const legacyIcalMatch = trimmed.match(/^(moodle-task-[^@]+@[^\s-]+)-\d+$/);
  if (legacyIcalMatch) {
    return legacyIcalMatch[1];
  }
  // Legacy ajax format had `moodle-task-ajax-<timeSec>-<idx>` or `moodle-task-<digits>-<idx>`
  const legacyAjaxMatch = trimmed.match(/^(moodle-task-(?:ajax-\d+|\d+))-\d+$/);
  if (legacyAjaxMatch) {
    return legacyAjaxMatch[1];
  }
  return trimmed;
}

/**
 * Checks whether a task is marked as completed/done according to `dismissedTaskIds`.
 */
export function isTaskDismissed(
  task: CourseTask,
  dismissedTaskIds: string[] = []
): boolean {
  if (!dismissedTaskIds || dismissedTaskIds.length === 0) return false;
  const normId = normalizeMoodleTaskId(task.id);
  const sig = buildMoodleTaskSignature(task);
  for (const raw of dismissedTaskIds) {
    const normDismissed = normalizeMoodleTaskId(raw);
    if (
      raw === task.id ||
      normDismissed === normId ||
      raw === sig ||
      normDismissed === sig
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Determines whether a task should currently be treated as minimized (`-`):
 * 1. If manually minimized by the user (`minimizedTaskIds` contains `task.id`), returns `true`.
 * 2. If `task.startISO` is in the future (`startDate > nowMs`), automatically returns `true`
 *    UNLESS the user manually expanded/overrode it (`expandedFutureTaskIds` contains `task.id`).
 * 3. Once `nowMs >= startDate`, automatically reveals (`false`) unless manually minimized.
 */
export function isTaskEffectivelyMinimized(
  task: Pick<CourseTask, 'id' | 'startISO'>,
  nowMs: number,
  minimizedTaskIds: Record<string, boolean> | Set<string>,
  expandedFutureTaskIds?: Record<string, boolean> | Set<string>
): boolean {
  const isInCollection = (
    col: Record<string, boolean> | Set<string> | undefined,
    id: string
  ): boolean => {
    if (!col) return false;
    if (col instanceof Set) return col.has(id);
    return Boolean(col[id]);
  };

  if (isInCollection(minimizedTaskIds, task.id)) {
    return true;
  }

  if (task.startISO) {
    const startMs = new Date(task.startISO).getTime();
    if (!Number.isNaN(startMs) && startMs > nowMs) {
      if (isInCollection(expandedFutureTaskIds, task.id)) {
        return false;
      }
      return true;
    }
  }

  return false;
}

/**
 * Reconciles incoming Moodle tasks with existing tasks and `dismissedTaskIds`:
 * - Keeps completed tasks (whose IDs are in `dismissedTaskIds`) inside the tasks list
 *   so they can be displayed as DONE and toggled back to UNDONE in the "My Tasks" modal.
 * - Garbage collection (runs only on a valid non-empty Moodle sync): any Moodle task
 *   that is NO LONGER present in the incoming feed is removed from both `mergedTasks`
 *   AND `dismissedTaskIds`.
 */
export function reconcileMoodleTasksWithDismissed(
  existingTasks: CourseTask[],
  incomingMoodleTasks: CourseTask[],
  currentDismissedIds: string[] = []
): {
  mergedTasks: CourseTask[];
  newlyAddedCount: number;
  updatedDismissedIds: string[];
} {
  const normalizedCurrentDismissed = Array.from(
    new Set(
      (currentDismissedIds || [])
        .map((id) => normalizeMoodleTaskId(id))
        .filter(Boolean)
    )
  );

  // If the incoming Moodle feed is empty/failed, do not run garbage collection
  if (incomingMoodleTasks.length === 0) {
    return {
      mergedTasks: existingTasks,
      newlyAddedCount: 0,
      updatedDismissedIds: normalizedCurrentDismissed,
    };
  }

  // Build set of all stable IDs & signatures present in the newly synced Moodle feed
  const incomingFeedKeys = new Set<string>();
  for (const t of incomingMoodleTasks) {
    incomingFeedKeys.add(normalizeMoodleTaskId(t.id));
    incomingFeedKeys.add(t.id);
    incomingFeedKeys.add(buildMoodleTaskSignature(t));
  }

  // Garbage collection on existingTasks:
  // Remove any Moodle task that is NO LONGER present in the incoming Moodle feed,
  // while preserving non-Moodle tasks (Manual / Webwork).
  const retainedExistingTasks = existingTasks.filter((t) => {
    const isMoodleTask =
      t.source === 'Moodle' || t.id.startsWith('moodle-task-');
    if (!isMoodleTask) return true;
    return (
      incomingFeedKeys.has(normalizeMoodleTaskId(t.id)) ||
      incomingFeedKeys.has(t.id) ||
      incomingFeedKeys.has(buildMoodleTaskSignature(t))
    );
  });

  // Also track keys of retained non-Moodle tasks so their DONE state is preserved
  const nonMoodleKeys = new Set<string>();
  for (const t of retainedExistingTasks) {
    const isMoodleTask =
      t.source === 'Moodle' || t.id.startsWith('moodle-task-');
    if (!isMoodleTask) {
      nonMoodleKeys.add(normalizeMoodleTaskId(t.id));
      nonMoodleKeys.add(t.id);
      nonMoodleKeys.add(buildMoodleTaskSignature(t));
    }
  }

  // Garbage collection on dismissedTaskIds:
  // Keep only IDs that are still present in the incoming Moodle feed (or belong to an existing non-Moodle task)
  const updatedDismissedIds = normalizedCurrentDismissed.filter((id) => {
    const norm = normalizeMoodleTaskId(id);
    return (
      incomingFeedKeys.has(id) ||
      incomingFeedKeys.has(norm) ||
      nonMoodleKeys.has(id) ||
      nonMoodleKeys.has(norm)
    );
  });

  // Merge all incoming Moodle tasks (including completed ones so they stay available for display & UNDONE)
  const { mergedTasks, newlyAddedCount } = mergeMoodleTasks(
    retainedExistingTasks,
    incomingMoodleTasks
  );

  return {
    mergedTasks,
    newlyAddedCount,
    updatedDismissedIds,
  };
}

/**
 * Deduplicates incoming tasks against existing tasks by normalized ID or normalized title + minute
 * timestamp and sorts ascending by `deadlineISO`. Keeps completed tasks in the list.
 */
export function mergeMoodleTasks(
  existingTasks: CourseTask[],
  incomingTasks: CourseTask[]
): { mergedTasks: CourseTask[]; newlyAddedCount: number } {
  const existingSignatures = new Set(
    existingTasks.map(buildMoodleTaskSignature)
  );
  const existingNormalizedIds = new Set(
    existingTasks.map((t) => normalizeMoodleTaskId(t.id))
  );
  const merged = existingTasks.map((t) => ({
    ...t,
    id: normalizeMoodleTaskId(t.id) || t.id,
  }));
  let newlyAddedCount = 0;

  for (const incoming of incomingTasks) {
    const normId = normalizeMoodleTaskId(incoming.id);
    const sig = buildMoodleTaskSignature(incoming);
    if (!existingSignatures.has(sig) && !existingNormalizedIds.has(normId)) {
      existingSignatures.add(sig);
      existingNormalizedIds.add(normId);
      merged.push({
        ...incoming,
        id: normId || incoming.id,
      });
      newlyAddedCount += 1;
    } else if (incoming.startISO) {
      // Enrich existing matched task with newly discovered startISO if missing or updated
      const existingIdx = merged.findIndex(
        (m) =>
          normalizeMoodleTaskId(m.id) === normId ||
          buildMoodleTaskSignature(m) === sig
      );
      if (existingIdx !== -1 && merged[existingIdx].startISO !== incoming.startISO) {
        merged[existingIdx] = {
          ...merged[existingIdx],
          startISO: incoming.startISO,
        };
      }
    }
  }

  merged.sort((a, b) => a.deadlineISO.localeCompare(b.deadlineISO));
  return { mergedTasks: merged, newlyAddedCount };
}

export type PersistedStateSnapshot = Omit<
  LocalBackupPayload,
  'version' | 'exportedAt'
>;

/**
 * Merges synced Moodle tasks into the canonical AsyncStorage payload
 * (`@meatspoon_persisted_state_v1`) using the exact `LocalBackupPayload` schema
 * shared across Web and Native platforms, enforcing `dismissedTaskIds` filtering
 * and garbage collection.
 */
export async function persistMoodleTasksToStorage(
  incomingTasks: CourseTask[],
  stateSnapshot: PersistedStateSnapshot,
  isHydratingStorage = false
): Promise<{
  mergedTasks: CourseTask[];
  newlyAddedCount: number;
  updatedDismissedIds: string[];
}> {
  let existingPayload: Partial<LocalBackupPayload> = {};
  try {
    const rawSaved = await AsyncStorage.getItem(ASYNC_STORAGE_KEY);
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved) as Partial<LocalBackupPayload>;
      if (parsed && typeof parsed === 'object') {
        existingPayload = parsed;
      }
    }
  } catch (err) {
    console.warn('Failed to read existing schedule state from AsyncStorage:', err);
  }

  const baseTasks =
    isHydratingStorage && Array.isArray(existingPayload.tasks)
      ? existingPayload.tasks
      : stateSnapshot.tasks;

  const baseDismissedIds =
    isHydratingStorage && Array.isArray(existingPayload.dismissedTaskIds)
      ? existingPayload.dismissedTaskIds
      : stateSnapshot.dismissedTaskIds ||
        (Array.isArray(existingPayload.dismissedTaskIds)
          ? existingPayload.dismissedTaskIds
          : []);

  const { mergedTasks, newlyAddedCount, updatedDismissedIds } =
    reconcileMoodleTasksWithDismissed(
      baseTasks,
      incomingTasks,
      baseDismissedIds
    );

  const nextPayload: LocalBackupPayload = {
    ...existingPayload,
    version: 1,
    exportedAt: new Date().toISOString(),
    events:
      isHydratingStorage && Array.isArray(existingPayload.events)
        ? existingPayload.events
        : stateSnapshot.events,
    tasks: mergedTasks,
    dismissedTaskIds: updatedDismissedIds,
    desiredCourseIds:
      isHydratingStorage && Array.isArray(existingPayload.desiredCourseIds)
        ? existingPayload.desiredCourseIds
        : stateSnapshot.desiredCourseIds,
    lockedEvents:
      isHydratingStorage && Array.isArray(existingPayload.lockedEvents)
        ? existingPayload.lockedEvents
        : stateSnapshot.lockedEvents,
    hiddenKeys:
      isHydratingStorage &&
      existingPayload.hiddenKeys &&
      typeof existingPayload.hiddenKeys === 'object'
        ? existingPayload.hiddenKeys
        : stateSnapshot.hiddenKeys,
    includedSpecialGroups:
      isHydratingStorage &&
      existingPayload.includedSpecialGroups &&
      typeof existingPayload.includedSpecialGroups === 'object'
        ? existingPayload.includedSpecialGroups
        : stateSnapshot.includedSpecialGroups,
    autoOpenMoodleLogin:
      isHydratingStorage && typeof existingPayload.autoOpenMoodleLogin === 'boolean'
        ? existingPayload.autoOpenMoodleLogin
        : stateSnapshot.autoOpenMoodleLogin,
    moodleIcalUrl:
      isHydratingStorage && typeof existingPayload.moodleIcalUrl === 'string'
        ? existingPayload.moodleIcalUrl
        : stateSnapshot.moodleIcalUrl,
  };

  try {
    await AsyncStorage.setItem(ASYNC_STORAGE_KEY, JSON.stringify(nextPayload));
    await refreshAllWidgets();
  } catch (err) {
    console.warn('Failed to save synced Moodle tasks to AsyncStorage:', err);
  }

  return { mergedTasks, newlyAddedCount, updatedDismissedIds };
}
