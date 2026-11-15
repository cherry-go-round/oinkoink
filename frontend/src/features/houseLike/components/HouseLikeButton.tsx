import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';

import { ApiError } from '@/api/apiError';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { sizes } from '@/theme/spacing';

import { useHouseLikes } from '../hooks/useHouseLikes';
import { findHouseLike, isUnitLiked, listLikeChanges, type HouseTypeOption } from '../likeEntry';
import type { ApplicantType } from '@/features/noticeDetail/types';

import { openWorldCup } from '../navigation';
import { HouseLikedSheet } from './HouseLikedSheet';
import { HouseTypeLikeSheet } from './HouseTypeLikeSheet';

interface HouseLikeButtonProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 모르면 null */
  trackId: string | null;
  /** 월드컵 대결 카드 시설 칸을 가르는 신청 유형(-790). 모르면 null */
  applicantType: ApplicantType | null;
  recruitUnitId: string;
  /** 그 단지의 배정 주택형(A15 `houseTypes`). 찜(F2) 주소에 넣는 값이다 */
  houseTypes: readonly string[];
  /** 배정 주택형 → 저장된 주택형 키(A15 `houseTypeKeys`, -799). 시트 금액 행을 고를 때 쓴다. 없으면 빈 객체 */
  houseTypeKeys?: Readonly<Record<string, string>>;
  /** 읽어 줄 단지 이름 */
  unitName: string;
  /** 안내·실패 문구. 화면이 토스트로 띄운다 */
  onMessage: (message: string) => void;
}

/** 찜하면 하트가 커졌다 돌아오는 시간(Figma 동작 주석 ⑨: 0.15초 동안 1 → 1.2 → 1) */
const PULSE_HALF_DURATION = 75;
const PULSE_SCALE = 1.2;

/**
 * 단지 카드·주택 상세의 찜 하트(-593·-751, Figma 주택 상세 확정 I~M). 누르는 영역은 44pt다.
 * 하트는 단지 단위다. 주택형이 1개면 바로 찜·풀기, 2개 이상이면 주택형 찜 시트를 열고 「완료」를 눌렀을 때
 * 바뀐 것만 저장한다.
 * 찜하면 하트가 살짝 커졌다 돌아오고 가벼운 진동, 찜 직후 팝업(03)을 띄운다. 저장한 주택의 찜을 풀 때는 먼저 묻는다.
 * 찜(F2)이 받는 주택형이 없으면 하트를 그리지 않는다.
 */
