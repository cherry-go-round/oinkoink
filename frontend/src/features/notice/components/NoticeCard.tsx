import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { ScrapButton } from '@/components/ScrapButton';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { cardPressedShadow, cardShadow, colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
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

interface NoticeCardProps {
  notice: NoticeListItem;
  /** 응답의 기준 날짜(`asOf`). D-day를 이 날짜로 센다 */
  today: DateKey;
  onPress: (noticeId: string) => void;
  /** 제목에서 강조할 검색어(검색 화면) */
  highlightKeyword?: string;
  /** 스크랩 버튼을 누름(-778). 없으면 버튼을 그리지 않는다 */
  onScrapPress?: (noticeId: string, isBookmarked: boolean) => void;
  /** 스크랩 저장·해제 요청 중이면 버튼을 잠근다 */
  isScrapPending?: boolean;
}

/**
 * 공고 카드(Figma 공고 목록 11/12 `2047:545`). 맨 위 마감·시작 한 줄, 제목, 공급주체·지역·총 호수 줄, 접수일 줄.
 * 선착순 공고는 윗줄 옆에 작은 칩을 단다(-706 결정 B, Figma 시안 `2093:899`).
 * 오른쪽 아래에 스크랩 버튼(-778, Figma `Scrap Button` `359:121`). 버튼을 눌러도 카드 이동은 일어나지 않는다.
 * 단지 이미지·조회수는 데이터가 없거나 보류라서 그리지 않는다.
 * 판정 배지는 Figma에서 보류라 아직 그리지 않는다(-327 열린 질문 1).
 * 누르는 동안 0.98배로 줄고 그림자가 약해진다(-710). 「동작 줄이기」면 크기는 그대로 두고 그림자만 바뀐다.
 */
export function NoticeCard({
  notice,
  today,
  onPress,
  highlightKeyword,
  onScrapPress,
  isScrapPending = false,
}: NoticeCardProps) {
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
            <Text style={[styles.meta, onScrapPress && styles.besideScrap]}>
              {metaItems.join(' · ')}
            </Text>
            <Text style={[styles.schedule, onScrapPress && styles.besideScrap]}>
              {getReceiptLine(notice.receipt, '접수')}
            </Text>
          </View>
          {onScrapPress ? (
            <ScrapButton
              isScrapped={notice.bookmarked}
              isDisabled={isScrapPending}
              onPress={() => onScrapPress(notice.noticeId, notice.bookmarked)}
              style={styles.scrapButton}
            />
          ) : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma 카드 안쪽 위·왼쪽·아래 16, 오른쪽 8(스크랩 버튼 자리). 글은 오른쪽 8을 더 비워 시안처럼 16에서 끝난다.
  container: {
    gap: fineSpacing[6],
    paddingTop: spacing[16],
    paddingBottom: spacing[16],
    paddingLeft: spacing[16],
    paddingRight: spacing[8],
    borderRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: cardShadow,
  },
  pressed: {
    boxShadow: cardPressedShadow,
  },
  topLine: {
    paddingRight: spacing[8],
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
    paddingRight: spacing[8],
  },
  // 공급주체·접수일 줄은 오른쪽 아래 스크랩 버튼과 겹치지 않게 비운다(Figma 259/303)
  besideScrap: {
    marginRight: sizes.scrapButton + spacing[4],
  },
  scrapButton: {
    position: 'absolute',
    right: spacing[8],
    bottom: spacing[16],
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
