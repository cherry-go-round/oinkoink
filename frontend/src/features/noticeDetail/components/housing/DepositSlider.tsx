import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { colors, sliderThumbShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { formatManUnit } from '../../labels';

interface DepositSliderProps {
  /** 고를 수 있는 보증금(원). 오름차순(A18 `steps`). 비어 있으면 회색 빈 막대(기준 없음) */
  deposits: number[];
  /** 고른 단계 번호 */
  index: number;
  /** 기본 보증금 단계 번호. 눈금·「기본」 위치 */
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

/** 칸을 넘을 때 가벼운 진동. 진동 모듈이 없는 앱(새 빌드 전)·웹에서는 조용히 넘어간다 */
function playStepHaptic() {
  Haptics.selectionAsync().catch(() => undefined);
}

/**
 * 보증금 전환 막대(Figma 주택 상세 확정 `2169:5589`). 누르거나 끌면 가장 가까운 단계로 걸리듯 옮기고, 칸을 넘을 때마다
 * 가벼운 진동을 준다(동작 주석 ③). 아래에 「최소 / ○만」·「기본」(눈금 아래)·「최대 / ○만」을 적는다(최소·최대는 두 줄).
 * 단계는 서버가 준다(A18). 단위로 나뉘지 않는 한도 끝점도 고를 수 있게 금액 비율로 놓는다.
 * 새 라이브러리 없이 View의 터치 응답(responder) props로 만든다.
 */
export function DepositSlider({ deposits, index, baseIndex, onIndexChange }: DepositSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const isEnabled = deposits.length > 1;
  const min = deposits[0] ?? 0;
  const max = deposits[deposits.length - 1] ?? 0;
  const range = max - min;
  const toPosition = (amount: number) => (range > 0 ? ((amount - min) / range) * trackWidth : 0);
  const value = deposits[index] ?? min;
  const thumbLeft = toPosition(value);
  const baseLeft = toPosition(deposits[baseIndex] ?? min);
  // 한 방향만 있으면 기본이 막대 끝이다. 그때는 끝 라벨이 「기본」이 되고 떠 있는 「기본」·눈금은 두지 않는다(-780, Figma `2305:485`).
  const isBaseAtMin = baseIndex <= 0;
  const isBaseAtMax = baseIndex >= deposits.length - 1;
  const hasFloatingBase = !isBaseAtMin && !isBaseAtMax;

  // 누른 x 위치를 가장 가까운 단계로 바꿔 알린다.
  function handleTouch(event: GestureResponderEvent) {
    if (trackWidth <= 0) {
      return;
    }
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / trackWidth));
    const nextIndex = findNearestIndex(deposits, min + ratio * range);
    if (nextIndex !== index) {
      playStepHaptic();
      onIndexChange(nextIndex);
    }
  }

  // 기준이 없으면 회색 빈 막대만. 기준을 늦게 받아도 폭을 다시 재도록 막대 틀(onLayout)은 늘 같은 요소다.
  return (
    <View style={styles.wrapper}>
      <View
        style={styles.container}
        onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}
        accessibilityRole={isEnabled ? 'adjustable' : undefined}
        accessibilityLabel="보증금"
        accessibilityState={{ disabled: !isEnabled }}
        accessibilityValue={
          isEnabled ? { min, max, now: value, text: `${formatManUnit(value)} 원` } : undefined
        }
        onStartShouldSetResponder={() => isEnabled}
        onMoveShouldSetResponder={() => isEnabled}
        // 끄는 동안 바깥 스크롤이 가로채지 않게 한다.
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleTouch}
        onResponderMove={handleTouch}
      >
        <View style={styles.track} pointerEvents="none" />
        {isEnabled ? (
          <>
            <View style={[styles.fill, { width: thumbLeft }]} pointerEvents="none" />
            {hasFloatingBase ? (
              <View
                style={[styles.baseTick, { left: baseLeft - sizes.stepLine / 2 }]}
                pointerEvents="none"
              />
            ) : null}
            <View
              style={[styles.thumb, { left: thumbLeft - sizes.sliderThumb / 2 }]}
              pointerEvents="none"
            />
          </>
        ) : null}
      </View>
      {isEnabled ? (
        <View style={styles.labels} pointerEvents="none">
          <View>
            <Text style={isBaseAtMin ? styles.baseEdgeLabel : styles.edgeLabel}>
              {isBaseAtMin ? '기본' : '최소'}
            </Text>
            <Text style={styles.edgeLabel}>{formatManUnit(min)}</Text>
          </View>
          {hasFloatingBase ? (
            <Text style={[styles.baseLabel, { left: baseLeft }]}>기본</Text>
          ) : null}
          <View style={styles.maxLabel}>
            <Text style={isBaseAtMax ? styles.baseEdgeLabel : styles.edgeLabel}>
              {isBaseAtMax ? '기본' : '최대'}
            </Text>
            <Text style={styles.edgeLabel}>{formatManUnit(max)}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing[8],
  },
  container: {
    justifyContent: 'center',
    height: sizes.sliderTouchHeight,
  },
  track: {
    height: sizes.sliderTrack,
    borderRadius: radius.full,
    backgroundColor: colors.border,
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
    boxShadow: sliderThumbShadow,
  },
  // 최소·최대는 「최소 / 1,440만」 두 줄(기본 금액이 끝에 가까워도 「기본」과 덜 붙게, Figma 제안 ② `2198:852`)
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  maxLabel: {
    alignItems: 'flex-end',
  },
  edgeLabel: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  // 기본이 막대 끝일 때 그쪽 끝 라벨 첫 줄(「기본」). 떠 있는 「기본」과 같은 굵기
  baseEdgeLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  // 눈금 아래 가운데. 글자 폭의 절반만큼 왼쪽으로 당긴다.
  baseLabel: {
    ...textStyles.caption12Bold,
    position: 'absolute',
    transform: [{ translateX: '-50%' }],
    color: colors.textSecondary,
  },
});
