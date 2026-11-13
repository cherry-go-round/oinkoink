// 공고 목록에서 고른 필터(신청대상·지역)를 공고 상세에 이어 준다(-327 완료 기준 4).
// 처음 보여 줄 유형은 명세상 BE(`defaultTrack`)가 정하지만, 목록에서 신청대상을 골라 들어오면 FE가 그 유형을 먼저 보인다.

import { getRegionLabel, NATIONWIDE } from '@/utils/region/region';
import { findRegionByCode, getRegionAliases } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

import type { AssessmentTrack, ApplicantType, RecruitUnit, TrackResult } from './types';

const APPLICANT_TYPES: readonly ApplicantType[] = [
  'YOUTH',
  'STUDENT',
  'JOB_SEEKER',
  'NEWLYWED',
  'SINGLE_PARENT',
  'ELDERLY',
];

export interface FilterContext {
  applicantTypes: ApplicantType[];
  /** 전국은 빼고 시·도 또는 시·군·구 */
  regions: InterestRegion[];
}

/** 주소 파라미터(쉼표로 이은 값)를 읽는다. 모르는 신청대상·지역 코드는 버린다. */
export function parseFilterContext(
  applicantTypes: string | undefined,
  regions: string | undefined,
): FilterContext {
  const split = (value: string | undefined) =>
    (value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '');
  return {
    applicantTypes: split(applicantTypes).filter((item): item is ApplicantType =>
      APPLICANT_TYPES.includes(item as ApplicantType),
    ),
    regions: split(regions)
      .map((code) => findRegionByCode(code))
      .filter((region): region is InterestRegion => !!region && region.province !== NATIONWIDE),
  };
}

/** 주소 파라미터로 넘길 값. 고른 것이 없으면 그 칸을 넘기지 않는다. */
export function toFilterContextParams(
  applicantTypes: readonly string[],
  regions: readonly InterestRegion[],
): { applicantTypes?: string; regions?: string } {
  const codes = regions
    .filter((region) => region.province !== NATIONWIDE)
    .map((region) => region.code)
    .filter((code): code is string => !!code);
  return {
    ...(applicantTypes.length > 0 ? { applicantTypes: applicantTypes.join(',') } : {}),
    ...(codes.length > 0 ? { regions: codes.join(',') } : {}),
  };
}

const RESULT_ORDER: Record<TrackResult, number> = {
  ELIGIBLE: 0,
  NEEDS_INPUT: 1,
  NEEDS_REVIEW: 2,
  INELIGIBLE: 3,
};

/** 예상 순위가 있으면 그 순위(작을수록 좋음), 없으면 맨 뒤 */
function getRankOrder(track: AssessmentTrack): number {
  return track.rank?.state === 'RANKED' && track.rank.value !== null
    ? track.rank.value
    : Number.POSITIVE_INFINITY;
}

/**
 * 고른 신청대상에 맞는 유형 가운데 먼저 보여 줄 유형. 결과(신청 가능 → 정보 입력 필요 → 확인 필요 → 신청 불가),
 * 예상 순위, 서버가 준 순서로 고른다. 고른 신청대상이 없거나 맞는 유형이 없으면 null이다.
 */
export function findPreferredTrack(
  tracks: readonly AssessmentTrack[],
  applicantTypes: readonly ApplicantType[],
): AssessmentTrack | null {
  const matches = tracks.filter((track) => applicantTypes.includes(track.applicantType));
  if (matches.length === 0) {
    return null;
  }
  return [...matches].sort(
    (a, b) => RESULT_ORDER[a.result] - RESULT_ORDER[b.result] || getRankOrder(a) - getRankOrder(b),
  )[0];
}

/**
 * 모집단위의 지역 이름이 고른 지역 안인지. 서버는 시·도를 전체 이름(「경기도 구리시 갈매동」)으로 줄 수 있어
 * 지역 사전의 여러 표기(「경기도 구리시」·「경기 구리시」)로 앞부분을 맞춘다.
 */
function isInRegion(regionLabel: string, region: InterestRegion): boolean {
  const names = region.code ? getRegionAliases(region.code) : [];
  const prefixes =
    names.length > 0 ? names : [region.district ? getRegionLabel(region) : region.province];
  return prefixes.some((prefix) => regionLabel === prefix || regionLabel.startsWith(`${prefix} `));
}

/** 고른 지역의 모집단위를 앞으로 올린다. 나머지와 각 묶음 안의 순서는 그대로다. 고른 지역이 없으면 그대로 돌려준다. */
export function sortUnitsByRegions(
  units: readonly RecruitUnit[],
  regions: readonly InterestRegion[],
): RecruitUnit[] {
  if (regions.length === 0) {
    return [...units];
  }
  const isPreferred = (unit: RecruitUnit) =>
    unit.regionLabel !== null && regions.some((region) => isInRegion(unit.regionLabel!, region));
  return [...units.filter(isPreferred), ...units.filter((unit) => !isPreferred(unit))];
}
