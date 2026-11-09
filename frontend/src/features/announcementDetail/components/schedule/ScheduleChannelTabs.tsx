import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { SCHEDULE_CHANNEL_GROUP_LABELS, type ScheduleChannelGroup } from '../../labels';

interface ScheduleChannelTabsProps {
  tabs: ScheduleChannelGroup[];
  activeTab: ScheduleChannelGroup;
  onTabChange: (tab: ScheduleChannelGroup) => void;
}

/**
 * 「전체 일정」 신청 방법 탭(인터넷·현장·방문, -617). 접수일이 신청 방법마다 다른 공고에서만 보인다.
 * 모양은 공고 목록의 상태 탭(`StatusTabs`)을 따른다.
 */
export function ScheduleChannelTabs({ tabs, activeTab, onTabChange }: ScheduleChannelTabsProps) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {tabs.map((tab) => {
        const isActive = tab === activeTab;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onTabChange(tab)}
            style={styles.tab}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>
              {SCHEDULE_CHANNEL_GROUP_LABELS[tab]}
            </Text>
            <View style={[styles.indicator, isActive && styles.activeIndicator]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.statusTabHeight,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  activeLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: sizes.statusTabIndicator,
    backgroundColor: colors.tabTrack,
  },
  activeIndicator: {
    backgroundColor: colors.textAccent,
  },
});
