// src/components/CalendarSkins.tsx
import React, { useMemo } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ScheduleEvent } from '../types/schedule';
import { ResolvedAppTheme, isLightColor, normalizeHexColor } from '../utils/colorPalette';

export type CalendarSkin =
  | 'default'
  | 'corkboard'
  | 'lego'
  | 'comics'
  | 'notebook'
  | 'papercuts';

export const CALENDAR_SKIN_OPTIONS: {
  id: CalendarSkin;
  label: string;
  subtitle: string;
}[] = [
  { id: 'default', label: 'Default', subtitle: 'Clean' },
  { id: 'corkboard', label: 'Corkboard', subtitle: 'Sticky Notes' },
  { id: 'lego', label: 'Lego', subtitle: 'Bricks' },
  { id: 'comics', label: 'Comics', subtitle: 'Neo-Brutalism' },
  { id: 'notebook', label: 'Notebook', subtitle: 'Lined & Highlighters' },
  { id: 'papercuts', label: 'Paper-cuts', subtitle: 'Layered Paper' },
];

export function isValidCalendarSkin(val: unknown): val is CalendarSkin {
  return (
    val === 'default' ||
    val === 'corkboard' ||
    val === 'lego' ||
    val === 'comics' ||
    val === 'notebook' ||
    val === 'papercuts'
  );
}

/**
 * Converts a 6-digit HEX color into an `rgba(r, g, b, alpha)` string.
 */
