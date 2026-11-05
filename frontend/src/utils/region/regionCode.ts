import { NATIONWIDE } from './region';
import type { InterestRegion } from './types';

/** 명시적 전국은 빈 필터이고, 그 밖은 사전에서 선택한 코드만 보낸다. */
export function toRegionCodes(regions: InterestRegion[]): string[] {
  if (regions.some((region) => region.province === NATIONWIDE)) return [];
  return [
    ...new Set(
      regions.map((region) => {
        if (!region.code) throw new Error('지역 코드를 확인할 수 없습니다.');
        return region.code;
      }),
    ),
  ];
}
