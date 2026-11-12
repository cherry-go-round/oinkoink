// 목록 필터를 다루는 화면용 함수. 거르기 자체는 서버(A11)가 한다(mock 모드는 mocks.ts).

import type { InterestRegion } from '@/utils/region/types';

import type { AnnouncementFilters } from './types';

/** 지역 말고 신청대상·공급유형·공급주체 중 하나라도 골랐는지. 빈 화면 문구를 고를 때 쓴다. */
export function hasDetailFilters(filters: AnnouncementFilters): boolean {
  return (
    filters.applicantTypes.length > 0 ||
    filters.supplyTypes.length > 0 ||
    filters.agencies.length > 0
  );
}

/** 지역은 관심 지역을 따르므로 두고, 나머지 선택만 비운다. */
export function clearDetailFilters(filters: AnnouncementFilters): AnnouncementFilters {
  return { ...filters, applicantTypes: [], supplyTypes: [], agencies: [] };
}

/** 지역 칩 문구. 예: '서울 외 1', '구리시', '전국' */
export function getRegionChipLabel(regions: InterestRegion[]): string {
  const [first, ...rest] = regions;
  if (first === undefined) {
    return '지역';
  }
  const firstLabel = first.district ?? first.province;
  return rest.length === 0 ? firstLabel : `${firstLabel} 외 ${rest.length}`;
}

/** 선택 목록에서 값 하나를 켜거나 끈다. */
export function toggleValueInSelection<T>(selection: readonly T[], value: T): T[] {
  return selection.includes(value)
    ? selection.filter((item) => item !== value)
    : [...selection, value];
}

/** 칩 하나로 여는 필터 항목(-708). 지역은 관심 지역 시트, 「필터」는 전체 필터라 여기 없다. */
export type FilterGroupKey = 'applicant' | 'supply' | 'agency';

const FILTER_GROUP_FIELDS = {
  applicant: 'applicantTypes',
  supply: 'supplyTypes',
  agency: 'agencies',
} as const satisfies Record<FilterGroupKey, keyof AnnouncementFilters>;

/** 그 항목에서 하나라도 골랐는지. 칩을 남색으로 표시할 때 쓴다. */
export function hasFilterGroupSelection(
  filters: AnnouncementFilters,
  group: FilterGroupKey,
): boolean {
  return filters[FILTER_GROUP_FIELDS[group]].length > 0;
}

/** 칩 시트의 「초기화」. 그 항목 선택만 비우고 다른 항목·지역은 그대로 둔다. */
export function clearFilterGroup(
  filters: AnnouncementFilters,
  group: FilterGroupKey,
): AnnouncementFilters {
  return { ...filters, [FILTER_GROUP_FIELDS[group]]: [] };
}
