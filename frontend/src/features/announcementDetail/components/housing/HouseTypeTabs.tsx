import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

/** 밑줄이 고른 탭으로 미끄러지는 시간(Figma 동작 주석 ①) */
const UNDERLINE_DURATION = 200;
/** 탭 옆 하트가 나타나고 사라지는 시간(Figma 동작 주석 ⑨) */
const TAB_HEART_IN_DURATION = 150;
const TAB_HEART_OUT_DURATION = 100;

interface HouseTypeTab {
  key: string;
  label: string;
  /** 찜한 주택형이면 이름 옆에 작은 남색 하트(-751) */
  isLiked?: boolean;
}

interface HouseTypeTabsProps {
  tabs: HouseTypeTab[];
  selectedKey: string;
  onSelect: (key: string) => void;
}

interface TabLayout {
  x: number;
  width: number;
}

/**
 * 주택형 밑줄 탭(Figma 주택 상세 확정 `2167:5212`). 가로로 넘기고, 주택형이 하나여도 같은 자리에 둔다.
 * 누르면 밑줄이 0.2초 동안 고른 탭으로 미끄러지고, 화면 밖 탭이면 고른 탭이 보이게 넘긴다.
 * 찜한 주택형 탭은 이름 옆에 작은 하트(12)를 둔다(Figma 주택 상세 확정 J·K).
 */
export function HouseTypeTabs({ tabs, selectedKey, onSelect }: HouseTypeTabsProps) {
  const scrollRef = useRef<ScrollView>(null);
  const [layouts, setLayouts] = useState<Record<string, TabLayout>>({});
  const [viewportWidth, setViewportWidth] = useState(0);
  const scrollXRef = useRef(0);
  const [underlineLeft] = useState(() => new Animated.Value(0));
  const [underlineWidth] = useState(() => new Animated.Value(0));
  const hasPlacedRef = useRef(false);
  const selectedLayout = layouts[selectedKey] ?? null;

  useEffect(() => {
    if (!selectedLayout) {
      return;
    }
    // 처음 자리를 잡을 때는 움직이지 않고 바로 놓는다.
    if (!hasPlacedRef.current) {
      hasPlacedRef.current = true;
      underlineLeft.setValue(selectedLayout.x);
      underlineWidth.setValue(selectedLayout.width);
      return;
    }
    const timing = (value: Animated.Value, toValue: number) =>
      Animated.timing(value, {
        toValue,
        duration: UNDERLINE_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      });
    const animation = Animated.parallel([
      timing(underlineLeft, selectedLayout.x),
      timing(underlineWidth, selectedLayout.width),
    ]);
    animation.start();
    return () => animation.stop();
  }, [selectedLayout, underlineLeft, underlineWidth]);

  function handleTabLayout(key: string, event: LayoutChangeEvent) {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((current) =>
      current[key]?.x === x && current[key]?.width === width
        ? current
        : { ...current, [key]: { x, width } },
    );
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scrollXRef.current = event.nativeEvent.contentOffset.x;
  }

  function handlePress(key: string) {
    const layout = layouts[key];
    if (layout && viewportWidth > 0) {
      const left = layout.x - spacing[20];
      const right = layout.x + layout.width + spacing[20] - viewportWidth;
      if (left < scrollXRef.current) {
        scrollRef.current?.scrollTo({ x: Math.max(0, left), animated: true });
      } else if (right > scrollXRef.current) {
        scrollRef.current?.scrollTo({ x: right, animated: true });
      }
    }
    onSelect(key);
  }

  return (
    <View
      style={styles.container}
      onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        accessibilityRole="tablist"
      >
        {tabs.map((tab) => {
          const isSelected = tab.key === selectedKey;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => handlePress(tab.key)}
              onLayout={(event) => handleTabLayout(tab.key, event)}
              style={styles.tab}
            >
              <View style={styles.tabLabel}>
                <Text style={isSelected ? styles.selectedLabel : styles.label}>{tab.label}</Text>
                <TabHeart isLiked={tab.isLiked ?? false} />
              </View>
            </Pressable>
          );
        })}
        <Animated.View
          pointerEvents="none"
          style={[styles.underline, { left: underlineLeft, width: underlineWidth }]}
        />
      </ScrollView>
    </View>
  );
}

/**
 * 탭 옆 찜 하트. 찜하면 0.15초 동안 작게 → 제 크기(+ 페이드), 풀면 0.1초에 사라진다.
 * 「동작 줄이기」면 페이드만. 사라지는 동안은 자리를 남겨 두고, 다 사라진 뒤 뺀다.
 */
function TabHeart({ isLiked }: { isLiked: boolean }) {
  const isReduceMotion = useReduceMotion();
  const [isShown, setIsShown] = useState(isLiked);
  const [progress] = useState(() => new Animated.Value(isLiked ? 1 : 0));
  if (isLiked && !isShown) {
    setIsShown(true);
  }

  useEffect(() => {
    Animated.timing(progress, {
      toValue: isLiked ? 1 : 0,
      duration: isLiked ? TAB_HEART_IN_DURATION : TAB_HEART_OUT_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !isLiked) {
        setIsShown(false);
      }
    });
  }, [isLiked, progress]);

  if (!isShown) {
    return null;
  }
  const scale = isReduceMotion
    ? 1
    : progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  return (
    <Animated.View accessible={false} style={{ opacity: progress, transform: [{ scale }] }}>
      <Image source={require('@/assets/icons/heart-filled.svg')} style={styles.tabHeart} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tabLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[3],
  },
  tabHeart: {
    width: sizes.likeTabHeart,
    height: sizes.likeTabHeart,
  },
  container: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabs: {
    gap: spacing[20],
    paddingHorizontal: spacing[20],
  },
  tab: {
    paddingTop: spacing[12],
    paddingBottom: fineSpacing[10] + sizes.statusTabIndicator,
    paddingHorizontal: fineSpacing[2],
  },
  label: {
    ...textStyles.body16Medium,
    color: colors.textSecondary,
  },
  selectedLabel: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  underline: {
    position: 'absolute',
    bottom: 0,
    height: sizes.statusTabIndicator,
    backgroundColor: colors.textAccent,
  },
});