export function hexToRgba(hex: string, alpha: number): string {
  const norm = normalizeHexColor(hex) || '#3B82F6';
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Deterministic 32-bit integer hash of a string (for sticky-note tilt angles and pin variants).
 */
function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Returns deterministic tilt angle in degrees between -1.5deg and +1.5deg for Corkboard sticky notes.
 */
function getDeterministicTiltDeg(eventId: string): string {
  const h = hashString(eventId);
  const normalized = (h % 301) / 100 - 1.5; // -1.50 to +1.50
  // Avoid 0.00 so every sticky note has a subtle natural tilt
  const angle = Math.abs(normalized) < 0.25 ? (normalized >= 0 ? 0.55 : -0.55) : normalized;
  return `${angle.toFixed(2)}deg`;
}

export interface CalendarSkinChromeOverrides {
  calendarBg: string;
  dayHeaderBg: string;
  dayHeaderBorder: string;
  dayHeaderText: string;
  dayDateSubText: string;
  dayHeaderTodayBg: string;
  dayHeaderTodayText: string;
  timeGutterBg: string;
  timeText: string;
  timeCellBorderColor: string;
  dayColumnBorderColor: string;
  gridCellBorderColor: string;
  gridCellBorderBottomWidth: number;
  dayColumnBorderLeftWidth: number;
}

/**
 * Computes skin-aware surface, header, time gutter, and grid-line overrides
 * so the calendar grid harmonizes with the active skin.
 */
export function getCalendarSkinChromeOverrides(
  skin: CalendarSkin,
  appTheme: ResolvedAppTheme
): CalendarSkinChromeOverrides {
  switch (skin) {
    case 'corkboard': {
      const isDark = appTheme.isDark;
      return {
        calendarBg: isDark ? '#9B6B3E' : '#C69363',
        dayHeaderBg: isDark ? '#5C3A1B' : '#7C4F28',
        dayHeaderBorder: '#4E2F14',
        dayHeaderText: '#FFF8F0',
        dayDateSubText: '#EED6BE',
        dayHeaderTodayBg: isDark ? '#7A4D24' : '#966134',
        dayHeaderTodayText: '#FDE047',
        timeGutterBg: 'rgba(74, 41, 14, 0.16)',
        timeText: '#FFF8F0',
        timeCellBorderColor: 'rgba(62, 34, 12, 0.32)',
        dayColumnBorderColor: 'rgba(74, 41, 14, 0.25)',
        gridCellBorderColor: 'rgba(74, 41, 14, 0.16)',
        gridCellBorderBottomWidth: 1,
        dayColumnBorderLeftWidth: 1,
      };
    }

    case 'lego': {
      const isDark = appTheme.isDark;
      return {
        calendarBg: isDark ? '#1A202C' : '#E2E7F0',
        dayHeaderBg: isDark ? '#232B3A' : '#CBD5E1',
        dayHeaderBorder: isDark ? '#334155' : '#94A3B8',
        dayHeaderText: isDark ? '#F8FAFC' : '#1E293B',
        dayDateSubText: isDark ? '#94A3B8' : '#475569',
        dayHeaderTodayBg: isDark ? '#1E3A8A' : '#BFDBFE',
        dayHeaderTodayText: isDark ? '#93C5FD' : '#1D4ED8',
        timeGutterBg: isDark ? 'rgba(15,23,42,0.35)' : 'rgba(203,213,225,0.45)',
        timeText: isDark ? '#94A3B8' : '#475569',
        timeCellBorderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.12)',
        dayColumnBorderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.12)',
        gridCellBorderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)',
        gridCellBorderBottomWidth: 1,
        dayColumnBorderLeftWidth: 1,
      };
    }

    case 'comics': {
      const isDark = appTheme.isDark;
      return {
        calendarBg: isDark ? '#181820' : '#FFFDF5',
        dayHeaderBg: isDark ? '#22222E' : '#FDE047',
        dayHeaderBorder: '#000000',
        dayHeaderText: isDark ? '#FFFFFF' : '#000000',
        dayDateSubText: isDark ? '#D1D5DB' : '#1F2937',
        dayHeaderTodayBg: isDark ? '#3B82F6' : '#38BDF8',
        dayHeaderTodayText: isDark ? '#FFFFFF' : '#000000',
        timeGutterBg: isDark ? '#1E1E2A' : '#FEF9C3',
        timeText: isDark ? '#E5E7EB' : '#000000',
        timeCellBorderColor: isDark ? '#000000' : '#000000',
        dayColumnBorderColor: isDark ? '#000000' : '#000000',
        gridCellBorderColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.22)',
        gridCellBorderBottomWidth: 1.5,
        dayColumnBorderLeftWidth: 2,
      };
    }

    case 'notebook': {
      // Classic lined notebook paper: warm paper white with pale-blue horizontal ruled lines and red margin line
      return {
        calendarBg: '#FAF8F2',
        dayHeaderBg: '#F2EFE6',
        dayHeaderBorder: '#B6CDE0',
        dayHeaderText: '#1A1A24',
        dayDateSubText: '#525266',
        dayHeaderTodayBg: '#E3EFF8',
        dayHeaderTodayText: '#1D4ED8',
        timeGutterBg: 'transparent',
        timeText: '#5C6B7A',
        timeCellBorderColor: '#CBDCEB',
        // Subtle vertical column dividers so horizontal ruled lines dominate like real lined paper
        dayColumnBorderColor: 'rgba(203, 220, 235, 0.28)',
        gridCellBorderColor: '#CBDCEB',
        gridCellBorderBottomWidth: 1,
        dayColumnBorderLeftWidth: 1,
      };
    }

    case 'papercuts': {
      const isDark = appTheme.isDark;
      return {
        calendarBg: isDark ? '#1E1F26' : '#EFECE6',
        dayHeaderBg: isDark ? '#262830' : '#E4E0D8',
        dayHeaderBorder: isDark ? '#343744' : '#CFC9BE',
        dayHeaderText: isDark ? '#F3F4F6' : '#262421',
        dayDateSubText: isDark ? '#9CA3AF' : '#6B665E',
        dayHeaderTodayBg: isDark ? '#2E3A5C' : '#D9E4F2',
        dayHeaderTodayText: isDark ? '#93C5FD' : '#1E40AF',
        timeGutterBg: isDark ? '#22242C' : '#E8E4DC',
        timeText: isDark ? '#9CA3AF' : '#6B665E',
        timeCellBorderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)',
        dayColumnBorderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)',
        gridCellBorderColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.055)',
        gridCellBorderBottomWidth: 1,
        dayColumnBorderLeftWidth: 1,
      };
    }

    case 'default':
    default:
      return {
        calendarBg: appTheme.calendarBg,
        dayHeaderBg: appTheme.dayHeaderBg,
        dayHeaderBorder: appTheme.dayHeaderBorder,
        dayHeaderText: appTheme.dayHeaderText,
        dayDateSubText: appTheme.dayDateSubText,
        dayHeaderTodayBg: appTheme.dayHeaderTodayBg,
        dayHeaderTodayText: appTheme.dayHeaderTodayText,
        timeGutterBg: appTheme.timeGutterBg,
        timeText: appTheme.timeText,
        timeCellBorderColor: appTheme.gridLineMajor,
        dayColumnBorderColor: appTheme.gridLineMajor,
        gridCellBorderColor: appTheme.gridLineMinor,
        gridCellBorderBottomWidth: 1,
        dayColumnBorderLeftWidth: 1,
      };
  }
}

interface SkinnedCalendarBackgroundProps {
  skin: CalendarSkin;
  appTheme: ResolvedAppTheme;
  hoursCount: number;
  pixelsPerHour: number;
}

// Pre-computed deterministic cork speckles (percentage positions & sizes)
const CORK_SPECKLES: {
  key: string;
  topPct: number;
  leftPct: number;
  w: number;
  h: number;
  color: string;
  rot: string;
}[] = Array.from({ length: 110 }, (_, idx) => {
  const h1 = hashString(`cork-speck-${idx}`);
  const h2 = hashString(`cork-pos-${idx}`);
  const topPct = (h1 % 980) / 10;
  const leftPct = (h2 % 960) / 10 + 2;
  const w = 2 + (h1 % 5);
  const h = 1.5 + (h2 % 4);
  const variant = idx % 3;
  const color =
    variant === 0
      ? 'rgba(72, 39, 13, 0.28)'
      : variant === 1
      ? 'rgba(245, 208, 169, 0.26)'
      : 'rgba(104, 59, 24, 0.22)';
  const rot = `${(h1 % 180) - 90}deg`;
  return { key: `ck-${idx}`, topPct, leftPct, w, h, color, rot };
});

