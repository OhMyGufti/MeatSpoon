'use no memo';
// src/widgets/DailyScheduleWidget.android.tsx
import React from 'react';
import {
  FlexWidget,
  ListWidget,
  OverlapWidget,
  SvgWidget,
  TextWidget,
} from 'react-native-android-widget';
import type {
  AndroidWidgetSnapshot,
  WidgetTimelineListItem,
} from './widgetDataHelper.android';
import type { CalendarSkin } from '../components/CalendarSkins';
import { isLightColor } from '../utils/colorPalette';

export interface DailyScheduleWidgetProps {
  snapshot: AndroidWidgetSnapshot;
  widgetHeightDp?: number;
}

const TIME_AXIS_WIDTH = 34;
const PIXELS_PER_HOUR_WIDGET = 54;
const MIN_CARD_HEIGHT = 60;

function toHexWithAlpha(hex: `#${string}`, alphaHex: string): `#${string}` {
  const clean = (hex || '#2563EB').replace(/^#/, '').slice(0, 6);
  return `#${clean}${alphaHex}` as `#${string}`;
}

/**
 * Builds a lightweight SVG background pattern string for the active `calendarSkin`.
 */
export function buildWidgetSkinBackgroundSvg(
  skin: CalendarSkin,
  isDark: boolean
): string | null {
  if (skin === 'corkboard') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" width="100%" height="100%">
      <circle cx="22" cy="18" r="2.2" fill="#6D431F" fill-opacity="0.28"/>
      <circle cx="68" cy="34" r="1.8" fill="#F5D0A9" fill-opacity="0.26"/>
      <circle cx="132" cy="24" r="2.5" fill="#5C3614" fill-opacity="0.24"/>
      <circle cx="176" cy="48" r="1.9" fill="#F5D0A9" fill-opacity="0.25"/>
      <circle cx="42" cy="76" r="2.1" fill="#5C3614" fill-opacity="0.25"/>
      <circle cx="105" cy="88" r="2.4" fill="#F5D0A9" fill-opacity="0.24"/>
      <circle cx="158" cy="102" r="2.0" fill="#6D431F" fill-opacity="0.28"/>
      <circle cx="28" cy="134" r="2.3" fill="#F5D0A9" fill-opacity="0.24"/>
      <circle cx="88" cy="146" r="2.1" fill="#5C3614" fill-opacity="0.26"/>
      <circle cx="144" cy="162" r="2.5" fill="#F5D0A9" fill-opacity="0.24"/>
      <circle cx="52" cy="198" r="2.2" fill="#6D431F" fill-opacity="0.27"/>
      <circle cx="118" cy="212" r="1.9" fill="#5C3614" fill-opacity="0.25"/>
      <circle cx="172" cy="228" r="2.3" fill="#F5D0A9" fill-opacity="0.25"/>
      <circle cx="34" cy="254" r="2.0" fill="#5C3614" fill-opacity="0.25"/>
      <circle cx="138" cy="264" r="2.2" fill="#6D431F" fill-opacity="0.26"/>
    </svg>`;
  }

  if (skin === 'lego') {
    const strokeCol = isDark ? '#FFFFFF' : '#475569';
    const strokeOp = isDark ? '0.16' : '0.20';
    const fillCol = isDark ? '#FFFFFF' : '#0F172A';
    const fillOp = isDark ? '0.04' : '0.04';
    const rows = [24, 60, 96, 132, 168, 204, 240];
    const cols = [24, 62, 100, 138, 176];
    const circles = rows
      .map((cy) =>
        cols
          .map(
            (cx) =>
              `<circle cx="${cx}" cy="${cy}" r="6" fill="${fillCol}" fill-opacity="${fillOp}" stroke="${strokeCol}" stroke-width="1.3" stroke-opacity="${strokeOp}"/>`
          )
          .join('')
      )
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 264" width="100%" height="100%">${circles}</svg>`;
  }

  if (skin === 'notebook') {
    const lines = [
      18, 36, 54, 72, 90, 108, 126, 144, 162, 180, 198, 216, 234, 252,
    ]
      .map(
        (y) =>
          `<line x1="0" y1="${y}" x2="220" y2="${y}" stroke="#CBDCEB" stroke-width="1"/>`
      )
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 270" width="100%" height="100%">
      ${lines}
      <line x1="26" y1="0" x2="26" y2="270" stroke="#E57373" stroke-width="1.4" stroke-opacity="0.85"/>
      <line x1="29" y1="0" x2="29" y2="270" stroke="#E57373" stroke-width="0.8" stroke-opacity="0.45"/>
    </svg>`;
  }

  if (skin === 'papercuts') {
    const speckDark = isDark ? '#000000' : '#2D2319';
    const speckLight = '#FFFDF9';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" width="100%" height="100%">
      <rect x="18" y="22" width="7" height="1.2" fill="${speckDark}" fill-opacity="0.16"/>
      <rect x="74" y="38" width="6" height="1.2" fill="${speckLight}" fill-opacity="0.18"/>
      <rect x="142" y="28" width="8" height="1.2" fill="${speckDark}" fill-opacity="0.15"/>
      <rect x="36" y="74" width="6" height="1.2" fill="${speckLight}" fill-opacity="0.17"/>
      <rect x="112" y="88" width="8" height="1.2" fill="${speckDark}" fill-opacity="0.16"/>
      <rect x="164" y="112" width="6" height="1.2" fill="${speckLight}" fill-opacity="0.17"/>
      <rect x="28" y="144" width="7" height="1.2" fill="${speckDark}" fill-opacity="0.16"/>
      <rect x="94" y="162" width="8" height="1.2" fill="${speckLight}" fill-opacity="0.18"/>
      <rect x="152" y="186" width="7" height="1.2" fill="${speckDark}" fill-opacity="0.16"/>
      <rect x="48" y="218" width="8" height="1.2" fill="${speckLight}" fill-opacity="0.17"/>
      <rect x="128" y="236" width="7" height="1.2" fill="${speckDark}" fill-opacity="0.15"/>
    </svg>`;
  }

  return null;
}

