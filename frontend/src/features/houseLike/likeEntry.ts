// 찜 화면 문구·상태 계산(-593). 문구는 Jira -538 「11/09 화면 결정」을 따른다. 주택은 「곳」이 아니라 「개」로 센다.

import { formatWon } from '@/features/announcementDetail/labels';
import type { RentConditionRow } from '@/features/announcementDetail/types';

import type { HouseLike } from './types';

/** 이상형 월드컵을 할 수 있는 최소 찜 개수 */
export const WORLD_CUP_MIN_LIKES = 2;

export interface LikeEntryCopy {
  text: string;
  /** 0개면 누르지 않는다 */
  isPressable: boolean;
}

/** 01-1 주택 탭 머리 아래 입구 한 줄. */
export function getLikeEntryCopy(likeCount: number): LikeEntryCopy {
  if (likeCount <= 0) {
    return { text: '마음에 드는 주택을 찜해 봐요!', isPressable: false };
  }
  if (likeCount < WORLD_CUP_MIN_LIKES) {
    return { text: `찜한 주택 ${likeCount}개 저장하기`, isPressable: true };
  }
  return { text: `찜한 주택 ${likeCount}개로 이상형 월드컵 하기`, isPressable: true };
}

export interface LikedPopupCopy {
  description: string;
  primaryLabel: string;
}

/** 03·03-1 찜 직후 팝업. 개수는 F2 응답 `likeCount`다. */
export function getLikedPopupCopy(likeCount: number): LikedPopupCopy {
  if (likeCount < WORLD_CUP_MIN_LIKES) {
    return {
      description: `지금 찜한 주택은 ${likeCount}개예요. 1개 더 찜하면 이상형 월드컵을 할 수 있어요.`,
      primaryLabel: `찜한 주택 ${likeCount}개 저장하기`,
    };
  }
  return {
    description: `이 공고에서 찜한 주택이 ${likeCount}개예요.`,
    primaryLabel: `찜한 주택 ${likeCount}개로 이상형 월드컵 하기`,
  };
}

/**
 * 월드컵·저장 화면(-594)이 생기기 전까지 입구·팝업 버튼을 누르면 띄우는 안내.
 * TODO(S15P31A303-594): 이상형 월드컵 시작(04)·저장 확인(04-2)으로 잇는다.
 */
export function getLikeNextStepMessage(likeCount: number): string {
  return likeCount < WORLD_CUP_MIN_LIKES ? '저장하기는 곧 열려요' : '이상형 월드컵은 곧 열려요';
}

/** 단지 카드 하트 채움: 그 모집단위의 찜이 하나라도 있으면 */
export function isUnitLiked(likes: readonly HouseLike[], recruitUnitId: string): boolean {
  return likes.some((like) => like.recruitUnitId === recruitUnitId);
}

/** 모집단위 × 주택형 찜 하나 */
export function findHouseLike(
  likes: readonly HouseLike[],
  recruitUnitId: string,
  houseType: string,
): HouseLike | undefined {
  return likes.find((like) => like.recruitUnitId === recruitUnitId && like.houseType === houseType);
}

export interface HouseTypeOption {
  houseType: string;
  /** 「26A · 전용 26㎡」 */
  title: string;
  /** 「보증금 3,120만 원 · 월 12만 원」. 금액 값이 없으면 null */
  rentText: string | null;
}

/**
 * 하트를 누른 단지의 주택형 목록(A17 `rows[].houseType`에서 중복 제거, 처음 나온 순서).
 * 금액은 그 주택형에서 내게 해당하지 않는 행(`FALSE`)을 뺀 첫 금액 행으로 보인다.
 */
export function listHouseTypeOptions(rows: readonly RentConditionRow[]): HouseTypeOption[] {
  const options: HouseTypeOption[] = [];
  for (const row of rows) {
    const { houseType } = row;
    if (houseType === null || options.some((option) => option.houseType === houseType)) {
      continue;
    }
    const sameTypeRows = rows.filter(
      (candidate) =>
        candidate.houseType === houseType && candidate.condition?.appliesToMe !== 'FALSE',
    );
    const area = sameTypeRows.find((candidate) => candidate.exclusiveAreaM2 !== null);
    const priced = sameTypeRows.find(
      (candidate) => candidate.valueStatus === 'PRESENT' && candidate.deposit !== null,
    );
    options.push({
      houseType,
      title: area?.exclusiveAreaM2
        ? `${houseType} · 전용 ${Math.round(area.exclusiveAreaM2 * 100) / 100}㎡`
        : houseType,
      rentText: priced ? getRentText(priced.deposit, priced.monthlyRent) : null,
    });
  }
  return options;
}

function getRentText(deposit: number | null, monthlyRent: number | null): string | null {
  const parts = [
    deposit !== null ? `보증금 ${formatWon(deposit)}` : null,
    monthlyRent !== null ? `월 ${formatWon(monthlyRent)}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}
