import { Animated, StyleSheet, Text, View } from 'react-native';

import { useChangeFade } from '@/hooks/useChangeFade';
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
  const opacity = useChangeFade(title, CHANGE_FADE_DURATION);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>지금 할 일</Text>
        {chip && (
          <View
            style={[styles.chip, chip.tone === 'deadline' ? styles.deadlineChip : styles.mutedChip]}
          >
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
          <Text style={styles.description} numberOfLines={1}>
            {methodText}
          </Text>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Figma: 안쪽 여백 20, 줄 사이 8, 모서리 20, 연회색 바탕
  container: {
    gap: spacing[8],
    padding: spacing[20],
    borderRadius: radius[20],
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
    color: colors.textAccent,
  },
  // 칩: 모서리 6, 위아래 2·좌우 6, 11 Bold. 마감은 연분홍 바탕 빨간 글자, 그 밖은 연회색 바탕 회색 글자.
  chip: {
    paddingVertical: fineSpacing[2],
    paddingHorizontal: fineSpacing[6],
    borderRadius: radius[6],
  },
  deadlineChip: {
    backgroundColor: colors.statusErrorBg,
  },
  mutedChip: {
    backgroundColor: colors.divider,
  },
  deadlineLabel: {
    ...textStyles.caption11Bold,
    color: colors.statusError,
  },
  mutedChipLabel: {
    ...textStyles.caption11Bold,
    color: colors.textSecondary,
  },
  body: {
    gap: spacing[8],
  },
  title: {
    ...textStyles.title22Bold,
    color: colors.textPrimary,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
