// 주택 탭 「신청할 주택 고르기」 시트의 단지 목록(-841, Figma 05-2 확정 `2887:2156` ①).
// 주택 탭 목록(`getHousingTabList`)을 그대로 받아 찜한 단지를 위로 올리고, 내 유형으로 신청할 수 없는 단지는 접는 줄로 둔다.

import type { HousingTabList } from '@/features/noticeDetail/housingTabList';
import type { RecruitUnit } from '@/features/noticeDetail/types';

import type { HouseLike } from './types';

/** 단지 고르기 줄 하나 */
export interface HousePickComplex {
  unit: RecruitUnit;
  /** 보일 단지 이름(코드뿐인 이름에는 기관 단지명을 붙인 것, -767) */
  name: string;
  /** 이 단지에서 찜한 주택형 수. 0이면 「♥ 찜」을 두지 않는다 */
  likeCount: number;
  /** 「주택형 3개 · 전용 26~39㎡ · 5호」. 값이 하나도 없으면 null */
  metaText: string | null;
  /** 누를 수 있는지. 찜(F2)이 받는 주택형이 없는 단지(물색형 등)와 접힌 단지는 흐리게 두고 누르지 않는다 */
  isPickable: boolean;
}

export interface HousePickList {
  /** 내 유형으로 신청할 수 있는 단지. 찜한 단지가 먼저(처음 찜한 순서), 나머지는 주택 탭 순서 */
  complexes: HousePickComplex[];
  /** 내 유형으로 신청할 수 없는 단지(접는 줄). 정할 수 없어 모두 `isPickable: false` */
  foldedComplexes: HousePickComplex[];
}

function getMetaText(unit: RecruitUnit): string | null {
  const area = unit.areaRange
    ? unit.areaRange.min === unit.areaRange.max
      ? `전용 ${unit.areaRange.min}㎡`
      : `전용 ${unit.areaRange.min}~${unit.areaRange.max}㎡`
    : null;
  const items = [
    unit.houseTypes.length > 0 ? `주택형 ${unit.houseTypes.length}개` : null,
    area,
    unit.houseCount !== null ? `${unit.houseCount.toLocaleString()}호` : null,
  ].filter((item): item is string => item !== null);
  return items.length > 0 ? items.join(' · ') : null;
}

export function getHousePickList(
  list: HousingTabList,
  likes: readonly HouseLike[],
  getDisplayName: (unit: RecruitUnit) => string,
): HousePickList {
  function toComplex(unit: RecruitUnit, isOffered: boolean): HousePickComplex {
    return {
      unit,
      name: getDisplayName(unit),
      likeCount: likes.filter((like) => like.recruitUnitId === unit.recruitUnitId).length,
      metaText: getMetaText(unit),
      isPickable: isOffered && unit.houseTypes.length > 0,
    };
  }

  const offered = list.offeredGroups.flatMap((group) => group.units);
  // 찜 목록은 오래된 것부터라, 처음 찜한 단지가 먼저 온다
  const likedIds = [...new Set(likes.map((like) => like.recruitUnitId))];
  const liked = likedIds.flatMap((id) => offered.filter((unit) => unit.recruitUnitId === id));
  const rest = offered.filter((unit) => !likedIds.includes(unit.recruitUnitId));
  return {
    complexes: [...liked, ...rest].map((unit) => toComplex(unit, true)),
    foldedComplexes: list.notOfferedUnits.map((unit) => toComplex(unit, false)),
  };
}
