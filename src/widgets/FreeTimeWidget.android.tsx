'use no memo';
// src/widgets/FreeTimeWidget.android.tsx
import React from 'react';
import { FlexWidget, SvgWidget } from 'react-native-android-widget';
import {
  DEFAULT_PRIMARY_COLOR,
  adjustHexLightness,
  isLightColor,
  normalizeHexColor,
} from '../utils/colorPalette';

export interface FreeTimeWidgetProps {
  /**
   * True when BOTH:
   * (1) there is a free time gap within the next `freeTimeDuration` hours, AND
   * (2) there is at least one tracked-course session starting within the next `freeTimeDuration` hours.
   */
  hasFreeTime: boolean;
  primaryColor?: string;
}

/**
 * Generates an SVG string of the circular Free Time clock button icon matching
 * the in-app Floating Free Time button, styled with the user's `primaryColor`.
 * When `hasFreeTime` is false, renders a desaturated / faded grayscale state.
 */
function buildFreeTimeClockSvg(
  hasFreeTime: boolean,
  primaryHex: string
): string {
  const primaryLight = isLightColor(primaryHex);
  const outerBg = hasFreeTime ? primaryHex : '#262A30';
  const outerStroke = hasFreeTime
    ? adjustHexLightness(primaryHex, primaryLight ? -0.22 : 0.25)
    : '#6B7280';
  const faceFill = hasFreeTime ? '#EFF6FF' : '#9CA3AF';
  const bezelStroke = hasFreeTime ? '#60A5FA' : '#6B7280';
  const handColor = hasFreeTime ? '#1D4ED8' : '#4B5563';
  const tickColor = hasFreeTime ? '#93C5FD' : '#6B7280';
  const overallOpacity = hasFreeTime ? '1.0' : '0.45';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <g opacity="${overallOpacity}">
      <circle cx="32" cy="32" r="29" fill="${outerBg}" stroke="${outerStroke}" stroke-width="3.5" />
      <circle cx="32" cy="32" r="18" fill="${faceFill}" stroke="${bezelStroke}" stroke-width="2.2" />
      <line x1="32" y1="16.5" x2="32" y2="19" stroke="${tickColor}" stroke-width="2" stroke-linecap="round" />
      <line x1="32" y1="45" x2="32" y2="47.5" stroke="${tickColor}" stroke-width="2" stroke-linecap="round" />
      <line x1="16.5" y1="32" x2="19" y2="32" stroke="${tickColor}" stroke-width="2" stroke-linecap="round" />
      <line x1="45" y1="32" x2="47.5" y2="32" stroke="${tickColor}" stroke-width="2" stroke-linecap="round" />
      <line x1="32" y1="32" x2="32" y2="21.5" stroke="${handColor}" stroke-width="2.8" stroke-linecap="round" />
      <line x1="32" y1="32" x2="40.5" y2="32" stroke="${handColor}" stroke-width="2.8" stroke-linecap="round" />
      <circle cx="32" cy="32" r="2.4" fill="${handColor}" />
    </g>
  </svg>`;
}

export function FreeTimeWidget({
  hasFreeTime,
  primaryColor,
}: FreeTimeWidgetProps) {
  const safePrimary = (
    (primaryColor && normalizeHexColor(primaryColor)) ||
    DEFAULT_PRIMARY_COLOR
  ) as `#${string}`;
  const svgString = buildFreeTimeClockSvg(hasFreeTime, safePrimary);

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'meatspoon://free-time' }}
      accessibilityLabel="MeatSpoon Free Time Finder"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: hasFreeTime ? safePrimary : '#262A30',
        borderRadius: 28,
        padding: 2,
      }}
    >
      <SvgWidget
        svg={svgString}
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'meatspoon://free-time' }}
        style={{
          width: 48,
          height: 48,
        }}
      />
    </FlexWidget>
  );
}
