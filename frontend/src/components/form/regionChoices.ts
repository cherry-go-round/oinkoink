import { compareDistrictName, provinceEntries, regionEntries } from '@/utils/region/regionData';

/** 지역 선택 화면(`RegionSelectScreen`)의 시·군·구 하나. 고를 수 있는 가장 작은 단위다. */
export interface DistrictChoice {
  /** 시·군·구 코드(5자리) */
  code: string;
  /** 화면에 보이는 짧은 시·도 이름. 예: '경기' */
  province: string;
  /** 시·군·구 이름. 일반구는 시 이름을 붙인다. 예: '수원시 장안구' */
  district: string;
}

/** 시·도 하나. `label`은 짧은 이름(예: '서울'), `fullName`은 선택칸에 보이는 이름(예: '서울특별시') */
export interface ProvinceChoice {
  code: string;
  label: string;
  fullName: string;
}

const parentCodes = new Set(regionEntries.map((entry) => entry.parentCode));

/** 시·도 목록. 관심 지역과 같은 순서(수도권 먼저, S15P31A303-700). */
export const provinceChoices: ProvinceChoice[] = provinceEntries.map((entry) => ({
  code: entry.code,
  label: entry.province,
  fullName: entry.fullName,
}));

/**
 * 시·도마다 가장 작은 단위 시·군·구(가나다순). 일반구가 있는 시(수원시 등)는 빼고 그 구로 고른다.
 * 아래 시·군·구가 없는 시·도(세종)는 빈 목록이다.
 */
const districtChoices: DistrictChoice[] = provinceEntries.flatMap((province) =>
  regionEntries
    .filter(
      (entry) =>
        entry.provinceCode === province.code &&
        entry.code !== province.code &&
        !parentCodes.has(entry.code),
    )
    .map((entry) => ({
      code: entry.code,
      province: entry.province,
      district: entry.district ?? entry.fullName,
    }))
    .sort((a, b) => compareDistrictName(a.district, b.district)),
);

/** 시·도 코드 아래 시·군·구. 예: '41000' → 경기의 시·군·구 */
export function listDistrictChoices(provinceCode: string): DistrictChoice[] {
  const province = provinceChoices.find((item) => item.code === provinceCode);
  if (province === undefined) {
    return [];
  }
  return districtChoices.filter((choice) => choice.province === province.label);
}

/** 시·도 이름이나 시·군·구 이름에 검색어가 들어간 시·군·구. 시·도 순서를 따른다. */
export function filterDistrictChoices(query: string): DistrictChoice[] {
  const trimmedQuery = query.trim();
  if (trimmedQuery === '') {
    return [];
  }
  return districtChoices.filter(
    (choice) => choice.province.includes(trimmedQuery) || choice.district.includes(trimmedQuery),
  );
}

/** 코드로 시·군·구 찾기. 고를 수 없는 코드(시·도, 일반구가 있는 시)면 undefined */
export function findDistrictChoice(code: string): DistrictChoice | undefined {
  return districtChoices.find((choice) => choice.code === code);
}
