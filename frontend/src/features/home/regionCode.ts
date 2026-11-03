// 관심 지역 → 5자리 법정동 코드(A20 `region`). docs/api/region-code.md 기준.
// BE 지역 사전(V202611021250__create_regions_and_notice_region_links.sql, 2026-11-02 자료)에서
// 지금 관심 지역 선택지(mocks.ts `regionOptions`)에 있는 지역만 옮긴 임시 표다.
// TODO(S15P31A303-354): 로컬 지역 목록 284개·관심 지역 기기 저장이 들어오면 지운다.

import { NATIONWIDE } from './region';
import type { InterestRegion } from './types';

/** 광주·전남은 2026 행정구역 통합으로 사전에 「전남광주통합특별시」(12000) 하나만 있다. */
const MERGED_GWANGJU_JEONNAM = '12000';

const REGION_CODES: Record<string, string> = {
  서울: '11000',
  경기: '41000',
  인천: '28000',
  부산: '26000',
  대구: '27000',
  대전: '30000',
  울산: '31000',
  세종: '36110',
  강원: '51000',
  충북: '43000',
  충남: '44000',
  전북: '52000',
  경북: '47000',
  경남: '48000',
  제주: '50000',
  '서울 강남구': '11680',
  '서울 강동구': '11740',
  '서울 강북구': '11305',
  '서울 강서구': '11500',
  '서울 관악구': '11620',
  '서울 광진구': '11215',
  '서울 구로구': '11530',
  '서울 금천구': '11545',
  '서울 노원구': '11350',
  '서울 도봉구': '11320',
  '서울 동대문구': '11230',
  '서울 동작구': '11590',
  '서울 마포구': '11440',
  '서울 서대문구': '11410',
  '서울 서초구': '11650',
  '서울 성동구': '11200',
  '서울 성북구': '11290',
  '서울 송파구': '11710',
  '서울 양천구': '11470',
  '서울 영등포구': '11560',
  '서울 용산구': '11170',
  '서울 은평구': '11380',
  '서울 종로구': '11110',
  '서울 중구': '11140',
  '서울 중랑구': '11260',
  '경기 수원시': '41110',
  '경기 성남시': '41130',
  '경기 고양시': '41280',
  '경기 용인시': '41460',
  '경기 구리시': '41310',
  '경기 남양주시': '41360',
  '경기 하남시': '41450',
  '경기 의정부시': '41150',
  '경기 부천시': '41190',
  '경기 화성시': '41590',
  '경기 평택시': '41220',
  '경기 안양시': '41170',
  '경기 시흥시': '41390',
  '경기 파주시': '41480',
  '경기 김포시': '41570',
  '경기 광명시': '41210',
  '경기 군포시': '41410',
  '경기 광주시': '41610',
  '경기 이천시': '41500',
  '경기 오산시': '41370',
  '경기 안성시': '41550',
  '경기 의왕시': '41430',
  '경기 양주시': '41630',
  '경기 포천시': '41650',
  '경기 여주시': '41670',
  '경기 동두천시': '41250',
  '경기 과천시': '41290',
  '경기 양평군': '41830',
  '경기 가평군': '41820',
  '경기 연천군': '41800',
  광주: MERGED_GWANGJU_JEONNAM,
  전남: MERGED_GWANGJU_JEONNAM,
};

function getRegionKey(region: InterestRegion): string {
  return region.district ? `${region.province} ${region.district}` : region.province;
}

/**
 * 관심 지역 → A20 `region` 코드 목록. 전국을 골랐으면 빈 목록(전국 조회).
 * 표에 없는 지역은 보내지 않는다(이름·미등록 코드는 400).
 */
export function toRegionCodes(regions: InterestRegion[]): string[] {
  if (regions.some((region) => region.province === NATIONWIDE)) {
    return [];
  }
  const codes = regions
    .map((region) => REGION_CODES[getRegionKey(region)])
    .filter((code): code is string => code !== undefined);
  return [...new Set(codes)];
}

/**
 * 관심 지역 → A21 `region` 이름 목록('경기', '경기 구리시'). A21은 코드 전환 전까지 이름을 받는다.
 * 전국이면 빈 목록.
 */
export function toRegionNames(regions: InterestRegion[]): string[] {
  if (regions.some((region) => region.province === NATIONWIDE)) {
    return [];
  }
  return regions.map(getRegionKey);
}
