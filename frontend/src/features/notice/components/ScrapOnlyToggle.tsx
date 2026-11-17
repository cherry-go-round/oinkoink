import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { SCRAP_ONLY_LABEL } from '../labels';

/** 스위치 크기(Figma 04 공고 목록 확정 `2687:2`) */
const TRACK_WIDTH = 36;
const TRACK_HEIGHT = 20;
const KNOB_SIZE = 16;
const KNOB_INSET = (TRACK_HEIGHT - KNOB_SIZE) / 2;
const KNOB_TRAVEL = TRACK_WIDTH - KNOB_SIZE - KNOB_INSET * 2;

/** 손잡이가 미끄러지는 시간. 공고 카드 누름(100ms)보다 조금 길게 둬 켜고 끈 것이 눈에 남는다 */
const SLIDE_DURATION = 160;

interface ScrapOnlyToggleProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

/**
 * 공고 목록 개수 줄 오른쪽 「스크랩만 보기」 스위치(-797, Figma 04 공고 목록 확정 11/15).
 * 정렬 안내 글자가 있던 자리를 대신한다. 글자까지 누르는 영역이라 스위치가 작아도 집기 쉽다.
 */
export function ScrapOnlyToggle({ isOn, onChange }: ScrapOnlyToggleProps) {
  const isReduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(isOn ? 1 : 0));

  useEffect(() => {
    const toValue = isOn ? 1 : 0;
    if (isReduceMotion) {
      progress.setValue(toValue);
      return;
    }
    Animated.timing(progress, {
      toValue,
      duration: SLIDE_DURATION,
      easing: Easing.out(Easing.quad),
      // 바탕색이 같이 바뀌어야 해서 네이티브 드라이버를 쓰지 않는다
      useNativeDriver: false,
    }).start();
  }, [isOn, isReduceMotion, progress]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isOn }}
      accessibilityLabel={SCRAP_ONLY_LABEL}
      hitSlop={spacing[8]}
      onPress={() => onChange(!isOn)}
      style={styles.row}
    >
      <Text style={[styles.label, isOn && styles.labelOn]}>{SCRAP_ONLY_LABEL}</Text>
      <Animated.View
        style={[
          styles.track,
          {
            backgroundColor: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [colors.border, colors.textAccent],
            }),
          },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            {
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, KNOB_TRAVEL],
                  }),
                },
              ],
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  labelOn: {
    color: colors.textAccent,
  },
  track: {
    justifyContent: 'center',
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    paddingHorizontal: KNOB_INSET,
    borderRadius: radius.full,
  },
  knob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.12)',
  },
});
