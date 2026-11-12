import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import {
  getDayOfMonth,
  getMonthEnd,
  getWeekday,
  shiftDate,
  WEEKDAY_LABELS,
  type DateKey,
} from '@/utils/date';

import { getSwipeDirection } from '../daySwipe';
import { sortDayItems } from '../scheduleRows';
import { filterDayScheduleItems } from '../schedulePeriods';
import type { ScheduleItem } from '../types';
import { ScheduleDayRow } from './ScheduleDayRow';

interface DayScheduleCardProps {
  /** 열린 날짜. null이면 닫혀 있다 */
  date: DateKey | null;
  /** 보고 있는 달 1일. 카드는 이 달 안에서만 넘긴다(-670 계획서 열린 질문 2) */
  monthStart: DateKey;
  today: DateKey;
  items: ScheduleItem[];
  onDateChange: (date: DateKey) => void;
  onClose: () => void;
}

/** 카드 밖 날짜 제목. 예: '11월 19일 목'(Figma 그날 카드 `날짜 제목`). */
function formatCardDate(date: DateKey): string {
  const month = Number(date.slice(5, 7));
  return `${month}월 ${getDayOfMonth(date)}일 ${WEEKDAY_LABELS[getWeekday(date)]}`;
}

// 모션(ms·px). Figma 07 일정 「메모 · 일정 모션」 ①~⑦과 같은 번호(11/12 -716).
// ① 열기: 막이 진해지고, 날짜 제목·카드·「‹ 오늘」 묶음이 아래에서 올라오며 나타난다.
const OPEN_DIM_DURATION = 200;
const OPEN_CONTENT_DURATION = 240;
const OPEN_OFFSET = 16;
// ② 닫기: 묶음이 조금 내려가며 사라지고 막도 걷힌다.
const CLOSE_DURATION = 180;
const CLOSE_OFFSET = 8;
// ④·⑤ 놓은 뒤 옆 날 카드가 가운데로 들어오는 시간, 제자리로 돌아오는 시간(튕김 없음).
const SLIDE_DURATION = 260;
const SETTLE_DURATION = 200;
// ⑥ 「‹ 오늘」이 멀리 있을 때: 지금 카드가 사라졌다가 오늘 카드가 나타난다.
const TODAY_FADE_OUT_DURATION = 120;
const TODAY_FADE_IN_DURATION = 160;
// 동작 줄이기: 이동 없이 투명도만, 넘기기·오늘은 바로 바꾼다.
const REDUCED_FADE_DURATION = 150;
const EASE_OUT = Easing.out(Easing.cubic);
const EASE_IN = Easing.in(Easing.cubic);
// 놓은 뒤 줄 누름을 막아 두는 시간(ms).
const PRESS_BLOCK_AFTER_DRAG = 100;
// 끝(달의 첫날·마지막 날)에서 더 밀면 덜 따라오게 한다.
const EDGE_RESISTANCE = 0.3;

/**
 * 값을 정해진 시간·곡선으로 옮긴다. 그날 카드의 움직임은 모두 JS로 움직인다.
 * 네이티브로 옮기면 안드로이드에서 앱이 아는 카드 위치가 옮기기 전 그대로 남아, 손가락이 조금만 움직여도
 * 줄 밖으로 나간 것으로 보고 줄 누름을 취소한다(넘겨 온 날의 줄이 눌리지 않던 문제, -716).
 */
function animateTo(
  value: Animated.Value,
  toValue: number,
  duration: number,
  easing: (input: number) => number,
): Animated.CompositeAnimation {
  return Animated.timing(value, { toValue, duration, easing, useNativeDriver: false });
}

/** ④·⑤ 옆 날로 넘어가는 움직임. 동작 줄이기면 움직임 없이 바로 끝낸다. */
function slideTrack(
  translateX: Animated.Value,
  toValue: number,
  isReduceMotion: boolean,
  onDone: () => void,
) {
  if (isReduceMotion) {
    onDone();
    return;
  }
  animateTo(translateX, toValue, SLIDE_DURATION, EASE_OUT).start(onDone);
}

/**
 * 그날 일정 카드(Figma 07 일정 「PRE-04 일정 탭 · 확정 (11/12 새 버전)」, -670·-716).
 * 날짜는 카드 밖에 크게. 카드를 옆으로 끌면 손가락을 따라 움직이고, 양옆 끝에 보이던 전날·다음 날 카드가
 * 함께 들어온다. 놓으면 넘기거나 제자리로 돌아간다. 「‹ 오늘」로 오늘. 바깥 누름·뒤로 가기로 닫는다(× 없음).
 * 움직임은 Figma 「메모 · 일정 모션」 ①~⑦을 따른다.
 */
