import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { STATUS_TAB_LABELS } from '../labels';
import type { AnnouncementStatusTab } from '../types';

const TABS: AnnouncementStatusTab[] = ['beforeReceipt', 'receiving', 'closed'];

interface StatusTabsProps {
  activeTab: AnnouncementStatusTab;
  onTabChange: (tab: AnnouncementStatusTab) => void;
  /** 탭 이름 옆 건수(검색 화면). 없거나 null인 탭은 이름만 보인다 */
  counts?: Partial<Record<AnnouncementStatusTab, number | null>>;
}

/** 접수 전·접수 중·접수 마감 탭(Figma Status Tabs `354:252`). */
export function StatusTabs({ activeTab, onTabChange, counts }: StatusTabsProps) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {TABS.map((tab) => {
        const isActive = tab === activeTab;
        const count = counts?.[tab];
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onTabChange(tab)}
            style={styles.tab}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>
              {count == null ? STATUS_TAB_LABELS[tab] : `${STATUS_TAB_LABELS[tab]} ${count}`}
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
