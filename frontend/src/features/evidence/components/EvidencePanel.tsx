import { useMemo } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/Badge';
import { LinkLabel } from '@/components/LinkLabel';
import { colors, sheetShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { getEvidenceDisplayMode, getResultBadge } from '../location';
import type { ConditionResult, EvidenceItem } from '../types';
import { EvidenceQuoteCard } from './EvidenceQuoteCard';

// 손잡이를 이만큼 끌면 접거나 펼친다.
const DRAG_THRESHOLD = 24;

interface EvidencePanelProps {
  title: string;
  /** 「근거 1 / 2」의 앞말. 중복신청 안내는 판정 근거가 아니라 공고문 안내라 「공고문 내용」(-795) */
  itemLabel: string;
  result: ConditionResult | null;
  item: EvidenceItem;
  itemIndex: number;
  itemCount: number;
  isCollapsed: boolean;
  onCollapsedChange: (isCollapsed: boolean) => void;
  onPreviousPress: () => void;
  onNextPress: () => void;
}

/**
 * 원문 뷰어 아래의 근거 시트(`525:588`·`700:724`). 아래로 끌면 머리만 남기고 접혀(`700:853`) 원문이 커진다.
 * 루트 레이아웃에 제스처 래퍼를 새로 감싸지 않으려고 RN PanResponder를 쓴다.
 */
export function EvidencePanel({
  title,
  itemLabel,
  result,
  item,
  itemIndex,
  itemCount,
  isCollapsed,
  onCollapsedChange,
  onPreviousPress,
  onNextPress,
}: EvidencePanelProps) {
  const insets = useSafeAreaInsets();
  const isLocationUnknown = getEvidenceDisplayMode(item) === 'unknown';
  const hasPrevious = itemIndex > 0;
  const hasNext = itemIndex < itemCount - 1;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 4,
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > DRAG_THRESHOLD && !isCollapsed) {
            onCollapsedChange(true);
          } else if (gesture.dy < -DRAG_THRESHOLD && isCollapsed) {
            onCollapsedChange(false);
          }
        },
      }),
    [isCollapsed, onCollapsedChange],
  );

  return (
    <View style={[styles.container, { paddingBottom: spacing[24] + insets.bottom }]}>
      <View {...panResponder.panHandlers}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isCollapsed ? '근거 시트 펼치기' : '근거 시트 접기'}
          onPress={() => onCollapsedChange(!isCollapsed)}
          style={styles.handleRow}
        >
          <View style={styles.handle} />
        </Pressable>
        <View style={styles.head}>
          <Text style={styles.caption}>
            {isLocationUnknown ? '위치 미확인' : `${itemLabel} ${itemIndex + 1} / ${itemCount}`}
          </Text>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{title}</Text>
            {result && !isLocationUnknown && <Badge {...getResultBadge(result)} />}
          </View>
        </View>
      </View>

      {!isCollapsed && (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            <EvidenceQuoteCard item={item} />
          </ScrollView>
          {(hasPrevious || hasNext) && (
            <View style={styles.links}>
              {hasPrevious && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="이전 근거"
                  onPress={onPreviousPress}
                  hitSlop={spacing[8]}
                  style={styles.previousLink}
                >
                  <LinkLabel label="이전" style={styles.link} direction="back" />
                </Pressable>
              )}
              {hasNext && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="다음 근거"
                  onPress={onNextPress}
                  hitSlop={spacing[8]}
                >
                  <LinkLabel label="다음" style={styles.link} />
                </Pressable>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing[12],
    paddingTop: spacing[8],
    paddingHorizontal: spacing[20],
    borderTopLeftRadius: radius[20],
    borderTopRightRadius: radius[20],
    backgroundColor: colors.surface,
    boxShadow: sheetShadow,
  },
  handleRow: {
    alignItems: 'center',
    paddingBottom: spacing[12],
  },
  handle: {
    width: sizes.sheetHandleWidth,
    height: sizes.sheetHandleHeight,
    borderRadius: radius[2],
    backgroundColor: colors.border,
  },
  head: {
    gap: spacing[4],
  },
  caption: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[8],
  },
  title: {
    ...textStyles.body16Bold,
    flexShrink: 1,
    color: colors.textPrimary,
  },
  body: {
    maxHeight: sizes.evidencePanelBodyMaxHeight,
  },
  bodyContent: {
    gap: spacing[12],
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  // 이전 링크는 왼쪽 끝, 다음은 오른쪽 끝에 둔다. 마지막 근거는 위쪽 뒤로 가기로 닫는다.
  previousLink: {
    marginRight: 'auto',
  },
  link: {
    ...textStyles.caption12Bold,
    color: colors.textAccent,
  },
});
