import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 할 일 화면 탭. 서류 탭은 그 단계 서류 목록(옛 서류 체크리스트)이다. */
export type TaskTab = 'tasks' | 'documents';

// 밑줄이 옆 탭으로 미끄러지는 시간(Figma 08 주석 ① 200ms ease-out).
const INDICATOR_DURATION = 200;

interface TaskTabsProps {
  activeTab: TaskTab;
  /** 「서류 3/5」. 준비 수가 없으면 「서류」 */
  documentLabel: string;
  onTabChange: (tab: TaskTab) => void;
}

/**
 * 「할 일 | 서류 n/m」 탭(Figma 08 「진행 중 · 다음 할 일 → 할 일 화면 · 확정」 `2829:6848`, -840).
 * 모양은 신청 관리 세 탭(ApplicationTabs)과 같고, 고른 탭의 남색 밑줄이 옆으로 미끄러진다.
 */
export function TaskTabs({ activeTab, documentLabel, onTabChange }: TaskTabsProps) {
  const [width, setWidth] = useState(0);
  const offset = useIndicatorOffset(activeTab === 'documents' ? 1 : 0);
  const tabs: { tab: TaskTab; label: string }[] = [
    { tab: 'tasks', label: '할 일' },
    { tab: 'documents', label: documentLabel },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={styles.container}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={styles.track} />
      {tabs.map(({ tab, label }) => {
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
              width: width / 2,
              transform: [{ translateX: Animated.multiply(offset, width / 2) }],
            },
          ]}
        />
      )}
    </View>
  );
}

/** 밑줄 위치(0 = 할 일, 1 = 서류). 「동작 줄이기」면 바로 옮긴다. */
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
