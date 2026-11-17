import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { ApplicationListTab } from '../types';

const TABS: { tab: ApplicationListTab; label: string }[] = [
  { tab: 'BEFORE', label: '신청 전' },
  { tab: 'ACTIVE', label: '진행 중' },
  { tab: 'CLOSED', label: '종료' },
];

// 밑줄이 고른 탭으로 미끄러지는 시간(Figma 08 세 탭 확정 주석 ① 200ms ease-out, 할 일 화면 탭과 같다).
const INDICATOR_DURATION = 200;

interface ApplicationTabsProps {
  activeTab: ApplicationListTab;
  onTabChange: (tab: ApplicationListTab) => void;
}

/**
 * 신청 전 | 진행 중 | 종료 탭(Figma 08 세 탭 확정 `2478:2638`, -795).
 * 연회색 밑줄 위로 고른 탭의 남색 밑줄이 옆으로 미끄러진다(-840).
 */
export function ApplicationTabs({ activeTab, onTabChange }: ApplicationTabsProps) {
  const [width, setWidth] = useState(0);
  const offset = useIndicatorOffset(TABS.findIndex(({ tab }) => tab === activeTab));
  const tabWidth = width / TABS.length;
  return (
    <View
      accessibilityRole="tablist"
      style={styles.container}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={styles.track} />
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
          </Pressable>
        );
      })}
      {width > 0 && (
        <Animated.View
          style={[
            styles.indicator,
            {
              width: tabWidth,
              transform: [{ translateX: Animated.multiply(offset, tabWidth) }],
            },
          ]}
        />
      )}
    </View>
  );
}

/** 밑줄 위치(0 = 신청 전, 1 = 진행 중, 2 = 종료). 「동작 줄이기」면 바로 옮긴다. */
function useIndicatorOffset(index: number): Animated.Value {
  const isReduceMotion = useReduceMotion();
  const [value] = useState(() => new Animated.Value(index));
  useEffect(() => {
    if (isReduceMotion) {
      value.setValue(index);
      return;
    }
    Animated.timing(value, {
      toValue: index,
      duration: INDICATOR_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, isReduceMotion, value]);
  return value;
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
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: sizes.statusTabIndicator,
    backgroundColor: colors.tabTrack,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: sizes.statusTabIndicator,
    backgroundColor: colors.textAccent,
  },
});
