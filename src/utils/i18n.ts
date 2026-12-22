// src/utils/i18n.ts
export type AppLanguage = 'en' | 'he';

export function isValidAppLanguage(val: unknown): val is AppLanguage {
  return val === 'en' || val === 'he';
}

export const MOODLE_SETUP_HELP_STEPS_HE: string[] = [
  '1. ודאו שאתם מחוברים למודל',
  '2. לחצו על הכפתור "Open Moodle Calendar Export"',
  '3. בחרו את האפשרויות של "כל האירועים" ו"60 הימים שזה עתה חלפו ו60 הימים הבאים" ולחצו על "השג את כתובת ה-URL של לוח השנה"',
  '4. העתיקו את הקישור שיתקבל והדביקו בשורת הטקסט חזרה ב-MeatSpoon',
  '5. לחצו על "Save & Sync" והמתינו לאישור',
];

export const MOODLE_SETUP_HELP_STEPS_EN: string[] = [
  '1. Make sure you are logged into Moodle',
  '2. Click the "Open Moodle Calendar Export" button',
  '3. Select "All events" and "Recent and next 60 days", then click "Get calendar URL"',
  '4. Copy the generated URL and paste it into the text box back in MeatSpoon',
  '5. Click "Save & Sync" and wait for confirmation',
];

export const IOS_WIDGET_HELP_STEPS_HE: string[] = [
  '1. הורידו בחינם מה-App Store את האפליקציה Scriptable.',
  '2. לחצו כאן על "הורד קובץ וידג\'ט (MeatSpoon.js)".',
  '3. פתחו את הקובץ שירד (דרך אפליקציית "קבצים" או שורת ההורדות ב-Safari) — הוא ייפתח אוטומטית בתוך Scriptable; לחצו Add to My Scripts.',
  '4. במסך הבית של האייפון לחצו לחיצה ארוכה -> + -> חפשו Scriptable -> הוסיפו וידג\'ט (בינוני או גדול) למסך.',
  '5. לחצו לחיצה ארוכה על הווידג\'ט -> Edit Widget -> תחת Script בחרו MeatSpoon.',
];

export const IOS_WIDGET_HELP_STEPS_EN: string[] = [
  '1. Download the free Scriptable app from the App Store.',
  '2. Tap "Download MeatSpoon.js" below.',
  '3. Open the downloaded file (via the Files app or Safari Downloads) — it opens automatically in Scriptable; tap Add to My Scripts.',
  '4. Long-press your iPhone Home Screen -> + -> search Scriptable -> add a Medium or Large widget.',
  '5. Long-press the widget -> Edit Widget -> under Script, choose MeatSpoon.',
];