/**
 * Renders the clean gray timeline indicator (dot + horizontal gray line, NO time text).
 */
function renderCleanGrayTimelineBar() {
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <FlexWidget
        style={{
          width: 7,
          height: 7,
          borderRadius: 3.5,
          backgroundColor: '#D1D5DB',
        }}
      />
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 2,
          backgroundColor: '#9CA3AF',
        }}
      />
    </FlexWidget>
  );
}

/**
 * Renders a visual spacer row between two non-consecutive events (with optional gray timeline inside if `now` falls in the gap).
 */
function renderGapSpacerRow(
  item: Extract<WidgetTimelineListItem, { kind: 'gap' }>,
  idx: number,
  showTimeAxis: boolean,
  rowBg: `#${string}`,
  mutedColor: `#${string}`,
  explicitGapHeightDp?: number
) {
  const gapHeight =
    typeof explicitGapHeightDp === 'number'
      ? Math.max(10, Math.round(explicitGapHeightDp))
      : Math.max(16, Math.min(28, Math.round(14 + item.durationHours * 4)));

  const hasNowInGap = typeof item.nowProgress === 'number';
  const nowTopOffset = hasNowInGap
    ? Math.max(
        2,
        Math.min(
          Math.max(2, gapHeight - 7),
          Math.round((item.nowProgress || 0.5) * (gapHeight - 7))
        )
      )
    : 0;

  const gapBody = hasNowInGap ? (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: gapHeight,
        flexDirection: 'column',
      }}
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          height: nowTopOffset,
        }}
      />
      {renderCleanGrayTimelineBar()}
    </FlexWidget>
  ) : (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: gapHeight,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <FlexWidget
        style={{
          width: 18,
          height: 2,
          borderRadius: 1,
          backgroundColor: mutedColor,
        }}
      />
    </FlexWidget>
  );

  if (!showTimeAxis) {
    return (
      <FlexWidget
        key={`gap-${idx}`}
        clickAction="OPEN_APP"
        style={{
          width: 'match_parent',
          height: gapHeight,
          backgroundColor: rowBg,
        }}
      >
        {gapBody}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      key={`gap-${idx}`}
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        height: gapHeight,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: rowBg,
      }}
    >
      <FlexWidget
        style={{
          width: TIME_AXIS_WIDTH,
          height: gapHeight,
        }}
      />
      <FlexWidget
        style={{
          flex: 1,
          width: 'match_parent',
          height: gapHeight,
        }}
      >
        {gapBody}
      </FlexWidget>
    </FlexWidget>
  );
}

