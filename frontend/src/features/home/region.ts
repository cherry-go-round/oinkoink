import type { InterestRegion } from './types';
import { isAncestorRegion } from './regionData';

export const NATIONWIDE = '전국';

/** 칩·검색 결과에 쓰는 이름. 예: '서울 전체', '경기 구리시', '전국' */
export function getRegionLabel(region: InterestRegion): string {
  if (region.province === NATIONWIDE) {
    return NATIONWIDE;
  }
  return `${region.province} ${region.district ?? '전체'}`;
}

/** 홈 관심 지역 버튼 문구. 시·도만 겹치지 않게 모은다. 예: '서울 · 경기' */
export function getRegionSummary(regions: InterestRegion[]): string {
  if (regions.length === 0) return '지역 선택';
  return [...new Set(regions.map((region) => region.province))].join(' · ');
}

export function isSameRegion(a: InterestRegion, b: InterestRegion): boolean {
  if (a.code && b.code) return a.code === b.code;
  return a.province === b.province && a.district === b.district;
}

/**
 * 선택 목록에서 지역 하나를 켜거나 끈다.
 * 전국은 다른 지역과 같이 고를 수 없고, 시·도 전체와 그 시·도의 시·군·구도 같이 고를 수 없다.
 */
export function toggleRegionInSelection(
  selected: InterestRegion[],
  region: InterestRegion,
): InterestRegion[] {
  if (selected.some((item) => isSameRegion(item, region))) {
    return selected.filter((item) => !isSameRegion(item, region));
  }
  if (region.province === NATIONWIDE) {
    return [region];
  }
  const others = selected.filter((item) => {
    if (item.province === NATIONWIDE) {
      return false;
    }
    if (item.province !== region.province) {
      return true;
    }
    if (item.code && region.code) {
      return !isAncestorRegion(item.code, region.code) && !isAncestorRegion(region.code, item.code);
    }
    // 같은 시·도: 전체를 고르면 시·군·구를 빼고, 시·군·구를 고르면 전체를 뺀다.
    return region.district === null ? false : item.district !== null;
  });
  return [...others, region];
}
