import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getAsOfDate } from '@/features/announcements/receipt';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  filterScheduleEventsByChannel,
  listScheduleChannelTabs,
  type ScheduleChannelGroup,
} from '../../labels';
import type { NoticeSchedule } from '../../types';
import { DocumentPreviewCard } from './DocumentPreviewCard';
import { ScheduleChannelTabs } from './ScheduleChannelTabs';
import { ScheduleTimeline } from './ScheduleTimeline';

interface ScheduleTabProps {
  schedule: NoticeSchedule;
}

/**
 * 일정·서류 탭(Figma `385:246`): 전체 일정(A16)과 내가 준비할 서류. 판정과 무관해 판정 상태와 상관없이 보인다.
 * 진행 중 단계·D-day는 기기 시계 대신 서버 기준 시각(`asOf`) 날짜로 센다. 서류 영역은 서류 API가 생기기 전까지 mock 모드에서만 보인다.
 * 접수일이 신청 방법(인터넷·현장·방문)마다 다르면 탭으로 나누고, 처음에는 인터넷 탭을 연다(-617).
 */
export function ScheduleTab({ schedule }: ScheduleTabProps) {
  const { documentPreview } = schedule;
  const today = getAsOfDate(schedule.schedule.asOf);
  const { events } = schedule.schedule;
  const channelTabs = listScheduleChannelTabs(events);
  const [selectedChannel, setSelectedChannel] = useState<ScheduleChannelGroup | null>(null);
  const activeChannel =
    selectedChannel && channelTabs.includes(selectedChannel)
      ? selectedChannel
      : (channelTabs[0] ?? null);

  return (
    <View style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>전체 일정</Text>
        {activeChannel ? (
          <ScheduleChannelTabs
            tabs={channelTabs}
            activeTab={activeChannel}
            onTabChange={setSelectedChannel}
          />
        ) : null}
        <ScheduleTimeline
          events={filterScheduleEventsByChannel(events, activeChannel)}
          today={today}
          hasChannelTabs={activeChannel !== null}
        />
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