function renderEventItemRow(
  item: Extract<WidgetTimelineListItem, { kind: 'event' }>,
  idx: number,
  showTimeAxis: boolean,
  rowBg: `#${string}`,
  mutedColor: `#${string}`,
  calendarSkin: CalendarSkin,
  examOutlineColor: `#${string}`,
  explicitCardHeightDp?: number,
  rowPaddingVertical = 2
) {
  const { event, color, timeRangeLabel, ongoingProgress, axisHourLabels } =
    item;
  const durationHours = Math.max(0.5, event.endHour - event.startHour);
  const cardHeight =
    typeof explicitCardHeightDp === 'number'
      ? Math.max(28, Math.round(explicitCardHeightDp))
      : Math.max(
          MIN_CARD_HEIGHT,
          Math.round(durationHours * PIXELS_PER_HOUR_WIDGET)
        );

  const isCompactFitCard = cardHeight < 48;
  const isVeryCompactFitCard = cardHeight < 34;

  const subLine = [
    event.type,
    event.location && event.location !== '—' ? event.location : null,
  ]
    .filter(Boolean)
    .join(' • ');

  const baseHex = color || '#2563EB';
  const isNotebook = calendarSkin === 'notebook';
  const lightBase = isLightColor(baseHex);

  const titleTextColor: `#${string}` = isNotebook
    ? '#1A1A24'
    : lightBase
    ? '#111827'
    : '#FFFFFF';
  const timeTextColor: `#${string}` = isNotebook
    ? '#252538'
    : lightBase
    ? '#1F2937'
    : '#F3F4F6';
  const subTextColor: `#${string}` = isNotebook
    ? '#323248'
    : lightBase
    ? '#374151'
    : '#E5E7EB';

  // Build compact, lightweight skin-specific FlexWidget card style (no vertical padding bloat)
  const getSkinnedCardStyle = (): any => {
    const examBorderOverride =
      event.type === 'Exam'
        ? {
            borderTopWidth: 2,
            borderBottomWidth: 2,
            borderLeftWidth: 2,
            borderRightWidth: 2,
            borderTopColor: examOutlineColor,
            borderBottomColor: examOutlineColor,
            borderLeftColor: examOutlineColor,
            borderRightColor: examOutlineColor,
            borderColor: examOutlineColor,
          }
        : null;

    const common = {
      width: 'match_parent' as const,
      height: cardHeight,
      flexDirection: 'column' as const,
      justifyContent: 'center' as const,
      paddingHorizontal: isCompactFitCard ? 6 : 7,
      paddingVertical: isVeryCompactFitCard ? 0 : isCompactFitCard ? 1 : 2,
    };

    if (calendarSkin === 'corkboard') {
      return {
        ...common,
        backgroundColor: baseHex,
        borderRadius: 2,
        borderBottomWidth: 2,
        borderRightWidth: 2,
        borderBottomColor: '#2B160466',
        borderRightColor: '#2B160455',
        ...(examBorderOverride || {}),
      };
    }

    if (calendarSkin === 'lego') {
      return {
        ...common,
        backgroundColor: baseHex,
        borderRadius: 3,
        borderTopWidth: 1.5,
        borderLeftWidth: 1.5,
        borderBottomWidth: 2,
        borderRightWidth: 2,
        borderTopColor: '#FFFFFF73',
        borderLeftColor: '#FFFFFF73',
        borderBottomColor: '#00000066',
        borderRightColor: '#00000066',
        ...(examBorderOverride || {}),
      };
    }

    if (calendarSkin === 'comics') {
      return {
        ...common,
        backgroundColor: baseHex,
        borderRadius: 4,
        borderTopWidth: 1.5,
        borderLeftWidth: 1.5,
        borderBottomWidth: 3,
        borderRightWidth: 3,
        borderColor: '#000000',
        ...(examBorderOverride || {}),
      };
    }

    if (calendarSkin === 'notebook') {
      return {
        ...common,
        backgroundColor: toHexWithAlpha(baseHex, '66'),
        borderRadius: 6,
        borderLeftWidth: 3,
        borderRightWidth: 1,
        borderLeftColor: baseHex,
        borderRightColor: toHexWithAlpha(baseHex, '99'),
        ...(examBorderOverride || {}),
      };
    }

    if (calendarSkin === 'papercuts') {
      return {
        ...common,
        backgroundColor: baseHex,
        borderRadius: isCompactFitCard ? 6 : 8,
        borderBottomWidth: 2.5,
        borderRightWidth: 2,
        borderBottomColor: '#00000066',
        borderRightColor: '#0000004D',
        ...(examBorderOverride || {}),
      };
    }

    return {
      ...common,
      backgroundColor: baseHex,
      borderRadius: isCompactFitCard ? 6 : 8,
      ...(examBorderOverride || {}),
    };
  };

  const baseEventCardBody = (
    <FlexWidget clickAction="OPEN_APP" style={getSkinnedCardStyle()}>
      <TextWidget
        text={
          isVeryCompactFitCard
            ? `${timeRangeLabel} • ${event.title || 'Class'}`
            : timeRangeLabel
        }
        maxLines={1}
        truncate="END"
        style={{
          color: timeTextColor,
          fontSize: isCompactFitCard ? 8 : 8.5,
          fontWeight: 'bold',
        }}
      />
      {!isVeryCompactFitCard && (
        <TextWidget
          text={event.title || 'Class'}
          maxLines={1}
          truncate="END"
          style={{
            color: titleTextColor,
            fontSize: isCompactFitCard ? 9.5 : 10.5,
            fontWeight: 'bold',
          }}
        />
      )}
      {!isCompactFitCard && (
        <TextWidget
          text={subLine || event.lecturer || '—'}
          maxLines={1}
          truncate="END"
          style={{
            color: subTextColor,
            fontSize: 9,
          }}
        />
      )}
    </FlexWidget>
  );

  // For corkboard, overlay a tiny 5dp pushpin at top-center via OverlapWidget so it adds zero vertical layout bloat
  const eventCardBody =
    calendarSkin === 'corkboard' && !isCompactFitCard ? (
      <OverlapWidget
        clickAction="OPEN_APP"
        style={{
          width: 'match_parent',
          height: cardHeight,
        }}
      >
        {baseEventCardBody}
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            justifyContent: 'center',
            paddingTop: 2,
          }}
        >
          <FlexWidget
            style={{
              width: 5,
              height: 5,
              borderRadius: 2.5,
              backgroundColor: '#DC2626',
              borderWidth: 0.75,
              borderColor: '#7F1D1D',
            }}
          />
        </FlexWidget>
      </OverlapWidget>
    ) : (
      baseEventCardBody
    );

  // If `now` is inside this ongoing event, overlay the gray timeline bar across the card via OverlapWidget
  const cardWithOptionalOverlay =
    typeof ongoingProgress === 'number' ? (
      <OverlapWidget
        clickAction="OPEN_APP"
        style={{
          width: 'match_parent',
          height: cardHeight,
        }}
      >
        {eventCardBody}
        <FlexWidget
          style={{
            width: 'match_parent',
            height: cardHeight,
            flexDirection: 'column',
          }}
        >
          <FlexWidget
            style={{
              width: 'match_parent',
              height: Math.max(
                3,
                Math.min(
                  Math.max(3, cardHeight - 7),
                  Math.round(ongoingProgress * cardHeight)
                )
              ),
            }}
          />
          {renderCleanGrayTimelineBar()}
        </FlexWidget>
      </OverlapWidget>
    ) : (
      eventCardBody
    );

  const visibleAxisLabels =
    isCompactFitCard && axisHourLabels.length > 1
      ? [axisHourLabels[0]]
      : axisHourLabels;

  if (!showTimeAxis) {
    return (
      <FlexWidget
        key={`ev-${event.id}-${idx}`}
        clickAction="OPEN_APP"
        style={{
          width: 'match_parent',
          paddingVertical: rowPaddingVertical,
          backgroundColor: rowBg,
        }}
      >
        {cardWithOptionalOverlay}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget
      key={`ev-${event.id}-${idx}`}
      clickAction="OPEN_APP"
      style={{
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: rowPaddingVertical,
        backgroundColor: rowBg,
      }}
    >
      {/* Slim Left Side Time Axis Column */}
      <FlexWidget
        style={{
          width: TIME_AXIS_WIDTH,
          height: cardHeight,
          flexDirection: 'column',
          justifyContent:
            visibleAxisLabels.length > 1 ? 'space-between' : 'flex-start',
          paddingTop: 2,
          paddingBottom: 2,
          paddingRight: 4,
        }}
      >
        {visibleAxisLabels.map((lbl, hIdx) => (
          <TextWidget
            key={`ax-${idx}-${hIdx}`}
            text={lbl}
            maxLines={1}
            style={{
              color: mutedColor,
              fontSize: 8.5,
              fontWeight: 'bold',
            }}
          />
        ))}
      </FlexWidget>

      {/* Right Event Card Column */}
      <FlexWidget
        style={{
          flex: 1,
          width: 'match_parent',
          height: cardHeight,
        }}
      >
        {cardWithOptionalOverlay}
      </FlexWidget>
    </FlexWidget>
  );
}

