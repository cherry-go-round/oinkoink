import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { colors } from '@/theme/colors';
import { fineSpacing, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getHouseTypeAreaLabel, type AreaUnit } from '../../areaUnit';
import {
  clampPan,
  clampZoom,
  getDoubleTapZoom,
  MIN_ZOOM,
  shouldCloseByDrag,
} from '../../floorPlanZoom';
import { useAreaUnit } from '../../hooks/useAreaUnit';
import type { FloorPlanItem } from '../../types';

/** 아래에서 올라오는 시간(Figma 동작 주석 ④)과 내려가며 닫히는 시간 */
const OPEN_DURATION = 250;
const CLOSE_DURATION = 200;
/** 두 번 탭 확대·원래대로 돌아가는 시간 */
const ZOOM_DURATION = 200;

interface FloorPlanViewerProps {
  /** 고른 주택형의 평면도(이미지가 있는 것) */
  plans: readonly FloorPlanItem[];
  /** 처음 보일 장 번호 */
  initialIndex: number;
  /** 고른 탭의 주택형 이름(원문, 예: 26A). 제목에 쓴다. 주택형 없는 탭이면 null */
  houseTypeLabel: string | null;
  /** 고른 주택형의 전용면적(A17). 평으로 볼 때 제목 숫자를 이 값으로 센다. 모르면 null */
  exclusiveAreaM2: number | null;
  /** 닫힘 애니메이션이 끝난 뒤 부른다 */
  onClose: () => void;
}

/**
 * 크게 보기 제목. 주택 상세 탭과 같은 면적 단위로(-748). 평면도마다 원문 주택형 표기가 달라도
 * (「21A/A-1 (주거약자)」·「21A/21A-1 (고령자-주거약자용)」) 넘길 때 바뀌지 않게 고른 탭 이름을 쓴다(-763).
 * 주택형이 없는 평면도(한 장에 모든 형)면 「단지 평면도」
 */
export function getFloorPlanViewerTitle(
  plan: FloorPlanItem | undefined,
  houseTypeLabel: string | null,
  areaUnit: AreaUnit = 'm2',
  exclusiveAreaM2: number | null = null,
): string {
  const label = houseTypeLabel ?? plan?.houseType ?? null;
  return plan?.houseType && label
    ? `${getHouseTypeAreaLabel(label, areaUnit, exclusiveAreaM2)} 평면도`
    : '단지 평면도';
}

/**
 * 평면도 크게 보기(Figma 주택 상세 확정 C `2170:6085`, 동작 주석 ④⑩⑪). 아래에서 올라오는 전체 화면이고,
 * 위 줄은 「26A 평면도 1 / 2」 + X, 아래는 평면도가 가득 찬다(원본 비율). 좌우로 넘기고, 두 손가락 확대·두 번 탭
 * 확대/원래대로를 하며, 확대 중에는 넘기기를 막는다. 원래 크기일 때 아래로 끌면 따라 내려오다 일정 거리를 넘으면 닫힌다.
 */
