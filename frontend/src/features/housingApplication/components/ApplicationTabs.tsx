import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ApplicationListTab } from '../types';

const TABS: { tab: ApplicationListTab; label: string }[] = [
  { tab: 'BEFORE', label: '신청 전' },
  { tab: 'ACTIVE', label: '진행 중' },
  { tab: 'CLOSED', label: '종료' },
];

interface ApplicationTabsProps {
  activeTab: ApplicationListTab;
  onTabChange: (tab: ApplicationListTab) => void;
}

/**
 * 신청 전 | 진행 중 | 종료 탭(Figma 08 세 탭 확정 `2478:2638`, -795).
 * 고른 탭은 남색 밑줄, 아닌 탭은 연회색 밑줄.
 */
export function ApplicationTabs({ activeTab, onTabChange }: ApplicationTabsProps) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {TABS.map(({ tab, label }) => {
        const isActive = tab === activeTab;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onTabChange(tab)}
            style={styles.tab}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>{label}</Text>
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
