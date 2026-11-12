import type { InterestRegion, NoticeRegionSummary } from './types';
import { compareProvinceName, getProvinceLabel, isAncestorRegion } from './regionData';

export const NATIONWIDE = '전국';

/** 칩·검색 결과에 쓰는 이름. 예: '서울 전체', '경기 구리시', '전국' */
export function getRegionLabel(region: InterestRegion): string {
  if (region.province === NATIONWIDE) {
    return NATIONWIDE;
  }
  return `${region.province} ${region.district ?? '전체'}`;
}

/**
 * 관심 지역 요약 문구. 시·도만 겹치지 않게 고른 순서와 상관없이 `PROVINCE_ORDER` 순서로 모은다. 예: '서울 · 경기'.
 * 홈 히어로 제목은 큰 글자라 가운뎃점 앞뒤를 띄우지 않는다(`separator` '·' → '서울·경기').
 */
export function getRegionSummary(regions: InterestRegion[], separator = ' · '): string {
  if (regions.length === 0) return '지역 선택';
  return listProvinces(regions).join(separator);
}

/** 홈 히어로 제목에서 시·도를 다 이어 쓰는 최대 수. 넘으면 「첫 시·도 외 n곳」으로 줄인다(-714). */
const TITLE_PROVINCE_LIMIT = 2;

/**
 * 홈 히어로 관심 지역 제목. 2곳까지는 「서울·경기」, 3곳부터는 「서울 외 2곳」.
 * 큰 글자가 옆 돼지 그림과 겹치지 않게 줄인다. 다 읽어 줄 이름표는 `getRegionSummary`를 쓴다.
 */
export function getRegionTitle(regions: InterestRegion[]): string {
  if (regions.length === 0) return '지역 선택';
  const provinces = listProvinces(regions);
  if (provinces.length <= TITLE_PROVINCE_LIMIT) {
    return provinces.join('·');
  }
  return `${provinces[0]} 외 ${provinces.length - 1}곳`;
}

/** 시·도만 겹치지 않게 `PROVINCE_ORDER` 순서로 모은다. */
function listProvinces(regions: InterestRegion[]): string[] {
  return [...new Set(regions.map((region) => region.province))].sort(compareProvinceName);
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

/** 공고 카드 지역 줄. 예: '서울 강서구 외 2곳', '전국'. 지역을 확인하지 못했으면 null */
export function getRegionLine(notice: { region: NoticeRegionSummary | null }): string | null {
  const { region } = notice;
  if (!region) {
    return null;
  }
  if (region.nationwide) {
    return '전국';
  }
  if (!region.first) {
    return null;
  }
  const province = getProvinceLabel(region.first.province);
  const firstLabel = region.first.district ? `${province} ${region.first.district}` : province;
  return region.otherCount > 0 ? `${firstLabel} 외 ${region.otherCount}곳` : firstLabel;
}
