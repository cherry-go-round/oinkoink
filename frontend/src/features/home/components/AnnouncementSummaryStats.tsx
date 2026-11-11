import { router } from 'expo-router';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import type { AnnouncementStatusTab } from '@/features/announcements/types';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, statsShadow } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { AnnouncementSummary } from '../types';

// Figma 「메모 · 홈 모션」 ⑤: 처음 불러올 때만 0에서 올라가고, 새로고침으로 바뀌면 크로스페이드만.
const COUNT_UP_DURATION = 500;
const COUNT_CHANGE_FADE_DURATION = 150;

interface AnnouncementSummaryStatsProps {
  summary: AnnouncementSummary;
}

/**
 * 관심 지역 공고 접수 현황(A20, Figma 홈 확정 `1987:1859`). 흰 카드 하나에 세 칸을 위쪽 맞춤으로 두고,
 * 칸 사이 구분선(40)은 카드 세로 가운데에 둔다. 칸을 누르면 공고 목록을 그 접수 상태로 연다.
 * 처음 그릴 때 숫자가 0에서 올라간다(「동작 줄이기」면 페이드인만).
 */
export function AnnouncementSummaryStats({ summary }: AnnouncementSummaryStatsProps) {
  const countUp = useCountUpRatio();
  const stats: SummaryStatProps[] = [
    { label: '접수 전', count: summary.upcomingCount, status: 'beforeReceipt' },
    { label: '접수 중', count: summary.openCount, status: 'receiving' },
    // 마감 후 30일 안의 공고만 센다(A20 closedCount).
    { label: '접수 마감', count: summary.closedCount, caption: '최근 30일', status: 'closed' },
  ];

  return (
    <View style={styles.container}>
      {stats.map((stat, index) => (
        <Fragment key={stat.status}>
          {index > 0 && <View style={styles.divider} />}
          <SummaryStat {...stat} countUp={countUp} />
        </Fragment>
      ))}
    </View>
  );
}

interface SummaryStatProps {
  label: string;
  count: number;
  /** 건수 아래 작은 설명 */
  caption?: string;
  status: AnnouncementStatusTab;
  countUp?: CountUp;
}

function SummaryStat({ label, count, caption, status, countUp }: SummaryStatProps) {
  const fade = useChangeFade(count);
  const shownCount = countUp ? Math.round(count * countUp.ratio) : count;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}, ${count}건${caption ? `, ${caption}` : ''}`}
      onPress={() => router.push({ pathname: '/announcements', params: { status } })}
      style={styles.stat}
    >
      <Text style={styles.label}>{label}</Text>
      <Animated.Text
        style={[styles.count, { opacity: countUp?.isFading ? countUp.opacity : fade }]}
      >
        {shownCount}건
      </Animated.Text>
      {caption && <Text style={styles.caption}>{caption}</Text>}
    </Pressable>
  );
}

interface CountUp {
  /** 0~1. 숫자에 곱해 보인다 */
  ratio: number;
  /** 「동작 줄이기」면 숫자는 바로 보이고 투명도로만 나타난다 */
  isFading: boolean;
  opacity: Animated.Value;
}

/** 처음 그릴 때 0→1(500ms ease-out). 「동작 줄이기」면 1로 두고 페이드인만 한다. */
function useCountUpRatio(): CountUp {
  const isReduceMotion = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));
  const [ratio, setRatio] = useState(0);

  useEffect(() => {
    const listenerId = progress.addListener(({ value }) => setRatio(value));
    const animation = Animated.parallel([
      Animated.timing(progress, {
        toValue: 1,
        duration: COUNT_UP_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: COUNT_UP_DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => {
      animation.stop();
      progress.removeListener(listenerId);
    };
  }, [opacity, progress]);

  return isReduceMotion
    ? { ratio: 1, isFading: ratio < 1, opacity }
    : { ratio, isFading: false, opacity };
}

/** 값이 바뀌면(새로고침) 새 숫자를 150ms 동안 나타나게 한다. 처음 그릴 때는 움직이지 않는다. */
function useChangeFade(value: number) {
  const [opacity] = useState(() => new Animated.Value(1));
  const previousValueRef = useRef(value);

  useEffect(() => {
    if (previousValueRef.current === value) {
      return;
    }
    previousValueRef.current = value;
    opacity.setValue(0);
    Animated.timing(opacity, {
      toValue: 1,
      duration: COUNT_CHANGE_FADE_DURATION,
      useNativeDriver: true,
    }).start();
  }, [opacity, value]);

  return opacity;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[8],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: statsShadow,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: fineSpacing[2],
    padding: fineSpacing[10],
  },
  divider: {
    alignSelf: 'center',
    width: 1,
    height: sizes.homeStatsDividerHeight,
    backgroundColor: colors.statsDivider,
  },
  label: {
    ...textStyles.body14Medium,
    color: colors.textSecondary,
  },
  count: {
    ...textStyles.title22Bold,
    color: colors.textAccent,
  },
  caption: {
    ...textStyles.caption11Medium,
    color: colors.textSecondary,
  },
});
