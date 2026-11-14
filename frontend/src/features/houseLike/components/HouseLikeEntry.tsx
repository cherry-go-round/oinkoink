import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { FadeInView } from '@/components/FadeInView';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { Icon } from '@/components/Icon';
import { Tossface } from '@/components/Tossface';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors } from '@/theme/colors';
import { fineSpacing, radius, spacing } from '@/theme/spacing';
import { textStyles } from '@/theme/typography';

import { useNoticeSummary } from '@/features/noticeDetail/hooks/useNoticeSummary';

import { useHasApplicationRecord } from '../hooks/useHasApplicationRecord';
import { useHouseLikes } from '../hooks/useHouseLikes';
import { useSaveHouse, type SavedHouseResult } from '../hooks/useSaveHouse';
import type { ApplicantType } from '@/features/noticeDetail/types';

import { getLikeEntryAction, LIKE_ENTRY_DESCRIPTION, LIKE_ENTRY_TITLE } from '../likeEntry';
import { openSavedHouseNextStep, openWorldCup } from '../navigation';
import {
  getSavedHouseNextStep,
  getSavedHouseReceiptText,
  type SavedHouseNextKind,
} from '../savedHouseSheet';
import type { HouseLike } from '../types';
import { getHouseRentLine, getHouseTitle, getSaveErrorNotice } from '../worldCup';
import { SavedHouseSheet } from './SavedHouseSheet';
import { WorldCupNeedMoreDialog } from './WorldCupNeedMoreDialog';

/** 띠 누름(Figma 주택 탭 확정 주석 ⑧): 0.98배, 100ms. 공고 카드 누름과 같다 */
const PRESSED_SCALE = 0.98;
const PRESS_DURATION = 100;

/** 이 자리에 무엇을 그리는지. 상자는 목록 위, 띠는 목록 아래다(Figma 05-2 확정 `2397:2`) */
export type HouseLikeEntrySlot = 'box' | 'band';

interface HouseLikeEntryProps {
  slot: HouseLikeEntrySlot;
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 모르면 null */
  trackId: string | null;
  /** 월드컵 대결 카드 시설 칸을 가르는 신청 유형(-790). 모르면 null */
  applicantType: ApplicantType | null;
  /** 저장한 주택 상자의 「주택 바로보기 ›」. 주택 상세로 간다 */
  onSavedHousePress: (recruitUnitId: string) => void;
  /** 저장 취소 실패 안내(토스트) */
  onMessage: (message: string) => void;
}

/**
 * 주택 탭 목록·지도 맨 아래 한 줄(-766에서 머리 아래에서 옮김). 찜 목록(F1)을 받지 못했으면 숨긴다.
 * - 저장한 주택이 있으면 06 「이 공고에 저장한 주택」 상자(Figma 09 `1776:2987`): 주택명·보증금·월세,
 *   「주택 바로보기 ›」·「다시 고르기」(찜한 주택으로 월드컵을 다시 한다), 그 아래 「저장 취소」(F5, 찜은 남는다, -561)
 * - 없으면 🏆 주택 이상형 월드컵 띠(Figma 주택 탭 확정 `2271:19736`, -766). 찜 개수와 상관없이 같은 모양이고 늘 누를 수
 *   있다. 2개 이상이면 월드컵으로, 0·1개면 가운데 팝업으로 이유를 알린다(Figma 05-2 확정 ① 줄, -769)
 */