// Pre-computed deterministic rough fibrous matte paper texture (fibers + micro-specks) for `papercuts` background
const PAPER_BG_FIBERS: {
  key: string;
  topPct: number;
  leftPct: number;
  w: number;
  h: number;
  isLight: boolean;
  alpha: number;
  rot: string;
}[] = Array.from({ length: 160 }, (_, idx) => {
  const h1 = hashString(`paper-bg-f1-${idx}`);
  const h2 = hashString(`paper-bg-f2-${idx}`);
  const topPct = (h1 % 985) / 10;
  const leftPct = (h2 % 970) / 10 + 1;
  const isFiber = idx % 3 !== 0;
  const w = isFiber ? 5 + (h1 % 11) : 1.5 + (h1 % 3);
  const h = isFiber ? 1 : 1.5 + (h2 % 2);
  const isLight = idx % 2 === 0;
  const alpha = isFiber ? 0.08 + ((h1 % 7) / 100) : 0.1 + ((h2 % 8) / 100);
  const rot = `${(h1 % 180) - 90}deg`;
  return { key: `pbf-${idx}`, topPct, leftPct, w, h, isLight, alpha, rot };
});

// Pre-computed deterministic rough fibrous matte paper grain for `papercuts` event cards
const PAPER_CARD_GRAIN: {
  key: string;
  topPct: number;
  leftPct: number;
  w: number;
  h: number;
  color: string;
  rot: string;
}[] = Array.from({ length: 36 }, (_, idx) => {
  const h1 = hashString(`pcard-g1-${idx}`);
  const h2 = hashString(`pcard-g2-${idx}`);
  const topPct = 4 + (h1 % 90);
  const leftPct = 3 + (h2 % 92);
  const isFiber = idx % 2 === 0;
  const w = isFiber ? 4 + (h1 % 8) : 1.5 + (h1 % 2);
  const h = isFiber ? 1 : 1.5;
  const variant = idx % 3;
  const color =
    variant === 0
      ? 'rgba(0, 0, 0, 0.11)'
      : variant === 1
      ? 'rgba(255, 255, 255, 0.12)'
      : 'rgba(30, 20, 10, 0.09)';
  const rot = `${(h1 % 160) - 80}deg`;
  return { key: `pcg-${idx}`, topPct, leftPct, w, h, color, rot };
});

// Inline SVG turbulence paper noise data-URI used on Web for tactile fibrous cardstock grain
const WEB_PAPER_NOISE_BG_IMAGE =
  'url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'120\' height=\'120\'><filter id=\'n\'><feTurbulence type=\'fractalNoise\' baseFrequency=\'0.85\' numOctaves=\'3\' stitchTiles=\'stitch\'/><feColorMatrix type=\'matrix\' values=\'0 0 0 0 0.15  0 0 0 0 0.13  0 0 0 0 0.11  0 0 0 0.11 0\'/></filter><rect width=\'120\' height=\'120\' filter=\'url(%23n)\'/></svg>")';

/**
 * Renders the styled background layer behind the schedule grid according to `calendarSkin`.
 * Uses `pointerEvents="none"` so empty-slot taps and scrolling are never blocked.
 */
