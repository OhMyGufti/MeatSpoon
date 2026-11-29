// src/utils/colorPalette.ts

export type PaletteMode = 'analog' | 'golden-angle' | 'polychromatic';
export type ThemeMode = 'light' | 'dark' | 'system';

export const DEFAULT_PRIMARY_COLOR = '#1E2436';

export const THEME_MODE_OPTIONS: {
  id: ThemeMode;
  label: string;
  icon: string;
}[] = [
  { id: 'light', label: 'Light', icon: '☀️' },
  { id: 'dark', label: 'Dark', icon: '🌙' },
  { id: 'system', label: 'System', icon: '📱' },
];

export function isValidThemeMode(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark' || val === 'system';
}

export const DEFAULT_COLOR_PALETTE: string[] = [
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#8B5CF6', // Violet
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#EF4444', // Red
  '#14B8A6', // Teal
  '#6366F1', // Indigo
];

export const PALETTE_MODE_OPTIONS: {
  id: PaletteMode;
  label: string;
  formulaDesc: string;
}[] = [
  {
    id: 'analog',
    label: 'Analog',
    formulaDesc: '±15° steps',
  },
  {
    id: 'golden-angle',
    label: 'Golden Angle',
    formulaDesc: '137.5° steps',
  },
  {
    id: 'polychromatic',
    label: 'Balanced Polychromatic',
    formulaDesc: '45° wheel',
  },
];

const ANALOG_OFFSETS = [-60, -45, -30, -15, 0, 15, 30, 45];
const GOLDEN_ANGLE_OFFSETS = Array.from({ length: 8 }, (_, i) => i * 137.5);
const POLYCHROMATIC_OFFSETS = Array.from({ length: 8 }, (_, i) => i * 45);

export function isValidPaletteMode(val: unknown): val is PaletteMode {
  return (
    val === 'analog' || val === 'golden-angle' || val === 'polychromatic'
  );
}

export function getPaletteStepOffsets(mode: PaletteMode): number[] {
  switch (mode) {
    case 'golden-angle':
      return GOLDEN_ANGLE_OFFSETS;
    case 'polychromatic':
      return POLYCHROMATIC_OFFSETS;
    case 'analog':
    default:
      return ANALOG_OFFSETS;
  }
}

export function getBaseColorSwatchIndex(mode: PaletteMode): number {
  return mode === 'analog' ? 4 : 0;
}

export function getPaletteStepLabels(mode: PaletteMode): string[] {
  const offsets = getPaletteStepOffsets(mode);
  if (mode === 'analog') {
    return offsets.map((deg) => (deg > 0 ? `+${deg}°` : `${deg}°`));
  }
  return offsets.map((deg, idx) => {
    if (idx === 0) return 'Base';
    const wrapped = Math.round((deg % 360) * 10) / 10;
    return `+${wrapped}°`;
  });
}

/**
 * Validates and normalizes a user-entered HEX color string into uppercase `#RRGGBB`.
 * Returns `null` if the string is not a valid 3-digit or 6-digit HEX color.
 */
export function normalizeHexColor(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9A-Fa-f]{3}$/.test(cleaned)) {
    const r = cleaned[0];
    const g = cleaned[1];
    const b = cleaned[2];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase();
  }
  return null;
}

/**
 * Converts a `#RRGGBB` HEX color to HSL `(h, s, l)` where:
 * - `h` is in `[0, 360)`
 * - `s` is in `[0, 1]`
 * - `l` is in `[0, 1]`
 */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const normalized = normalizeHexColor(hex) || '#3B82F6';
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        break;
      case g:
        h = ((b - r) / d + 2) * 60;
        break;
      case b:
        h = ((r - g) / d + 4) * 60;
        break;
    }
    h = ((h % 360) + 360) % 360;
  }

  return { h, s, l };
}

/**
 * Converts HSL `(h, s, l)` (with `h` in `0..360`, `s` in `0..1`, `l` in `0..1`)
 * back into an uppercase `#RRGGBB` HEX string.
 */
