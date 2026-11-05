import { findRegionByCode, nationwideRegion } from './regionData';
import { isSameRegion, toggleRegionInSelection } from './region';
import type { InterestRegion } from './types';

/** 선택 코드만 저장한다. 전국은 명시적 빈 목록이다. */
export function encodeInterestRegions(regions: InterestRegion[]): string {
  if (regions.length === 1 && regions[0].province === '전국') return 'v1|';
  if (regions.length === 0 || regions.some((region) => !region.code)) {
    throw new Error('유효한 지역을 선택해 주세요.');
  }
  return `v1|${regions.map((region) => region.code).join(',')}`;
}

/** 잘못된 값은 버리지 않고 오류로 돌려 재선택 전까지 전국 조회를 막는다. */
export function decodeInterestRegions(value: string | null): InterestRegion[] {
  if (value === null || value === 'v1|') return [nationwideRegion];
  if (!value.startsWith('v1|'))
    throw new Error('저장된 관심 지역을 확인할 수 없어요. 다시 선택해 주세요.');
  const codes = value.slice(3).split(',');
  const regions = codes.map((code) => findRegionByCode(code));
  if (regions.some((region) => !region) || new Set(codes).size !== codes.length) {
    throw new Error('저장된 관심 지역이 변경됐어요. 다시 선택해 주세요.');
  }
  const valid = regions.filter((region): region is InterestRegion => region !== undefined);
  const normalized = valid.reduce<InterestRegion[]>(
    (selected, region) => toggleRegionInSelection(selected, region),
    [],
  );
  if (
    normalized.length !== valid.length ||
    valid.some((region) => !normalized.some((item) => isSameRegion(item, region)))
  ) {
    throw new Error('저장된 관심 지역이 올바르지 않아요. 다시 선택해 주세요.');
  }
  return valid;
}
