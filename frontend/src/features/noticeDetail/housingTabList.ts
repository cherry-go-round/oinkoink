// 공고 상세 주택 탭(-766) 목록·지도 계산. 공고 전체 모집단위(A15 신청 구분 없이)와 내 신청 구분 모집단위(A15
// trackId)를 맞대어, 내 유형 모집이 있는 주택은 위(모집 구분별 묶음), 없는 주택은 아래 접는 줄로 나눈다.
// 지도 핀은 기관 단지(A28) 좌표를 붙인다. 서버가 이은 단지가 있으면 그 단지, 없으면 모집단위 이름으로 맞춘다(`findComplexForUnit`).

import { findComplexForUnit, getUnitDisplayName } from './complexMap';
import type { NoticeComplex, RecruitUnit } from './types';

export interface HousingUnitGroup {
  /** 모집 구분 이름(예: 재공급). 공고가 나누지 않았으면 null */
  name: string | null;
  units: RecruitUnit[];
}

export interface HousingTabList {
  /** 공고의 주택 수(「모집 주택 N」) */
  totalCount: number;
  /** 내 유형 모집이 있는 주택. 모집 구분별 묶음, 저장한 주택이 맨 위 */
  offeredGroups: HousingUnitGroup[];
  /** 묶음 이름을 보일지. 공고가 모집 구분을 나누지 않았으면 false */
  hasGroupNames: boolean;
  /** 내 유형 모집이 없는 주택(접는 줄). 신청 유형을 모르면 빈 배열 */
  notOfferedUnits: RecruitUnit[];
}

/** 모집 구분별로 묶는다. 순서는 처음 나온 구분 순서다. */
function groupByRecruitGroup(units: readonly RecruitUnit[]): HousingUnitGroup[] {
  const groups: (HousingUnitGroup & { id: string | null })[] = [];
  for (const unit of units) {
    const id = unit.recruitGroup?.id ?? null;
    const group = groups.find((candidate) => candidate.id === id);
    if (group) {
      group.units.push(unit);
    } else {
      groups.push({ id, name: unit.recruitGroup?.name ?? null, units: [unit] });
    }
  }
  return groups.map(({ name, units: groupUnits }) => ({ name, units: groupUnits }));
}

/**
 * 주택 탭 목록. `offeredUnits`는 내 신청 구분의 A15 목록이고, 신청 유형을 모르면 null(전체를 모두 위에 둔다).
 * 위 주택은 금액이 내 신청 구분 행 기준인 `offeredUnits` 값을 쓰고, 아래 주택은 공고 전체 목록 값을 쓴다.
 * 저장한 주택은 위 목록 맨 앞으로 올린다(-594).
 */
export function getHousingTabList(
  allUnits: readonly RecruitUnit[],
  offeredUnits: readonly RecruitUnit[] | null,
  savedRecruitUnitId: string | null,
): HousingTabList {
  const offered = offeredUnits ?? allUnits;
  const offeredIds = new Set(offered.map((unit) => unit.recruitUnitId));
  const notOfferedUnits =
    offeredUnits === null ? [] : allUnits.filter((unit) => !offeredIds.has(unit.recruitUnitId));
  const sortedOffered = savedRecruitUnitId
    ? [
        ...offered.filter((unit) => unit.recruitUnitId === savedRecruitUnitId),
        ...offered.filter((unit) => unit.recruitUnitId !== savedRecruitUnitId),
      ]
    : [...offered];
  const offeredGroups = groupByRecruitGroup(sortedOffered);
  return {
    totalCount: offered.length + notOfferedUnits.length,
    offeredGroups,
    hasGroupNames: offeredGroups.some((group) => group.name !== null),
    notOfferedUnits,
  };
}

/** 지도 핀 하나. 좌표는 모집단위에 맞는 기관 단지(A28) 좌표다. */
export interface HousingPin {
  recruitUnitId: string;
  name: string;
  latitude: number;
  longitude: number;
  /** 내 유형 모집이 있는 주택인지. false면 핀을 흐리게 그린다 */
  isOffered: boolean;
}

/**
 * 지도 핀 목록. 목록과 같은 순서(위 주택 → 아래 주택)이고, 맞는 단지나 좌표가 없는 주택은 핀 없이 뺀다.
 */
export function listHousingPins(
  list: HousingTabList,
  complexes: readonly NoticeComplex[],
): HousingPin[] {
  const units = [
    ...list.offeredGroups.flatMap((group) =>
      group.units.map((unit) => ({ unit, isOffered: true })),
    ),
    ...list.notOfferedUnits.map((unit) => ({ unit, isOffered: false })),
  ];
  return units.flatMap(({ unit, isOffered }) => {
    const complex = findComplexForUnit(complexes, unit.name, unit.complexIndex ?? null);
    if (complex?.latitude == null || complex.longitude == null) {
      return [];
    }
    return [
      {
        recruitUnitId: unit.recruitUnitId,
        // 핀 이름표도 카드와 같은 보일 이름(-767)
        name: getUnitDisplayName(unit.name, complex.name),
        latitude: complex.latitude,
        longitude: complex.longitude,
        isOffered,
      },
    ];
  });
}

/** 지도 아래 카드에 보일 주택. 위·아래 목록 어디에 있든 찾는다. */
export function findHousingUnit(
  list: HousingTabList,
  recruitUnitId: string,
): { unit: RecruitUnit; isOffered: boolean } | undefined {
  for (const group of list.offeredGroups) {
    const unit = group.units.find((candidate) => candidate.recruitUnitId === recruitUnitId);
    if (unit) {
      return { unit, isOffered: true };
    }
  }
  const unit = list.notOfferedUnits.find((candidate) => candidate.recruitUnitId === recruitUnitId);
  return unit ? { unit, isOffered: false } : undefined;
}
