import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { colors } from '@/theme/colors';
import { radius, sizes } from '@/theme/spacing';

interface DepositSliderProps {
  /** 고를 수 있는 보증금(원). 오름차순(A18 `steps`) */
  deposits: number[];
  /** 고른 단계 번호 */
  index: number;
  /** 기본 보증금 단계 번호. 눈금 위치 */
  baseIndex: number;
  onIndexChange: (index: number) => void;
}

/** 금액이 가장 가까운 단계 번호 */
function findNearestIndex(deposits: number[], amount: number): number {
  let nearest = 0;
  deposits.forEach((deposit, index) => {
    if (Math.abs(deposit - amount) < Math.abs(deposits[nearest] - amount)) {
      nearest = index;
    }
  });
  return nearest;
}

/**
 * 보증금 슬라이더(Figma `432:529`). 누르거나 끌면 가장 가까운 단계로 옮기고, 첫·끝 단계에서 멈춘다.
 * 단계는 서버가 준다(A18). 단위로 나뉘지 않는 한도 끝점도 고를 수 있게 금액 비율로 놓는다.
 * 새 라이브러리 없이 View의 터치 응답(responder) props로 만든다.
 */
export function DepositSlider({ deposits, index, baseIndex, onIndexChange }: DepositSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const min = deposits[0] ?? 0;
  const max = deposits[deposits.length - 1] ?? 0;
  const range = max - min;
  const toPosition = (amount: number) => (range > 0 ? ((amount - min) / range) * trackWidth : 0);
  const value = deposits[index] ?? min;
  const thumbLeft = toPosition(value);

  // 누른 x 위치를 가장 가까운 단계로 바꿔 알린다.
  function handleTouch(event: GestureResponderEvent) {
    if (trackWidth <= 0) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / trackWidth));
    const nextIndex = findNearestIndex(deposits, min + ratio * range);
    if (nextIndex !== index) {
      onIndexChange(nextIndex);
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
        style={[
          styles.baseTick,
          { left: toPosition(deposits[baseIndex] ?? min) - sizes.stepLine / 2 },
        ]}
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