export function HouseLikeButton({
  noticeId,
  trackId,
  applicantType,
  recruitUnitId,
  houseTypes,
  houseTypeKeys,
  unitName,
  onMessage,
}: HouseLikeButtonProps) {
  const { data, listHouseTypes, addHouseLike, removeHouseLike } = useHouseLikes(noticeId, trackId);
  const likes = data?.likes ?? [];
  const isLiked = isUnitLiked(likes, recruitUnitId);
  const [isBusy, setIsBusy] = useState(false);
  const [sheetOptions, setSheetOptions] = useState<HouseTypeOption[] | null>(null);
  const [unavailableHouseTypes, setUnavailableHouseTypes] = useState<string[]>([]);
  const [unlikeTarget, setUnlikeTarget] = useState<string | null>(null);
  const [likedCount, setLikedCount] = useState<number | null>(null);
  // 사용자가 찜했을 때만 하트를 키운다(처음 불러온 찜에는 움직이지 않는다).
  const [pulseKey, setPulseKey] = useState(0);

  const unitLikes = likes.filter((like) => like.recruitUnitId === recruitUnitId);
  const likedHouseTypes = unitLikes.map((like) => like.houseType);
  const savedHouseTypes = unitLikes.filter((like) => like.saved).map((like) => like.houseType);

  async function handlePress() {
    if (isBusy) {
      return;
    }
    let options: HouseTypeOption[];
    setIsBusy(true);
    try {
      options = await listHouseTypes(recruitUnitId, houseTypes, houseTypeKeys);
    } catch {
      onMessage('주택형을 불러오지 못했어요. 다시 시도해 주세요.');
      return;
    } finally {
      setIsBusy(false);
    }
    if (options.length === 0) {
      onMessage('찜할 수 있는 주택형이 없어요.');
    } else if (options.length === 1) {
      toggleHouseType(options[0].houseType);
    } else {
      setSheetOptions(options);
    }
  }

  function toggleHouseType(target: string) {
    const like = findHouseLike(likes, recruitUnitId, target);
    if (like?.saved) {
      setUnlikeTarget(target);
      return;
    }
    void applyChanges(like ? [] : [target], like ? [target] : []);
  }

  /** 찜 풀기(F3)를 먼저, 찜하기(F2)를 나중에 차례로 부른다. 새로 찜한 게 있으면 하트를 키우고 찜 직후 팝업 */
  async function applyChanges(added: readonly string[], removed: readonly string[]) {
    if (added.length === 0 && removed.length === 0) {
      return;
    }
    setIsBusy(true);
    let failedCount = 0;
    let lastCount: number | null = null;
    let unavailable: string | null = null;
    for (const target of removed) {
      try {
        await removeHouseLike(recruitUnitId, target);
      } catch {
        failedCount += 1;
      }
    }
    for (const target of added) {
      try {
        lastCount = await addHouseLike(recruitUnitId, target);
      } catch (error) {
        failedCount += 1;
        if (error instanceof ApiError && error.status === 404 && error.code === 'HOUSE_NOT_FOUND') {
          unavailable = target;
          setUnavailableHouseTypes((current) => [...current, target]);
        }
      }
    }
    setIsBusy(false);
    const changeCount = added.length + removed.length;
    if (failedCount > 0) {
      onMessage(
        getFailureMessage(changeCount, failedCount, unavailable !== null, added.length > 0),
      );
    }
    if (lastCount !== null) {
      setPulseKey((current) => current + 1);
      setLikedCount(lastCount);
    }
  }

  function handleSheetClose(draftHouseTypes: string[] | null) {
    setSheetOptions(null);
    if (!draftHouseTypes) {
      return;
    }
    const { added, removed } = listLikeChanges(likedHouseTypes, draftHouseTypes);
    void applyChanges(added, removed);
  }

  function handleUnlikeConfirm() {
    if (unlikeTarget) {
      void applyChanges([], [unlikeTarget]);
    }
    setUnlikeTarget(null);
  }

  // 찜(F2)이 받는 주택형이 없는 단지(물색형 등)는 눌러도 찜할 수 없어 하트를 두지 않는다(-736).
  if (houseTypes.length === 0) {
    return null;
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${unitName} ${isLiked ? '찜함' : '찜하기'}`}
        accessibilityState={{ selected: isLiked, busy: isBusy }}
        onPress={handlePress}
        style={styles.button}
      >
        <LikeHeart isLiked={isLiked} pulseKey={pulseKey} />
      </Pressable>
      {sheetOptions ? (
        <HouseTypeLikeSheet
          options={sheetOptions}
          likedHouseTypes={likedHouseTypes}
          savedHouseTypes={savedHouseTypes}
          unavailableHouseTypes={unavailableHouseTypes}
          onClose={handleSheetClose}
        />
      ) : null}
      {likedCount !== null ? (
        <HouseLikedSheet
          likeCount={likedCount}
          onNextPress={() => openWorldCup(noticeId, trackId, applicantType)}
          onClose={() => setLikedCount(null)}
        />
      ) : null}
      {unlikeTarget ? (
        <DeleteConfirmDialog
          title="찜을 풀까요?"
          description="저장한 주택이에요. 찜을 풀면 저장도 함께 풀려요."
          confirmLabel="찜 풀기"
          onConfirm={handleUnlikeConfirm}
          onCancel={() => setUnlikeTarget(null)}
        />
      ) : null}
    </>
  );
}

/** 바꾸다 실패했을 때 문구. 한 건만 바꿨으면 그 일로, 여러 건이면 「일부를」로 말한다 */
function getFailureMessage(
  changeCount: number,
  failedCount: number,
  isUnavailable: boolean,
  hasAdded: boolean,
): string {
  if (changeCount === 1 && isUnavailable) {
    return '찜할 수 없는 주택형이에요.';
  }
  if (changeCount === 1) {
    return hasAdded
      ? '찜하지 못했어요. 다시 시도해 주세요.'
      : '찜을 풀지 못했어요. 다시 시도해 주세요.';
  }
  return failedCount === changeCount
    ? '찜을 저장하지 못했어요. 다시 시도해 주세요.'
    : '일부를 저장하지 못했어요. 다시 시도해 주세요.';
}

interface LikeHeartProps {
  isLiked: boolean;
  /** 바뀔 때마다 한 번 커졌다 돌아오고 진동한다. 0이면 움직이지 않는다 */
  pulseKey: number;
}

/** 하트 그림. 찜하면 0.15초 동안 1 → 1.2 → 1 + 가벼운 진동(⑨). 「동작 줄이기」면 크기 변화 없이 */
function LikeHeart({ isLiked, pulseKey }: LikeHeartProps) {
  const isReduceMotion = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (pulseKey === 0) {
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    if (isReduceMotion) {
      return;
    }
    const timing = (toValue: number) =>
      Animated.timing(scale, {
        toValue,
        duration: PULSE_HALF_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
    Animated.sequence([timing(PULSE_SCALE), timing(1)]).start();
  }, [pulseKey, isReduceMotion, scale]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Image
        source={
          isLiked ? require('@/assets/icons/heart-filled.svg') : require('@/assets/icons/heart.svg')
        }
        style={styles.heart}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.likeTouch,
    height: sizes.likeTouch,
  },
  heart: {
    width: sizes.iconLarge,
    height: sizes.iconLarge,
  },
});
