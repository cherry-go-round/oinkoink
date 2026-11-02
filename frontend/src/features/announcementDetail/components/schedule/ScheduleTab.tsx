import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';

import type { NoticeSchedule } from '../../types';
import { DocumentPreviewCard } from './DocumentPreviewCard';
import { ScheduleTimeline } from './ScheduleTimeline';

interface ScheduleTabProps {
  schedule: NoticeSchedule;
  today: DateKey;
}

/** 일정·서류 탭(Figma `385:246`): 전체 일정과 내가 준비할 서류. 판정과 무관해 판정 상태와 상관없이 보인다. */
export function ScheduleTab({ schedule, today }: ScheduleTabProps) {
  const { documentPreview } = schedule;

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>전체 일정</Text>
        <ScheduleTimeline steps={schedule.steps} today={today} />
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
