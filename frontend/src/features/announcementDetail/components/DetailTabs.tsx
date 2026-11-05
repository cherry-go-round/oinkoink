import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type DetailTabKey = 'analysis' | 'houses' | 'schedule' | 'notice';

const TABS: { key: DetailTabKey; label: string }[] = [
  { key: 'analysis', label: '내 분석' },
  { key: 'houses', label: '주택' },
  { key: 'schedule', label: '일정·서류' },
  { key: 'notice', label: '공고 정보' },
];

interface DetailTabsProps {
  activeTab: DetailTabKey;
  onTabChange: (tab: DetailTabKey) => void;
}

/**
 * 공고 상세 탭 4개(Figma Detail Tabs). 선택한 탭에 남색 밑줄.
 * 네 영역은 한 스크롤에 이어져 있고, 탭은 그 영역으로 가는 바로가기다. 밑줄은 지금 보이는 영역을 따라간다.
 */
export function DetailTabs({ activeTab, onTabChange }: DetailTabsProps) {
  return (
    <View style={styles.container} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const isActive = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onTabChange(tab.key)}
            style={[styles.tab, isActive && styles.activeTab]}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderBottomWidth: sizes.statusTabIndicator,
    borderColor: colors.tabTrack,
    backgroundColor: colors.surface,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: sizes.detailTabHeight,
    marginBottom: -sizes.statusTabIndicator,
    borderBottomWidth: sizes.statusTabIndicator,
    borderColor: 'transparent',
  },
  activeTab: {
    borderColor: colors.textAccent,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  activeLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});
