// 찜 화면 문구·상태 계산(-593). 문구는 Jira -538 「11/09 화면 결정」을 따른다. 주택은 「곳」이 아니라 「개」로 센다.

import { getPyeongText } from '@/features/noticeDetail/areaUnit';
import { pickRow, listRowsForHouseType } from '@/features/noticeDetail/housingTypes';
import { formatWon } from '@/features/noticeDetail/labels';
import type { RentConditionRow } from '@/features/noticeDetail/types';

import type { HouseLike } from './types';

/** 이상형 월드컵을 할 수 있는 최소 찜 개수 */
const WORLD_CUP_MIN_LIKES = 2;

/** 주택 탭 맨 아래 월드컵 띠 문구(01-1). 찜 개수와 상관없이 같은 모양이다(-769). */
export const LIKE_ENTRY_TITLE = '주택 이상형 월드컵';
export const LIKE_ENTRY_DESCRIPTION = '찜한 주택 중 가장 마음에 드는 곳을 골라보세요.';

/** 띠를 눌렀을 때 할 일. 찜이 2개 미만이면 월드컵 대신 가운데 팝업으로 이유를 알린다(-769) */
export type LikeEntryAction = 'NO_LIKES_DIALOG' | 'ONE_MORE_DIALOG' | 'OPEN_WORLD_CUP';

export function getLikeEntryAction(likeCount: number): LikeEntryAction {
  if (likeCount <= 0) {
    return 'NO_LIKES_DIALOG';
  }
  return likeCount < WORLD_CUP_MIN_LIKES ? 'ONE_MORE_DIALOG' : 'OPEN_WORLD_CUP';
}

export interface WorldCupNeedMoreCopy {
  title: string;
  description: string;
  buttonLabel: string;
}

/** 찜 0·1개 가운데 팝업(Figma 05-2 확정 `2311:20926`·`2311:21057`). 설명 줄바꿈은 시안 그대로다 */
export function getWorldCupNeedMoreCopy(likeCount: number): WorldCupNeedMoreCopy {
  if (likeCount <= 0) {
    return {
      title: '찜한 주택이 아직 없어요',
      description: '마음에 드는 주택을 2개 이상 찜하면\n주택 이상형 월드컵을 시작할 수 있어요.',
      buttonLabel: '주택 둘러보기',
    };
  }
  return {
    title: '하나 더 찜하면 시작할 수 있어요',
    description: '주택 이상형 월드컵에서\n찜한 주택을 비교해 보세요.',
    buttonLabel: '하나 더 찜하기',
  };
}

export interface LikedPopupCopy {
  description: string;
  /** 기본 버튼(월드컵 하기). 찜이 2개 미만이면 null — 「더 둘러볼게요」가 기본 버튼이 된다(-769) */
  primaryLabel: string | null;
}

/** 03·03-1 찜 직후 팝업. 개수는 F2 응답 `likeCount`다. 찜 1개로 바로 저장하는 길은 없다(11/13 확정). */
export function getLikedPopupCopy(likeCount: number): LikedPopupCopy {
  if (likeCount < WORLD_CUP_MIN_LIKES) {
    return {
      description: `지금 찜한 주택은 ${likeCount}개예요.\n1개 더 찜하면 주택 이상형 월드컵을 할 수 있어요.`,
      primaryLabel: null,
    };
  }
  return {
    description: `이 공고에서 찜한 주택이 ${likeCount}개예요.`,
    primaryLabel: `찜한 주택 ${likeCount}개로 이상형 월드컵 하기`,
  };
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
  /** 이름 옆에 같이 보일 평. 예: 「8평」. 셀 숫자가 없으면 null(-748) */
  pyeongText: string | null;
  /** 「보증금 3,120만 원 · 월 12만 원」. 금액 값이 없으면 null */
  rentText: string | null;
  /** 그 주택형 임대조건 행이 모두 내게 해당 없음(`FALSE`)이면 false — 시트에서 흐리게 두고 누르지 않는다 */
  isAvailable: boolean;
}

/**
 * 하트를 누른 단지의 주택형 목록. 주택형은 A15 `houseTypes`(찜 F2가 받는 배정 주택형) 순서 그대로다(-560).
 * 금액은 A17에서 그 주택형 행, 없으면 주택형 없는 행(공고·모집단위 공통)으로 보인다. 주택형 행은 주택 상세 탭과 같이
 * `listRowsForHouseType`으로 찾고(배정 「17」 ↔ 임대조건 「17A1」, -779), 이 신청 구분 행을 먼저 쓴다. 이름은 주택형만 쓴다
 * (「26A」가 곧 전용 26㎡라 ㎡를 붙이지 않는다, -751). 대신 평을 옆에 같이 보인다(「26A · 8평」, -748): 그 주택형 행의
 * 전용면적, 없으면 이름 앞 숫자로 센다. 내게 해당하지 않는 행(`FALSE`)은 빼고, 맞는 행이 없으면 비운다.
 */
export function listHouseTypeOptions(
  houseTypes: readonly string[],
  rows: readonly RentConditionRow[],
): HouseTypeOption[] {
  const appliedRows = rows.filter((row) => row.condition?.appliesToMe !== 'FALSE');
  return houseTypes.map((houseType) => {
    const allTypeRows = listRowsForHouseType(houseType, rows);
    const typeRows = allTypeRows.filter((row) => row.condition?.appliesToMe !== 'FALSE');
    const sourceRows =
      typeRows.length > 0 ? typeRows : appliedRows.filter((row) => row.houseType === null);
    const pricedRows = sourceRows.filter(
      (row) => row.valueStatus === 'PRESENT' && row.deposit !== null,
    );
    const priced = pricedRows.length > 0 ? pickRow(pricedRows) : undefined;
    const exclusiveAreaM2 =
      allTypeRows.find((row) => row.exclusiveAreaM2 !== null)?.exclusiveAreaM2 ?? null;
    return {
      houseType,
      pyeongText: getPyeongText(houseType, exclusiveAreaM2),
      rentText: priced ? getRentText(priced.deposit, priced.monthlyRent) : null,
      isAvailable: allTypeRows.length === 0 || typeRows.length > 0,
    };
  });
}

function getRentText(deposit: number | null, monthlyRent: number | null): string | null {
  const parts = [
    deposit !== null ? `보증금 ${formatWon(deposit)}` : null,
    monthlyRent !== null ? `월 ${formatWon(monthlyRent)}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** 시트에서 「완료」를 눌렀을 때 바꿀 주택형(-751). 처음 찜과 시트 안 임시 찜을 비교한다. */
export function listLikeChanges(
  likedHouseTypes: readonly string[],
  draftHouseTypes: readonly string[],
): { added: string[]; removed: string[] } {
  return {
    added: draftHouseTypes.filter((houseType) => !likedHouseTypes.includes(houseType)),
    removed: likedHouseTypes.filter((houseType) => !draftHouseTypes.includes(houseType)),
  };
}