export function hslToHex(h: number, s: number, l: number): string {
  const wrappedHue = ((h % 360) + 360) % 360;
  const clampedS = Math.max(0, Math.min(1, s));
  const clampedL = Math.max(0, Math.min(1, l));

  const c = (1 - Math.abs(2 * clampedL - 1)) * clampedS;
  const x = c * (1 - Math.abs(((wrappedHue / 60) % 2) - 1));
  const m = clampedL - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (wrappedHue >= 0 && wrappedHue < 60) {
    r1 = c;
    g1 = x;
    b1 = 0;
  } else if (wrappedHue >= 60 && wrappedHue < 120) {
    r1 = x;
    g1 = c;
    b1 = 0;
  } else if (wrappedHue >= 120 && wrappedHue < 180) {
    r1 = 0;
    g1 = c;
    b1 = x;
  } else if (wrappedHue >= 180 && wrappedHue < 240) {
    r1 = 0;
    g1 = x;
    b1 = c;
  } else if (wrappedHue >= 240 && wrappedHue < 300) {
    r1 = x;
    g1 = 0;
    b1 = c;
  } else {
    r1 = c;
    g1 = 0;
    b1 = x;
  }

  const toHexByte = (channel: number) =>
    Math.round(Math.max(0, Math.min(255, (channel + m) * 255)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHexByte(r1)}${toHexByte(g1)}${toHexByte(b1)}`;
}

/**
 * Generates an 8-color HEX palette from a base HEX color using the selected mode:
 * - `'analog'`: `-60°, -45°, -30°, -15°, 0°, +15°, +30°, +45°`
 * - `'golden-angle'`: `H_i = (H + i * 137.5) % 360` for `i = 0..7`
 * - `'polychromatic'`: `H_i = (H + i * 45) % 360` for `i = 0..7`
 * Keeps S and L constant for all 8 colors and wraps hue modulo `0-360`.
 */
export function generateCustomPaletteFromHex(
  baseHex: string,
  mode: PaletteMode = 'analog'
): string[] | null {
  const normalized = normalizeHexColor(baseHex);
  if (!normalized) return null;

  const { h, s, l } = hexToHsl(normalized);
  const offsets = getPaletteStepOffsets(mode);

  return offsets.map((offset) => {
    const shiftedHue = (((h + offset) % 360) + 360) % 360;
    return hslToHex(shiftedHue, s, l);
  });
}

/**
 * Computes WCAG relative luminance (0..1) of a HEX color.
 */
export function getRelativeLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex) || DEFAULT_PRIMARY_COLOR;
  const rSRGB = parseInt(normalized.slice(1, 3), 16) / 255;
  const gSRGB = parseInt(normalized.slice(3, 5), 16) / 255;
  const bSRGB = parseInt(normalized.slice(5, 7), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const r = toLinear(rSRGB);
  const g = toLinear(gSRGB);
  const b = toLinear(bSRGB);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Returns true if the given HEX color is light enough that dark text should be placed on top of it.
 */
export function isLightColor(hex: string): boolean {
  return getRelativeLuminance(hex) > 0.36;
}

/**
 * Returns a readable primary text color (`lightText` or `darkText`) for a given background HEX color.
 */
export function getContrastTextColor(
  bgHex: string,
  lightText = '#F9FAFB',
  darkText = '#111827'
): string {
  return isLightColor(bgHex) ? darkText : lightText;
}

/**
 * Returns a readable secondary/muted text color for a given background HEX color.
 */
export function getSecondaryContrastTextColor(
  bgHex: string,
  lightSub = '#D1D5DB',
  darkSub = '#374151'
): string {
  return isLightColor(bgHex) ? darkSub : lightSub;
}

/**
 * Shifts the lightness of a HEX color by `deltaL` (-1..1), clamping to `[0.06, 0.94]`.
 */
export function adjustHexLightness(hex: string, deltaL: number): string {
  const normalized = normalizeHexColor(hex) || DEFAULT_PRIMARY_COLOR;
  const { h, s, l } = hexToHsl(normalized);
  const nextL = Math.max(0.06, Math.min(0.94, l + deltaL));
  return hslToHex(h, s, nextL);
}

export interface ResolvedAppTheme {
  isDark: boolean;
  primaryColor: string;
  primaryHeaderBg: string;
  primaryNavBarBg: string;
  primaryButtonBg: string;
  primaryBorder: string;
  onPrimaryText: string;
  onPrimarySubText: string;
  calendarBg: string;
  dayHeaderBg: string;
  dayHeaderBorder: string;
  dayHeaderText: string;
  dayDateSubText: string;
  dayHeaderTodayBg: string;
  dayHeaderTodayText: string;
  timeGutterBg: string;
  timeText: string;
  gridLineMajor: string;
  gridLineMinor: string;
  surfaceBg: string;
  cardBg: string;
  cardAltBg: string;
  borderColor: string;
  inputBorderColor: string;
  inputBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  settingsCardBg: string;
  settingsGroupBg: string;
  settingsControlBg: string;
  settingsBorder: string;
  settingsRowBorder: string;
}

export function resolveAppTheme(
  rawPrimaryColor: string | undefined,
  themeMode: ThemeMode | undefined,
  systemColorScheme: 'light' | 'dark' | null | undefined
): ResolvedAppTheme {
  const primaryColor =
    (rawPrimaryColor && normalizeHexColor(rawPrimaryColor)) ||
    DEFAULT_PRIMARY_COLOR;
  const mode: ThemeMode = isValidThemeMode(themeMode) ? themeMode : 'system';
  const isDark =
    mode === 'dark' || (mode === 'system' && systemColorScheme === 'dark');

  const primaryIsLight = isLightColor(primaryColor);
  const primaryHeaderBg = primaryColor;
  const primaryNavBarBg = adjustHexLightness(
    primaryColor,
    primaryIsLight ? -0.05 : 0.04
  );
  const primaryButtonBg = adjustHexLightness(
    primaryColor,
    primaryIsLight ? -0.11 : 0.1
  );
  const primaryBorder = adjustHexLightness(
    primaryColor,
    primaryIsLight ? -0.16 : 0.15
  );
  const onPrimaryText = getContrastTextColor(
    primaryColor,
    '#F9FAFB',
    '#111827'
  );
  const onPrimarySubText = getSecondaryContrastTextColor(
    primaryColor,
    '#D1D5DB',
    '#374151'
  );

  return {
    isDark,
    primaryColor,
    primaryHeaderBg,
    primaryNavBarBg,
    primaryButtonBg,
    primaryBorder,
    onPrimaryText,
    onPrimarySubText,
    calendarBg: isDark ? '#12141C' : '#F9FAFB',
    dayHeaderBg: isDark ? '#1A1D28' : '#E5E7EB',
    dayHeaderBorder: isDark ? '#2A2F42' : '#D1D5DB',
    dayHeaderText: isDark ? '#E5E7EB' : '#374151',
    dayDateSubText: isDark ? '#9CA3AF' : '#6B7280',
    dayHeaderTodayBg: isDark ? '#1E3A8A' : '#DBEAFE',
    dayHeaderTodayText: isDark ? '#93C5FD' : '#1D4ED8',
    timeGutterBg: isDark ? '#161923' : '#F3F4F6',
    timeText: isDark ? '#9CA3AF' : '#6B7280',
    gridLineMajor: isDark ? '#25293A' : '#E5E7EB',
    gridLineMinor: isDark ? '#1B1E2B' : '#F3F4F6',
    surfaceBg: isDark ? '#161923' : '#FFFFFF',
    cardBg: isDark ? '#1E2230' : '#F9FAFB',
    cardAltBg: isDark ? '#252A3A' : '#F3F4F6',
    borderColor: isDark ? '#2E3446' : '#E5E7EB',
    inputBorderColor: isDark ? '#374151' : '#D1D5DB',
    inputBg: isDark ? '#1E2230' : '#FFFFFF',
    textPrimary: isDark ? '#F9FAFB' : '#111827',
    textSecondary: isDark ? '#D1D5DB' : '#374151',
    textMuted: isDark ? '#9CA3AF' : '#6B7280',
    settingsCardBg: isDark ? '#1A1E2B' : '#FFFFFF',
    settingsGroupBg: isDark ? '#11141E' : '#F8FAFC',
    settingsControlBg: isDark ? '#1E2434' : '#F1F5F9',
    settingsBorder: isDark ? '#2E3548' : '#CBD5E1',
    settingsRowBorder: isDark ? '#1F2536' : '#E2E8F0',
  };
}

