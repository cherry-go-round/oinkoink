import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import {
  getScheduleDateText,
  getScheduleEventName,
  listScheduleConditionLabels,
  listScheduleSteps,
  type ScheduleApplySection,
  type ScheduleStepState,
} from '../../labels';
import type { ScheduleEvent } from '../../types';

const CHECK_ICON = require('@/assets/icons/step-check.svg');

interface ScheduleTimelineProps {
  events: ScheduleEvent[];
  today: DateKey;
  /** 위에 신청 방법 탭이 있으면 true. 탭이 무리를 보여 주므로 무리 이름 배지는 뺀다(-617) */
  hasChannelTabs?: boolean;
}

/**
 * 공고 일정 세로 타임라인(Figma 11/13 `385:246`·`413:315`). 공고에 적힌 순서 그대로 단계를 그린다.
 * 단계 점은 아이콘 없이 상태만 보인다. 지남은 남색 원에 흰 체크, 진행 중은 연한 후광 안의 남색 점, 예정은 회색 점.
 * 지남·진행 중 단계는 제목이 남색이고, 예정 단계는 제목·날짜가 회색이며 보조 설명 줄을 두지 않는다.
 * 「진행 중」 배지와 「마감 D-n」 줄은 두지 않는다. 점·제목 색이 지금 단계를 말하고, 날짜 줄만 남긴다(-764).
 * 단계 이름은 공고 원문 표기다. 신청 방법·순위·소득 구간으로 갈린 일정은 이름 옆에 배지를 붙인다(-617).
 * 순위·소득별로 날짜가 다른 접수 일정은 한 단계로 묶어 소득 구간 작은 제목 아래 순위 줄로 보인다(-836, `2839:33`).
 */
export function ScheduleTimeline({ events, today, hasChannelTabs = false }: ScheduleTimelineProps) {
  const steps = listScheduleSteps(events, today);
  return (
    <View>
      {steps.map((step, index) => {
        const isUpcoming = step.state === 'upcoming';
        const isLast = index === steps.length - 1;

        return (
          <View key={step.key} style={styles.step}>
            <View style={styles.rail}>
              <StepMarker state={step.state} />
              {isLast ? null : (
                <View style={[styles.connector, step.state === 'done' && styles.connectorDone]} />
              )}
            </View>
            <View style={[styles.content, !isLast && styles.contentGap]}>
              {step.kind === 'applyGroup' ? (
                <>
                  <Text
                    style={[styles.label, isUpcoming ? styles.labelUpcoming : styles.labelActive]}
                  >
                    {step.name}
                  </Text>
                  <ApplySections sections={step.sections} isUpcoming={isUpcoming} />
                </>
              ) : (
                <>
                  <View style={styles.nameRow}>
                    <Text
                      style={[styles.label, isUpcoming ? styles.labelUpcoming : styles.labelActive]}
                    >
                      {getScheduleEventName(step.event)}
                    </Text>
                    {listScheduleConditionLabels(step.event, hasChannelTabs).map((label) => (
                      <Badge key={label} label={label} tone="neutral" />
                    ))}
                  </View>
                  <Text style={[styles.dateText, isUpcoming && styles.dateTextUpcoming]}>
                    {getScheduleDateText(step.event)}
                  </Text>
                  {step.event.condition && !isUpcoming ? (
                    <Text style={styles.noteText}>{step.event.condition}</Text>
                  ) : null}
                </>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 묶은 접수 단계의 줄. 소득 구간 작은 제목 아래 [순위 배지] + 날짜, 오늘 줄만 날짜가 남색 굵게(-836). */
function ApplySections({
  sections,
  isUpcoming,
}: {
  sections: ScheduleApplySection[];
  isUpcoming: boolean;
}) {
  return (
    <View style={styles.applySections}>
      {sections.map((section) => (
        <View key={section.incomeLabel ?? 'none'} style={styles.applySection}>
          {section.incomeLabel ? (
            <Text style={styles.incomeLabel}>{section.incomeLabel}</Text>
          ) : null}
          {section.rows.map((row) => (
            <View key={row.key} style={styles.applyRow}>
              {row.rankLabel ? <Badge label={row.rankLabel} tone="neutral" /> : null}
              <Text
                style={[
                  styles.dateText,
                  isUpcoming && styles.dateTextUpcoming,
                  row.isToday && styles.dateTextToday,
                ]}
              >
                {row.dateText}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * 단계 상태 점. 세 상태 모두 20 자리를 차지해 연결선이 한 줄로 이어진다.
 * 점 자리는 `collapsable={false}`로 늘 실제 뷰로 둔다. 바탕색 없는 예정 점 자리를 안드로이드가 납작하게 없앴다가
 * 신청 방법 탭을 바꿔 진행 중으로 돌아오면 후광이 둥근 모서리 없이 다시 그려져 네모가 된다(-832).
 */
function StepMarker({ state }: { state: ScheduleStepState }) {
  if (state === 'done') {
    return (
      <View collapsable={false} style={[styles.marker, styles.markerDone]}>
        <Image source={CHECK_ICON} style={styles.checkIcon} />
      </View>
    );
  }
  if (state === 'current') {
    return (
      <View collapsable={false} style={[styles.marker, styles.markerCurrent]}>
        <View style={[styles.dot, styles.dotCurrent]} />
      </View>
    );
  }
  return (
    <View collapsable={false} style={styles.marker}>
      <View style={[styles.dot, styles.dotUpcoming]} />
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
  markerDone: {
    backgroundColor: colors.textAccent,
  },
  markerCurrent: {
    backgroundColor: colors.scheduleHalo,
  },
  checkIcon: {
    width: sizes.stepDotIcon,
    height: sizes.stepDotIcon,
  },
  dot: {
    width: sizes.scheduleMarkerDot,
    height: sizes.scheduleMarkerDot,
    borderRadius: radius.full,
  },
  dotCurrent: {
    backgroundColor: colors.textAccent,
  },
  dotUpcoming: {
    backgroundColor: colors.border,
  },
  connector: {
    flex: 1,
    width: sizes.stepLine,
    marginVertical: fineSpacing[2],
    backgroundColor: colors.border,
  },
  connectorDone: {
    backgroundColor: colors.textAccent,
  },
  content: {
    flex: 1,
    gap: spacing[4],
  },
  contentGap: {
    paddingBottom: spacing[28],
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing[4],
  },
  label: {
    ...textStyles.body14Bold,
    flexShrink: 1,
  },
  labelActive: {
    color: colors.textAccent,
  },
  labelUpcoming: {
    color: colors.textSecondary,
  },
  dateText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  dateTextUpcoming: {
    color: colors.textMuted,
  },
  dateTextToday: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
  noteText: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // 묶은 접수 단계(Figma `2839:85`): 무리 사이 12, 작은 제목·줄 사이 6, 제목과 첫 무리 사이 4+4
  applySections: {
    gap: spacing[12],
    paddingTop: spacing[4],
  },
  applySection: {
    gap: fineSpacing[6],
  },
  incomeLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  applyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
});
