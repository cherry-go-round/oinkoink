import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { fineSpacing, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { NoticeBar, NoticePlaceBar } from '../cardBar';
import { MultipleApplicationNoticeBar } from './MultipleApplicationNoticeBar';

interface NoticeMultipleApplicationSectionProps {
  bars: NoticePlaceBar[];
  /** 줄을 누르면 중복신청 안내 시트를 연다 */
  onBarPress: (bar: NoticeBar) => void;
}

const COLLAPSED_COUNT = 2;

/**
 * 02 공고 상세 내 분석의 중복신청 안내(B14, DUP-01). 신청 관리 진행 중 카드와 같은 빨간 줄(-846, Figma 05-1
 * 「중복신청 안내를 신청 관리 줄 모양으로 · A안 확정」 `2926:1942`)을 BE 순서대로 그리고, 누르면 같은 안내 시트를 연다.
 * 3줄 이상이면 2줄 + 「외 n건 더 보기」. 줄이 없으면 아무것도 그리지 않는다(제한 없음 문구를 만들지 않는다).
 */
export function NoticeMultipleApplicationSection({
  bars,
  onBarPress,
}: NoticeMultipleApplicationSectionProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (bars.length === 0) {
    return null;
  }
  const isCollapsible = bars.length > COLLAPSED_COUNT;
  const visibleBars = isCollapsible && !isExpanded ? bars.slice(0, COLLAPSED_COUNT) : bars;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>중복신청 안내</Text>
      <View style={styles.bars}>
        {visibleBars.map((bar) => (
          <MultipleApplicationNoticeBar
            key={`${bar.applicationId}-${bar.notice.restrictionId}`}
            bar={bar}
            message={bar.message}
            onPress={onBarPress}
          />
        ))}
      </View>
      {isCollapsible && !isExpanded ? (
        <Pressable accessibilityRole="button" onPress={() => setIsExpanded(true)} hitSlop={8}>
          <Text style={styles.more}>외 {bars.length - COLLAPSED_COUNT}건 더 보기</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[8],
    // 분석 영역이 이미 좌우 여백을 갖는다.
    paddingTop: spacing[24],
  },
  title: {
    ...textStyles.body14Bold,
    color: colors.textPrimary,
  },
  bars: {
    gap: spacing[8],
  },
  more: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: fineSpacing[6],
  },
});