export function FloorPlanViewer({
  plans,
  initialIndex,
  houseTypeLabel,
  exclusiveAreaM2,
  onClose,
}: FloorPlanViewerProps) {
  const insets = useSafeAreaInsets();
  const { areaUnit } = useAreaUnit();
  const { height: windowHeight } = useWindowDimensions();
  // 0 = 닫힘(화면 아래), 1 = 열림
  const [progress] = useState(() => new Animated.Value(0));
  // 끌어 내린 거리(px)
  const [dragY] = useState(() => new Animated.Value(0));
  const [isClosing, setIsClosing] = useState(false);
  const [index, setIndex] = useState(initialIndex);
  const [isZoomed, setIsZoomed] = useState(false);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const scrollRef = useRef<ScrollView>(null);
  const hasScrolledToInitialRef = useRef(false);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: OPEN_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  function close() {
    if (isClosing) {
      return;
    }
    setIsClosing(true);
    Animated.timing(progress, {
      toValue: 0,
      duration: CLOSE_DURATION,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onClose());
  }

  function handlePagerLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setPageSize({ width, height });
    // 처음 한 번만 누른 장으로 옮긴다.
    if (!hasScrolledToInitialRef.current && width > 0) {
      hasScrolledToInitialRef.current = true;
      scrollRef.current?.scrollTo({ x: initialIndex * width, animated: false });
    }
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (pageSize.width > 0) {
      const nextIndex = Math.round(event.nativeEvent.contentOffset.x / pageSize.width);
      if (nextIndex !== index && nextIndex >= 0 && nextIndex < plans.length) {
        setIndex(nextIndex);
      }
    }
  }

  // 원래 크기일 때만 아래로 끌어 닫는다. 가로로 미는 것은 페이지 넘기기에 넘긴다.
  const dragCloseGesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(!isZoomed && !isClosing)
    .maxPointers(1)
    .activeOffsetY(spacing[12])
    .failOffsetX([-spacing[12], spacing[12]])
    .onUpdate((event) => {
      dragY.setValue(Math.max(0, event.translationY));
    })
    .onEnd((event) => {
      if (shouldCloseByDrag(Math.max(0, event.translationY), event.velocityY, windowHeight)) {
        close();
      } else {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
      }
    });

  const translateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [windowHeight, 0] }),
    dragY,
  );
  const plan = plans[index];
  const countText = plans.length > 1 ? `${index + 1} / ${plans.length}` : null;

  return (
    <Modal
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      {/* Android Modal은 앱 루트 밖이라 제스처를 받으려면 따로 감싼다. */}
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[styles.screen, { transform: [{ translateY }] }]}>
          <View style={[styles.header, { paddingTop: insets.top + fineSpacing[14] }]}>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>
                {getFloorPlanViewerTitle(plan, houseTypeLabel, areaUnit, exclusiveAreaM2)}
              </Text>
              {countText ? <Text style={styles.count}>{countText}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              onPress={close}
              style={styles.closeButton}
            >
              <Icon name="x" size={24} color={colors.textPrimary} />
            </Pressable>
          </View>

          <GestureDetector gesture={dragCloseGesture}>
            <View
              style={[styles.body, { marginBottom: Math.max(insets.bottom, spacing[24]) }]}
              onLayout={handlePagerLayout}
            >
              <ScrollView
                ref={scrollRef}
                horizontal
                pagingEnabled
                scrollEnabled={!isZoomed}
                showsHorizontalScrollIndicator={false}
                onScroll={handleScroll}
                scrollEventThrottle={16}
              >
                {plans.map((item, itemIndex) => (
                  <ZoomablePlan
                    key={item.fileId}
                    plan={item}
                    title={getFloorPlanViewerTitle(item, houseTypeLabel)}
                    width={pageSize.width}
                    height={pageSize.height}
                    isActive={itemIndex === index}
                    onZoomChange={setIsZoomed}
                  />
                ))}
              </ScrollView>
            </View>
          </GestureDetector>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

interface ZoomablePlanProps {
  plan: FloorPlanItem;
  /** 화면 낭독기가 읽을 이름. 위 제목과 같다 */
  title: string;
  width: number;
  height: number;
  /** 보고 있는 장. 다른 장으로 넘기면 원래 크기로 돌아간다 */
  isActive: boolean;
  onZoomChange: (isZoomed: boolean) => void;
}

/** 한 장. 두 손가락 확대(1~4배)·확대 중 끌어 옮기기·두 번 탭 확대/원래대로. */
function ZoomablePlan({ plan, title, width, height, isActive, onZoomChange }: ZoomablePlanProps) {
  const [scale] = useState(() => new Animated.Value(MIN_ZOOM));
  const [translateX] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(0));
  // 제스처가 끝난 뒤의 값. 다음 제스처는 여기서 시작한다(제스처 도중에는 바뀌지 않는다).
  const [base, setBase] = useState({ scale: MIN_ZOOM, x: 0, y: 0 });
  const isZoomed = base.scale > MIN_ZOOM;

  function settle(nextScale: number, nextX: number, nextY: number, isAnimated: boolean) {
    const clampedScale = clampZoom(nextScale);
    const x = clampPan(nextX, clampedScale, width);
    const y = clampPan(nextY, clampedScale, height);
    setBase({ scale: clampedScale, x, y });
    onZoomChange(clampedScale > MIN_ZOOM);
    if (!isAnimated) {
      scale.setValue(clampedScale);
      translateX.setValue(x);
      translateY.setValue(y);
      return;
    }
    Animated.parallel(
      [
        { value: scale, toValue: clampedScale },
        { value: translateX, toValue: x },
        { value: translateY, toValue: y },
      ].map(({ value, toValue }) =>
        Animated.timing(value, {
          toValue,
          duration: ZOOM_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    ).start();
  }

  // 다른 장으로 넘어가면 원래 크기로(렌더 중 상태 맞추기, 움직임 값은 아래 effect에서).
  if (!isActive && isZoomed) {
    setBase({ scale: MIN_ZOOM, x: 0, y: 0 });
  }
  useEffect(() => {
    if (!isActive) {
      scale.setValue(MIN_ZOOM);
      translateX.setValue(0);
      translateY.setValue(0);
    }
  }, [isActive, scale, translateX, translateY]);

  const pinchGesture = Gesture.Pinch()
    .runOnJS(true)
    .onUpdate((event) => {
      // 줄이는 동안은 조금 덜 줄어 보이게 두고, 손을 떼면 1배로 돌아간다.
      scale.setValue(Math.max(0.8, Math.min(base.scale * event.scale, 5)));
    })
    .onEnd((event) => {
      settle(base.scale * event.scale, base.x, base.y, true);
    });

  const panGesture = Gesture.Pan()
    .runOnJS(true)
    .enabled(isZoomed)
    .onUpdate((event) => {
      const { scale: currentScale, x, y } = base;
      translateX.setValue(clampPan(x + event.translationX, currentScale, width));
      translateY.setValue(clampPan(y + event.translationY, currentScale, height));
    })
    .onEnd((event) => {
      const { scale: currentScale, x, y } = base;
      settle(currentScale, x + event.translationX, y + event.translationY, false);
    });

  const doubleTapGesture = Gesture.Tap()
    .runOnJS(true)
    .numberOfTaps(2)
    .onEnd(() => {
      settle(getDoubleTapZoom(base.scale), 0, 0, true);
    });

  const gesture = Gesture.Race(doubleTapGesture, Gesture.Simultaneous(pinchGesture, panGesture));

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.page, { width, height }]}>
        <Animated.View
          style={[styles.fill, { transform: [{ translateX }, { translateY }, { scale }] }]}
        >
          {plan.imageUrl ? (
            <Image
              source={{ uri: plan.imageUrl }}
              style={styles.fill}
              contentFit="contain"
              accessibilityLabel={title}
            />
          ) : null}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  // Figma: 위 14 · 아래 10 · 왼쪽 20 · 오른쪽 12, 사이 8
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
    paddingBottom: fineSpacing[10],
    paddingLeft: spacing[20],
    paddingRight: spacing[12],
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.title18Bold,
    flexShrink: 1,
    color: colors.textAccent,
  },
  count: {
    ...textStyles.body16Medium,
    color: colors.textSecondary,
  },
  closeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.viewerCloseButton,
    height: sizes.viewerCloseButton,
  },
  body: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.bgSubtle,
  },
  page: {
    overflow: 'hidden',
  },
});
