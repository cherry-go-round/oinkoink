import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

export type HousingView = 'list' | 'map';

const VIEWS: { view: HousingView; label: string }[] = [
  { view: 'list', label: '목록' },
  { view: 'map', label: '지도' },
];

/** 바깥 여백과 칸 사이(Figma `1776:556` 안쪽 4 · 사이 4) */
const INSET = 4;
/** 흰 칸 미끄러짐(Figma 주택 탭 확정 주석 ②): 200ms ease-out */
const SLIDE_DURATION = 200;

interface HousingViewSwitchProps {
  view: HousingView;
  onChange: (view: HousingView) => void;
}

/**
 * 주택 탭 「목록 | 지도」 세그먼트(Figma `1776:556`, -766). 고른 칸은 흰 바탕 + 선이고, 바꾸면 흰 칸이 누른 쪽으로
 * 미끄러진다. 글자 굵기·색은 바로 바뀐다. 「동작 줄이기」면 흰 칸이 바로 옮겨 간다.
 */
export function HousingViewSwitch({ view, onChange }: HousingViewSwitchProps) {
  const isReduceMotion = useReduceMotion();
  const [cellWidth, setCellWidth] = useState(0);
  const selectedIndex = VIEWS.findIndex((item) => item.view === view);
  const [position] = useState(() => new Animated.Value(selectedIndex));

  useEffect(() => {
    if (isReduceMotion) {
      position.setValue(selectedIndex);
      return;
    }
    const animation = Animated.timing(position, {
      toValue: selectedIndex,
      duration: SLIDE_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [isReduceMotion, position, selectedIndex]);

  function handleLayout(event: LayoutChangeEvent) {
    setCellWidth((event.nativeEvent.layout.width - INSET * 3) / VIEWS.length);
  }

  return (
    <View accessibilityRole="tablist" style={styles.container} onLayout={handleLayout}>
      {cellWidth > 0 ? (
        <Animated.View
          style={[
            styles.thumb,
            {
              width: cellWidth,
              transform: [
                {
                  translateX: position.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, cellWidth + INSET],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {VIEWS.map((item) => {
        const isSelected = item.view === view;
        return (
          <Pressable
            key={item.view}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onChange(item.view)}
            style={styles.cell}
          >
            <Text style={isSelected ? styles.selectedLabel : styles.label}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: INSET,
    height: sizes.housingViewSwitchHeight,
    padding: INSET,
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  thumb: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    left: INSET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius[10],
    backgroundColor: colors.surface,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  selectedLabel: {
    ...textStyles.body14Bold,
    color: colors.textAccent,
  },
});