/**
 * Computes fitted item heights when `widgetFitToLength` is enabled so all of today's
 * events, gaps, and timeline rows fit inside the available widget height without scrolling.
 */
function computeFittedItemHeights(
  timelineItems: WidgetTimelineListItem[],
  widgetHeightDp: number,
  pinnedTasksCount: number
): number[] {
  const effectiveTotalH =
    widgetHeightDp && widgetHeightDp > 80 ? widgetHeightDp : 240;
  const outerPad = 16; // 8 top + 8 bottom
  const headerBarH = 31; // header height + marginBottom
  const visiblePinnedCount = Math.min(3, pinnedTasksCount);
  const pinnedBarH =
    visiblePinnedCount > 0 ? visiblePinnedCount * 19 + 6 : 0;

  const availableBodyH = Math.max(
    80,
    effectiveTotalH - outerPad - headerBarH - pinnedBarH
  );

  let fixedReservedH = 0;
  const rawWeights: number[] = [];

  for (const item of timelineItems) {
    if (item.kind === 'now') {
      fixedReservedH += 11;
      rawWeights.push(0);
    } else if (item.kind === 'gap') {
      const gapW = Math.max(0.28, Math.min(0.85, item.durationHours * 0.3));
      rawWeights.push(gapW);
    } else {
      fixedReservedH += 2;
      const dur = Math.max(0.75, item.event.endHour - item.event.startHour);
      rawWeights.push(dur);
    }
  }

  const distributableH = Math.max(48, availableBodyH - fixedReservedH);
  const totalWeight = rawWeights.reduce((acc, w) => acc + w, 0) || 1;

  return timelineItems.map((item, idx) => {
    if (item.kind === 'now') {
      return 11;
    }
    const share = (rawWeights[idx] / totalWeight) * distributableH;
    if (item.kind === 'gap') {
      return Math.max(10, Math.min(26, Math.round(share)));
    }
    return Math.max(28, Math.round(share));
  });
}

