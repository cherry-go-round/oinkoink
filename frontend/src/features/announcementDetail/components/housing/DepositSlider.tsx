import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

interface DepositSliderProps {
  value: number;
  min: number;
  max: number;
  /** 기본값 눈금 위치 */
  base: number;
  step: number;
  onValueChange: (value: number) => void;
}

function clampToStep(raw: number, min: number, max: number, step: number): number {
  const stepped = min + Math.round((raw - min) / step) * step;
  return Math.min(max, Math.max(min, stepped));
}

/**
 * 보증금 슬라이더(Figma `432:529`). 누르거나 끌면 단위(step)에 맞춰 값을 바꾸고, 최소·최대에서 멈춘다.
 * 새 라이브러리 없이 View의 터치 응답(responder) props로 만든다.
 */
export function DepositSlider({ value, min, max, base, step, onValueChange }: DepositSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const range = max - min;
  const toPosition = (amount: number) => (range > 0 ? ((amount - min) / range) * trackWidth : 0);
  const thumbLeft = toPosition(value);

  // 누른 x 위치를 단위에 맞춘 값으로 바꿔 알린다.
  function handleTouch(event: GestureResponderEvent) {
    if (trackWidth <= 0) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / trackWidth));
    const nextValue = clampToStep(min + ratio * range, min, max, step);
    if (nextValue !== value) {
      onValueChange(nextValue);
    }
  }

  return (
    <View
      style={styles.container}
      onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityValue={{ min, max, now: value }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // 끄는 동안 바깥 스크롤이 가로채지 않게 한다.
      onResponderTerminationRequest={() => false}
      onResponderGrant={handleTouch}
      onResponderMove={handleTouch}
    >
      <View style={styles.track} pointerEvents="none" />
      <View style={[styles.fill, { width: thumbLeft }]} pointerEvents="none" />
      <View
        style={[styles.baseTick, { left: toPosition(base) - sizes.stepLine / 2 }]}
        pointerEvents="none"
      />
      <View
        style={[styles.thumb, { left: thumbLeft - sizes.sliderThumb / 2 }]}
        pointerEvents="none"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    height: sizes.sliderTouchHeight,
  },
  track: {
    height: sizes.sliderTrack,
    borderRadius: radius.full,
    backgroundColor: colors.divider,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: sizes.sliderTrack,
    borderRadius: radius.full,
    backgroundColor: colors.textAccent,
  },
  baseTick: {
    position: 'absolute',
    width: sizes.stepLine,
    height: sizes.sliderBaseTick,
    backgroundColor: colors.textSecondary,
  },
  thumb: {
    position: 'absolute',
    width: sizes.sliderThumb,
    height: sizes.sliderThumb,
    borderWidth: 2,
    borderColor: colors.textAccent,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
});