export function HouseLikeEntry({
  slot,
  noticeId,
  trackId,
  applicantType,
  onSavedHousePress,
  onMessage,
}: HouseLikeEntryProps) {
  const { data } = useHouseLikes(noticeId, trackId);
  const { clearSaved, saveChampion } = useSaveHouse(noticeId);
  const summaryQuery = useNoticeSummary(noticeId);
  const hasApplicationRecord = useHasApplicationRecord(noticeId);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [isNeedMoreOpen, setIsNeedMoreOpen] = useState(false);
  const [isDeciding, setIsDeciding] = useState(false);
  // 정한 직후의 주택과 F6 응답. 찜(F1)을 다시 받으면 이 자리가 상자로 바뀌므로 시트는 여기에 붙들어 둔다
  const [decided, setDecided] = useState<{ house: HouseLike; result: SavedHouseResult } | null>(
    null,
  );

  /** 찜 1개 팝업의 「이 주택으로 정하기」(11/14). 이미 찜한 주택이라 F2 없이 F4만 부른다 */
  async function handleDecide(house: HouseLike) {
    if (isDeciding) {
      return;
    }
    setIsDeciding(true);
    try {
      const result = await saveChampion(house);
      setIsNeedMoreOpen(false);
      setDecided({ house, result });
    } catch (error) {
      setIsNeedMoreOpen(false);
      onMessage(getSaveErrorNotice(error).message);
    } finally {
      setIsDeciding(false);
    }
  }

  function handleNextStepPress(kind: SavedHouseNextKind) {
    if (kind !== 'APPLY') {
      setDecided(null);
    }
    openSavedHouseNextStep(kind, noticeId, summaryQuery.data?.applyUrl, onMessage);
  }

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
  // 정한 직후에는 띠 자리가 시트만 들고 있는다. 시트를 닫으면 상자 자리가 이어받는다
  if (slot === 'band' && decided) {
    const receipt = summaryQuery.data?.receipt ?? null;
    return (
      <SavedHouseSheet
        noticeTitle={summaryQuery.data?.title ?? null}
        house={decided.house}
        receiptText={getSavedHouseReceiptText(
          decided.result.item,
          decided.result.item ? decided.result.asOf : null,
          receipt,
        )}
        nextStep={getSavedHouseNextStep(receipt, Boolean(summaryQuery.data?.applyUrl))}
        onNextStepPress={handleNextStepPress}
        onApplicationsPress={() => {
          setDecided(null);
          router.navigate('/applications');
        }}
        onBrowsePress={() => {
          setDecided(null);
          router.navigate('/announcements');
        }}
        onDismiss={() => setDecided(null)}
      />
    );
  }
  // 상자 자리에는 신청할 주택이 있을 때만, 띠 자리에는 없을 때만 그린다(시안 `2397:2`: 상자가 월드컵 띠를 대신한다)
  const hasSavedHouse = savedHouse !== undefined;
  if ((slot === 'box') !== hasSavedHouse) {
    return null;
  }
  if (savedHouse) {
    return (
      // 정하기가 끝나고 돌아오면 상자가 위에서 8px 페이드업으로 나타난다(확정 메모 ⑪)
      <FadeInView style={styles.savedBox}>
        <Text style={styles.savedLabel}>신청할 주택</Text>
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
              onPress={() => openWorldCup(noticeId, trackId, applicantType)}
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
          <Text style={styles.clearText}>신청할 주택에서 제외</Text>
        </Pressable>
        {isClearConfirmOpen ? (
          <DeleteConfirmDialog
            title="신청할 주택에서 제외할까요?"
            description="찜한 주택에는 그대로 남아 있어요."
            confirmLabel="제외하기"
            onConfirm={() => void handleClearConfirm()}
            onCancel={() => setIsClearConfirmOpen(false)}
          />
        ) : null}
      </FadeInView>
    );
  }

  const { likeCount } = data;
  // 찜이 하나뿐일 때 그 주택. 팝업에 한 줄로 보이고 「이 주택으로 정하기」가 저장하는 대상이다
  const onlyLikedHouse = likeCount === 1 ? (data.likes[0] ?? null) : null;

  function handleBandPress() {
    if (getLikeEntryAction(likeCount) === 'OPEN_WORLD_CUP') {
      openWorldCup(noticeId, trackId, applicantType);
    } else {
      setIsNeedMoreOpen(true);
    }
  }

  function animateScale(toValue: number) {
    if (isReduceMotion) {
      return;
    }
    Animated.timing(scale, { toValue, duration: PRESS_DURATION, useNativeDriver: true }).start();
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={handleBandPress}
        onPressIn={() => animateScale(PRESSED_SCALE)}
        onPressOut={() => animateScale(1)}
      >
        {({ pressed }) => (
          <Animated.View
            style={[styles.container, pressed && styles.pressed, { transform: [{ scale }] }]}
          >
            <Tossface name="trophy" size={32} />
            <View style={styles.text}>
              <Text style={styles.title}>{LIKE_ENTRY_TITLE}</Text>
              <Text style={styles.description}>{LIKE_ENTRY_DESCRIPTION}</Text>
            </View>
            <Icon name="chevron-right" size={20} color={colors.iconInactive} />
          </Animated.View>
        )}
      </Pressable>
      {isNeedMoreOpen ? (
        <WorldCupNeedMoreDialog
          likeCount={likeCount}
          likedHouse={onlyLikedHouse}
          // 신청 기록이 있는 공고에서는 정하기 입구를 숨긴다(11/14 확정 메모)
          onDecidePress={
            onlyLikedHouse && !hasApplicationRecord ? () => void handleDecide(onlyLikedHouse) : null
          }
          isDeciding={isDeciding}
          onClose={() => setIsNeedMoreOpen(false)}
        />
      ) : null}
    </>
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
    backgroundColor: colors.bgInfo,
  },
  pressed: {
    opacity: 0.8,
  },
  text: {
    flex: 1,
    gap: fineSpacing[2],
  },
  title: {
    ...textStyles.body16Bold,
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
