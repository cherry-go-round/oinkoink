import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useHouseLikes } from '../hooks/useHouseLikes';
import { useSaveHouse } from '../hooks/useSaveHouse';
import { getLikeEntryCopy } from '../likeEntry';
import { openWorldCup } from '../navigation';
import { getHouseRentLine, getHouseTitle } from '../worldCup';

interface HouseLikeEntryProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 모르면 null */
  trackId: string | null;
  /** 저장한 주택 상자의 「주택 바로보기 ›」. 주택 상세로 간다 */
  onSavedHousePress: (recruitUnitId: string) => void;
  /** 저장 취소 실패 안내(토스트) */
  onMessage: (message: string) => void;
}

/**
 * 주택 탭 머리 아래 한 줄. 찜 목록(F1)을 받지 못했으면 숨긴다.
 * - 저장한 주택이 있으면 06 「이 공고에 저장한 주택」 상자(Figma 09 `1776:2987`): 주택명·보증금·월세,
 *   「주택 바로보기 ›」·「다시 고르기」(찜한 주택으로 월드컵을 다시 한다), 그 아래 「저장 취소」(F5, 찜은 남는다, -561)
 * - 없으면 01-1 월드컵 입구 한 줄(Figma 09 `1776:185`): 0개 안내만, 1개 저장 확인, 2개 이상 이상형 월드컵
 */
export function HouseLikeEntry({
  noticeId,
  trackId,
  onSavedHousePress,
  onMessage,
}: HouseLikeEntryProps) {
  const { data } = useHouseLikes(noticeId, trackId);
  const { clearSaved } = useSaveHouse(noticeId);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  async function handleClearConfirm() {
    setIsClearConfirmOpen(false);
    setIsClearing(true);
    try {
      await clearSaved();
    } catch {
      onMessage('저장을 취소하지 못했어요. 다시 시도해 주세요.');
    } finally {
      setIsClearing(false);
    }
  }

  if (!data) {
    return null;
  }
  const savedHouse = data.likes.find((like) => like.saved);
  if (savedHouse) {
    return (
      <View style={styles.savedBox}>
        <View style={styles.savedHeader}>
          <Text style={styles.savedLabel}>이 공고에 저장한 주택</Text>
          <Badge label="저장됨" />
        </View>
        <Text style={styles.savedTitle}>{getHouseTitle(savedHouse)}</Text>
        <Text style={styles.savedRent}>{getHouseRentLine(savedHouse)}</Text>
        <View style={styles.savedButtons}>
          <View style={styles.savedButton}>
            <Button
              label="주택 바로보기 ›"
              size="small"
              onPress={() => onSavedHousePress(savedHouse.recruitUnitId)}
            />
          </View>
          <View style={styles.savedButton}>
            <Button
              label="다시 고르기"
              size="small"
              variant="light"
              onPress={() => openWorldCup(noticeId, trackId)}
            />
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={isClearing}
          hitSlop={spacing[8]}
          onPress={() => setIsClearConfirmOpen(true)}
          style={styles.clearLink}
        >
          <Text style={styles.clearText}>저장 취소</Text>
        </Pressable>
        {isClearConfirmOpen ? (
          <DeleteConfirmDialog
            title="저장을 취소할까요?"
            description="찜은 그대로 남아요."
            confirmLabel="저장 취소"
            onConfirm={() => void handleClearConfirm()}
            onCancel={() => setIsClearConfirmOpen(false)}
          />
        ) : null}
      </View>
    );
  }

  const { likeCount } = data;
  const copy = getLikeEntryCopy(likeCount);
  const content = (
    <>
      <View style={styles.badge}>
        <Image
          source={
            likeCount > 0
              ? require('@/assets/icons/heart-filled.svg')
              : require('@/assets/icons/heart.svg')
          }
          style={styles.heart}
        />
      </View>
      <Text style={[styles.text, copy.isPressable && styles.pressableText]}>{copy.text}</Text>
      {copy.isPressable ? <Text style={styles.chevron}>›</Text> : null}
    </>
  );

  if (!copy.isPressable) {
    return <View style={styles.container}>{content}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openWorldCup(noticeId, trackId)}
      style={({ pressed }) => [
        styles.container,
        styles.pressableContainer,
        pressed && styles.pressed,
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: spacing[12],
    paddingHorizontal: spacing[16],
    borderRadius: radius[12],
    backgroundColor: colors.bgSubtle,
  },
  pressableContainer: {
    backgroundColor: colors.bgInfo,
  },
  pressed: {
    backgroundColor: colors.surfaceSelected,
    opacity: 0.8,
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeBadge,
    height: sizes.likeBadge,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  heart: {
    width: sizes.iconMedium,
    height: sizes.iconMedium,
  },
  text: {
    ...textStyles.body14Bold,
    flex: 1,
    color: colors.textPrimary,
  },
  pressableText: {
    color: colors.textAccent,
  },
  chevron: {
    ...textStyles.body16Bold,
    color: colors.textAccent,
  },
  savedBox: {
    gap: fineSpacing[6],
    padding: spacing[16],
    borderRadius: radius[16],
    backgroundColor: colors.bgInfo,
  },
  savedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  savedLabel: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
  },
  savedTitle: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  savedRent: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
  },
  savedButtons: {
    flexDirection: 'row',
    gap: spacing[8],
    marginTop: spacing[8],
  },
  savedButton: {
    flex: 1,
  },
  clearLink: {
    alignSelf: 'center',
    marginTop: fineSpacing[6],
  },
  clearText: {
    ...textStyles.caption12Medium,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
