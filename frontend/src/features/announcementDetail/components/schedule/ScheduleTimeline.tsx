import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import {
  getScheduleDateText,
  getScheduleDeadlineText,
  getScheduleStepState,
  type ScheduleStepState,
} from '../../labels';
import type { NoticeScheduleStep, ScheduleStepCode } from '../../types';

const STEP_ICONS: Record<ScheduleStepCode, ImageSource> = {
  RECEIPT: require('@/assets/icons/schedule-receipt.svg'),
  DOC_TARGET_ANNOUNCE: require('@/assets/icons/schedule-announce.svg'),
  DOC_SUBMIT: require('@/assets/icons/schedule-submit.svg'),
  WINNER_ANNOUNCE: require('@/assets/icons/schedule-winner.svg'),
  CONTRACT: require('@/assets/icons/schedule-contract.svg'),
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
  steps: NoticeScheduleStep[];
  today: DateKey;
}

/** 전체 일정 세로 타임라인(Figma `385:278`). 공고에 적힌 순서 그대로 단계를 그린다. */
export function ScheduleTimeline({ steps, today }: ScheduleTimelineProps) {
  return (
    <View>
      {steps.map((step, index) => {
        const state = getScheduleStepState(step, today);
        const markerColors = MARKER_COLORS[state];
        const isLast = index === steps.length - 1;
        const deadlineText = getScheduleDeadlineText(step, today);

        return (
          <View key={`${step.code}-${index}`} style={styles.step}>
            <View style={styles.rail}>
              <View style={[styles.marker, { backgroundColor: markerColors.background }]}>
                <Image
                  source={STEP_ICONS[step.code]}
                  tintColor={markerColors.icon}
                  style={styles.markerIcon}
                />
              </View>
              {isLast ? null : (
                <View style={[styles.connector, state === 'done' && styles.connectorDone]} />
              )}
            </View>
            <View style={[styles.content, !isLast && styles.contentGap]}>
              <View style={styles.titleRow}>
                <Text style={styles.label}>{step.label}</Text>
                {state === 'current' ? (
                  <View style={styles.currentBadge}>
                    <Text style={styles.currentBadgeLabel}>진행 중</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.dateText}>{getScheduleDateText(step)}</Text>
              {deadlineText ? <Text style={styles.noteText}>{deadlineText}</Text> : null}
              {step.sourceNote ? <Text style={styles.noteText}>{step.sourceNote}</Text> : null}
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
