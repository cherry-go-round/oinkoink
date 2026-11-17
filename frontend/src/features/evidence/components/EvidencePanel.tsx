import { useMemo } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinkLabel } from '@/components/LinkLabel';
import { colors, sheetShadow } from '@/theme/colors';
import { radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import type { EvidenceItem } from '../types';
import { EvidenceQuoteCard } from './EvidenceQuoteCard';

// 손잡이를 이만큼 끌면 접거나 펼친다.
const DRAG_THRESHOLD = 24;

interface EvidencePanelProps {
  title: string;
  /** 보여 줄 관련 내용. 관련 내용을 찾지 못해 공고문을 처음부터 연 경우 null(안내 한 줄만 보인다) */
  item: EvidenceItem | null;
  itemIndex: number;
  itemCount: number;
  isCollapsed: boolean;
  onCollapsedChange: (isCollapsed: boolean) => void;
  onPreviousPress: () => void;
  onNextPress: () => void;
}

/**
 * 공고문 아래 시트(Figma 05-1 공고문 확정 `2734:19618`, -813). 아래로 끌면 머리만 남기고 접혀 공고문이 커진다.
 * 머리는 「1 / 2」와 누른 줄 이름이다. 결과 배지는 두지 않는다.
 * 루트 레이아웃에 제스처 래퍼를 새로 감싸지 않으려고 RN PanResponder를 쓴다.
 */
export function EvidencePanel({
  title,
  item,
  itemIndex,
  itemCount,
  isCollapsed,
  onCollapsedChange,
  onPreviousPress,
  onNextPress,
}: EvidencePanelProps) {
  const insets = useSafeAreaInsets();
  // 위치를 못 찾았다는 말은 따로 하지 않는다(-813). 그 경우 가리지 않을 뿐 머리는 똑같이 「1 / 2」다.
  const caption = item !== null ? `${itemIndex + 1} / ${itemCount}` : null;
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
          accessibilityLabel={isCollapsed ? '관련 내용 펼치기' : '관련 내용 접기'}
          onPress={() => onCollapsedChange(!isCollapsed)}
          style={styles.handleRow}
        >
          <View style={styles.handle} />
        </Pressable>
        <View style={styles.head}>
          {caption !== null && <Text style={styles.caption}>{caption}</Text>}
          <Text style={styles.title}>{title}</Text>
        </View>
      </View>

      {!isCollapsed && (
        <>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {item !== null ? (
              <EvidenceQuoteCard item={item} />
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  이 기준에 해당하는 내용을 찾지 못했어요. 공고문에서 확인해 주세요.
                </Text>
              </View>
            )}
          </ScrollView>
          {(hasPrevious || hasNext) && (
            <View style={styles.links}>
              {hasPrevious && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="이전"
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
                  accessibilityLabel="다음"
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
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  // 인용 카드(EvidenceQuoteCard)와 같은 상자에 안내 한 줄
  emptyCard: {
    padding: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  emptyText: {
    ...textStyles.body14Regular,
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
