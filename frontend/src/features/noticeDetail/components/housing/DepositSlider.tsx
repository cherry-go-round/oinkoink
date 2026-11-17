import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { colors, sliderThumbShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import {
  clampTrackX,
  findNearestIndex,
  shouldPlayStepHaptic,
  SliderDragState,
} from '../../depositSlider';
import { formatManUnit } from '../../labels';

interface DepositSliderProps {
  /** 고를 수 있는 보증금(원). 오름차순(A18 `steps`). 비어 있으면 회색 빈 막대(기준 없음) */
  deposits: number[];
  /** 고른 단계 번호 */
  index: number;
  /** 기본 보증금 단계 번호. 눈금·「기본」 위치 */
  baseIndex: number;
  onIndexChange: (index: number) => void;
  /**
   * 막대에 손가락이 닿으면 true, 떼거나 세로 스크롤로 넘기면 false. 화면이 그동안 세로 스크롤을 끈다.
   * 안드로이드 세로 ScrollView는 네이티브 쪽에서 손가락을 먼저 가져가 막대 안에서는 막을 수 없다(-789).
   */
  onTouchActiveChange?: (isActive: boolean) => void;
}

/** 손을 뗐을 때 가장 가까운 단계로 붙는 시간(동작 주석 ③) */
const SNAP_DURATION = 150;
/** 막대 높이(28)만으로는 손가락이 조금만 벗어나도 놓쳐서 위아래로 터치 영역을 넓힌다 */
const TOUCH_SLOP = { top: spacing[16], bottom: spacing[16], left: spacing[8], right: spacing[8] };
/** 가로로 이만큼 움직이면 막대가 손가락을 잡는다(그 뒤로는 바깥 스크롤이 못 가져간다) */
const DRAG_ACTIVE_OFFSET = spacing[4];
/** 가로보다 세로로 먼저 이만큼 움직이면 막대는 손을 놓고 화면 스크롤에 넘긴다 */
const SCROLL_FAIL_OFFSET = spacing[12];

/** 「기본」을 지나거나 끝에 닿을 때 가벼운 진동. 진동 모듈이 없는 앱(새 빌드 전)·웹에서는 조용히 넘어간다 */
function playStepHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/**
 * 보증금 전환 막대(Figma 주택 상세 확정 `2169:5589`, 동작 주석 ③ 11/13 변경). 끄는 동안 손잡이는 손가락을 그대로 따라가고
 * 위 금액은 가장 가까운 단계 값으로 바뀐다. 손을 떼면 가장 가까운 단계로 0.15초 동안 붙는다. 진동은 「기본」을 지나거나
 * 양 끝에 닿을 때만 준다(-789). 아래에 「최소 / ○만」·「기본」(눈금 아래)·「최대 / ○만」을 적는다(최소·최대는 두 줄).
 * 단계는 서버가 준다(A18). 단위로 나뉘지 않는 한도 끝점도 고를 수 있게 금액 비율로 놓는다.
 * 앱에 있는 react-native-gesture-handler의 Pan·Tap으로 만든다. View 터치 응답(responder)은 안드로이드에서 바깥 세로 스크롤이
 * 네이티브 쪽에서 손가락을 가져가 끄는 도중 끊겼다(-789). Pan은 가로로 조금 움직여야 잡고, 세로로 먼저 움직이면 스크롤에 넘긴다.
 * 손가락 위치는 제스처가 주는 막대 기준 x(event.x)로 읽어, 막대 밖으로 나가도 끝에 붙어 따라간다. 이 화면 트리에는 제스처 루트가 없어
 * 막대만 GestureHandlerRootView로 감싼다.
 */
export function DepositSlider({
  deposits,
  index,
  baseIndex,
  onIndexChange,
  onTouchActiveChange,
}: DepositSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  // 손잡이 자리(막대 왼쪽 끝에서 px). 끄는 동안은 손가락을, 아닐 때는 고른 단계를 따른다.
  const [thumbX] = useState(() => new Animated.Value(0));
  const [drag] = useState(() => new SliderDragState(index));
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

  // 끄는 중이 아니면 고른 단계 자리에 둔다(처음 그릴 때, 다른 주택형을 골라 「기본」으로 돌아갈 때).
  useEffect(() => {
    drag.setIndex(index);
    if (!drag.isDragging()) {
      thumbX.setValue(thumbLeft);
    }
  }, [drag, index, thumbLeft, thumbX]);

  // 막대 기준 x로 손잡이를 옮기고, 가장 가까운 단계가 바뀌면 알린다.
  function moveTo(trackX: number) {
    if (trackWidth <= 0) {
      return;
    }
    const x = clampTrackX(trackX, trackWidth);
    thumbX.setValue(x);
    const nextIndex = findNearestIndex(deposits, min + (x / trackWidth) * range);
    const previousIndex = drag.currentIndex();
    if (nextIndex !== previousIndex) {
      if (shouldPlayStepHaptic(previousIndex, nextIndex, baseIndex, deposits.length - 1)) {
        playStepHaptic();
      }
      drag.setIndex(nextIndex);
      onIndexChange(nextIndex);
    }
  }

  // 손을 떼면 가장 가까운 단계로 붙는다.
  function snapToStep() {
    Animated.timing(thumbX, {
      toValue: toPosition(deposits[drag.currentIndex()] ?? min),
      duration: SNAP_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }

  const dragGesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(isEnabled)
    .hitSlop(TOUCH_SLOP)
    .activeOffsetX([-DRAG_ACTIVE_OFFSET, DRAG_ACTIVE_OFFSET])
    .failOffsetY([-SCROLL_FAIL_OFFSET, SCROLL_FAIL_OFFSET])
    // 닿는 순간 화면 스크롤을 끄고, 끝나거나(세로로 먼저 움직여 실패한 경우 포함) 취소되면 다시 켠다.
    .onBegin(() => onTouchActiveChange?.(true))
    .onStart((event) => {
      drag.start();
      moveTo(event.x);
    })
    .onUpdate((event) => moveTo(event.x))
    .onFinalize(() => {
      onTouchActiveChange?.(false);
      if (drag.finish()) {
        snapToStep();
      }
    });
  // 톡 누르면 그 자리에서 가장 가까운 단계로 붙는다.
  const tapGesture = Gesture.Tap()
    .runOnJS(true)
    .enabled(isEnabled)
    .hitSlop(TOUCH_SLOP)
    .onEnd((event, isSuccess) => {
      if (isSuccess) {
        moveTo(event.x);
        snapToStep();
      }
    });
  const gesture = Gesture.Exclusive(dragGesture, tapGesture);

  // 기준이 없으면 회색 빈 막대만. 기준을 늦게 받아도 폭을 다시 재도록 막대 틀(onLayout)은 늘 같은 요소다.
  return (
    <View style={styles.wrapper}>
      <GestureHandlerRootView>
        <GestureDetector gesture={gesture}>
          <View
            style={styles.container}
            onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}
            accessibilityRole={isEnabled ? 'adjustable' : undefined}
            accessibilityLabel="보증금"
            accessibilityState={{ disabled: !isEnabled }}
            accessibilityValue={
              isEnabled ? { min, max, now: value, text: `${formatManUnit(value)} 원` } : undefined
            }
          >
            <View style={styles.track} pointerEvents="none" />
            {isEnabled ? (
              <>
                <Animated.View style={[styles.fill, { width: thumbX }]} pointerEvents="none" />
                {hasFloatingBase ? (
                  <View
                    style={[styles.baseTick, { left: baseLeft - sizes.stepLine / 2 }]}
                    pointerEvents="none"
                  />
                ) : null}
                <Animated.View
                  style={[styles.thumb, { left: Animated.subtract(thumbX, sizes.sliderThumb / 2) }]}
                  pointerEvents="none"
                />
              </>
            ) : null}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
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