export function getAppStrings(lang: AppLanguage) {
  const isHe = lang === 'he';

  return {
    isHe,
    // Days (Sun - Thu for calendar grid, Sun - Sat for full week)
    days5: isHe
      ? ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'"]
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
    days7: isHe
      ? ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'", "יום ו'", 'שבת']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    daysFull: isHe
      ? ["יום א'", "יום ב'", "יום ג'", "יום ד'", "יום ה'", "יום ו'", 'שבת']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    monthNames: isHe
      ? [
          'ינואר',
          'פברואר',
          'מרץ',
          'אפריל',
          'מאי',
          'יוני',
          'יולי',
          'אוגוסט',
          'ספטמבר',
          'אוקטובר',
          'נובמבר',
          'דצמבר',
        ]
      : [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ],
    rtlMonthIndicator: isHe ? "(א' ➔ שבת)" : '(RTL: Sun ➔)',
    friTag: isHe ? 'ו׳' : 'Fri',
    satTag: isHe ? 'שבת' : 'Sat',

    eventTypeLecture: isHe ? 'הרצאה' : 'Lecture',
    eventTypeTutorial: isHe ? 'תרגול' : 'Tutorial',
    eventTypeLab: isHe ? 'מעבדה' : 'Lab',

    // Event Type display labels (UI only; never alters raw course/lecturer/room names)
    formatEventTypeLabel: (type: string): string => {
      if (!isHe) return type;
      if (type === 'Lecture') return 'הרצאה';
      if (type === 'Tutorial') return 'תרגול';
      if (type === 'Lab') return 'מעבדה';
      if (type === 'Custom') return 'מותאם';
      if (type === 'Exam') return 'מבחן';
      if (type === 'Task') return 'מטלה';
      return type;
    },

    formatTaskCountdown: (
      deadlineISO: string,
      nowMs: number
    ): { text: string; isOverdue: boolean; isUrgent: boolean } => {
      const targetMs = new Date(deadlineISO).getTime();
      if (isNaN(targetMs)) {
        return {
          text: isHe ? 'תאריך לא תקין' : 'Invalid date',
          isOverdue: false,
          isUrgent: false,
        };
      }
      const diffMs = targetMs - nowMs;
      if (diffMs <= 0) {
        const overdueMins = Math.floor(Math.abs(diffMs) / 60000);
        const overdueDays = Math.floor(overdueMins / (60 * 24));
        const overdueHours = Math.floor((overdueMins % (60 * 24)) / 60);
        return {
          text: isHe
            ? overdueDays > 0
              ? `באיחור של ${overdueDays} ימים ו-${overdueHours} שע'`
              : `באיחור של ${overdueHours} שע' ו-${overdueMins % 60} דק'`
            : overdueDays > 0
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
          text: isHe
            ? `נותרו ${days} ימים, ${hours} שע' ו-${minutes} דק'`
            : `${days}d ${hours}h ${minutes}m left`,
          isOverdue: false,
          isUrgent,
        };
      }
      return {
        text: isHe
          ? `נותרו ${hours} שע' ו-${minutes} דק'`
          : `${hours}h ${minutes}m left`,
        isOverdue: false,
        isUrgent: true,
      };
    },

    // Countdown formatter (UI string only)
    formatCountdownText: (
      diffMs: number
    ): { text: string; isUrgent: boolean } => {
      if (diffMs <= 0) {
        return {
          text: isHe ? 'זמן ההגשה עבר!' : 'Due / Passed!',
          isUrgent: true,
        };
      }
      const totalMinutes = Math.floor(diffMs / 60000);
      const days = Math.floor(totalMinutes / (60 * 24));
      const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
      const minutes = totalMinutes % 60;

      if (days > 0) {
        return {
          text: isHe
            ? `נותרו ${days} ימים, ${hours} שע'`
            : `${days}d ${hours}h left`,
          isUrgent: days < 2,
        };
      }
      if (hours > 0) {
        return {
          text: isHe
            ? `נותרו ${hours} שע', ${minutes} דק'`
            : `${hours}h ${minutes}m left`,
          isUrgent: true,
        };
      }
      return {
        text: isHe ? `נותרו ${minutes} דק'!` : `${minutes}m left!`,
        isUrgent: true,
      };
    },

    // Loading & Navigation bar
    loadingSavedSchedule: isHe
      ? 'טוען מערכת שמורה...'
      : 'Loading saved schedule...',
    prevWeek: isHe ? '◀ הקודם' : '◀ Prev',
    nextWeek: isHe ? 'הבא ▶' : 'Next ▶',
    todayBtn: isHe ? 'היום' : 'Today',
    rtlIndicator: isHe ? "(א' ➔ ה')" : '(RTL: Sun ➔)',

    // Spoon Menu
    menuAuto: isHe ? '🪄 אוטומטי' : '🪄 Auto',
    menuCourses: isHe ? '📚 קורסים' : '📚 Courses',
    menuCustom: isHe ? '✏️ מותאם' : '✏️ Custom',
    menuCustomEvent: isHe ? '✏️ אירוע מותאם' : '✏️ Custom',
    menuTask: isHe ? '📝 מטלה' : '📝 Task',
    menuFreeTime: isHe ? '🕒 זמן פנוי' : '🕒 Free Time',
    menuMyTasks: isHe ? '📋 המטלות שלי' : '📋 My Tasks',
    menuSettings: isHe ? '⚙️ הגדרות' : '⚙️ Settings',

    // Bottom My Courses Bar
    myCoursesTitlePrefix: isHe ? 'הקורסים שלי' : 'My Courses',
    tasksTitlePrefix: isHe ? 'מטלות' : 'Tasks',
    myCoursesTitle: (coursesCount: number, tasksCount: number) =>
      isHe
        ? `הקורסים שלי (${coursesCount}) • מטלות (${tasksCount})`
        : `My Courses (${coursesCount}) • Tasks (${tasksCount})`,
    addTaskLink: isHe ? '+ הוסף מטלה' : '+ מטלה (Task)',
    addTaskHeaderLink: isHe ? '+ הוסף מטלה' : '+ מטלה (Task)',
    clearHighlight: isHe ? 'נקה ✕' : 'Clear ✕',
    clearHighlightText: isHe ? 'נקה ✕' : 'Clear ✕',
    myCoursesHint: isHe
      ? 'לחיצה: הדגשה • דאבל-קליק: הסתר'
      : '1-tap: highlight • 2-tap: hide',
    emptyMyCourses: isHe
      ? 'טרם נוספו קורסים או אירועים. לחץ על משבצת ריקה ביומן או פתח את תפריט ה-🥄 להוספת קורסים.'
      : 'No active courses or custom events yet. Tap any empty calendar slot or "+ Courses" to begin.',
    emptyMyCoursesText: isHe
      ? 'טרם נוספו קורסים או אירועים. לחץ על משבצת ריקה ביומן או פתח את תפריט ה-🥄 להוספת קורסים.'
      : 'No active courses or custom events yet. Tap any empty calendar slot or "+ Courses" to begin.',
    taskSingular: isHe ? 'מטלה' : 'task',
    taskPlural: isHe ? 'מטלות' : 'tasks',
    taskCountBadge: (count: number) =>
      isHe
        ? `${count} ${count === 1 ? 'מטלה' : 'מטלות'}`
        : `${count} ${count === 1 ? 'task' : 'tasks'}`,
    quickAddTaskBtn: '+מטלה',
    quickAddTaskIconText: '+מטלה',
    hiddenCourseHint: isHe
      ? '👁️ מוסתר (לחיצה כפולה להצגה)'
      : '👁️ Hidden (Double-tap to show)',
    hiddenCourseSubText: isHe
      ? '👁️ מוסתר (לחיצה כפולה להצגה)'
      : '👁️ Hidden (Double-tap to show)',

    // Settings Modal
    settingsTitle: isHe ? '⚙️ הגדרות' : '⚙️ Settings',
    settingsSubtitle: isHe
      ? 'סנכרון מטלות, ניהול גיבויים ומידע על האפליקציה'
      : 'Sync assignments, manage schedule backups & app info',
    sectionAccount: isHe ? 'חשבון וגיבוי בענן' : 'Account & Cloud Sync',
    sectionAccountCloud: isHe ? 'חשבון וגיבוי בענן' : 'Account & Cloud Sync',
    sectionAppearance: isHe ? 'נראות ועיצוב' : 'Appearance',
    sectionInterface: isHe ? 'ממשק' : 'Interface',
    sectionAssignmentsSync: isHe ? 'סנכרון מטלות' : 'Assignments Sync',
    sectionBackupAbout: isHe ? 'גיבוי ואודות' : 'Backup & About',

    // Account section
    signedInWithGoogle: isHe ? 'מחובר עם Google' : 'Signed in with Google',
    statusSynced: isHe ? 'מסונכרן' : 'Synced',
    statusSyncing: isHe ? 'מסנכרן...' : 'Syncing...',
    statusOffline: isHe ? 'לא מקוון' : 'Offline',
    syncNowBtn: isHe ? '🔄 סנכרן כעת' : '🔄 Sync Now',
    btnSyncNow: isHe ? '🔄 סנכרן כעת' : '🔄 Sync Now',
    syncingBtn: isHe ? '⏳ מסנכרן...' : '⏳ Syncing...',
    btnSyncing: isHe ? '⏳ מסנכרן...' : '⏳ Syncing...',
    signOutBtn: isHe ? 'התנתק' : 'Sign Out',
    btnSignOut: isHe ? 'התנתק' : 'Sign Out',
    signInWithGoogleBtn: isHe
      ? '☁️ התחבר עם Google'
      : '☁️ Sign in with Google',
    btnSignInWithGoogle: isHe
      ? '☁️ התחבר עם Google'
      : '☁️ Sign in with Google',
    signingInBtn: isHe ? '⏳ מתחבר...' : '⏳ Signing in...',
    btnSigningIn: isHe ? '⏳ מתחבר...' : '⏳ Signing in...',
    signInSubText: isHe
      ? 'גבה וסנכרן אוטומטית את המערכת, המטלות והעיצוב שלך בין מכשירים.'
      : 'Automatically back up and sync your schedule, tasks & palette across devices.',

    // Appearance section
    appThemeModeLabel: isHe ? '🌓 מצב תצוגה' : '🌓 App Theme Mode',
    themeLight: isHe ? 'בהיר' : 'Light',
    themeDark: isHe ? 'כהה' : 'Dark',
    themeSystem: isHe ? 'מערכת' : 'System',
    themeSubSystem: (isDark: boolean) =>
      isHe
        ? `מערכת (${isDark ? 'כהה' : 'בהיר'})`
        : `System (${isDark ? 'Dark' : 'Light'})`,
    themeSubDark: isHe ? 'משטחים כהים' : 'Dark surfaces',
    themeSubLight: isHe ? 'משטחים בהירים' : 'Light surfaces',
    themeModeSubText: (mode: 'light' | 'dark' | 'system', isDark: boolean) => {
      if (mode === 'system') {
        return isHe
          ? `מערכת (${isDark ? 'כהה' : 'בהיר'})`
          : `System (${isDark ? 'Dark' : 'Light'})`;
      }
      if (mode === 'dark') {
        return isHe ? 'משטחים כהים' : 'Dark surfaces';
      }
      return isHe ? 'משטחים בהירים' : 'Light surfaces';
    },
    themeModeButtonLabel: (mode: 'light' | 'dark' | 'system') => {
      if (mode === 'light') return isHe ? 'בהיר' : 'Light';
      if (mode === 'dark') return isHe ? 'כהה' : 'Dark';
      return isHe ? 'מערכת' : 'System';
    },
    primaryColorBtn: isHe ? '🎨 צבע ראשי' : '🎨 Primary Color',
    btnPrimaryColor: isHe ? '🎨 צבע ראשי' : '🎨 Primary Color',
    customPaletteBtn: isHe ? '🎨 ערכת צבעים' : '🎨 Custom Palette',
    btnCustomPalette: isHe ? '🎨 ערכת צבעים' : '🎨 Custom Palette',
    calendarSkinBtn: isHe ? '🖼️ עיצוב מערכת' : '🖼️ Calendar Skin',
    btnCalendarSkin: isHe ? '🖼️ עיצוב מערכת' : '🖼️ Calendar Skin',
    btnExamBarColor: isHe ? '📝 צבע מבחנים' : '📝 Exam Color',
    examBarColorModalTitle: isHe ? '📝 צבע מבחנים' : '📝 Exam Color',
    examBarColorModalSub: (hex: string) =>
      isHe
        ? `צבע המסגרת של סרגל המבחנים וכרטיסי המבחן בלוח השנה (${hex})`
        : `Outline color for top exam bar & calendar exam cards (${hex})`,
    toastExamBarColorUpdated: (hex: string) =>
      isHe
        ? `צבע המבחנים עודכן ל-${hex}`
        : `Exam color updated to ${hex}`,
    toastExamBarColorReset: (hex: string) =>
      isHe
        ? `צבע המבחנים אופס לברירת מחדל (${hex})`
        : `Reset exam color to default (${hex})`,

    // Appearance Sub-Modals
    primaryColorModalTitle: isHe ? '🎨 צבע ראשי' : '🎨 Primary Color',
    primaryColorModalDesc: isHe
      ? 'סרגל עליון, כפתורים צפים ווידג׳טים באנדרואיד'
      : 'Header bar, floating buttons & Android widgets',
    primaryColorModalSub: (hex: string) =>
      isHe
        ? `סרגל עליון, כפתורים צפים ווידג׳טים באנדרואיד (${hex})`
        : `Header bar, floating buttons & Android widgets (${hex})`,
    customPaletteModalTitle: isHe ? '🎨 ערכת צבעים' : '🎨 Custom Palette',
    applyBtn: isHe ? 'החל' : 'Apply',
    btnApply: isHe ? 'החל' : 'Apply',
    generateBtn: isHe ? 'צור ערכה' : 'Generate',
    btnGenerate: isHe ? 'צור ערכה' : 'Generate',
    resetBtn: isHe ? 'איפוס' : 'Reset',
    btnReset: isHe ? 'איפוס' : 'Reset',
    resetToDefaultBtn: isHe ? 'אפס לברירת מחדל' : 'Reset to Default',
    btnResetToDefault: isHe ? 'אפס לברירת מחדל' : 'Reset to Default',
    doneBtn: isHe ? 'סיום' : 'Done',
    btnDone: isHe ? 'סיום' : 'Done',
    closeBtn: isHe ? 'סגור' : 'Close',
    btnClose: isHe ? 'סגור' : 'Close',
    cancelBtn: isHe ? 'ביטול' : 'Cancel',
    btnCancel: isHe ? 'ביטול' : 'Cancel',
    colorPickerTapHint: isHe
      ? 'לחץ על עיגול הצבע לפתיחת בורר הצבעים או הזן קוד HEX'
      : 'Tap the color circle to open the color picker or enter a HEX code',
    colorCircleTapHint: isHe
      ? 'לחץ על עיגול הצבע לפתיחת בורר הצבעים או הזן קוד HEX'
      : 'Tap the color circle to open the color picker or enter a HEX code',
    usingDefaultPalette: isHe
      ? 'משתמש בערכת 8 הצבעים הרגילה'
      : 'Using default 8-color palette',
    usingDefaultPaletteSub: isHe
      ? 'משתמש בערכת 8 הצבעים הרגילה'
      : 'Using default 8-color palette',
    livePalettePreviewTitle: isHe
      ? 'תצוגה מקדימה (8 צבעים):'
      : 'Live 8-Color Palette Preview:',
    calendarSkinModalTitle: isHe ? '🖼️ עיצוב מערכת' : '🖼️ Calendar Skin',
    calendarSkinModalDesc: isHe
      ? 'סגנון לוח המערכת וכרטיסי השיעורים (שומר על צבעי הקורסים שבחרת)'
      : 'Visual board & event card style (preserves your course colors)',
    calendarSkinModalSub: isHe
      ? 'סגנון לוח המערכת וכרטיסי השיעורים (שומר על צבעי הקורסים שבחרת)'
      : 'Visual board & event card style (preserves your course colors)',
    skinOptionLabel: (id: string) => {
      const map: Record<string, string> = isHe
        ? {
            default: 'רגיל',
            corkboard: 'לוח שעם',
            lego: 'לגו',
            comics: 'קומיקס',
            notebook: 'מחברת',
            papercuts: 'מגזרות נייר',
          }
        : {
            default: 'Default',
            corkboard: 'Corkboard',
            lego: 'Lego',
            comics: 'Comics',
            notebook: 'Notebook',
            papercuts: 'Paper-cuts',
          };
      return map[id] || id;
    },
    skinOptionSubtitle: (id: string) => {
      const map: Record<string, string> = isHe
        ? {
            default: 'נקי',
            corkboard: 'פתקים נעוצים',
            lego: 'אריחי תלת-ממד',
            comics: 'קווים מודגשים',
            notebook: 'שורות ומרקר',
            papercuts: 'קרטון בשכבות',
          }
        : {
            default: 'Clean',
            corkboard: 'Sticky Notes',
            lego: '3D Tiles',
            comics: 'Neo-Brutalism',
            notebook: 'Lined & Highlighters',
            papercuts: 'Layered Paper',
          };
      return map[id] || '';
    },
    skinLabels: {
      default: {
        label: isHe ? 'רגיל' : 'Default',
        subtitle: isHe ? 'נקי' : 'Clean',
      },
      corkboard: {
        label: isHe ? 'לוח שעם' : 'Corkboard',
        subtitle: isHe ? 'פתקים נעוצים' : 'Sticky Notes',
      },
      lego: {
        label: isHe ? 'לגו' : 'Lego',
        subtitle: isHe ? 'אריחי תלת-ממד' : '3D Tiles',
      },
      comics: {
        label: isHe ? 'קומיקס' : 'Comics',
        subtitle: isHe ? 'קווים מודגשים' : 'Neo-Brutalism',
      },
      notebook: {
        label: isHe ? 'מחברת' : 'Notebook',
        subtitle: isHe ? 'שורות ומרקר' : 'Lined & Highlighters',
      },
      papercuts: {
        label: isHe ? 'מגזרות נייר' : 'Paper-cuts',
        subtitle: isHe ? 'קרטון בשכבות' : 'Layered Paper',
      },
    },

    // Interface section
    appLanguageLabel: isHe ? '🌐 שפת האפליקציה' : '🌐 App Language',
    groupFilterBtnLabel: isHe ? '🎯 סינון קבוצות' : '🎯 Group Filter',
    groupFilterBtnSub: (includedCount: number, totalCount: number) =>
      isHe
        ? `${includedCount} מתוך ${totalCount} קבוצות מיוחדות מוצגות`
        : `${includedCount} of ${totalCount} special groups shown`,
    coursesSpecialGroupFilterBtn: isHe
      ? '🎯 סינון קבוצות מיוחדות'
      : '🎯 Special Group Filter',
    groupFilterModalTitle: isHe
      ? '🎯 סינון קבוצות מיוחדות'
      : '🎯 Special Group Filter',
    groupFilterModalSub: isHe
      ? 'קובע אילו קבוצות מיוחדות בטכניון יוצגו בחיפוש קורסים, בונה המערכת ובזמן פנוי'
      : 'Controls which Technion special groups appear in Courses, Auto-Builder & Free Time',
    specialGroupRangeInfo: (
      id: string
    ): { title: string; description: string } => {
      const map: Record<string, { title: string; description: string }> = isHe
        ? {
            '70-79': {
              title: '70-79 • שלוחת סין (GTIIT)',
              description:
                'קבוצות של שלוחת הטכניון בסין (GTIIT) ותוכניות מיוחדות בחו״ל.',
            },
            '80-89': {
              title: '80-89 • קבוצות באנגלית',
              description:
                'הרצאות ותרגולים המועברים בשפה האנגלית (פתוחים גם לסטודנטים בינלאומיים).',
            },
            '90-99': {
              title: '90-99 • בינלאומי / מכינה / לימודי חוץ',
              description:
                'קבוצות לתוכניות בינלאומיות, מכינה, תלמידי תיכון ולימודי חוץ.',
            },
            '50-69': {
              title: '50-69 • מסלולי פקולטה / מצוינים / רפואה',
              description:
                'קבוצות ייעודיות לפקולטות ספציפיות, מסלולי מצוינים, רפואה או תוכניות מיוחדות.',
            },
            '40-49': {
              title: '40-49 • מקוון / היברידי',
              description:
                'קבוצות לימוד מקוונות (זום), היברידיות או מוקלטות.',
            },
            '00-01': {
              title: '00-01 • רישום מנהלתי / וירטואלי',
              description:
                'קבוצות מנהלתיות ללא מפגש פיזי (כגון פרויקטים, סמינרים או רישום כללי).',
            },
          }
        : {
            '70-79': {
              title: '70-79 • China Branch (GTIIT)',
              description:
                'Groups belonging to the Technion China branch (GTIIT) and overseas tracks.',
            },
            '80-89': {
              title: '80-89 • English Instruction',
              description:
                'Lectures and tutorials taught in English (open to local & international students).',
            },
            '90-99': {
              title: '90-99 • International / Prep / External',
              description:
                'International school, preparatory (Mechina), high-school, and external programs.',
            },
            '50-69': {
              title: '50-69 • Faculty / Honors / Medicine',
              description:
                'Dedicated faculty-specific tracks, Honors programs, or Medicine cohorts.',
            },
            '40-49': {
              title: '40-49 • Online / Hybrid',
              description:
                'Online (Zoom), hybrid, or recorded-format course groups.',
            },
            '00-01': {
              title: '00-01 • Administrative / Virtual',
              description:
                'Administrative registration groups without fixed classroom sessions.',
            },
          };
      return map[id] || { title: id, description: '' };
    },
    floatingFreeTimeLabel: isHe
      ? 'כפתור זמן פנוי צף'
      : 'Floating Free Time',
    floatingMyTasksLabel: isHe ? 'כפתור מטלות צף' : 'Floating My Tasks',
    hideExamsLabel: isHe ? 'הסתר מבחנים' : 'Hide Exams',
    hideExamDatesBarLabel: isHe ? 'הסתר מבחנים' : 'Hide Exams',
    examsSettingsBtnLabel: isHe ? '📝 מבחנים' : '📝 Exams',
    examsSettingsBtnSub: (
      showBar: boolean,
      showCal: boolean,
      nameMode: 'number' | 'name'
    ) =>
      isHe
        ? `סרגל: ${showBar ? 'מוצג' : 'מוסתר'} • לוח שנה: ${
            showCal ? 'מוצג' : 'מוסתר'
          } • ${nameMode === 'name' ? 'שם קורס' : 'מספר קורס'}`
        : `Bar: ${showBar ? 'On' : 'Off'} • Calendar: ${
            showCal ? 'On' : 'Off'
          } • ${nameMode === 'name' ? 'Course Name' : 'Course Number'}`,
    examsModalTitle: isHe ? '📝 מבחנים' : '📝 Exams',
    examsModalSub: isHe
      ? 'הגדרות סרגל המבחנים, כרטיסי המבחן בלוח השנה, שם וצבע מסגרת'
      : 'Configure top exam bar, calendar exam cards, name & outline color',
    showExamBarLabel: isHe ? 'הצג סרגל מבחנים' : 'Show Exam Bar',
    showExamsOnCalendarLabel: isHe
      ? 'הצג מבחנים בלוח השנה'
      : 'Show Exams on Calendar',
    examNameLabel: isHe ? 'שם המבחן' : 'Exam Name',
    examNameCourseNumber: isHe ? 'מספר קורס' : 'Course Number',
    examNameCourseName: isHe ? 'שם קורס' : 'Course Name',
    examColorLabel: isHe ? 'צבע מבחנים' : 'Exam Color',
    widgetSideTimeAxisLabel: isHe
      ? 'הצג ציר שעות בווידג׳ט'
      : 'Widget Side Time Axis',
    fitScheduleToWidgetLabel: isHe
      ? 'התאם מערכת לאורך הווידג׳ט'
      : 'Fit Schedule to Widget',
    freeTimeDurationLabel: isHe
      ? '🕒 טווח חיפוש זמן פנוי'
      : '🕒 Free Time Duration',
    freeTimeDurationSub: isHe
      ? 'חלון חיפוש שיעורים קרובים בפיצ׳ר זמן פנוי ובווידג׳ט'
      : 'Lookahead window for Free Time & widget',

    // Assignments Sync section
    btnMoodle: 'Moodle',
    btnWebwork: 'WebWork',
    androidOnlyOptionToast: isHe
      ? 'אופציה זו זמינה באנדרואיד בלבד'
      : 'This option is available on Android only',
    autoOpenMoodleToggle: isHe
      ? 'פתח מסך התחברות אוטומטית כשהחיבור למודל פג'
      : 'Auto-open login screen when Moodle session expires',
    autoOpenMoodleLabel: isHe
      ? 'פתח מסך התחברות אוטומטית כשהחיבור למודל פג'
      : 'Auto-open login screen when Moodle session expires',
    autoOpenWebworkToggle: isHe
      ? 'פתח מסך התחברות אוטומטית כשהחיבור ל-WebWork פג'
      : 'Auto-open login screen when WebWork session expires',
    autoOpenWebworkLabel: isHe
      ? 'פתח מסך התחברות אוטומטית כשהחיבור ל-WebWork פג'
      : 'Auto-open login screen when WebWork session expires',
    moodleModalTitle: isHe ? '🎓 סנכרון Moodle' : '🎓 Moodle Sync',
    moodleSyncModalTitle: isHe ? '🎓 סנכרון Moodle' : '🎓 Moodle Sync',
    moodleModalSubtitle: isHe
      ? 'חיבור אוטומטי בקישור iCal, התחברות ישירה או קובץ .ics'
      : 'Connect via direct login, iCal link, or .ics file',
    moodleSyncModalSub: isHe
      ? 'חיבור אוטומטי בקישור iCal, התחברות ישירה או קובץ .ics'
      : 'Connect via direct login, iCal link, or .ics file',
    moodleDirectLoginTitle: isHe
      ? 'התחברות ישירה למודל (אנדרואיד)'
      : 'Direct Moodle Login (Android APK)',
    moodleDirectLoginDesc: isHe
      ? 'התחבר ישירות למודל הטכניון וסנכרן מטלות אוטומטית'
      : 'Sign in directly to Technion Moodle & auto-link your calendar',
    moodleDirectLoginBtn: isHe
      ? '🎓 התחבר דרך Moodle'
      : '🎓 Connect via Moodle Login',
    moodleAutoSyncConnected: isHe
      ? 'סנכרון אוטומטי מחובר'
      : 'Auto-Sync Connected',
    moodleChangeUrl: isHe ? 'שנה קישור' : 'Change URL',
    moodleDisconnectUrl: isHe ? 'נתק קישור' : 'Disconnect URL',
    moodleStep1Title: isHe
      ? 'שלב 1: קבלת קישור ייצוא יומן ממודל'
      : 'Step 1: Get Calendar Export Link',
    moodleStep1Desc: isHe
      ? 'בחרו "כל האירועים" + "60 הימים שזה עתה חלפו ו-60 הימים הבאים", לחצו על "השג את כתובת ה-URL של לוח השנה" והעתיקו את הקישור.'
      : "Select 'All events' + 'Recent and next 60 days', click 'Get calendar URL', and copy the link.",
    moodleOpenExportBtn: isHe
      ? '🔗 Open Moodle Calendar Export'
      : '🔗 Open Moodle Calendar Export',
    moodleStep2Title: isHe
      ? 'שלב 2: חיבור סנכרון אוטומטי'
      : 'Step 2: Connect Auto-Sync',
    moodleUrlPlaceholder: isHe
      ? 'הדביקו כאן את קישור ה-iCal ממודל'
      : 'Paste Moodle iCal URL here',
    moodleSaveAndSyncBtn: isHe ? '💾 Save & Sync' : '💾 Save & Sync',
    moodleConnectingBtn: isHe
      ? '⏳ מתחבר ומסנכרן...'
      : '⏳ Connecting & Syncing...',
    moodleManualFallbackLabel: isHe ? 'גיבוי ידני' : 'Manual Fallback',
    moodleUploadIcsBtn: isHe ? '📂 העלאת קובץ .ics' : '📂 Upload .ics File',
    moodleImportingIcsBtn: isHe ? '⏳ מייבא קובץ...' : '⏳ Importing .ics...',
    moodleHelpTitle: isHe
      ? 'איך מוציאים קישור סנכרון ממודל?'
      : 'How to Get Your Moodle Sync URL',
    moodleHelpSteps: isHe
      ? MOODLE_SETUP_HELP_STEPS_HE
      : MOODLE_SETUP_HELP_STEPS_EN,

    // Legacy Backup & About Sub-Modal
    legacyBackupTitle: isHe ? '📥 גיבוי ידני (JSON)' : '📥 Legacy Backup',
    legacyBackupModalTitle: isHe ? '📥 גיבוי ידני (JSON)' : '📥 Legacy Backup',
    legacyBackupSubtitle: isHe
      ? 'ייבוא או ייצוא של המערכת והמטלות כטקסט JSON'
      : 'Import or export your schedule & tasks as JSON',
    legacyBackupModalSub: isHe
      ? 'ייבוא או ייצוא של המערכת והמטלות כטקסט JSON'
      : 'Import or export your schedule & tasks as JSON',
    importScheduleBtn: isHe ? '📥 ייבוא מערכת' : '📥 Import Schedule',
    btnImportSchedule: isHe ? '📥 ייבוא מערכת' : '📥 Import Schedule',
    exportScheduleBtn: isHe ? '📤 ייצוא מערכת' : '📤 Export Schedule',
    btnExportSchedule: isHe ? '📤 ייצוא מערכת' : '📤 Export Schedule',
    importScheduleModalTitle: isHe ? '📥 ייבוא מערכת' : '📥 Import Schedule',
    importModalDesc: isHe
      ? 'הדבק למטה את טקסט ה-JSON שייצאת מ-MeatSpoon ולחץ על "טען גיבוי" לשחזור הקורסים, האירועים והמטלות.'
      : 'Paste your exported MeatSpoon backup JSON below and tap "Load Backup" to restore your courses, custom events, and tasks.',
    importScheduleModalSub: isHe
      ? 'הדבק למטה את טקסט ה-JSON שייצאת מ-MeatSpoon ולחץ על "טען גיבוי" לשחזור הקורסים, האירועים והמטלות.'
      : 'Paste your exported MeatSpoon backup JSON below and tap "Load Backup" to restore your courses, custom events, and tasks.',
    pasteBackupPlaceholder: isHe
      ? 'הדבק כאן טקסט גיבוי JSON (למשל {"version": 1, "events": [...], "tasks": [...]})...'
      : 'Paste backup JSON here (e.g. {"version": 1, "events": [...], "tasks": [...]})...',
    loadBackupBtn: isHe ? 'טען גיבוי' : 'Load Backup',
    btnLoadBackup: isHe ? 'טען גיבוי' : 'Load Backup',
    aboutModalTitle: isHe ? 'ℹ️ אודות MeatSpoon' : 'ℹ️ About MeatSpoon',
    aboutModalBody: isHe
      ? 'MeatSpoon הוא כלי עצמאי ולא רשמי לניהול מערכת שעות ומטלות שפותח עבור סטודנטים.\n\nנתוני הקורסים מבוססים על Cheesefork, יוזמה סטודנטיאלית עצמאית.\n\nאפליקציה זו אינה קשורה, אינה נתמכת ואינה משויכת לטכניון - מכון טכנולוגי לישראל בשום צורה רשמית.'
      : 'MeatSpoon is an independent, unofficial schedule management tool created for students.\n\nCourse data is sourced from Cheesefork, an independent student initiative.\n\nThis app is not affiliated with, endorsed by, or connected to the Technion - Israel Institute of Technology in any official capacity.',
    aboutBodyText: isHe
      ? 'MeatSpoon הוא כלי עצמאי ולא רשמי לניהול מערכת שעות ומטלות שפותח עבור סטודנטים.\n\nנתוני הקורסים מבוססים על Cheesefork, יוזמה סטודנטיאלית עצמאית.\n\nאפליקציה זו אינה קשורה, אינה נתמכת ואינה משויכת לטכניון - מכון טכנולוגי לישראל בשום צורה רשמית.'
      : 'MeatSpoon is an independent, unofficial schedule management tool created for students.\n\nCourse data is sourced from Cheesefork, an independent student initiative.\n\nThis app is not affiliated with, endorsed by, or connected to the Technion - Israel Institute of Technology in any official capacity.',

    // Course Search Modal
    addCoursesModalTitle: isHe
      ? 'הוספת קורסים מהטכניון'
      : 'Add Technion Courses',
    addTechnionCoursesTitle: isHe
      ? 'הוספת קורסים מהטכניון'
      : 'Add Technion Courses',
    syncCheeseforkBtn: isHe ? 'סנכרן Cheesefork' : 'Sync Cheesefork',
    btnSyncCheesefork: isHe ? 'סנכרן Cheesefork' : 'Sync Cheesefork',
    syncingCheesefork: isHe ? 'מסנכרן...' : 'Syncing...',
    searchCoursePlaceholder: isHe
      ? 'חפש מספר קורס או שם קורס (למשל 02340124)...'
      : 'Search course number or name (e.g. 02340124)...',
    searchCoursesPlaceholder: isHe
      ? 'חפש מספר קורס או שם קורס (למשל 02340124)...'
      : 'Search course number or name (e.g. 02340124)...',
    specialGroupFiltersLabel: isHe
      ? 'סינון קבוצות מיוחדות (לחץ להכללה/החרגה):'
      : 'Special Group Filters (Tap to include/exclude):',
    fetchingCheeseforkSub: (url: string) =>
      isHe ? `טוען ומפענח נתונים מ-${url}...` : `Fetching & parsing ${url}...`,
    noCoursesLoadedYet: isHe
      ? 'טרם נטענו קורסים. לחץ על "סנכרן Cheesefork" לטעינת קורסי הטכניון.'
      : 'No courses loaded yet. Tap "Sync Cheesefork" to fetch live Technion courses.',
    noCoursesMatchSearch: isHe
      ? 'אין קורסים התואמים לחיפוש ולסינון הקבוצות.'
      : 'No courses match your search and group filters.',
    noScheduleSessionsMatch: isHe
      ? 'אין מפגשים במערכת התואמים לסינון הקבוצות הפעיל.'
      : 'No schedule sessions match the active group filters.',
    hideGroupsBtn: isHe ? 'הסתר קבוצות ▲' : 'Hide Groups ▲',
    showGroupsBtn: (count: number) =>
      isHe ? `קבוצות (${count}) ▼` : `Groups (${count}) ▼`,
    groupRowTitle: (groupId: string, lecturer: string) =>
      isHe ? `קבוצה ${groupId} — ${lecturer}` : `Group ${groupId} — ${lecturer}`,
    addGroupBtn: isHe ? 'הוסף' : 'ADD',
    btnAddGroup: isHe ? 'הוסף' : 'ADD',
    removeGroupBtn: isHe ? 'הסר' : 'REMOVE',
    peekScheduleA11y: isHe
      ? 'החזק לתצוגה מקדימה במערכת'
      : 'Hold to preview on schedule',
    peekConflictTag: isHe ? '⚠️ חפיפה' : '⚠️ Conflict',
    btnRemoveGroup: isHe ? 'הסר' : 'REMOVE',
    groupWord: isHe ? 'קבוצה' : 'Group',

    // Event Inspector Modal
    courseIdLabel: isHe ? 'מספר קורס:' : 'Course ID:',
    inspectorCourseId: (cid: string) =>
      isHe ? `מספר קורס: ${cid}` : `Course ID: ${cid}`,
    groupLabel: isHe ? 'קבוצה:' : 'Group:',
    inspectorGroup: (gid: string) =>
      isHe ? `קבוצה: ${gid}` : `Group: ${gid}`,
    examLabel: isHe ? 'מועד:' : 'Exam:',
    inspectorExamLabel: isHe ? 'מועד:' : 'Exam:',
    instructorLabel: isHe ? 'מרצה / מתרגל:' : 'Group / Instructor:',
    inspectorInstructorLabel: isHe ? 'מרצה / מתרגל:' : 'Group / Instructor:',
    dateLabel: isHe ? 'תאריך:' : 'Date:',
    inspectorDateLabel: isHe ? 'תאריך:' : 'Date:',
    locationLabel: isHe ? 'מיקום:' : 'Location:',
    inspectorLocationLabel: isHe ? 'מיקום:' : 'Location:',
    cannotOpenMapsTitle: isHe ? 'לא ניתן לפתוח מפות' : 'Cannot Open Maps',
    cannotOpenMapsBody: isHe
      ? 'לא ניתן לפתוח את Google Maps עבור מיקום זה.'
      : 'Unable to open Google Maps for this location.',
    navigateBtn: isHe ? '📍 ניווט' : '📍 Navigate',
    btnNavigateBuilding: isHe ? '📍 ניווט' : '📍 Navigate',
    blockColorLabel: isHe
      ? 'צבע משבצת (מסונכרן לכל המופעים הקשורים):'
      : 'Block Color (Syncs to all related events):',
    inspectorBlockColorLabel: isHe
      ? 'צבע משבצת (מסונכרן לכל המופעים הקשורים):'
      : 'Block Color (Syncs to all related events):',
    removeSingleEventBtn: isHe
      ? 'הסר מופע ספציפי זה בלבד'
      : 'Remove this specific event',
    btnRemoveSpecificEvent: isHe
      ? 'הסר מופע ספציפי זה בלבד'
      : 'Remove this specific event',
    removeAllRelatedBtn: isHe
      ? 'הסר את כל המופעים הקשורים'
      : 'Remove all related events',
    btnRemoveAllRelatedEvents: isHe
      ? 'הסר את כל המופעים הקשורים'
      : 'Remove all related events',
    cancelDoneBtn: isHe ? 'ביטול / סיום' : 'Cancel / Done',
    btnCancelDone: isHe ? 'ביטול / סיום' : 'Cancel / Done',

    // Custom Event Modal
    addCustomEventTitle: isHe ? 'הוספת אירוע מותאם' : 'Add Custom Event',
    customEventPlaceholder: isHe
      ? 'כותרת (למשל: שעות קבלה, לימוד עצמי, עבודה)'
      : 'Title (e.g., Office Hours, Self Study, Work)',
    customEventTitlePlaceholder: isHe
      ? 'כותרת (למשל: שעות קבלה, לימוד עצמי, עבודה)'
      : 'Title (e.g., Office Hours, Self Study, Work)',
    groupAssignmentLabel: isHe ? 'שיוך לקבוצה:' : 'Group Assignment:',
    createNewGroupOption: isHe ? '➕ צור קבוצה חדשה' : '➕ Create New Group',
    customGroupPrefix: isHe ? 'קבוצה מותאמת:' : 'Custom Group:',
    dayOfWeekLabel: isHe ? 'יום בשבוע:' : 'Day of Week:',
    startTimeLabel: isHe ? 'שעת התחלה:' : 'Start Time:',
    endTimeLabel: isHe ? 'שעת סיום:' : 'End Time:',
    selectStartTimeTitle: isHe
      ? 'בחר שעת התחלה (24 שעות)'
      : 'Select Start Time (24h)',
    selectStartTime24h: isHe
      ? 'בחר שעת התחלה (24 שעות)'
      : 'Select Start Time (24h)',
    selectEndTimeTitle: isHe
      ? 'בחר שעת סיום (24 שעות)'
      : 'Select End Time (24h)',
    selectEndTime24h: isHe
      ? 'בחר שעת סיום (24 שעות)'
      : 'Select End Time (24h)',
    newGroupColorLabel: isHe ? 'צבע קבוצה חדשה:' : 'New Group Color:',
    addToScheduleBtn: isHe ? 'הוסף למערכת' : 'Add to Schedule',
    btnAddToSchedule: isHe ? 'הוסף למערכת' : 'Add to Schedule',

    // Auto Schedule Builder Modal
    autoBuilderTitle: isHe
      ? '⚡ בונה מערכת אוטומטי'
      : '⚡ Auto Schedule Builder',
    autoStep1Title: (count: number) =>
      isHe
        ? `1. בחר קורסים רצויים (${count})`
        : `1. Select Desired Courses (${count})`,
    autoStep1SelectCourses: (count: number) =>
      isHe
        ? `1. בחר קורסים רצויים (${count})`
        : `1. Select Desired Courses (${count})`,
    autoSearchPlaceholder: isHe
      ? 'חפש בקטלוג להוספת קורסים רצויים...'
      : 'Search catalog to add desired courses...',
    selectedBadge: isHe ? '✓ נבחר' : '✓ Selected',
    autoSelectedBadge: isHe ? '✓ נבחר' : '✓ Selected',
    selectBadge: isHe ? '+ בחר' : '+ Select',
    autoSelectBadge: isHe ? '+ בחר' : '+ Select',
    autoStep2Title: (count: number) =>
      isHe
        ? `2. אילוצים ואירועים נעולים (${count})`
        : `2. Mandatory Locked Events (${count})`,
    autoStep2LockedEvents: (count: number) =>
      isHe
        ? `2. אילוצים ואירועים נעולים (${count})`
        : `2. Mandatory Locked Events (${count})`,
    lockCurrentCustomLink: isHe
      ? '+ נעל אירועים מותאמים קיימים'
      : '+ Lock Current Custom Events',
    autoLockCurrentCustom: isHe
      ? '+ נעל אירועים מותאמים קיימים'
      : '+ Lock Current Custom Events',
    btnRemoveLock: isHe ? 'הסר' : 'Remove',
    lockedEventPlaceholder: isHe
      ? 'אירוע נעול (למשל: עבודה)'
      : 'Locked event (e.g. Work)',
    startPlaceholder: isHe ? 'התחלה' : 'Start',
    lockedStartPlaceholder: isHe ? 'התחלה' : 'Start',
    endPlaceholder: isHe ? 'סיום' : 'End',
    lockedEndPlaceholder: isHe ? 'סיום' : 'End',
    lockSlotBtn: isHe ? '+ נעל משבצת' : '+ Lock Slot',
    btnLockSlot: isHe ? '+ נעל משבצת' : '+ Lock Slot',
    autoGenerateBtn: isHe
      ? '⚡ צור אפשרויות מערכת תקפות'
      : '⚡ Generate Valid Schedule Combinations',
    btnGenerateCombinations: isHe
      ? '⚡ צור אפשרויות מערכת תקפות'
      : '⚡ Generate Valid Schedule Combinations',
    generatedOptionsTitle: (count: number) =>
      isHe
        ? `אפשרויות שנמצאו (${count})`
        : `Generated Options (${count} found)`,
    noCombinationsGenerated: isHe
      ? 'לא נמצאו צירופי מערכת תקפים ללא חפיפות.'
      : 'No combinations could be generated.',
    optionCardTitle: (idx: number) =>
      isHe ? `אפשרות #${idx}` : `Option #${idx}`,
    coursesFitBadge: (fit: number, total: number) =>
      isHe ? `${fit} / ${total} קורסים נכנסו` : `${fit} / ${total} Courses Fit`,
    includedCoursesHeading: (count: number) =>
      isHe ? `✅ קורסים שנכללו (${count}):` : `✅ Included Courses (${count}):`,
    noneCouldFit: isHe
      ? 'אף אחד מהקורסים שנבחרו לא יכל להיכנס ללא התנגשות.'
      : 'None of the selected courses could fit without conflicts.',
    omittedCoursesHeading: (count: number) =>
      isHe ? `⚠️ קורסים שהושמטו (${count}):` : `⚠️ Omitted Courses (${count}):`,
    noneOmitted: isHe
      ? 'אין — כל הקורסים הרצויים נכנסו ללא חפיפות!'
      : 'None — All desired courses fit without overlaps!',
    selectThisScheduleBtn: isHe ? 'בחר מערכת זו' : 'Select this Schedule',
    btnSelectSchedule: isHe ? 'בחר מערכת זו' : 'Select this Schedule',

    // Free Time Modal
    freeTimeModalTitle: isHe
      ? '🕒 יש לי זמן פנוי'
      : '🕒 יש לי זמן פנוי (Free Time)',
    freeTimeDurationInlineLabel: isHe ? 'טווח חיפוש:' : 'Window:',
    freeTimeSubHeader: (hrs: number, dayLabel: string, timeStr: string) =>
      isHe
        ? `קורסים במעקב שמתחילים ב-${hrs} השעות הקרובות (${dayLabel} ${timeStr})`
        : `Tracked courses starting within ${hrs} ${
            hrs === 1 ? 'hour' : 'hours'
          } of ${dayLabel} ${timeStr}`,
    noTrackedCoursesTitle: isHe
      ? 'אין קורסים במעקב עדיין'
      : 'No Tracked Courses Yet',
    noTrackedCoursesSub: isHe
      ? 'הוסף קורסים למערכת שלך כדי שנוכל למצוא הרצאות ותרגולים שמתחילים בקרוב!'
      : 'Add courses to your schedule first so we can find spontaneous lectures & tutorials starting soon!',
    noSessionsInWindowTitle: (hrs: number) =>
      isHe
        ? `אין שיעורים שמתחילים ב-${hrs} השעות הקרובות`
        : `No Sessions Starting in the Next ${hrs} ${
            hrs === 1 ? 'Hour' : 'Hours'
          }`,
    noSessionsStartingTitle: (hrs: number) =>
      isHe
        ? `אין שיעורים שמתחילים ב-${hrs} השעות הקרובות`
        : `No Sessions Starting in the Next ${hrs} ${
            hrs === 1 ? 'Hour' : 'Hours'
          }`,
    noSessionsInWindowSub: (trackedCount: number, hrs: number) =>
      isHe
        ? `לאף אחד מ-${trackedCount} הקורסים שלך אין הרצאה או תרגול שמתחילים ב-${hrs} השעות הקרובות. תהנה מההפסקה!`
        : `None of your ${trackedCount} tracked course(s) have a lecture or tutorial starting within the next ${hrs} ${
            hrs === 1 ? 'hour' : 'hours'
          }. Enjoy your break!`,
    noSessionsStartingSub: (trackedCount: number, hrs: number) =>
      isHe
        ? `לאף אחד מ-${trackedCount} הקורסים שלך אין הרצאה או תרגול שמתחילים ב-${hrs} השעות הקרובות. תהנה מההפסקה!`
        : `None of your ${trackedCount} tracked course(s) have a lecture or tutorial starting within the next ${hrs} ${
            hrs === 1 ? 'hour' : 'hours'
          }. Enjoy your break!`,
    startingNowBadge: isHe ? 'מתחיל עכשיו!' : 'Starting Now!',
    startsInMinutesBadge: (mins: number) =>
      isHe ? `בעוד ${mins} דק׳` : `In ${mins} min`,
    inMinutesBadge: (mins: number) =>
      isHe ? `בעוד ${mins} דק׳` : `In ${mins} min`,
    spontaneousTypeGroupLine: (typeLabel: string, groupId: string, lecturer: string) =>
      isHe
        ? `${typeLabel} (קבוצה ${groupId}) • ${lecturer}`
        : `${typeLabel} (Group ${groupId}) • ${lecturer}`,
    roomLabel: isHe ? 'חדר:' : 'Room:',
    roomPrefix: isHe ? '📍 חדר:' : '📍 Room:',

    // Add Task & Task Details Modals
    addTaskModalTitle: isHe
      ? '📌 הוספת מטלה חדשה'
      : '📌 Add Course Task (מטלה)',
    addCourseTaskTitle: isHe
      ? '📌 הוספת מטלה חדשה'
      : '📌 Add Course Task (מטלה)',
    taskTitlePlaceholder: isHe
      ? 'שם המטלה (למשל: גיליון 3, דו"ח מעבדה, פרויקט)'
      : 'Task title (e.g., HW 3, Wet Lab Report, Project Milestone)',
    linkToCourseGroupLabel: isHe ? 'שיוך לקורס:' : 'Link to Course Group:',
    selectCourseGroupOption: isHe ? 'בחר קורס' : 'Select a course group',
    quickDeadlinePresetsLabel: isHe
      ? 'קיצורי תאריך הגשה:'
      : 'Quick Distant Deadline Presets:',
    preset3Days: isHe ? '+3 ימים' : '+3 Days',
    preset1Week: isHe ? '+שבוע' : '+1 Week',
    preset2Weeks: isHe ? '+שבועיים' : '+2 Weeks',
    preset1Month: isHe ? '+חודש' : '+1 Month',
    deadlineDateLabel: isHe
      ? 'תאריך הגשה (DD/MM/YYYY):'
      : 'Deadline Date (DD/MM/YYYY):',
    deadlineTimeLabel: isHe ? 'שעה (HH:MM):' : 'Time (HH:MM):',
    taskStartDateLabel: isHe
      ? 'תאריך פתיחה (אופציונלי — ממוזער עד הפתיחה):'
      : 'Start Date (Optional — auto-minimized until start):',
    taskStartDatePlaceholder: isHe
      ? 'אופציונלי (DD/MM/YYYY)'
      : 'Optional (DD/MM/YYYY)',
    taskOpensAtLabel: isHe ? '🟢 תאריך פתיחה:' : '🟢 Opens / Start Date:',
    taskOpensFutureHint: (dateLabel: string) =>
      isHe ? `נפתח ב-${dateLabel}` : `Opens ${dateLabel}`,
    taskDescPlaceholder: isHe
      ? 'תיאור / הערות (אופציונלי)'
      : 'Description / notes (optional)',
    taskDescriptionPlaceholder: isHe
      ? 'תיאור / הערות (אופציונלי)'
      : 'Description / notes (optional)',
    taskUrlPlaceholder: isHe
      ? 'קישור למטלה (אופציונלי)'
      : 'Assignment URL / link (optional)',
    saveTaskBtn: isHe ? 'שמור מטלה' : 'Save Task (מטלה)',
    btnSaveTask: isHe ? 'שמור מטלה' : 'Save Task (מטלה)',
    fallbackCourseLabel: isHe ? 'קורס' : 'Course',
    sourceMoodle: '🎓 Moodle',
    sourceWebwork: '💻 Webwork',
    sourceManual: isHe ? '📝 ידני' : '📝 Manual',
    dueDateTimeLabel: isHe ? '📅 מועד הגשה:' : '📅 Due Date & Time:',
    dueDateAndTimeLabel: isHe ? '📅 מועד הגשה:' : '📅 Due Date & Time:',
    atTimeWord: isHe ? 'בשעה' : 'at',
    descriptionLabel: isHe ? '📝 תיאור:' : '📝 Description:',
    cannotOpenLinkTitle: isHe ? 'לא ניתן לפתוח קישור' : 'Cannot Open Link',
    openAssignmentLinkBtn: isHe
      ? '🔗 פתח קישור למטלה'
      : '🔗 Open Assignment Link',
    btnOpenAssignmentLink: isHe
      ? '🔗 פתח קישור למטלה'
      : '🔗 Open Assignment Link',
    markDoneBtn: isHe ? '✓ בוצע' : '✓ DONE',
    btnTaskDone: isHe ? '✓ בוצע' : '✓ DONE',
    markUndoneBtn: isHe ? '↺ בטל' : '↺ UNDONE',
    btnTaskUndone: isHe ? '↺ בטל' : '↺ UNDONE',
    btnUndoneShort: isHe ? 'בטל' : 'UNDONE',
    deleteBtn: isHe ? '🗑️ מחק' : '🗑️ Delete',
    btnTaskDelete: isHe ? '🗑️ מחק' : '🗑️ Delete',

    // My Tasks Modal
    myTasksHeaderTitle: (activeCount: number, doneCount: number) =>
      isHe
        ? `📋 המטלות שלי (${activeCount} פעילות${
            doneCount > 0 ? ` • ${doneCount} הושלמו` : ''
          })`
        : `📋 My Tasks (${activeCount} active${
            doneCount > 0 ? ` • ${doneCount} done` : ''
          })`,
    myTasksModalTitle: (activeCount: number, doneCount: number) =>
      isHe
        ? `📋 המטלות שלי (${activeCount} פעילות${
            doneCount > 0 ? ` • ${doneCount} הושלמו` : ''
          })`
        : `📋 My Tasks (${activeCount} active${
            doneCount > 0 ? ` • ${doneCount} done` : ''
          })`,
    myTasksSubHeader: isHe
      ? 'ממוינות לפי דחיפות • מטלות שהושלמו בתחתית'
      : 'Active tasks sorted by urgency • Completed tasks at bottom',
    myTasksModalSub: isHe
      ? 'ממוינות לפי דחיפות • מטלות שהושלמו בתחתית'
      : 'Active tasks sorted by urgency • Completed tasks at bottom',
    newTaskShortBtn: isHe ? '+ מטלה' : '+ Task',
    btnPlusTask: isHe ? '+ מטלה' : '+ Task',
    showDoneToggleLabel: (doneCount: number) =>
      isHe ? `הצג שהושלמו (${doneCount})` : `Show Done (${doneCount})`,
    showDoneLabel: (doneCount: number) =>
      isHe ? `הצג שהושלמו (${doneCount})` : `Show Done (${doneCount})`,
    groupCoursesToggleLabel: isHe ? 'קבץ לפי קורס' : 'Group Courses',
    groupCoursesLabel: isHe ? 'קבץ לפי קורס' : 'Group Courses',
    noPendingTasksTitle: isHe ? '🎉 אין מטלות פתוחות!' : '🎉 No Pending Tasks!',
    noPendingTasksSubAllDone: isHe
      ? 'כל המטלות הושלמו! הפעל את "הצג שהושלמו" למעלה כדי לצפות בהן או לבטל סימון.'
      : 'All tasks are completed! Turn on "Show Done" above to view or undo completed tasks.',
    allTasksCompletedShowDoneHint: isHe
      ? 'כל המטלות הושלמו! הפעל את "הצג שהושלמו" למעלה כדי לצפות בהן או לבטל סימון.'
      : 'All tasks are completed! Turn on "Show Done" above to view or undo completed tasks.',
    noPendingTasksSubEmpty: isHe
      ? 'כל המטלות שלך בוצעו. סנכרן Moodle/WebWork בהגדרות או לחץ על "+ מטלה" להוספה ידנית.'
      : 'All your assignments are done. Sync Moodle/Webwork in Settings or tap "+ Task" to add a manual assignment.',
    allAssignmentsDoneHint: isHe
      ? 'כל המטלות שלך בוצעו. סנכרן Moodle/WebWork בהגדרות או לחץ על "+ מטלה" להוספה ידנית.'
      : 'All your assignments are done. Sync Moodle/Webwork in Settings or tap "+ Task" to add a manual assignment.',
    completedBadgeText: isHe ? '✓ הושלם' : '✓ COMPLETED',
    completedBadge: isHe ? '✓ הושלם' : '✓ COMPLETED',
    overdueBadgeText: isHe ? '⚠️ באיחור' : '⚠️ OVERDUE',
    overdueBadge: isHe ? '⚠️ באיחור' : '⚠️ OVERDUE',
    markedAsDoneText: isHe ? '✓ סומן כהושלם' : '✓ Marked as Done',
    nextDuePrefix: (nextDueCompact: string, countdownText: string) =>
      isHe
        ? `הגשה קרובה: ${nextDueCompact} (${countdownText})`
        : `Next due: ${nextDueCompact} (${countdownText})`,
    completedTasksSectionHeader: (count: number) =>
      isHe ? `✓ מטלות שהושלמו (${count})` : `✓ Completed Tasks (${count})`,
    generalBundleName: isHe ? 'כללי' : 'General',
    generalBundleLabel: isHe ? 'כללי' : 'General',

    // WebWork Sync Modal
    webworkSyncTitle: isHe
      ? '💻 סנכרון מטלות WebWork'
      : '💻 Technion Webwork Task Sync',
    webworkScanningSub: isHe
      ? 'סורק גיליונות WebWork פתוחים ותאריכי הגשה...'
      : 'Scanning open Webwork homework sets & due dates...',
    btnWebworkSyncNow: isHe ? 'סנכרן כעת' : 'Sync Now',
    webworkExtractingBanner: isHe
      ? 'מחלץ מטלות WebWork פתוחות...'
      : 'Extracting open Webwork assignments...',
    webworkIdleBanner: isHe
      ? 'פתח את הקורס ב-Moodle ולחץ על קישור ה-WebWork לסנכרון אוטומטי'
      : 'Open your course in Moodle and tap its Webwork link to auto-sync',

    // Toasts & Alerts
    toastTaskMarkedDone: isHe ? 'המטלה סומנה כבוצעה ✓' : 'Task marked as DONE ✓',
    toastTaskRestoredActive: isHe
      ? 'המטלה הוחזרה לפעילות ↺'
      : 'Task restored to active ↺',
    toastSettingsAction: isHe ? '⚙️ הגדרות' : '⚙️ Settings',
    webworkExpiredToast: isHe
      ? 'פג תוקף החיבור ל-WebWork. יש להתחבר מחדש דרך ההגדרות.'
      : 'WebWork session expired. Please reconnect in Settings.',
    toastBackupCopied: isHe
      ? 'גיבוי ה-JSON הועתק ללוח! מוכן להדבקה במכשיר אחר.'
      : 'Backup JSON copied to clipboard! Ready to paste on another device.',
    alertBackupCopiedTitle: isHe
      ? '📤 המערכת הועתקה ללוח'
      : '📤 Schedule Copied to Clipboard',
    alertBackupCopiedBody: isHe
      ? 'טקסט גיבוי המערכת והמטלות הועתק ללוח ומוכן להדבקה במכשיר אחר.'
      : 'Your schedule and tasks backup JSON has been copied to the clipboard and is ready to be pasted on another device.',
    alertExportErrorTitle: isHe ? 'שגיאת ייצוא' : 'Export Error',
    toastSignedInGoogle: isHe ? 'התחברת עם Google!' : 'Signed in with Google!',
    toastGoogleSignInFailed: isHe
      ? 'התחברות עם Google לא הושלמה'
      : 'Google Sign-In could not complete',
    toastSignedOutCloud: isHe
      ? 'התנתקת מסנכרון ענן'
      : 'Signed out of cloud sync',
    toastSignOutFailed: isHe ? 'לא ניתן היה להתנתק' : 'Could not sign out',
    toastCloudScheduleSynced: isHe
      ? 'המערכת סונכרנה לענן!'
      : 'Cloud schedule synced!',
    toastOfflineSavedLocally: isHe
      ? 'לא מקוון — נשמר מקומית במכשיר'
      : 'Offline — saved locally on device',
    alertInvalidBackupTitle: isHe ? 'נתוני גיבוי לא תקינים' : 'Invalid Backup Data',
    alertPasteBackupPrompt: isHe
      ? 'אנא הדבק את טקסט גיבוי ה-JSON לפני הטעינה.'
      : 'Please paste your exported schedule JSON string before loading.',
    toastBackupRestored: isHe
      ? 'גיבוי המערכת שוחזר!'
      : 'Schedule backup restored!',
    alertBackupLoadedTitle: isHe
      ? '📥 הגיבוי נטען בהצלחה'
      : '📥 Backup Loaded Successfully',
    alertBackupLoadedBody: (eventsCount: number, tasksCount: number) =>
      isHe
        ? `שוחזרו ${eventsCount} אירועים ו-${tasksCount} מטלות למערכת שלך.`
        : `Restored ${eventsCount} event(s) and ${tasksCount} task(s) to your schedule.`,
    alertInvalidBackupBody: isHe
      ? 'הטקסט שהודבק אינו גיבוי JSON תקין של MeatSpoon. אנא בדוק את הנתונים ונסה שוב.'
      : 'The pasted text is not a valid MeatSpoon backup JSON. Please verify the copied data and try again.',
    alertLoadedOfflineCacheTitle: isHe
      ? 'נטען מטמון מקומי (אופליין)'
      : 'Loaded Offline Cache',
    alertLoadedOfflineCacheBody: (count: number) =>
      isHe
        ? `נראה שאתה במצב לא מקוון. נטענו ${count} קורסים שמורים של הטכניון.`
        : `You appear to be offline. Loaded ${count} cached Technion courses.`,
    alertCheeseforkSyncedTitle: isHe
      ? 'Cheesefork סונכרן'
      : 'Cheesefork Synced',
    alertCheeseforkSyncedBody: (coursesCount: number, updatedCount: number) => {
      if (isHe) {
        const note =
          updatedCount > 0
            ? `\n\nעודכנו חדרים/מרצים ב-${updatedCount} אירועים קיימים במערכת.`
            : '';
        return `נטענו ${coursesCount} קורסים של הטכניון (כולל תאריכי מבחנים) מנתוני Cheesefork.${note}`;
      }
      const note =
        updatedCount > 0
          ? `\n\nUpdated room/instructor info on ${updatedCount} scheduled event${
              updatedCount === 1 ? '' : 's'
            }.`
          : '';
      return `Loaded ${coursesCount} Technion courses (with exam dates) from live Cheesefork data.${note}`;
    },
    alertSyncErrorTitle: isHe ? 'שגיאת סנכרון' : 'Sync Error',

    // iOS Widget Generator Modal
    iosWidgetModalTitle: isHe
      ? '🍎 וידג׳ט למסך הבית (iOS)'
      : '🍎 iOS Home Screen Widget',
    iosWidgetModalSub: isHe
      ? 'קובץ Scriptable אישי המסונכרן אוטומטית עם המערכת והעיצוב שלך'
      : 'Personalized Scriptable widget auto-synced with your schedule & skin',
    iosWidgetHelpTitle: isHe
      ? 'איך מתקינים את הווידג׳ט באייפון?'
      : 'How to Install on iPhone',
    iosWidgetHelpSteps: isHe
      ? IOS_WIDGET_HELP_STEPS_HE
      : IOS_WIDGET_HELP_STEPS_EN,
    iosWidgetDownloadBtn: isHe
      ? '⬇️ הורד קובץ וידג׳ט (MeatSpoon.js)'
      : '⬇️ Download MeatSpoon.js',
    iosWidgetCopyBtn: isHe ? '📋 העתק קוד' : '📋 Copy Code',
    iosWidgetSyncingText: isHe
      ? '⏳ מסנכרן נתוני וידג׳ט לענן...'
      : '⏳ Syncing widget feed to cloud...',
    iosWidgetReadyText: isHe
      ? '✓ פיד הווידג׳ט מסונכרן ומוכן להורדה'
      : '✓ Widget feed is synced & ready',
    iosWidgetSignInHint: isHe
      ? 'טיפ: התחברות עם Google בהגדרות תשמור את מזהה הווידג׳ט שלך בין מכשירים.'
      : 'Tip: Sign in with Google in Settings to keep your widget synced across devices.',
    iosWidgetDownloadedToast: isHe
      ? 'הקובץ MeatSpoon.js ירד! פתחו אותו ב-Scriptable.'
      : 'MeatSpoon.js downloaded! Open it in Scriptable.',
    iosWidgetCopiedToast: isHe
      ? 'קוד הווידג׳ט הועתק ללוח!'
      : 'Widget code copied to clipboard!',

    // Android Widget UI strings
    widgetNoClassesToday: isHe
      ? 'אין שיעורים מתוכננים להיום'
      : 'No classes scheduled today',
    widgetTapToOpen: isHe ? 'לחץ לפתיחת MeatSpoon' : 'Tap to open MeatSpoon',
    widgetDueCount: (count: number) =>
      isHe ? `${count} להגשה` : `${count} due`,
    widgetMyTasksTitle: isHe ? 'המטלות שלי' : 'My Tasks',
    widgetOpenTasksCount: (count: number) =>
      isHe
        ? count === 1
          ? 'פתוחה 1'
          : `${count} פתוחות`
        : `${count} open`,
    widgetNoOpenTasksTitle: isHe
      ? '🎉 אין מטלות פתוחות!'
      : '🎉 No open tasks!',
    widgetTapToOpenTasks: isHe
      ? 'לחץ לפתיחת המטלות שלי'
      : 'Tap to open My Tasks',
    formatWidgetTaskCountdown: (
      deadlineISO: string,
      nowMs: number
    ): { text: string; isOverdue: boolean; isUrgent: boolean } => {
      const targetMs = new Date(deadlineISO).getTime();
      if (Number.isNaN(targetMs)) {
        return { text: '', isOverdue: false, isUrgent: false };
      }
      const diffMs = targetMs - nowMs;
      if (diffMs <= 0) {
        const overdueMins = Math.floor(Math.abs(diffMs) / 60000);
        const overdueDays = Math.floor(overdueMins / (60 * 24));
        const overdueHours = Math.floor((overdueMins % (60 * 24)) / 60);
        const remMins = overdueMins % 60;
        return {
          text: isHe
            ? overdueDays > 0
              ? `באיחור ${overdueDays}י׳ ${overdueHours}ש׳`
              : overdueHours > 0
              ? `באיחור ${overdueHours}ש׳ ${remMins}ד׳`
              : `באיחור ${Math.max(1, remMins)}ד׳`
            : overdueDays > 0
            ? `Overdue ${overdueDays}d ${overdueHours}h`
            : overdueHours > 0
            ? `Overdue ${overdueHours}h ${remMins}m`
            : `Overdue ${Math.max(1, remMins)}m`,
          isOverdue: true,
          isUrgent: true,
        };
      }
      const totalMins = Math.floor(diffMs / 60000);
      const days = Math.floor(totalMins / (60 * 24));
      const hours = Math.floor((totalMins % (60 * 24)) / 60);
      const mins = totalMins % 60;
      const isUrgent = days < 2;
      if (days > 0) {
        return {
          text: isHe
            ? `נותרו ${days}י׳ ${hours}ש׳`
            : `${days}d ${hours}h left`,
          isOverdue: false,
          isUrgent,
        };
      }
      if (hours > 0) {
        return {
          text: isHe
            ? `נותרו ${hours}ש׳ ${mins}ד׳`
            : `${hours}h ${mins}m left`,
          isOverdue: false,
          isUrgent: true,
        };
      }
      return {
        text: isHe
          ? `נותרו ${Math.max(1, mins)}ד׳`
          : `${Math.max(1, mins)}m left`,
        isOverdue: false,
        isUrgent: true,
      };
    },
  };
}