export const SkinnedCalendarBackground: React.FC<SkinnedCalendarBackgroundProps> =
  React.memo(({ skin, appTheme, hoursCount, pixelsPerHour }) => {
    const totalHeight = hoursCount * pixelsPerHour;

    if (skin === 'default') {
      return null;
    }

    if (skin === 'corkboard') {
      return (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              height: totalHeight,
              backgroundColor: appTheme.isDark ? '#9B6B3E' : '#C69363',
              borderWidth: 4,
              borderColor: '#6D431F',
              overflow: 'hidden',
            },
          ]}
        >
          {/* Warm cork grain inner vignette */}
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                borderWidth: 2,
                borderColor: 'rgba(46, 25, 8, 0.35)',
              },
            ]}
          />
          {CORK_SPECKLES.map((sp) => (
            <View
              key={sp.key}
              style={{
                position: 'absolute',
                top: `${sp.topPct}%`,
                left: `${sp.leftPct}%`,
                width: sp.w,
                height: sp.h,
                borderRadius: 2,
                backgroundColor: sp.color,
                transform: [{ rotate: sp.rot }],
              }}
            />
          ))}
        </View>
      );
    }

    if (skin === 'lego') {
      // Render repeating rows of raised circular Lego baseplate studs
      const studRowSpacing = Math.max(24, Math.round(pixelsPerHour / 2));
      const rowCount = Math.min(48, Math.ceil(totalHeight / studRowSpacing));
      const colPositions = [10, 22, 34, 46, 58, 70, 82, 94];
      const studBg = appTheme.isDark
        ? 'rgba(255,255,255,0.03)'
        : 'rgba(15,23,42,0.03)';
      const studHighlight = appTheme.isDark
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(255,255,255,0.75)';
      const studShadow = appTheme.isDark
        ? 'rgba(0,0,0,0.45)'
        : 'rgba(15,23,42,0.18)';

      return (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              height: totalHeight,
              overflow: 'hidden',
            },
          ]}
        >
          {Array.from({ length: rowCount }, (_, rIdx) => (
            <View
              key={`lego-bg-row-${rIdx}`}
              style={{
                position: 'absolute',
                top: rIdx * studRowSpacing + 8,
                left: 48,
                right: 0,
                height: 14,
              }}
            >
              {colPositions.map((leftPct, cIdx) => (
                <View
                  key={`lego-bg-stud-${rIdx}-${cIdx}`}
                  style={{
                    position: 'absolute',
                    left: `${leftPct}%`,
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: studBg,
                    borderWidth: 1.5,
                    borderTopColor: studHighlight,
                    borderLeftColor: studHighlight,
                    borderBottomColor: studShadow,
                    borderRightColor: studShadow,
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      );
    }

    if (skin === 'comics') {
      // Comic panel frame border + subtle halftone corner dots
      return (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              height: totalHeight,
              borderWidth: 2,
              borderColor: '#000000',
              overflow: 'hidden',
            },
          ]}
        />
      );
    }

    if (skin === 'notebook') {
      // Classic lined notebook paper:
      // - 2 intermediate pale-blue horizontal ruled lines inside every hour block (in addition to the hour line)
      // - Vertical red margin rule line near the time gutter + binder holes
      const subLinesPerHour = 2;
      const totalSubLines = hoursCount * subLinesPerHour;
      const stepPx = pixelsPerHour / subLinesPerHour;

      return (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              height: totalHeight,
              backgroundColor: '#FAF8F2',
              overflow: 'hidden',
            },
          ]}
        >
          {/* Horizontal pale-blue ruled lines across the entire page */}
          {Array.from({ length: totalSubLines }, (_, idx) => (
            <View
              key={`nb-rule-${idx}`}
              style={{
                position: 'absolute',
                top: Math.round((idx + 0.5) * stepPx),
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: '#DCE8F2',
              }}
            />
          ))}

          {/* Double vertical red margin lines right next to the time gutter */}
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 46,
              width: 1.5,
              backgroundColor: '#E57373',
            }}
          />
          <View
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 49,
              width: 1,
              backgroundColor: 'rgba(229, 115, 115, 0.55)',
            }}
          />

          {/* Subtle notebook binder punch holes in the left gutter */}
          {[0.14, 0.5, 0.86].map((frac, hIdx) => (
            <View
              key={`nb-hole-${hIdx}`}
              style={{
                position: 'absolute',
                top: Math.round(totalHeight * frac) - 7,
                left: 6,
                width: 11,
                height: 11,
                borderRadius: 6,
                backgroundColor: '#E5E1D6',
                borderWidth: 1,
                borderColor: '#C9C3B4',
              }}
            />
          ))}
        </View>
      );
    }

    if (skin === 'papercuts') {
      // Matte layered craft cardstock background with rough fibrous paper grain texture
      const isDark = appTheme.isDark;
      return (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              height: totalHeight,
              borderTopWidth: 2,
              borderLeftWidth: 2,
              borderTopColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.08)',
              borderLeftColor: isDark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.06)',
              overflow: 'hidden',
            },
            Platform.OS === 'web' &&
              ({
                backgroundImage: WEB_PAPER_NOISE_BG_IMAGE,
                backgroundRepeat: 'repeat',
              } as any),
          ]}
        >
          {PAPER_BG_FIBERS.map((fb) => (
            <View
              key={fb.key}
              style={{
                position: 'absolute',
                top: `${fb.topPct}%`,
                left: `${fb.leftPct}%`,
                width: fb.w,
                height: fb.h,
                borderRadius: 1,
                backgroundColor: fb.isLight
                  ? `rgba(255, 252, 245, ${isDark ? fb.alpha * 0.55 : fb.alpha * 1.35})`
                  : `rgba(45, 35, 25, ${isDark ? fb.alpha * 1.4 : fb.alpha})`,
                transform: [{ rotate: fb.rot }],
              }}
            />
          ))}
        </View>
      );
    }

    return null;
  });

export interface SkinnedEventCardProps {
  skin: CalendarSkin;
  event: ScheduleEvent;
  typeLabel?: string;
  top: number;
  height: number;
  widthPct: number;
  leftPct: number;
  isHighlighted: boolean;
  isDimmed: boolean;
  isExam: boolean;
  examOutlineColor?: string;
  isTask: boolean;
  isDarkTheme: boolean;
  onPress: () => void;
}

/**
 * Wraps each scheduled event block on the calendar grid.
 * Preserves the user's chosen `event.color` as the base layer and applies transparent
 * highlight/shadow overlays, borders, and procedural decorations on top.
 */
