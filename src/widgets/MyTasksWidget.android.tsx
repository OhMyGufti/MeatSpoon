'use no memo';
// src/widgets/MyTasksWidget.android.tsx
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
  WidgetTasksListItem,
} from './widgetDataHelper.android';
import { buildWidgetSkinBackgroundSvg } from './DailyScheduleWidget.android';
import type { CalendarSkin } from '../components/CalendarSkins';
import { isLightColor } from '../utils/colorPalette';

export interface MyTasksWidgetProps {
  snapshot: AndroidWidgetSnapshot;
}

const MY_TASKS_URI = 'meatspoon://my-tasks';

function toHexWithAlpha(hex: `#${string}`, alphaHex: string): `#${string}` {
  const clean = (hex || '#2563EB').replace(/^#/, '').slice(0, 6);
  return `#${clean}${alphaHex}` as `#${string}`;
}

function getSkinnedTaskCardStyle(
  calendarSkin: CalendarSkin,
  baseHex: `#${string}`,
  isGroupedChild: boolean
): any {
  const common = {
    width: 'match_parent' as const,
    flexDirection: 'column' as const,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: isGroupedChild ? 4 : 0,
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
    };
  }

  if (calendarSkin === 'notebook') {
    return {
      ...common,
      backgroundColor: toHexWithAlpha(baseHex, '66'),
      borderRadius: 6,
      borderLeftWidth: 3.5,
      borderRightWidth: 1,
      borderLeftColor: baseHex,
      borderRightColor: toHexWithAlpha(baseHex, '99'),
    };
  }

  if (calendarSkin === 'papercuts') {
    return {
      ...common,
      backgroundColor: baseHex,
      borderRadius: 8,
      borderBottomWidth: 2.5,
      borderRightWidth: 2,
      borderBottomColor: '#00000066',
      borderRightColor: '#0000004D',
    };
  }

  return {
    ...common,
    backgroundColor: baseHex,
    borderRadius: 8,
  };
}

function renderCourseHeaderItem(
  item: Extract<WidgetTasksListItem, { kind: 'courseHeader' }>,
  idx: number,
  surfaceBg: `#${string}`,
  headerRowBg: `#${string}`,
  bodyTextColor: `#${string}`,
  mutedTextColor: `#${string}`,
  calendarSkin: CalendarSkin
) {
  return (
    <FlexWidget
      key={`grp-${item.bundleKey}-${idx}`}
      clickAction="OPEN_URI"
      clickActionData={{ uri: MY_TASKS_URI }}
      style={{
        width: 'match_parent',
        paddingTop: idx === 0 ? 1 : 6,
        paddingBottom: 2,
        backgroundColor: surfaceBg,
      }}
    >
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: MY_TASKS_URI }}
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: headerRowBg,
          borderRadius: calendarSkin === 'comics' ? 3 : 6,
          borderWidth: calendarSkin === 'comics' ? 1.5 : 0,
          borderColor: '#000000',
          borderLeftWidth: calendarSkin === 'comics' ? 1.5 : 3,
          borderLeftColor: item.hasOverdue ? '#DC2626' : item.color,
          paddingHorizontal: 7,
          paddingVertical: 4,
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            marginRight: 6,
          }}
        >
          <FlexWidget
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              backgroundColor: item.color,
              marginRight: 5,
            }}
          />
          <TextWidget
            text={item.courseLabel}
            maxLines={1}
            truncate="END"
            style={{
              color: bodyTextColor,
              fontSize: 10,
              fontWeight: 'bold',
            }}
          />
        </FlexWidget>

        <TextWidget
          text={item.countLabel}
          maxLines={1}
          style={{
            color: mutedTextColor,
            fontSize: 9,
            fontWeight: 'bold',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

function renderTaskCardItem(
  item: Extract<WidgetTasksListItem, { kind: 'task' }>,
  idx: number,
  surfaceBg: `#${string}`,
  calendarSkin: CalendarSkin
) {
  const { task, showCourseLabel } = item;
  const baseHex = task.color || '#2563EB';
  const isNotebook = calendarSkin === 'notebook';
  const lightBase = isLightColor(baseHex);

  const titleTextColor: `#${string}` = isNotebook
    ? '#1A1A24'
    : lightBase
    ? '#111827'
    : '#FFFFFF';
  const metaTextColor: `#${string}` = isNotebook
    ? '#252538'
    : lightBase
    ? '#1F2937'
    : '#F3F4F6';
  const subTextColor: `#${string}` = isNotebook
    ? '#323248'
    : lightBase
    ? '#374151'
    : '#E5E7EB';

  const overduePillBg: `#${string}` = '#DC2626';
  const overduePillText: `#${string}` = '#FFFFFF';

  return (
    <FlexWidget
      key={`tsk-${task.id}-${idx}`}
      clickAction="OPEN_URI"
      clickActionData={{ uri: MY_TASKS_URI }}
      style={{
        width: 'match_parent',
        paddingVertical: 2,
        backgroundColor: surfaceBg,
      }}
    >
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: MY_TASKS_URI }}
        style={getSkinnedTaskCardStyle(calendarSkin, baseHex, !showCourseLabel)}
      >
        {/* Optional top row: Course label (when ungrouped) + Corkboard pushpin accent */}
        {(showCourseLabel || calendarSkin === 'corkboard') && (
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: showCourseLabel ? 'space-between' : 'center',
              marginBottom: 1,
            }}
          >
            {showCourseLabel && (
              <FlexWidget style={{ flex: 1, marginRight: 4 }}>
                <TextWidget
                  text={task.courseLabel}
                  maxLines={1}
                  truncate="END"
                  style={{
                    color: subTextColor,
                    fontSize: 8.5,
                    fontWeight: 'bold',
                  }}
                />
              </FlexWidget>
            )}
            {calendarSkin === 'corkboard' && (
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
            )}
          </FlexWidget>
        )}

        {/* Task Title (up to 2 lines, wrap_content so never clipped) */}
        <TextWidget
          text={task.title}
          maxLines={2}
          truncate="END"
          style={{
            color: titleTextColor,
            fontSize: 10.5,
            fontWeight: 'bold',
          }}
        />

        {/* Bottom row: Due date/time + Remaining time / Overdue indicator */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 2,
          }}
        >
          <FlexWidget style={{ flex: 1, marginRight: 4 }}>
            <TextWidget
              text={`📅 ${task.dueLabel}`}
              maxLines={1}
              truncate="END"
              style={{
                color: metaTextColor,
                fontSize: 8.5,
              }}
            />
          </FlexWidget>

          {task.remainingLabel ? (
            task.isOverdue ? (
              <FlexWidget
                style={{
                  backgroundColor: overduePillBg,
                  borderRadius: 4,
                  paddingHorizontal: 4,
                  paddingVertical: 1,
                }}
              >
                <TextWidget
                  text={`⚠️ ${task.remainingLabel}`}
                  maxLines={1}
                  style={{
                    color: overduePillText,
                    fontSize: 8,
                    fontWeight: 'bold',
                  }}
                />
              </FlexWidget>
            ) : (
              <TextWidget
                text={`⏳ ${task.remainingLabel}`}
                maxLines={1}
                style={{
                  color: metaTextColor,
                  fontSize: 8.5,
                  fontWeight: task.isUrgent ? 'bold' : 'normal',
                }}
              />
            )
          ) : null}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

