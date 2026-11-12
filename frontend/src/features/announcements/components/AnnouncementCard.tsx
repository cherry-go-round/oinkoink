import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cardPressedShadow, cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';
import type { DateKey } from '@/utils/date';
import { getRegionLine } from '@/utils/region/region';

import { splitByKeyword } from '../keywordHighlight';
import { getNoticeTopLine, getReceiptLine, type NoticeTopLineTone } from '../receipt';
import type { NoticeListItem } from '../types';

// Figma 주석 ④ `2047:545`: 누르는 동안 0.98배 + 그림자 약하게(100ms)
const PRESSED_SCALE = 0.98;
const PRESS_DURATION = 100;

const TOP_LINE_COLORS: Record<NoticeTopLineTone, string> = {
  urgent: colors.statusError,
  normal: colors.textPrimary,
  muted: colors.textSecondary,
};

interface AnnouncementCardProps {
  notice: NoticeListItem;
  /** 응답의 기준 날짜(`asOf`). D-day를 이 날짜로 센다 */
  today: DateKey;
  onPress: (noticeId: string) => void;
  /** 제목에서 강조할 검색어(검색 화면) */
  highlightKeyword?: string;
}

/**
 * 공고 카드(Figma 공고 목록 11/12 `2047:545`). 맨 위 마감·시작 한 줄, 제목, 공급주체·지역·총 호수 줄, 접수일 줄.
 * 선착순 공고는 윗줄 옆에 작은 칩을 단다(-706 결정 B, Figma 시안 `2093:899`).
 * 스크랩은 BE API가 생기기 전이라, 단지 이미지·조회수는 데이터가 없거나 보류라서 그리지 않는다.
 * 판정 배지는 Figma에서 보류라 아직 그리지 않는다(-327 열린 질문 1).
 * 누르는 동안 0.98배로 줄고 그림자가 약해진다(-710). 「동작 줄이기」면 크기는 그대로 두고 그림자만 바뀐다.
 */
export function AnnouncementCard({
  notice,
  today,
  onPress,
  highlightKeyword,
}: AnnouncementCardProps) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const topLine = getNoticeTopLine(notice, today);
  const isFirstComeVisible = !notice.canceled && notice.firstComeFirstServed;
  const metaItems = [
    notice.agency,
    getRegionLine(notice),
    notice.totalUnits !== null ? `총 ${notice.totalUnits.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, { toValue, duration: PRESS_DURATION, useNativeDriver: true }).start();
  }

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => onPress(notice.noticeId)}
      onPressIn={() => animateScale(PRESSED_SCALE)}
      onPressOut={() => animateScale(1)}
    >
      {({ pressed }) => (
        <Animated.View
          style={[styles.container, pressed && styles.pressed, { transform: [{ scale }] }]}
        >
          <View style={styles.topLine}>
            <Text style={[styles.topLineText, { color: TOP_LINE_COLORS[topLine.tone] }]}>
              {topLine.text}
            </Text>
            {isFirstComeVisible && (
              <View style={styles.firstComeChip}>
                <Text style={styles.firstComeLabel}>선착순</Text>
              </View>
            )}
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>
              {splitByKeyword(notice.title, highlightKeyword).map((part, index) =>
                part.isMatch ? (
                  <Text key={index} style={styles.highlight}>
                    {part.text}
                  </Text>
                ) : (
                  part.text
                ),
              )}
            </Text>
            <Text style={styles.meta}>{metaItems.join(' · ')}</Text>
            <Text style={styles.schedule}>{getReceiptLine(notice.receipt, '접수')}</Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  pressed: {
    boxShadow: cardPressedShadow,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: fineSpacing[6],
  },
  topLineText: {
    ...textStyles.caption12Bold,
  },
  firstComeChip: {
    paddingHorizontal: fineSpacing[6],
    paddingVertical: 1,
    borderRadius: radius[4],
    backgroundColor: colors.bgInfo,
  },
  firstComeLabel: {
    ...textStyles.caption11Medium,
    color: colors.textPrimary,
  },
  highlight: {
    color: colors.textAccent,
    backgroundColor: colors.bgInfo,
  },
  text: {
    gap: spacing[4],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  schedule: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
});
