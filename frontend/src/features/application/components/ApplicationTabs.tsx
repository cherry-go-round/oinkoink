import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ApplicationScope } from '../types';

const TABS: { scope: ApplicationScope; label: string }[] = [
  { scope: 'ACTIVE', label: '진행 중' },
  { scope: 'CLOSED', label: '종료' },
];

interface ApplicationTabsProps {
  activeScope: ApplicationScope;
  onScopeChange: (scope: ApplicationScope) => void;
}

/** 진행 중 | 종료 탭(Figma 07 `982:1662`). 고른 탭은 남색 밑줄, 아닌 탭은 연회색 밑줄. */
export function ApplicationTabs({ activeScope, onScopeChange }: ApplicationTabsProps) {
  return (
    <View accessibilityRole="tablist" style={styles.container}>
      {TABS.map((tab) => {
        const isActive = tab.scope === activeScope;
        return (
          <Pressable
            key={tab.scope}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onScopeChange(tab.scope)}
            style={styles.tab}
          >
            <Text style={isActive ? styles.activeLabel : styles.label}>{tab.label}</Text>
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
