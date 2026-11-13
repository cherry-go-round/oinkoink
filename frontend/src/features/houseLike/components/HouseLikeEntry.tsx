import { Image } from 'expo-image';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { Icon } from '@/components/Icon';
import { Tossface } from '@/components/Tossface';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, sizes, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useHouseLikes } from '../hooks/useHouseLikes';
import { useSaveHouse } from '../hooks/useSaveHouse';
import { getLikeEntryCopy } from '../likeEntry';
import { openWorldCup } from '../navigation';
import { getHouseRentLine, getHouseTitle } from '../worldCup';

/** 띠 누름(Figma 주택 탭 확정 주석 ⑧): 0.98배, 100ms. 공고 카드 누름과 같다 */
const PRESSED_SCALE = 0.98;
const PRESS_DURATION = 100;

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
 * 주택 탭 목록·지도 맨 아래 한 줄(-766에서 머리 아래에서 옮김). 찜 목록(F1)을 받지 못했으면 숨긴다.
 * - 저장한 주택이 있으면 06 「이 공고에 저장한 주택」 상자(Figma 09 `1776:2987`): 주택명·보증금·월세,
 *   「주택 바로보기 ›」·「다시 고르기」(찜한 주택으로 월드컵을 다시 한다), 그 아래 「저장 취소」(F5, 찜은 남는다, -561)
 * - 없으면 01-1 월드컵 입구 한 줄(Figma 09 `1776:185`): 0개 안내만, 1개 저장 확인, 2개 이상 🏆 주택 이상형 월드컵
 *   (모양은 Figma 주택 탭 확정 `2271:19736`, -766)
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
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));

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
              label="주택 바로보기"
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
      {copy.isWorldCup ? (
        <Tossface name="trophy" size={32} />
      ) : (
        <Image
          source={
            likeCount > 0
              ? require('@/assets/icons/heart-filled.svg')
              : require('@/assets/icons/heart.svg')
          }
          style={styles.heart}
        />
      )}
      <View style={styles.text}>
        <Text style={[styles.title, copy.isPressable && styles.pressableTitle]}>{copy.text}</Text>
        {copy.description ? <Text style={styles.description}>{copy.description}</Text> : null}
      </View>
      {copy.isPressable ? (
        <Icon name="chevron-right" size={20} color={colors.iconInactive} />
      ) : null}
    </>
  );

  if (!copy.isPressable) {
    return <View style={styles.container}>{content}</View>;
  }

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, { toValue, duration: PRESS_DURATION, useNativeDriver: true }).start();
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openWorldCup(noticeId, trackId)}
      onPressIn={() => animateScale(PRESSED_SCALE)}
      onPressOut={() => animateScale(1)}
    >
      {({ pressed }) => (
        <Animated.View
          style={[
            styles.container,
            styles.pressableContainer,
            pressed && styles.pressed,
            { transform: [{ scale }] },
          ]}
        >
          {content}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Figma 주택 탭 확정 `2271:19736`: 연한 남색 띠, 모서리 20, 흰 원 없이 그림만
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[12],
    paddingVertical: fineSpacing[14],
    paddingLeft: spacing[16],
    paddingRight: spacing[12],
    borderRadius: radius[20],
    backgroundColor: colors.bgSubtle,
  },
  pressableContainer: {
    backgroundColor: colors.bgInfo,
  },
  pressed: {
    opacity: 0.8,
  },
  heart: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
  text: {
    flex: 1,
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.body16Bold,
    color: colors.textPrimary,
  },
  pressableTitle: {
    color: colors.textAccent,
  },
  description: {
    ...textStyles.caption12Regular,
    color: colors.textSecondary,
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
