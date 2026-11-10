import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { MultipleApplicationNoticeLine } from '../types';
import { MultipleApplicationNoticeRow } from './MultipleApplicationNoticeRow';

interface NoticeMultipleApplicationSectionProps {
  lines: MultipleApplicationNoticeLine[];
  onEvidencePress: (line: MultipleApplicationNoticeLine) => void;
  onActionPress: (line: MultipleApplicationNoticeLine) => void;
}

const COLLAPSED_COUNT = 2;

/**
 * 02 공고 상세의 중복신청 안내(B14, DUP-01). BE 순서(지금 신청 불가 → 앞으로 영향 → 상태 확인) 그대로 그리고,
 * 3줄 이상이면 2줄 + 「외 n건 더 보기」. 줄이 없으면 아무것도 그리지 않는다(제한 없음 문구를 만들지 않는다).
 */
export function NoticeMultipleApplicationSection({
  lines,
  onEvidencePress,
  onActionPress,
}: NoticeMultipleApplicationSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (lines.length === 0) {
    return null;
  }
  const isCollapsible = lines.length > COLLAPSED_COUNT;
  const visibleLines = isCollapsible && !isExpanded ? lines.slice(0, COLLAPSED_COUNT) : lines;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>중복신청 안내</Text>
      {visibleLines.map((line) => (
        <MultipleApplicationNoticeRow
          key={line.key}
          line={line}
          onEvidencePress={onEvidencePress}
          onActionPress={onActionPress}
        />
      ))}
      {isCollapsible && !isExpanded ? (
        <Pressable accessibilityRole="button" onPress={() => setIsExpanded(true)} hitSlop={8}>
          <Text style={styles.more}>외 {lines.length - COLLAPSED_COUNT}건 더 보기</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    // 분석 영역이 이미 좌우 여백을 갖는다.
    paddingTop: spacing[24],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  more: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: fineSpacing[6],
  },
});