export function MyTasksWidget({ snapshot }: MyTasksWidgetProps) {
  const headerTitle = snapshot?.tasksWidgetHeaderTitle || 'My Tasks';
  const countLabel = snapshot?.tasksWidgetCountLabel || '0 open';
  const emptyTitle = snapshot?.tasksWidgetEmptyTitle || '🎉 No open tasks!';
  const emptySub = snapshot?.tasksWidgetEmptySub || 'Tap to open My Tasks';
  const items = Array.isArray(snapshot?.tasksWidgetItems)
    ? snapshot.tasksWidgetItems
    : [];
  const calendarSkin: CalendarSkin = snapshot?.calendarSkin || 'default';
  const isDarkWidget =
    snapshot?.isDarkWidget !== undefined ? snapshot.isDarkWidget : true;

  const headerBgColor = snapshot?.headerBgColor || '#111827';
  const headerTextColor = snapshot?.headerTextColor || '#F9FAFB';
  const headerSubTextColor = snapshot?.headerSubTextColor || '#93C5FD';
  const surfaceBg = snapshot?.widgetSurfaceBg || '#161923';
  const emptyCardBg = snapshot?.widgetEmptyCardBg || '#1E2230';
  const bodyTextColor = snapshot?.widgetBodyTextColor || '#E5E7EB';
  const mutedTextColor = snapshot?.widgetMutedTextColor || '#9CA3AF';

  const skinBgSvg = buildWidgetSkinBackgroundSvg(calendarSkin, isDarkWidget);
  const hasTasks = items.length > 0;

  const widgetContent = (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: MY_TASKS_URI }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        padding: 8,
      }}
    >
      {/* Compact Top Header Bar */}
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: MY_TASKS_URI }}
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
          text={`📋 ${headerTitle}`}
          maxLines={1}
          truncate="END"
          style={{
            color: headerTextColor,
            fontSize: 12,
            fontWeight: 'bold',
          }}
        />
        <TextWidget
          text={countLabel}
          maxLines={1}
          style={{
            color: headerSubTextColor,
            fontSize: 10,
            fontWeight: 'bold',
          }}
        />
      </FlexWidget>

      {/* Empty State or Scrollable Read-Only Tasks List */}
      {!hasTasks ? (
        <FlexWidget
          clickAction="OPEN_URI"
          clickActionData={{ uri: MY_TASKS_URI }}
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
          <TextWidget
            text={emptyTitle}
            style={{
              color: bodyTextColor,
              fontSize: 11.5,
              fontWeight: 'bold',
              textAlign: 'center',
            }}
          />
          <TextWidget
            text={emptySub}
            style={{
              color: mutedTextColor,
              fontSize: 9.5,
              textAlign: 'center',
              marginTop: 3,
            }}
          />
        </FlexWidget>
      ) : (
        <ListWidget
          style={{
            height: 'match_parent',
            width: 'match_parent',
            backgroundColor: surfaceBg,
          }}
        >
          {items.map((item, idx) =>
            item.kind === 'courseHeader'
              ? renderCourseHeaderItem(
                  item,
                  idx,
                  surfaceBg,
                  emptyCardBg,
                  bodyTextColor,
                  mutedTextColor,
                  calendarSkin
                )
              : renderTaskCardItem(item, idx, surfaceBg, calendarSkin)
          )}
        </ListWidget>
      )}
    </FlexWidget>
  );

  return (
    <OverlapWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: MY_TASKS_URI }}
      accessibilityLabel="MeatSpoon My Tasks"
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
