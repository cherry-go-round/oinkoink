import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NowTaskChip } from '../nextTaskScreen';

// 할 일이 바뀌면(「제출했어요」 뒤 등) 새 글자를 페이드로 보인다(Figma 08 주석 ④ 150ms).
const CHANGE_FADE_DURATION = 150;

interface NowTaskBoxProps {
  chip: NowTaskChip | null;
  /** 지금 할 일 하나(11/16 결정: 상자에는 한 가지만) */
  title: string;
  /** 「10.30 (금) 16:00 마감」. 날짜가 없으면 null */
  dueText: string | null;
  /** 「제출 방법 · LH청약플러스 온라인 제출」. 원문(methodText)이 길 수 있어 한 줄로 자른다. 없으면 null */
  methodText: string | null;
}

/**
 * 할 일 화면 맨 위 회색 강조 상자(Figma 08 「진행 중 · 다음 할 일 → 할 일 화면 · 확정」 `2829:6848`).
 * 「지금 할 일」 머리와 오른쪽 칩, 할 일 이름, 마감 줄, 방법 줄. 다음 일은 아래 「이후 할 일」이 보인다.
 */
export function NowTaskBox({ chip, title, dueText, methodText }: NowTaskBoxProps) {
  const opacity = useChangeFade(title);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>지금 할 일</Text>
        {chip && (
          <View style={chip.tone === 'muted' ? styles.mutedChip : undefined}>
            <Text style={chip.tone === 'deadline' ? styles.deadlineLabel : styles.mutedChipLabel}>
              {chip.label}
            </Text>
          </View>
        )}
      </View>
      <Animated.View style={[styles.body, { opacity }]}>
        <Text style={styles.title}>{title}</Text>
        {dueText && <Text style={styles.description}>{dueText}</Text>}
        {methodText && (
          <Text style={styles.method} numberOfLines={1}>
            {methodText}
          </Text>
        )}
      </Animated.View>
    </View>
  );
}

/** 글자가 바뀌면 0 → 1로 짧게 나타낸다. 처음 그릴 때와 「동작 줄이기」면 바로 보인다. */
function useChangeFade(key: string): Animated.Value {
  const isReduceMotion = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const previousKey = useRef(key);
  useEffect(() => {
    if (previousKey.current === key) {
      return;
    }
    previousKey.current = key;
    if (isReduceMotion) {
      opacity.setValue(1);
      return;
    }
    opacity.setValue(0);
    Animated.timing(opacity, {
      toValue: 1,
      duration: CHANGE_FADE_DURATION,
      useNativeDriver: true,
    }).start();
  }, [key, isReduceMotion, opacity]);
  return opacity;
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    padding: spacing[20],
    borderRadius: radius[16],
    backgroundColor: colors.bgSubtle,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[8],
  },
  headerLabel: {
    ...textStyles.caption12Bold,
    color: colors.textPrimary,
  },
  deadlineLabel: {
    ...textStyles.caption12Bold,
    color: colors.statusError,
  },
  mutedChip: {
    paddingVertical: fineSpacing[3],
    paddingHorizontal: spacing[8],
    borderRadius: radius[8],
    backgroundColor: colors.surface,
  },
  mutedChipLabel: {
    ...textStyles.caption12Bold,
    color: colors.textSecondary,
  },
  body: {
    gap: fineSpacing[6],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.body14Regular,
    color: colors.textSecondary,
  },
  method: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
