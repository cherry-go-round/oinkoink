import { findRegionByCode, nationwideRegion } from '@/utils/region/regionData';
import type { InterestRegion } from '@/utils/region/types';

import {
  findPreferredTrack,
  parseFilterContext,
  sortUnitsByRegions,
  toFilterContextParams,
} from './filterContext';
import type { AssessmentTrack, ApplicantType, RecruitUnit, TrackResult } from './types';

function region(code: string): InterestRegion {
  const value = findRegionByCode(code);
  if (!value) throw new Error(`missing ${code}`);
  return value;
}

function track(
  trackId: string,
  applicantType: ApplicantType,
  result: TrackResult,
  rank: number | null = null,
): AssessmentTrack {
  return {
    trackId,
    applicantType,
    result,
    rank: rank === null ? { state: 'NONE', value: null } : { state: 'RANKED', value: rank },
  } as AssessmentTrack;
}

function unit(recruitUnitId: string, regionLabel: string | null): RecruitUnit {
  return { recruitUnitId, regionLabel } as RecruitUnit;
}

describe('필터 파라미터', () => {
  test('넘길 때 전국과 빈 값은 뺀다', () => {
    expect(toFilterContextParams([], [nationwideRegion])).toEqual({});
    expect(
      toFilterContextParams(['YOUTH', 'NEWLYWED'], [region('11000'), region('41310')]),
    ).toEqual({ applicantTypes: 'YOUTH,NEWLYWED', regions: '11000,41310' });
  });

  test('읽을 때 모르는 신청대상·지역 코드는 버린다', () => {
    const context = parseFilterContext('YOUTH,UNKNOWN', '41310,99999');
    expect(context.applicantTypes).toEqual(['YOUTH']);
    expect(context.regions.map((item) => item.code)).toEqual(['41310']);
  });

  test('값이 없으면 빈 목록이다', () => {
    expect(parseFilterContext(undefined, '')).toEqual({ applicantTypes: [], regions: [] });
  });
});

describe('먼저 보여 줄 유형', () => {
  const tracks = [
    track('youth', 'YOUTH', 'ELIGIBLE', 3),
    track('newlywed', 'NEWLYWED', 'ELIGIBLE', 1),
    track('student', 'STUDENT', 'INELIGIBLE'),
    track('youth-need', 'YOUTH', 'NEEDS_INPUT'),
  ];

  test('고른 신청대상이 없거나 맞는 유형이 없으면 null이다', () => {
    expect(findPreferredTrack(tracks, [])).toBeNull();
    expect(findPreferredTrack(tracks, ['ELDERLY'])).toBeNull();
  });

  test('한 개를 고르면 그 신청대상 중 결과가 좋은 유형이다', () => {
    expect(findPreferredTrack(tracks, ['YOUTH'])?.trackId).toBe('youth');
  });

  test('여러 개를 고르면 결과, 그다음 예상 순위가 좋은 유형이다', () => {
    expect(findPreferredTrack(tracks, ['YOUTH', 'NEWLYWED'])?.trackId).toBe('newlywed');
    expect(findPreferredTrack(tracks, ['STUDENT', 'YOUTH'])?.trackId).toBe('youth');
  });

  test('순위 요약이 null인 유형도 순위 없음으로 보고 고른다', () => {
    const withNullRank = [
      { ...track('youth-null', 'YOUTH', 'ELIGIBLE'), rank: null },
      track('youth-ranked', 'YOUTH', 'ELIGIBLE', 2),
    ];
    expect(findPreferredTrack(withNullRank, ['YOUTH'])?.trackId).toBe('youth-ranked');
  });

  test('결과·순위가 같으면 서버가 준 순서다', () => {
    const same = [track('a', 'YOUTH', 'NEEDS_REVIEW'), track('b', 'NEWLYWED', 'NEEDS_REVIEW')];
    expect(findPreferredTrack(same, ['NEWLYWED', 'YOUTH'])?.trackId).toBe('a');
  });
});

describe('주택 탭 지역 순서', () => {
  const units = [
    unit('seoul', '서울 마포구 상암동'),
    unit('guri', '경기 구리시 갈매동'),
    unit('none', null),
    unit('suwon', '경기 수원시 영통구'),
  ];

  test('고른 지역이 없으면 그대로다', () => {
    expect(sortUnitsByRegions(units, []).map((item) => item.recruitUnitId)).toEqual([
      'seoul',
      'guri',
      'none',
      'suwon',
    ]);
  });

  test('시·군·구를 고르면 그 지역만 앞으로 올린다', () => {
    expect(sortUnitsByRegions(units, [region('41310')]).map((item) => item.recruitUnitId)).toEqual([
      'guri',
      'seoul',
      'none',
      'suwon',
    ]);
  });

  test('시·도 전체를 고르면 그 시·도 안을 모두 앞으로 올리고 순서는 지킨다', () => {
    const gyeonggi = region('41000');
    expect(sortUnitsByRegions(units, [gyeonggi]).map((item) => item.recruitUnitId)).toEqual([
      'guri',
      'suwon',
      'seoul',
      'none',
    ]);
  });

  test('서버의 시·도 전체 이름(「경기도」·「서울특별시」)도 같은 지역으로 맞춘다', () => {
    const full = [
      unit('seoul', '서울특별시 강동구'),
      unit('guri', '경기도 구리시 갈매동'),
      unit('suwon', '경기도 수원시 영통구'),
    ];
    expect(sortUnitsByRegions(full, [region('41310')]).map((item) => item.recruitUnitId)).toEqual([
      'guri',
      'seoul',
      'suwon',
    ]);
    expect(sortUnitsByRegions(full, [region('11000')]).map((item) => item.recruitUnitId)).toEqual([
      'seoul',
      'guri',
      'suwon',
    ]);
  });
});