export const SkinnedEventCard: React.FC<SkinnedEventCardProps> = ({
  skin,
  event,
  typeLabel,
  top,
  height,
  widthPct,
  leftPct,
  isHighlighted,
  isDimmed,
  isExam,
  examOutlineColor,
  isTask,
  isDarkTheme,
  onPress,
}) => {
  const baseColor = event.color || '#3B82F6';
  const resolvedExamOutlineColor = examOutlineColor || '#DC2626';
  const cardHeight = Math.max(height - 2, 22);

  const deterministicTilt = useMemo(
    () => getDeterministicTiltDeg(event.id),
    [event.id]
  );
  const useTapeInsteadOfPin = useMemo(
    () => hashString(`pin-${event.id}`) % 3 === 0,
    [event.id]
  );

  // Determine readable text colors for the card
  const { titleColor, lineColor, textShadowStyle } = useMemo(() => {
    if (skin === 'notebook') {
      // Dark pen ink over semi-transparent highlighter stroke on lined paper
      return {
        titleColor: '#14141F',
        lineColor: '#252538',
        textShadowStyle: undefined,
      };
    }
    const lightBase = isLightColor(baseColor);
    if (skin === 'comics') {
      return {
        titleColor: lightBase ? '#000000' : '#FFFFFF',
        lineColor: lightBase ? '#111827' : '#F3F4F6',
        textShadowStyle: lightBase
          ? undefined
          : {
              textShadowColor: '#000000',
              textShadowOffset: { width: 1, height: 1 },
              textShadowRadius: 1,
            },
      };
    }
    if (skin === 'corkboard') {
      return {
        titleColor: lightBase ? '#1F1610' : '#FFFFFF',
        lineColor: lightBase ? '#36271C' : '#F3F4F6',
        textShadowStyle: lightBase
          ? undefined
          : {
              textShadowColor: 'rgba(0,0,0,0.35)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 1.5,
            },
      };
    }
    return {
      titleColor: lightBase ? '#111827' : '#FFFFFF',
      lineColor: lightBase ? '#1F2937' : '#F3F4F6',
      textShadowStyle:
        skin === 'lego' && !lightBase
          ? {
              textShadowColor: 'rgba(0,0,0,0.45)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 1.5,
            }
          : undefined,
    };
  }, [skin, baseColor]);

  //Outer position style shared by all skins
  const outerPositionStyle: any = {
    position: 'absolute',
    top,
    height: cardHeight,
    width: `${widthPct}%`,
    left: `${leftPct}%`,
    opacity: isDimmed ? 0.2 : 1,
    zIndex: isHighlighted ? 12 : isExam ? 8 : isTask ? 7 : 5,
  };

  // Skin-specific inner card styles
  const getInnerCardStyle = (): any => {
    switch (skin) {
      case 'corkboard':
        return {
          flex: 1,
          backgroundColor: baseColor,
          borderRadius: 2,
          paddingHorizontal: 4,
          paddingTop: 6,
          paddingBottom: 3,
          borderWidth: 1,
          borderColor: 'rgba(0,0,0,0.18)',
          shadowColor: '#2B1604',
          shadowOffset: { width: 1, height: 3 },
          shadowOpacity: 0.4,
          shadowRadius: 3.5,
          elevation: 5,
          overflow: 'hidden',
        };

      case 'lego':
        return {
          flex: 1,
          backgroundColor: baseColor,
          borderRadius: 3,
          paddingHorizontal: 4,
          paddingVertical: 3,
          borderTopWidth: 2.5,
          borderLeftWidth: 2.5,
          borderBottomWidth: 3,
          borderRightWidth: 3,
          borderTopColor: 'rgba(255,255,255,0.45)',
          borderLeftColor: 'rgba(255,255,255,0.45)',
          borderBottomColor: 'rgba(0,0,0,0.4)',
          borderRightColor: 'rgba(0,0,0,0.4)',
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.35,
          shadowRadius: 3.5,
          elevation: 6,
          overflow: 'hidden',
        };

      case 'comics':
        return {
          flex: 1,
          backgroundColor: baseColor,
          borderRadius: 4,
          paddingHorizontal: 4,
          paddingVertical: 3,
          borderWidth: 2.5,
          borderColor: '#000000',
          marginRight: 3,
          marginBottom: 3,
          overflow: 'hidden',
        };

      case 'notebook':
        return {
          flex: 1,
          backgroundColor: hexToRgba(baseColor, 0.42),
          borderRadius: 6,
          paddingHorizontal: 5,
          paddingVertical: 3,
          borderLeftWidth: 3.5,
          borderRightWidth: 1.5,
          borderTopWidth: 0,
          borderBottomWidth: 0,
          borderLeftColor: hexToRgba(baseColor, 0.85),
          borderRightColor: hexToRgba(baseColor, 0.55),
          overflow: 'hidden',
        };

      case 'papercuts':
        return {
          flex: 1,
          backgroundColor: baseColor,
          borderRadius: 10,
          paddingHorizontal: 5,
          paddingVertical: 4,
          // Matte craft cardstock edges: no shiny/glossy white top highlight
          borderTopWidth: 1,
          borderLeftWidth: 1,
          borderRightWidth: 1,
          borderBottomWidth: 2,
          borderTopColor: 'rgba(0,0,0,0.10)',
          borderLeftColor: 'rgba(0,0,0,0.08)',
          borderRightColor: 'rgba(0,0,0,0.18)',
          borderBottomColor: 'rgba(0,0,0,0.28)',
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.45,
          shadowRadius: 12,
          elevation: 12,
          overflow: 'hidden',
        };

      case 'default':
      default:
        return {
          flex: 1,
          backgroundColor: baseColor,
          borderRadius: 5,
          paddingHorizontal: 4,
          paddingVertical: 3,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.4)',
          overflow: 'hidden',
        };
    }
  };

  const highlightOverrideStyle: any = isHighlighted
    ? {
        borderWidth: 2.5,
        borderColor:
          skin === 'notebook'
            ? '#111827'
            : isDarkTheme
            ? '#FDE047'
            : '#111827',
      }
    : isExam
    ? {
        borderWidth: 3,
        borderTopWidth: 3,
        borderBottomWidth: 3,
        borderLeftWidth: 3,
        borderRightWidth: 3,
        borderColor: resolvedExamOutlineColor,
        borderTopColor: resolvedExamOutlineColor,
        borderBottomColor: resolvedExamOutlineColor,
        borderLeftColor: resolvedExamOutlineColor,
        borderRightColor: resolvedExamOutlineColor,
      }
    : isTask
    ? {
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: skin === 'notebook' ? '#1A1A24' : '#FFFFFF',
      }
    : null;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        outerPositionStyle,
        skin === 'corkboard' && {
          transform: [{ rotate: deterministicTilt }],
          paddingHorizontal: 1,
          paddingVertical: 1,
        },
        skin === 'papercuts' && {
          paddingHorizontal: 1,
          paddingBottom: 2,
        },
      ]}
    >
      {/* COMICS SKIN: Hard Unblurred Offset Black Drop Shadow (4px right, 4px down) */}
      {skin === 'comics' && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 3.5,
            left: 3.5,
            right: 0,
            bottom: 0,
            backgroundColor: '#000000',
            borderRadius: 4,
          }}
        />
      )}

      {/* PAPERCUTS SKIN: Deeper Multi-layer Elevated Cut Paper Drop Shadow */}
      {skin === 'papercuts' && (
        <>
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 5,
              left: 3,
              right: -1,
              bottom: -3,
              backgroundColor: isDarkTheme
                ? 'rgba(0,0,0,0.42)'
                : 'rgba(35, 28, 20, 0.19)',
              borderRadius: 11,
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 3,
              left: 2,
              right: 0,
              bottom: -1,
              backgroundColor: isDarkTheme
                ? 'rgba(0,0,0,0.58)'
                : 'rgba(45, 38, 28, 0.30)',
              borderRadius: 10,
            }}
          />
        </>
      )}

      <View style={[getInnerCardStyle(), highlightOverrideStyle]}>
        {/* SKIN 1 OVERLAY: CORKBOARD STICKY NOTE (Top adhesive strip, pushpin/tape, folded corner) */}
        {skin === 'corkboard' && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Top sticky adhesive strip highlight */}
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 8,
                backgroundColor: 'rgba(255,255,255,0.14)',
              }}
            />
            {/* Centered Pushpin or Translucent Masking Tape at top edge */}
            {useTapeInsteadOfPin ? (
              <View
                style={{
                  position: 'absolute',
                  top: -2,
                  alignSelf: 'center',
                  width: 22,
                  height: 7,
                  backgroundColor: 'rgba(255, 252, 235, 0.55)',
                  borderWidth: 0.5,
                  borderColor: 'rgba(0,0,0,0.12)',
                  transform: [{ rotate: '-2deg' }],
                }}
              />
            ) : (
              <View
                style={{
                  position: 'absolute',
                  top: 1.5,
                  alignSelf: 'center',
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: '#DC2626',
                  borderWidth: 1,
                  borderColor: '#7F1D1D',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.5,
                  shadowRadius: 1,
                }}
              >
                <View
                  style={{
                    position: 'absolute',
                    top: 1,
                    left: 1.5,
                    width: 2.5,
                    height: 2.5,
                    borderRadius: 1.5,
                    backgroundColor: 'rgba(255,255,255,0.75)',
                  }}
                />
              </View>
            )}

            {/* Bottom-right folded corner triangle effect */}
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 10,
                height: 10,
                backgroundColor: 'rgba(0,0,0,0.22)',
                borderTopLeftRadius: 3,
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 0,
                height: 0,
                borderStyle: 'solid',
                borderLeftWidth: 10,
                borderBottomWidth: 10,
                borderLeftColor: 'rgba(255,255,255,0.28)',
                borderBottomColor: 'rgba(0,0,0,0.15)',
              }}
            />
          </View>
        )}

        {/* SKIN 2 OVERLAY: LEGO SMOOTH 3D PLASTIC TILE (No studs on event cards, smooth plastic sheen) */}
        {skin === 'lego' && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Subtle smooth plastic surface sheen */}
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 9,
                backgroundColor: 'rgba(255,255,255,0.10)',
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 4,
                backgroundColor: 'rgba(0,0,0,0.08)',
              }}
            />
          </View>
        )}

        {/* SKIN 3 OVERLAY: COMICS / NEO-BRUTALISM (Halftone Dot Matrix & Ink Shine) */}
        {skin === 'comics' && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Subtle comic halftone dot pattern */}
            {[5, 15, 25, 35, 45, 55, 65, 75].map((dotTop, rIdx) =>
              dotTop < cardHeight ? (
                <View
                  key={`halftone-r-${rIdx}`}
                  style={{
                    position: 'absolute',
                    top: dotTop,
                    left: rIdx % 2 === 0 ? 4 : 9,
                    right: 2,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  {[0, 1, 2, 3, 4].map((cIdx) => (
                    <View
                      key={`ht-d-${rIdx}-${cIdx}`}
                      style={{
                        width: 3,
                        height: 3,
                        borderRadius: 1.5,
                        backgroundColor: 'rgba(0,0,0,0.11)',
                      }}
                    />
                  ))}
                </View>
              ) : null
            )}
            {/* Top-left comic panel highlight bar */}
            <View
              style={{
                position: 'absolute',
                top: 2,
                left: 3,
                right: 12,
                height: 2,
                backgroundColor: 'rgba(255,255,255,0.45)',
                borderRadius: 1,
              }}
            />
          </View>
        )}

        {/* SKIN 4 OVERLAY: NOTEBOOK HIGHLIGHTER (Highlighter Marker Stroke Texture) */}
        {skin === 'notebook' && (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {/* Top & bottom organic highlighter chisel edge */}
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 2.5,
                backgroundColor: hexToRgba(baseColor, 0.25),
              }}
            />
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                height: 2.5,
                backgroundColor: hexToRgba(baseColor, 0.32),
              }}
            />
          </View>
        )}

        {/* SKIN 5 OVERLAY: PAPERCUTS (Rough Fibrous Matte Craft Cardstock Texture — No Glossy Top Edge) */}
        {skin === 'papercuts' && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              Platform.OS === 'web' &&
                ({
                  backgroundImage: WEB_PAPER_NOISE_BG_IMAGE,
                  backgroundRepeat: 'repeat',
                } as any),
            ]}
          >
            {PAPER_CARD_GRAIN.map((gr) => (
              <View
                key={gr.key}
                style={{
                  position: 'absolute',
                  top: `${gr.topPct}%`,
                  left: `${gr.leftPct}%`,
                  width: gr.w,
                  height: gr.h,
                  borderRadius: 1,
                  backgroundColor: gr.color,
                  transform: [{ rotate: gr.rot }],
                }}
              />
            ))}
          </View>
        )}

        {/* EVENT TEXT CONTENT (4-Line Format) */}
        <Text
          style={[
            styles.eventTitle,
            { color: titleColor },
            skin === 'comics' && styles.comicsTitleFont,
            skin === 'notebook' && styles.notebookTitleFont,
            textShadowStyle,
          ]}
          numberOfLines={1}
        >
          {event.title}
        </Text>
        <Text
          style={[
            styles.eventLine,
            { color: lineColor },
            skin === 'comics' && styles.comicsLineFont,
            skin === 'notebook' && styles.notebookLineFont,
            textShadowStyle,
          ]}
          numberOfLines={1}
        >
          {typeLabel || event.type}
        </Text>
        <Text
          style={[
            styles.eventLine,
            { color: lineColor },
            skin === 'comics' && styles.comicsLineFont,
            skin === 'notebook' && styles.notebookLineFont,
            textShadowStyle,
          ]}
          numberOfLines={1}
        >
          {event.lecturer || '—'}
        </Text>
        <Text
          style={[
            styles.eventLine,
            { color: lineColor },
            skin === 'comics' && styles.comicsLineFont,
            skin === 'notebook' && styles.notebookLineFont,
            textShadowStyle,
          ]}
          numberOfLines={1}
        >
          {event.location || '—'}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

