import data from './regions.json';
import type { InterestRegion, RegionOption } from './types';

/**
 * 화면에 줄여 보이는 시·도 이름. 다른 시·도는 사전 이름이 이미 짧다(예: 「서울」).
 * 사전(`regions.json`)은 BE와 같게 두고, 보일 때만 바꾼다. `fullName`·`aliases`는 그대로다.
 */
const PROVINCE_LABELS: Record<string, string> = {
  전남광주통합특별시: '전남광주',
};

/** 시·도 이름을 화면 이름으로. 서버 응답의 시·도 이름에도 쓴다. 예: '전남광주통합특별시' → '전남광주' */
export function getProvinceLabel(province: string): string {
  return PROVINCE_LABELS[province] ?? province;
}

export const regionEntries = data.regions.map((entry) => ({
  ...entry,
  province: getProvinceLabel(entry.province),
}));
const byCode = new Map(regionEntries.map((entry) => [entry.code, entry]));

/** 전국은 API에 지역 필터를 보내지 않는 명시적인 선택이다. */
export const nationwideRegion: InterestRegion = { province: '전국', district: null };

/**
 * 화면에 보이는 시·도 순서(S15P31A303-700). 수도권 → 광역시·특별자치시 → 도.
 * `regions.json`은 행정 코드 순서 원본이라 그대로 두고, 화면에서만 이 순서로 보인다.
 * 여기에 없는 시·도가 생기면 맨 뒤에 코드 순서로 붙는다.
 */
export const PROVINCE_ORDER = [
  '11000', // 서울
  '41000', // 경기
  '28000', // 인천
  '26000', // 부산
  '27000', // 대구
  '30000', // 대전
  '31000', // 울산
  '36110', // 세종
  '12000', // 전남광주통합특별시
  '51000', // 강원
  '43000', // 충북
  '44000', // 충남
  '52000', // 전북
  '47000', // 경북
  '48000', // 경남
  '50000', // 제주
] as const;

/** 시·도 코드를 `PROVINCE_ORDER` 순서로 비교한다. */
export function compareProvinceCode(a: string, b: string): number {
  const order = PROVINCE_ORDER as readonly string[];
  const rank = (code: string) => (order.includes(code) ? order.indexOf(code) : order.length);
  return rank(a) - rank(b) || a.localeCompare(b);
}

/** 시·군·구 이름 가나다순. */
export function compareDistrictName(a: string, b: string): number {
  return a.localeCompare(b, 'ko');
}

export const provinceEntries = regionEntries
  .filter((entry) => entry.parentCode === null)
  .sort((a, b) => compareProvinceCode(a.code, b.code));

const provinceCodeByName = new Map(provinceEntries.map((entry) => [entry.province, entry.code]));

/** 시·도 이름을 `PROVINCE_ORDER` 순서로 비교한다. 사전에 없는 이름(전국 등)은 뒤로 간다. */
export function compareProvinceName(a: string, b: string): number {
  return compareProvinceCode(provinceCodeByName.get(a) ?? '', provinceCodeByName.get(b) ?? '');
}

/** 관심 지역 선택지. 「전국」 다음 시·도는 `PROVINCE_ORDER`, 시·군·구는 가나다순(「전체」는 화면이 맨 위에 둔다). */
export const regionOptions: RegionOption[] = [
  { province: '전국', districts: [] },
  ...provinceEntries.map((entry) => ({
    province: entry.province,
    districts: regionEntries
      .filter((child) => child.provinceCode === entry.code && child.code !== entry.code)
      .map((child) => child.district as string)
      .sort(compareDistrictName),
  })),
];

export function findRegionByCode(code: string): InterestRegion | undefined {
  const entry = byCode.get(code);
  return entry && { code: entry.code, province: entry.province, district: entry.district };
}

/** 시·군·구 코드가 속한 시·도 코드. 예: '41111' → '41000'. 모르는 코드면 undefined. */
export function findProvinceCode(districtCode: string): string | undefined {
  return byCode.get(districtCode)?.provinceCode;
}

/**
 * 지역 코드의 여러 표기. 예: 「서울특별시 종로구」·「서울 종로구」. 서버 주소(시·도 전체 이름)와
 * 화면 이름(줄인 시·도 이름)을 같은 지역으로 맞출 때 쓴다. 모르는 코드면 빈 목록이다.
 */
export function getRegionAliases(code: string): string[] {
  return byCode.get(code)?.aliases ?? [];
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
