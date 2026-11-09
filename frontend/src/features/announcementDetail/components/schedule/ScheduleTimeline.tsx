import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import {
  getScheduleDateText,
  getScheduleDeadlineText,
  getScheduleEventName,
  getScheduleSourceNote,
  getScheduleStepState,
  isScheduleEventCode,
  listScheduleConditionLabels,
  type ScheduleStepState,
} from '../../labels';
import type { ScheduleEvent, ScheduleEventCode } from '../../types';

// 새 코드(공고·신청 취소 마감·주택 물색 마감)는 전용 아이콘이 없어 뜻이 가까운 기존 아이콘을 쓴다.
const STEP_ICONS: Record<ScheduleEventCode, ImageSource> = {
  NOTICE: require('@/assets/icons/schedule-announce.svg'),
  APPLY: require('@/assets/icons/schedule-receipt.svg'),
  DOC_TARGET_ANNOUNCE: require('@/assets/icons/schedule-announce.svg'),
  DOC_SUBMIT: require('@/assets/icons/schedule-submit.svg'),
  APPLICATION_DELETE_DEADLINE: require('@/assets/icons/schedule-submit.svg'),
  WINNER_ANNOUNCE: require('@/assets/icons/schedule-winner.svg'),
  CONTRACT: require('@/assets/icons/schedule-contract.svg'),
  HOUSE_SEARCH_DEADLINE: require('@/assets/icons/schedule-contract.svg'),
  MOVE_IN: require('@/assets/icons/schedule-move-in.svg'),
  OTHER: require('@/assets/icons/schedule-contract.svg'),
};

// 단계 점: 진행 중은 남색 바탕·흰 아이콘, 지난 단계는 하늘색 바탕·남색 아이콘, 남은 단계는 회색.
const MARKER_COLORS: Record<ScheduleStepState, { background: string; icon: string }> = {
  current: { background: colors.textAccent, icon: colors.textInverse },
  done: { background: colors.bgInfo, icon: colors.textAccent },
  upcoming: { background: colors.bgSubtle, icon: colors.textSecondary },
};

interface ScheduleTimelineProps {
  events: ScheduleEvent[];
  today: DateKey;
  /** 위에 신청 방법 탭이 있으면 true. 탭이 무리를 보여 주므로 무리 이름 배지는 뺀다(-617) */
  hasChannelTabs?: boolean;
}

/**
 * 전체 일정 세로 타임라인(Figma `385:278`). 공고에 적힌 순서 그대로 단계를 그린다.
 * 신청 방법·순위·소득 구간으로 갈린 일정은 이름 옆에 배지를 붙인다(-617).
 */
export function ScheduleTimeline({ events, today, hasChannelTabs = false }: ScheduleTimelineProps) {
  return (
    <View>
      {events.map((event, index) => {
        const state = getScheduleStepState(event, today);
        const markerColors = MARKER_COLORS[state];
        const isLast = index === events.length - 1;
        const deadlineText = getScheduleDeadlineText(event, today);
        const sourceNote = getScheduleSourceNote(event);
        const icon = STEP_ICONS[isScheduleEventCode(event.event) ? event.event : 'OTHER'];
        const conditionLabels = listScheduleConditionLabels(event, hasChannelTabs);

        return (
          <View key={`${event.event}-${index}`} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.marker, { backgroundColor: markerColors.background }]}>
                <Image source={icon} tintColor={markerColors.icon} style={styles.markerIcon} />
              </View>
              {isLast ? null : (
                <View style={[styles.connector, state === 'done' && styles.connectorDone]} />
              )}
            </View>
            <View style={[styles.content, !isLast && styles.contentGap]}>
              <View style={styles.titleRow}>
                <View style={styles.nameRow}>
                  <Text style={styles.label}>{getScheduleEventName(event)}</Text>
                  {conditionLabels.map((label) => (
                    <Badge key={label} label={label} tone="neutral" />
                  ))}
                </View>
                {state === 'current' ? (
                  <View style={styles.currentBadge}>
                    <Text style={styles.currentBadgeLabel}>진행 중</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.dateText}>{getScheduleDateText(event)}</Text>
              {deadlineText ? <Text style={styles.noteText}>{deadlineText}</Text> : null}
              {sourceNote ? (
                <Text style={styles.noteText}>{`원문 표기: ${sourceNote}`}</Text>
              ) : null}
              {event.condition ? <Text style={styles.noteText}>{event.condition}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    flexDirection: 'row',
    gap: spacing[12],
  },
  rail: {
    alignItems: 'center',
    width: sizes.scheduleMarker,
  },
  marker: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.scheduleMarker,
    height: sizes.scheduleMarker,
    borderRadius: radius.full,
  },
  markerIcon: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  connector: {
    flex: 1,
    width: sizes.stepLine,
    marginVertical: fineSpacing[2],
    backgroundColor: colors.divider,
  },
  connectorDone: {
    backgroundColor: colors.textAccent,
  },
  content: {
    flex: 1,
    gap: fineSpacing[2],
    paddingTop: fineSpacing[3],
  },
  contentGap: {
    paddingBottom: spacing[20],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  nameRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[4],
  },
  label: {
    ...textStyles.body14Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  currentBadge: {
    paddingHorizontal: spacing[8],
    paddingVertical: fineSpacing[3],
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  currentBadgeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textInverse,
  },
  dateText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  noteText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