export function DailyScheduleWidget({
  snapshot,
  widgetHeightDp = 240,
}: DailyScheduleWidgetProps) {
  const dayHeaderLabel = snapshot?.dayHeaderLabel || 'Today';
  const dueCountLabel = snapshot?.dueCountLabel || 'MeatSpoon';
  const emptyTitleText =
    snapshot?.emptyTitleText || 'No classes scheduled today';
  const emptySubText = snapshot?.emptySubText || 'Tap to open MeatSpoon';
  const pinnedTodayTasks = Array.isArray(snapshot?.pinnedTodayTasks)
    ? snapshot.pinnedTodayTasks
    : [];
  const timelineItems = Array.isArray(snapshot?.timelineItems)
    ? snapshot.timelineItems
    : [];
  const showTimeAxis = Boolean(snapshot?.widgetShowTimeAxis);
  const fitToLength = Boolean(snapshot?.widgetFitToLength);
  const calendarSkin: CalendarSkin = snapshot?.calendarSkin || 'default';
  const isDarkWidget =
    snapshot?.isDarkWidget !== undefined ? snapshot.isDarkWidget : true;
  const hasEvents = timelineItems.some((item) => item.kind === 'event');

  const headerBgColor = snapshot?.headerBgColor || '#111827';
  const headerTextColor = snapshot?.headerTextColor || '#F9FAFB';
  const headerSubTextColor = snapshot?.headerSubTextColor || '#93C5FD';
  const surfaceBg = snapshot?.widgetSurfaceBg || '#161923';
  const emptyCardBg = snapshot?.widgetEmptyCardBg || '#1E2230';
  const bodyTextColor = snapshot?.widgetBodyTextColor || '#E5E7EB';
  const mutedTextColor = snapshot?.widgetMutedTextColor || '#9CA3AF';

  const skinBgSvg = buildWidgetSkinBackgroundSvg(calendarSkin, isDarkWidget);
  // When an SVG background is active in fit-to-length or empty mode, keep inner row backgrounds transparent so the SVG texture shows through
  const rowBg: `#${string}` =
    skinBgSvg && fitToLength ? ('#00000000' as `#${string}`) : surfaceBg;

  const fittedHeights =
    fitToLength && hasEvents
      ? computeFittedItemHeights(
          timelineItems,
          widgetHeightDp,
          pinnedTodayTasks.length
        )
      : null;

  const renderTimelineItem = (item: WidgetTimelineListItem, idx: number) => {
    if (item.kind === 'now') {
      return (
        <FlexWidget
          key={`timeline-now-${idx}`}
          clickAction="OPEN_APP"
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: fitToLength ? 2 : 4,
            backgroundColor: rowBg,
          }}
        >
          {showTimeAxis && (
            <FlexWidget
              style={{
                width: TIME_AXIS_WIDTH,
                height: 7,
              }}
            />
          )}
          <FlexWidget
            style={{
              flex: 1,
              width: 'match_parent',
            }}
          >
            {renderCleanGrayTimelineBar()}
          </FlexWidget>
        </FlexWidget>
      );
    }

    if (item.kind === 'gap') {
      return renderGapSpacerRow(
        item,
        idx,
        showTimeAxis,
        rowBg,
        mutedTextColor,
        fittedHeights ? fittedHeights[idx] : undefined
      );
    }

    return renderEventItemRow(
      item,
      idx,
      showTimeAxis,
      rowBg,
      mutedTextColor,
      calendarSkin,
      snapshot.examOutlineColor || ('#DC2626' as `#${string}`),
      fittedHeights ? fittedHeights[idx] : undefined,
      fitToLength ? 1 : 2
    );
  };

  const widgetContent = (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        padding: 8,
      }}
    >
      {/* Top Header Bar (Styled with Primary App Color) */}
      <FlexWidget
        clickAction="OPEN_APP"
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: headerBgColor,
          borderRadius: calendarSkin === 'comics' ? 4 : 8,
          borderWidth: calendarSkin === 'comics' ? 2 : 0,
          borderColor: '#000000',
          paddingHorizontal: 8,
          paddingVertical: 5,
          marginBottom: 5,
        }}
      >
        <TextWidget
          text={`🥄 ${dayHeaderLabel}`}
          maxLines={1}
          truncate="END"
          style={{
            color: headerTextColor,
            fontSize: 12,
            fontWeight: 'bold',
          }}
        />
        <TextWidget
          text={dueCountLabel}
          maxLines={1}
          style={{
            color: headerSubTextColor,
            fontSize: 10,
            fontWeight: 'bold',
          }}
        />
      </FlexWidget>

      {/* Top Pinned Tasks Bar (Non-Scrolling) */}
      {pinnedTodayTasks.length > 0 && (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            width: 'match_parent',
            flexDirection: 'column',
            marginBottom: 5,
            flexGap: 3,
            flexGapColor: surfaceBg,
          }}
        >
          {pinnedTodayTasks.slice(0, 3).map((tsk) => (
            <FlexWidget
              key={`pin-tsk-${tsk.id}`}
              clickAction="OPEN_APP"
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor:
                  calendarSkin === 'notebook'
                    ? toHexWithAlpha(tsk.color || '#2563EB', '66')
                    : tsk.color || '#2563EB',
                borderRadius: calendarSkin === 'corkboard' ? 2 : 6,
                borderWidth: calendarSkin === 'comics' ? 1.5 : 0,
                borderColor: '#000000',
                paddingHorizontal: 6,
                paddingVertical: 3,
              }}
            >
              <TextWidget
                text={`📌 ${tsk.title}`}
                maxLines={1}
                truncate="END"
                style={{
                  color: calendarSkin === 'notebook' ? '#1A1A24' : '#FFFFFF',
                  fontSize: 9.5,
                  fontWeight: 'bold',
                }}
              />
              <TextWidget
                text={tsk.dueTimeLabel || ''}
                maxLines={1}
                style={{
                  color: calendarSkin === 'notebook' ? '#252538' : '#F3F4F6',
                  fontSize: 8.5,
                  fontWeight: 'bold',
                }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>
      )}

      {/* Main Events Area */}
      {!hasEvents ? (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            width: 'match_parent',
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: skinBgSvg
              ? ('#00000000' as `#${string}`)
              : emptyCardBg,
            borderRadius: 10,
            padding: 10,
          }}
        >
          <FlexWidget
            style={{
              width: 'match_parent',
              marginBottom: 10,
            }}
          >
            {renderCleanGrayTimelineBar()}
          </FlexWidget>
          <TextWidget
            text={emptyTitleText}
            style={{
              color: bodyTextColor,
              fontSize: 11,
              fontWeight: 'bold',
              textAlign: 'center',
            }}
          />
          <TextWidget
            text={emptySubText}
            style={{
              color: mutedTextColor,
              fontSize: 9.5,
              textAlign: 'center',
              marginTop: 3,
            }}
          />
        </FlexWidget>
      ) : fitToLength ? (
        <FlexWidget
          clickAction="OPEN_APP"
          style={{
            height: 'match_parent',
            width: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            backgroundColor: rowBg,
          }}
        >
          {timelineItems.map((item, idx) => renderTimelineItem(item, idx))}
        </FlexWidget>
      ) : (
        <ListWidget
          style={{
            height: 'match_parent',
            width: 'match_parent',
            backgroundColor: surfaceBg,
          }}
        >
          {timelineItems.map((item, idx) => renderTimelineItem(item, idx))}
        </ListWidget>
      )}
    </FlexWidget>
  );

  return (
    <OverlapWidget
      clickAction="OPEN_APP"
      accessibilityLabel="MeatSpoon Daily Schedule"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: surfaceBg,
        borderRadius: 16,
      }}
    >
      {skinBgSvg && (
        <SvgWidget
          svg={skinBgSvg}
          style={{
            width: 'match_parent',
            height: 'match_parent',
          }}
        />
      )}
      {widgetContent}
    </OverlapWidget>
  );
}
