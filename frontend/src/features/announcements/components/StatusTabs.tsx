import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { STATUS_TAB_LABELS } from '../labels';
import type { AnnouncementStatusTab } from '../types';

const TABS: AnnouncementStatusTab[] = ['beforeReceipt', 'receiving', 'closed'];

/** 밑줄이 누른 탭으로 미끄러지는 시간. Figma 주석 ① `2047:511` */
const INDICATOR_SLIDE_DURATION = 200;

interface StatusTabsProps {
  activeTab: AnnouncementStatusTab;
  onTabChange: (tab: AnnouncementStatusTab) => void;
  /** 탭 이름 옆 건수(검색 화면). 없거나 null인 탭은 이름만 보인다 */
  counts?: Partial<Record<AnnouncementStatusTab, number | null>>;
}

/**
 * 접수 전·접수 중·접수 마감 탭(Figma Status Tabs `354:252`).
 * 남색 밑줄은 막대 하나가 누른 탭으로 미끄러진다(200ms ease-out). 글자 굵기·색은 바로 바뀐다.
 * 「동작 줄이기」면 밑줄도 바로 옮긴다.
 */
export function StatusTabs({ activeTab, onTabChange, counts }: StatusTabsProps) {
  const isReduceMotion = useReduceMotion();
  const [tabWidth, setTabWidth] = useState(0);
  const [indicatorX] = useState(() => new Animated.Value(0));
  const activeIndex = TABS.indexOf(activeTab);
  // 처음 폭을 잰 순간(폭이 바뀐 순간)에는 미끄러지지 않고 제자리에 놓는다.
  const placedWidthRef = useRef(0);

  useEffect(() => {
    if (tabWidth === 0) {
      return;
    }
    const toValue = activeIndex * tabWidth;
    if (placedWidthRef.current !== tabWidth || isReduceMotion) {
      indicatorX.setValue(toValue);
      placedWidthRef.current = tabWidth;
      return;
    }
    const animation = Animated.timing(indicatorX, {
      toValue,
      duration: INDICATOR_SLIDE_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [activeIndex, indicatorX, isReduceMotion, tabWidth]);

  return (
    <View
      accessibilityRole="tablist"
      style={styles.container}
      onLayout={(event) => setTabWidth(event.nativeEvent.layout.width / TABS.length)}
    >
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
            <View style={styles.track} />
          </Pressable>
        );
      })}
      {tabWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { width: tabWidth, transform: [{ translateX: indicatorX }] }]}
        />
      )}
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