export function DayScheduleCard({
  date,
  monthStart,
  today,
  items,
  onDateChange,
  onClose,
}: DayScheduleCardProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [translateX] = useState(() => new Animated.Value(0));
  // 놓은 뒤 옆 카드가 들어오는 중. 이때는 새로 끌거나 누르지 않는다.
  const [isSliding, setIsSliding] = useState(false);
  // 끄는 중(놓은 직후 잠깐 포함). 이때는 줄 누름을 막는다. 웹은 끌고 놓은 자리의 줄에 누름이 한 번 더 온다.
  const [isDragging, setIsDragging] = useState(false);
  // ①·② 열기·닫기 움직임: 뒤 막 진하기, 묶음 투명도·세로 위치. ⑥ 「‹ 오늘」 사라졌다 나타나기: 카드 줄 투명도.
  const [dimOpacity] = useState(() => new Animated.Value(0));
  const [contentOpacity] = useState(() => new Animated.Value(0));
  const [contentOffset] = useState(() => new Animated.Value(OPEN_OFFSET));
  const [trackOpacity] = useState(() => new Animated.Value(1));
  // 닫히는 중. 움직임이 끝나야 부모에게 닫힘을 알린다.
  const [isClosing, setIsClosing] = useState(false);
  const isReduceMotion = useReduceMotion();
  const isOpen = date !== null;

  // 넘긴 뒤 카드 줄을 가운데로 되돌리는 때. 새 날짜 카드가 그려지는 순간에 맞춘다.
  // 넘기기가 끝나자마자 되돌리면 새 카드가 그려지기 전 한순간 옛 날짜 카드가 보여 글자가 늦게 바뀌는 것처럼 보인다.
  useLayoutEffect(() => {
    translateX.setValue(0);
  }, [date, translateX]);

  // ① 열릴 때마다 처음 모습(막 없음·묶음 16 아래·투명)에서 시작한다.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    translateX.setValue(0);
    trackOpacity.setValue(1);
    dimOpacity.setValue(0);
    contentOpacity.setValue(0);
    contentOffset.setValue(isReduceMotion ? 0 : OPEN_OFFSET);
    const dimDuration = isReduceMotion ? REDUCED_FADE_DURATION : OPEN_DIM_DURATION;
    const contentDuration = isReduceMotion ? REDUCED_FADE_DURATION : OPEN_CONTENT_DURATION;
    Animated.parallel([
      animateTo(dimOpacity, 1, dimDuration, EASE_OUT),
      animateTo(contentOpacity, 1, contentDuration, EASE_OUT),
      animateTo(contentOffset, 0, contentDuration, EASE_OUT),
    ]).start();
  }, [isOpen, isReduceMotion, translateX, trackOpacity, dimOpacity, contentOpacity, contentOffset]);

  // ② 바깥 누름·뒤로 가기. 줄을 눌러 다른 화면으로 갈 때는 다음 화면을 가리지 않게 onClose를 바로 쓴다.
  function handleCloseRequest() {
    if (isClosing) {
      return;
    }
    setIsClosing(true);
    const duration = isReduceMotion ? REDUCED_FADE_DURATION : CLOSE_DURATION;
    Animated.parallel([
      animateTo(dimOpacity, 0, duration, EASE_IN),
      animateTo(contentOpacity, 0, duration, EASE_IN),
      animateTo(contentOffset, isReduceMotion ? 0 : CLOSE_OFFSET, duration, EASE_IN),
    ]).start(() => {
      setIsClosing(false);
      onClose();
    });
  }

  const monthEnd = getMonthEnd(monthStart);
  const previousDate = date !== null && date > monthStart ? shiftDate(date, -1) : null;
  const nextDate = date !== null && date < monthEnd ? shiftDate(date, 1) : null;
  const isTodayInMonth = today >= monthStart && today <= monthEnd;
  const dayCount = date === null ? 0 : filterDayScheduleItems(items, date).length;

  // 카드 한 칸 거리 = 카드 폭 + 카드 사이(화면 끝 여백 24 − 옆 카드가 보이는 12).
  const cardWidth = width - sizes.dayCardSide * 2;
  const stride = cardWidth + sizes.dayCardSide - sizes.dayCardPeek;

  const panResponder = useMemo(() => {
    function slideTo(direction: -1 | 1, target: DateKey) {
      setIsSliding(true);
      slideTrack(translateX, -direction * stride, isReduceMotion, () => {
        onDateChange(target);
        setIsSliding(false);
      });
    }

    // ④ 덜 끌었으면 튕김 없이 제자리로.
    function settle() {
      animateTo(translateX, 0, SETTLE_DURATION, EASE_OUT).start();
    }

    // 놓은 뒤 이어서 오는 누름까지 지나간 다음 줄 누름을 다시 연다.
    function endDrag() {
      setTimeout(() => setIsDragging(false), PRESS_BLOCK_AFTER_DRAG);
    }

    return PanResponder.create({
      // 가로로 더 많이 움직일 때만 가져온다. 세로 스크롤·줄 누름은 카드 안에 그대로 둔다.
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        !isSliding &&
        !isClosing &&
        Math.abs(gesture.dx) > fineSpacing[10] &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: () => setIsDragging(true),
      onPanResponderMove: (_, gesture) => {
        const isPastEdge =
          (gesture.dx > 0 && previousDate === null) || (gesture.dx < 0 && nextDate === null);
        translateX.setValue(isPastEdge ? gesture.dx * EDGE_RESISTANCE : gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        endDrag();
        const direction = getSwipeDirection(gesture.dx, gesture.vx, stride);
        if (direction === 1 && nextDate !== null) {
          slideTo(1, nextDate);
        } else if (direction === -1 && previousDate !== null) {
          slideTo(-1, previousDate);
        } else {
          settle();
        }
      },
      onPanResponderTerminate: () => {
        endDrag();
        settle();
      },
    });
  }, [
    translateX,
    stride,
    previousDate,
    nextDate,
    onDateChange,
    isSliding,
    isClosing,
    isReduceMotion,
  ]);

  // ⑤ 옆 날 카드 누름: 놓아서 넘길 때와 같은 움직임.
  function handleSidePress(direction: -1 | 1, target: DateKey) {
    if (isSliding || isClosing) {
      return;
    }
    setIsSliding(true);
    slideTrack(translateX, -direction * stride, isReduceMotion, () => {
      onDateChange(target);
      setIsSliding(false);
    });
  }

  // ⑥ 오늘이 바로 옆 날이면 한 칸 미끄러지고, 더 멀면 지금 카드가 사라졌다가 오늘 카드가 나타난다.
  function handleTodayPress() {
    if (isSliding || isClosing) {
      return;
    }
    if (previousDate === today) {
      handleSidePress(-1, today);
      return;
    }
    if (nextDate === today) {
      handleSidePress(1, today);
      return;
    }
    if (isReduceMotion) {
      translateX.setValue(0);
      onDateChange(today);
      return;
    }
    setIsSliding(true);
    animateTo(trackOpacity, 0, TODAY_FADE_OUT_DURATION, EASE_IN).start(() => {
      translateX.setValue(0);
      onDateChange(today);
      animateTo(trackOpacity, 1, TODAY_FADE_IN_DURATION, EASE_OUT).start(() => setIsSliding(false));
    });
  }

  /**
   * 카드 위 흐린 막의 진하기. 카드 자체는 불투명하게 두고(뒤 달력이 비치지 않게),
   * 옆 카드에만 막을 씌운다. 끌수록 가운데로 오는 카드의 막이 걷힌다.
   */
  function getVeilOpacity(offset: -1 | 0 | 1) {
    const outputRange: Record<-1 | 0 | 1, number[]> = {
      [-1]: [1, 1, 0],
      0: [1, 0, 1],
      1: [0, 1, 1],
    };
    return translateX.interpolate({
      inputRange: [-stride, 0, stride],
      outputRange: outputRange[offset],
      extrapolate: 'clamp',
    });
  }

  const cards: { offset: -1 | 0 | 1; cardDate: DateKey }[] = [];
  if (previousDate !== null) {
    cards.push({ offset: -1, cardDate: previousDate });
  }
  if (date !== null) {
    cards.push({ offset: 0, cardDate: date });
  }
  if (nextDate !== null) {
    cards.push({ offset: 1, cardDate: nextDate });
  }

  return (
    <Modal
      visible={isOpen}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleCloseRequest}
    >
      {/* 날짜 제목부터 「‹ 오늘」까지 한 덩어리를 안전 영역 세로 가운데에 둔다(Figma: 96~696, 화면 812의 가운데). */}
      <View style={[styles.backdrop, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Animated.View pointerEvents="none" style={[styles.dim, { opacity: dimOpacity }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="그날 일정 닫기"
          onPress={handleCloseRequest}
          style={StyleSheet.absoluteFill}
        />
        {date !== null && (
          <Animated.View
            pointerEvents={isClosing ? 'none' : 'box-none'}
            style={{ opacity: contentOpacity, transform: [{ translateY: contentOffset }] }}
          >
            <View pointerEvents="none" style={styles.header}>
              <Text style={styles.date}>{formatCardDate(date)}</Text>
              <Text style={styles.count}>{`일정 ${dayCount}개`}</Text>
            </View>
            <Animated.View
              pointerEvents="box-none"
              style={[styles.track, { opacity: trackOpacity }]}
              {...panResponder.panHandlers}
            >
              {cards.map(({ offset, cardDate }) => (
                <Animated.View
                  key={cardDate}
                  style={[
                    styles.cardSlot,
                    {
                      left: sizes.dayCardSide + offset * stride,
                      width: cardWidth,
                      transform: [{ translateX }],
                    },
                  ]}
                >
                  <DayCard
                    date={cardDate}
                    today={today}
                    items={items}
                    isPressBlocked={isDragging || isSliding || isClosing}
                    onNavigate={onClose}
                    onPress={offset === 0 ? undefined : () => handleSidePress(offset, cardDate)}
                  />
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.veil, { opacity: getVeilOpacity(offset) }]}
                  />
                </Animated.View>
              ))}
            </Animated.View>
            {isTodayInMonth && date !== today ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="오늘로"
                onPress={handleTodayPress}
                style={styles.todayButton}
              >
                <Icon name="chevron-left" size={16} color={colors.textInverse} />
                <Text style={styles.todayLabel}>오늘</Text>
              </Pressable>
            ) : (
              // 버튼이 없어도 자리를 비워 두어 카드가 위아래로 움직이지 않게 한다.
              <View pointerEvents="none" style={styles.todaySpace} />
            )}
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}

/**
 * 카드 한 장. 가운데 카드는 안을 눌러도 닫히지 않게 누름을 받아 두고, 줄을 누르면 카드를 닫고 화면을 옮긴다.
 * 옆 카드는 누르면 그날로 넘어간다(`onPress`).
 */
function DayCard({
  date,
  today,
  items,
  isPressBlocked,
  onNavigate,
  onPress,
}: {
  date: DateKey;
  today: DateKey;
  items: ScheduleItem[];
  /** 끄는 중·넘기는 중이라 줄·옆 카드 누름을 막는다 */
  isPressBlocked: boolean;
  onNavigate: () => void;
  onPress?: () => void;
}) {
  const dayItems = sortDayItems(filterDayScheduleItems(items, date));
  return (
    <Pressable
      accessible={onPress !== undefined}
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={isPressBlocked}
      onPress={onPress ?? (() => undefined)}
      style={styles.card}
    >
      {dayItems.length === 0 ? (
        <Text style={styles.empty}>이 날은 일정이 없어요</Text>
      ) : (
        <ScrollView
          pointerEvents={onPress ? 'none' : 'auto'}
          contentContainerStyle={styles.cardContent}
        >
          {dayItems.map((item) => (
            <ScheduleDayRow
              key={item.id}
              item={item}
              date={date}
              today={today}
              titleLines={2}
              disabled={isPressBlocked}
              onNavigate={onNavigate}
            />
          ))}
        </ScrollView>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
  },
  // ① 뒤 막. 열릴 때 0 → 1로 진해진다(색 자체가 62% 진하기).
  dim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scheduleDim,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: fineSpacing[10],
    paddingHorizontal: sizes.dayCardSide,
  },
  date: {
    ...textStyles.title28Bold,
    color: colors.textInverse,
  },
  count: {
    ...textStyles.body16Medium,
    color: colors.textInverse,
  },
  // 카드 세 장(전날·그날·다음 날)을 가로로 놓는 줄. 양옆 카드는 화면 끝에 12만 보인다.
  track: {
    height: sizes.dayCardHeight,
    marginTop: sizes.dayCardHeaderGap,
    // 웹에서 마우스로 끌 때 글자가 선택되지 않게 한다.
    userSelect: 'none',
  },
  // 옆 카드 막(Figma `옆날 카드` 흰색 85%를 어두운 막 위에 둔 것과 같은 진하기).
  veil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius[24],
    backgroundColor: colors.schedulePeekVeil,
  },
  cardSlot: {
    position: 'absolute',
    top: 0,
    height: sizes.dayCardHeight,
  },
  card: {
    flex: 1,
    borderRadius: radius[24],
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardContent: {
    gap: spacing[4],
    paddingVertical: spacing[24],
    paddingHorizontal: spacing[20],
  },
  empty: {
    ...textStyles.body14Medium,
    paddingVertical: spacing[40],
    textAlign: 'center',
    color: colors.textSecondary,
  },
  todayButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: fineSpacing[6],
    height: sizes.dayCardTodayHeight,
    marginTop: spacing[24],
    paddingLeft: spacing[20],
    paddingRight: spacing[24],
    borderRadius: radius[24],
    backgroundColor: colors.textAccent,
  },
  todaySpace: {
    height: sizes.dayCardTodayHeight,
    marginTop: spacing[24],
  },
  todayLabel: {
    ...textStyles.body16Bold,
    color: colors.textInverse,
  },
});
