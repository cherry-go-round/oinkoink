import data from './regions.json';
import type { InterestRegion, RegionOption } from './types';

export const regionEntries = data.regions;
const byCode = new Map(regionEntries.map((entry) => [entry.code, entry]));

/** 전국은 API에 지역 필터를 보내지 않는 명시적인 선택이다. */
export const nationwideRegion: InterestRegion = { province: '전국', district: null };

export const regionOptions: RegionOption[] = [
  { province: '전국', districts: [] },
  ...regionEntries
    .filter((entry) => entry.parentCode === null)
    .map((entry) => ({
      province: entry.province,
      districts: regionEntries
        .filter((child) => child.provinceCode === entry.code && child.code !== entry.code)
        .map((child) => child.district as string),
    })),
];

export function findRegionByCode(code: string): InterestRegion | undefined {
  const entry = byCode.get(code);
  return entry && { code: entry.code, province: entry.province, district: entry.district };
}

/** 선택지의 표시 이름은 정적 사전에서만 만들어지며 코드도 같은 행에서 가져온다. */
export function findRegionByLabel(
  province: string,
  district: string | null,
): InterestRegion | undefined {
  if (province === '전국' && district === null) return nationwideRegion;
  const entry = regionEntries.find(
    (item) => item.province === province && item.district === district,
  );
  return entry && findRegionByCode(entry.code);
}

export function isAncestorRegion(ancestorCode: string, descendantCode: string): boolean {
  let parent = byCode.get(descendantCode)?.parentCode;
  while (parent) {
    if (parent === ancestorCode) return true;
    parent = byCode.get(parent)?.parentCode;
  }
  return false;
}