/**
 * Compact visual preview chip rendered inside the Settings "Calendar Skin" selector.
 */
export const CalendarSkinPreviewChip: React.FC<{
  option: (typeof CALENDAR_SKIN_OPTIONS)[0];
  isSelected: boolean;
  isDark: boolean;
  sampleColor: string;
  onSelect: () => void;
}> = ({ option, isSelected, isDark, sampleColor, onSelect }) => {
  const renderMiniSwatch = () => {
    switch (option.id) {
      case 'corkboard':
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: '#C69363',
                borderColor: '#6D431F',
                borderWidth: 1.5,
              },
            ]}
          >
            <View
              style={{
                width: 24,
                height: 15,
                backgroundColor: sampleColor,
                borderRadius: 1.5,
                transform: [{ rotate: '-4deg' }],
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: '#DC2626',
                  marginTop: 1,
                }}
              />
            </View>
          </View>
        );

      case 'lego':
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: isDark ? '#1A202C' : '#E2E7F0',
                borderColor: isDark ? '#334155' : '#94A3B8',
              },
            ]}
          >
            {/* Baseplate studs behind smooth 3D Lego tile */}
            <View
              style={[
                styles.miniLegoStud,
                { position: 'absolute', top: 2, left: 3 },
              ]}
            />
            <View
              style={[
                styles.miniLegoStud,
                { position: 'absolute', bottom: 2, right: 3 },
              ]}
            />
            <View
              style={{
                width: 24,
                height: 15,
                backgroundColor: sampleColor,
                borderRadius: 2.5,
                borderTopWidth: 2,
                borderLeftWidth: 2,
                borderBottomWidth: 2.5,
                borderRightWidth: 2.5,
                borderTopColor: 'rgba(255,255,255,0.52)',
                borderLeftColor: 'rgba(255,255,255,0.52)',
                borderBottomColor: 'rgba(0,0,0,0.42)',
                borderRightColor: 'rgba(0,0,0,0.42)',
              }}
            />
          </View>
        );

      case 'comics':
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: '#FFFDF5',
                borderColor: '#000000',
                borderWidth: 1.5,
              },
            ]}
          >
            <View style={{ position: 'relative' }}>
              <View
                style={{
                  position: 'absolute',
                  top: 2,
                  left: 2,
                  width: 24,
                  height: 14,
                  backgroundColor: '#000000',
                  borderRadius: 2,
                }}
              />
              <View
                style={{
                  width: 24,
                  height: 14,
                  backgroundColor: sampleColor,
                  borderRadius: 2,
                  borderWidth: 1.5,
                  borderColor: '#000000',
                }}
              />
            </View>
          </View>
        );

      case 'notebook':
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: '#FAF8F2',
                borderColor: '#B6CDE0',
                overflow: 'hidden',
              },
            ]}
          >
            <View
              style={{
                position: 'absolute',
                top: 6,
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: '#CBDCEB',
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 12,
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: '#CBDCEB',
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 18,
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: '#CBDCEB',
              }}
            />
            <View
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                left: 6,
                width: 1,
                backgroundColor: '#E57373',
              }}
            />
            <View
              style={{
                width: 24,
                height: 12,
                backgroundColor: hexToRgba(sampleColor, 0.48),
                borderRadius: 4,
                borderLeftWidth: 2.5,
                borderLeftColor: sampleColor,
              }}
            />
          </View>
        );

      case 'papercuts':
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: isDark ? '#1E1F26' : '#EFECE6',
                borderColor: isDark ? '#343744' : '#CFC9BE',
              },
            ]}
          >
            <View style={{ position: 'relative' }}>
              <View
                style={{
                  position: 'absolute',
                  top: 2.5,
                  left: 1.5,
                  width: 25,
                  height: 15,
                  backgroundColor: 'rgba(0,0,0,0.34)',
                  borderRadius: 6,
                }}
              />
              <View
                style={{
                  width: 25,
                  height: 15,
                  backgroundColor: sampleColor,
                  borderRadius: 6,
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.18)',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 3 },
                  shadowOpacity: 0.4,
                  shadowRadius: 4,
                  elevation: 6,
                }}
              />
            </View>
          </View>
        );

      case 'default':
      default:
        return (
          <View
            style={[
              styles.swatchBox,
              {
                backgroundColor: isDark ? '#12141C' : '#F9FAFB',
                borderColor: isDark ? '#2E3446' : '#D1D5DB',
              },
            ]}
          >
            <View
              style={{
                width: 24,
                height: 14,
                backgroundColor: sampleColor,
                borderRadius: 3,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.45)',
              }}
            />
          </View>
        );
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onSelect}
      style={[
        styles.skinChip,
        {
          backgroundColor: isDark ? '#1E2434' : '#F1F5F9',
          borderColor: isSelected
            ? '#3B82F6'
            : isDark
            ? '#2E3548'
            : '#CBD5E1',
        },
        isSelected && styles.skinChipSelected,
      ]}
    >
      {renderMiniSwatch()}
      <View style={styles.skinChipTextCol}>
        <Text
          style={[
            styles.skinChipTitle,
            { color: isDark ? '#F9FAFB' : '#111827' },
            isSelected && { color: isDark ? '#93C5FD' : '#1D4ED8' },
          ]}
          numberOfLines={1}
        >
          {option.label}
        </Text>
        <Text
          style={[
            styles.skinChipSubtitle,
            { color: isDark ? '#9CA3AF' : '#64748B' },
          ]}
          numberOfLines={1}
        >
          {option.subtitle}
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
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
  comicsTitleFont: {
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  comicsLineFont: {
    fontWeight: '800',
  },
  notebookTitleFont: {
    fontWeight: '800',
    fontStyle: Platform.OS === 'ios' ? 'italic' : 'normal',
  },
  notebookLineFont: {
    fontWeight: '600',
  },
  swatchBox: {
    width: 36,
    height: 26,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniLegoStud: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.6)',
    borderLeftColor: 'rgba(255,255,255,0.6)',
    borderBottomColor: 'rgba(0,0,0,0.4)',
    borderRightColor: 'rgba(0,0,0,0.4)',
  },
  skinChip: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  skinChipSelected: {
    borderWidth: 2,
    backgroundColor: 'rgba(37, 99, 235, 0.14)',
  },
  skinChipTextCol: {
    flex: 1,
  },
  skinChipTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  skinChipSubtitle: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
});
