import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ApiError } from '@/api/apiError';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { sizes } from '@/theme/spacing';

import { useHouseLikes } from '../hooks/useHouseLikes';
import { findHouseLike, isUnitLiked, type HouseTypeOption } from '../likeEntry';
import { openWorldCup } from '../navigation';
import { HouseLikedSheet } from './HouseLikedSheet';
import { HouseTypeLikeSheet } from './HouseTypeLikeSheet';

interface HouseLikeButtonProps {
  noticeId: string;
  /** 공고 상세에서 고른 신청 구분. 모르면 null */
  trackId: string | null;
  recruitUnitId: string;
  /** 그 단지의 배정 주택형(A15 `houseTypes`). 찜(F2) 주소에 넣는 값이다 */
  houseTypes: readonly string[];
  /** 읽어 줄 단지 이름 */
  unitName: string;
  /** 안내·실패 문구. 화면이 토스트로 띄운다 */
  onMessage: (message: string) => void;
}

interface UnlikeTarget {
  houseType: string;
  isFromSheet: boolean;
}

/**
 * 단지 카드·주택 상세의 찜 하트(-593, Figma 09 `1776:179`·`1776:340`). 누르는 영역은 44pt다.
 * 그 단지의 주택형(A15 `houseTypes`)이 1개면 바로 찜·풀기, 2개 이상이면 주택형 고르기 시트(02-1)를 연다. 없으면 하트를 그리지 않는다.
 * 찜하면 찜 직후 팝업(03·03-1)을 띄우고(기본 버튼은 이상형 월드컵·저장 확인으로 간다), 저장한 주택의 찜을 풀 때는 저장도 풀린다고 먼저 묻는다.
 */
export function HouseLikeButton({
  noticeId,
  trackId,
  recruitUnitId,
  houseTypes,
  unitName,
  onMessage,
}: HouseLikeButtonProps) {
  const { data, listHouseTypes, addHouseLike, removeHouseLike } = useHouseLikes(noticeId, trackId);
  const likes = data?.likes ?? [];
  const isLiked = isUnitLiked(likes, recruitUnitId);
  const [isLoadingTypes, setIsLoadingTypes] = useState(false);
  const [sheetOptions, setSheetOptions] = useState<HouseTypeOption[] | null>(null);
  const [unavailableHouseTypes, setUnavailableHouseTypes] = useState<string[]>([]);
  const [pendingHouseType, setPendingHouseType] = useState<string | null>(null);
  const [hasLikedInSheet, setHasLikedInSheet] = useState(false);
  const [unlikeTarget, setUnlikeTarget] = useState<UnlikeTarget | null>(null);
  const [likedCount, setLikedCount] = useState<number | null>(null);

  async function handlePress() {
    if (isLoadingTypes || pendingHouseType !== null) {
      return;
    }
    let options: HouseTypeOption[];
    setIsLoadingTypes(true);
    try {
      options = await listHouseTypes(recruitUnitId, houseTypes);
    } catch {
      onMessage('주택형을 불러오지 못했어요. 다시 시도해 주세요.');
      return;
    } finally {
      setIsLoadingTypes(false);
    }
    if (options.length === 0) {
      onMessage('찜할 수 있는 주택형이 없어요.');
    } else if (options.length === 1) {
      toggleHouseType(options[0].houseType, false);
    } else {
      setHasLikedInSheet(false);
      setSheetOptions(options);
    }
  }

  function toggleHouseType(houseType: string, isFromSheet: boolean) {
    const like = findHouseLike(likes, recruitUnitId, houseType);
    if (like?.saved) {
      setUnlikeTarget({ houseType, isFromSheet });
      return;
    }
    void changeHouseLike(houseType, like !== undefined, isFromSheet);
  }

  async function changeHouseLike(houseType: string, isRemoving: boolean, isFromSheet: boolean) {
    setPendingHouseType(houseType);
    try {
      if (isRemoving) {
        await removeHouseLike(recruitUnitId, houseType);
        return;
      }
      const likeCount = await addHouseLike(recruitUnitId, houseType);
      if (isFromSheet) {
        setHasLikedInSheet(true);
      } else {
        setLikedCount(likeCount);
      }
    } catch (error) {
      const isUnavailable =
        !isRemoving &&
        error instanceof ApiError &&
        error.status === 404 &&
        error.code === 'HOUSE_NOT_FOUND';
      if (isUnavailable && isFromSheet) {
        setUnavailableHouseTypes((current) => [...current, houseType]);
      } else if (isUnavailable) {
        onMessage('찜할 수 없는 주택형이에요.');
      } else {
        onMessage(
          isRemoving
            ? '찜을 풀지 못했어요. 다시 시도해 주세요.'
            : '찜하지 못했어요. 다시 시도해 주세요.',
        );
      }
    } finally {
      setPendingHouseType(null);
    }
  }

  function handleSheetClose() {
    setSheetOptions(null);
    // 시트에서 찜한 주택형이 남아 있으면 닫은 뒤 찜 직후 팝업을 띄운다.
    if (hasLikedInSheet && data && isUnitLiked(data.likes, recruitUnitId)) {
      setLikedCount(data.likeCount);
    }
  }

  function handleUnlikeConfirm() {
    if (unlikeTarget) {
      void changeHouseLike(unlikeTarget.houseType, true, unlikeTarget.isFromSheet);
    }
    setUnlikeTarget(null);
  }

  const likedHouseTypes = likes
    .filter((like) => like.recruitUnitId === recruitUnitId)
    .map((like) => like.houseType);

  // 찜(F2)이 받는 주택형이 없는 단지(물색형 등)는 눌러도 찜할 수 없어 하트를 두지 않는다(-736).
  if (houseTypes.length === 0) {
    return null;
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${unitName} ${isLiked ? '찜함' : '찜하기'}`}
        accessibilityState={{ selected: isLiked, busy: isLoadingTypes }}
        onPress={handlePress}
        style={styles.button}
      >
        <Image
          source={
            isLiked
              ? require('@/assets/icons/heart-filled.svg')
              : require('@/assets/icons/heart.svg')
          }
          style={styles.heart}
        />
      </Pressable>
      {sheetOptions ? (
        <HouseTypeLikeSheet
          options={sheetOptions}
          likedHouseTypes={likedHouseTypes}
          unavailableHouseTypes={unavailableHouseTypes}
          pendingHouseType={pendingHouseType}
          onHouseTypePress={(houseType) => toggleHouseType(houseType, true)}
          onClose={handleSheetClose}
        />
      ) : null}
      {likedCount !== null ? (
        <HouseLikedSheet
          likeCount={likedCount}
          onNextPress={() => openWorldCup(noticeId, trackId)}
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
