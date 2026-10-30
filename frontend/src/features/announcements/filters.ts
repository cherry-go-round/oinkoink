// 목 데이터 안에서 탭·필터를 적용한다. API를 연결하면 서버가 거르므로 목 전용이다.
// 필터 값 자체(AnnouncementFilters)는 API를 연결해도 요청 조건으로 그대로 쓴다.

import { NATIONWIDE } from '@/features/home/region';
import type { InterestRegion } from '@/features/home/types';

import type {
  AnnouncementFilters,
  AnnouncementListItem,
  AnnouncementRegion,
  AnnouncementStatusTab,
} from './types';

/** 관심 지역과 공고 모집 지역이 하나라도 겹치는지. 전국 공고는 모든 지역에 포함된다. */
function isRegionMatched(
  announcementRegions: AnnouncementRegion[],
  interestRegions: InterestRegion[],
): boolean {
  if (interestRegions.length === 0) {
    return true;
  }
  return announcementRegions.some((announcementRegion) =>
    interestRegions.some((interestRegion) => {
      if (announcementRegion.province === NATIONWIDE || interestRegion.province === NATIONWIDE) {
        return true;
      }
      if (announcementRegion.province !== interestRegion.province) {
        return false;
      }
      return (
        interestRegion.district === null ||
        announcementRegion.district === null ||
        interestRegion.district === announcementRegion.district
      );
    }),
  );
}

/** 선택이 비어 있으면 그 축은 거르지 않는다. 축 안은 OR, 축끼리는 AND. */
function isIncludedInSelection<T>(selection: readonly T[], value: T): boolean {
  return selection.length === 0 || selection.includes(value);
}

export function filterAnnouncements(
  announcements: readonly AnnouncementListItem[],
  statusTab: AnnouncementStatusTab,
  filters: AnnouncementFilters,
): AnnouncementListItem[] {
  return announcements.filter(
    (announcement) =>
      announcement.statusTab === statusTab &&
      isRegionMatched(announcement.regions, filters.regions) &&
      isIncludedInSelection(filters.agencies, announcement.agency) &&
      isIncludedInSelection(filters.supplyTypes, announcement.supplyType) &&
      (filters.applicantTypes.length === 0 ||
        announcement.applicantTypes.some((type) => filters.applicantTypes.includes(type))),
  );
}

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
