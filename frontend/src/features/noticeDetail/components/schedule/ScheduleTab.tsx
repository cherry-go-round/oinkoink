import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getAsOfDate } from '@/utils/date';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  filterScheduleEventsByChannel,
  listScheduleChannelTabs,
  type ScheduleChannelGroup,
} from '../../labels';
import type { NoticeSchedule } from '../../types';
import { ScheduleChannelTabs } from './ScheduleChannelTabs';
import { ScheduleTimeline } from './ScheduleTimeline';

interface ScheduleTabProps {
  schedule: NoticeSchedule;
}

/**
 * 일정 탭(Figma 11/13 `385:246`): 공고 일정(A16)만 보여 준다. 판정과 무관해 판정 상태와 상관없이 보인다.
 * 서류는 신청 기록 기준(08 신청 관리)이라 여기서는 보여 주지 않는다(-764). 내 신청 상태도 표시하지 않는다.
 * 진행 중 단계·D-day는 기기 시계 대신 서버 기준 시각(`asOf`) 날짜로 센다.
 * 접수일이 신청 방법(인터넷·현장·방문)마다 다르면 탭으로 나누고, 처음에는 인터넷 탭을 연다(-617).
 */
export function ScheduleTab({ schedule }: ScheduleTabProps) {
  const today = getAsOfDate(schedule.schedule.asOf);
  const { events } = schedule.schedule;
  const channelTabs = listScheduleChannelTabs(events);
  const [selectedChannel, setSelectedChannel] = useState<ScheduleChannelGroup | null>(null);
  const activeChannel =
    selectedChannel && channelTabs.includes(selectedChannel)
      ? selectedChannel
      : (channelTabs[0] ?? null);

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>공고 일정</Text>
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
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing[24],
  },
  sectionTitle: {
    ...textStyles.title18Bold,
    color: colors.textPrimary,
  },
});
