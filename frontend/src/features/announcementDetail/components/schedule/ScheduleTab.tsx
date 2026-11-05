import { StyleSheet, Text, View } from 'react-native';

import { getAsOfDate } from '@/features/announcements/receipt';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeSchedule } from '../../types';
import { DocumentPreviewCard } from './DocumentPreviewCard';
import { ScheduleTimeline } from './ScheduleTimeline';

interface ScheduleTabProps {
  schedule: NoticeSchedule;
}

/**
 * 일정·서류 탭(Figma `385:246`): 전체 일정(A16)과 내가 준비할 서류. 판정과 무관해 판정 상태와 상관없이 보인다.
 * 진행 중 단계·D-day는 기기 시계 대신 서버 기준 시각(`asOf`) 날짜로 센다. 서류 영역은 서류 API가 생기기 전까지 mock 모드에서만 보인다.
 */
export function ScheduleTab({ schedule }: ScheduleTabProps) {
  const { documentPreview } = schedule;
  const today = getAsOfDate(schedule.schedule.asOf);

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>전체 일정</Text>
        <ScheduleTimeline events={schedule.schedule.events} today={today} />
      </View>

      {documentPreview ? (
        <View style={styles.section}>
          <View style={styles.documentHeader}>
            <Text style={styles.sectionTitle}>내가 준비할 서류</Text>
            <Text style={styles.unlockLabel}>{documentPreview.unlockLabel}</Text>
          </View>
          <DocumentPreviewCard preview={documentPreview} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[32],
  },
  section: {
    gap: spacing[16],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
  documentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  unlockLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
