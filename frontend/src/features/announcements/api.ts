// 공고 목록 API(A11~A13). mock 모드에서는 같은 모양의 목 응답이 온다(api/mocks).
// TODO(S15P31A303-353): 서버가 배포되면 mock을 끄고 실제 응답으로 확인한다.

import { requestApi, type ApiQuery } from '@/api/client';
import { NATIONWIDE } from '@/features/home/region';
import type { InterestRegion } from '@/features/home/types';

import type {
  AnnouncementFilters,
  AnnouncementStatusTab,
  NoticeCountResponse,
  NoticeFilterOptions,
  NoticeListResponse,
  ReceiptStatus,
} from './types';

/** 한 번에 불러오는 카드 수. 계약의 기본·최대값이다. */
export const NOTICE_PAGE_SIZE = 20;

const RECEIPT_STATUS_BY_TAB: Record<AnnouncementStatusTab, ReceiptStatus> = {
  beforeReceipt: 'UPCOMING',
  receiving: 'OPEN',
  closed: 'CLOSED',
};

/** 관심 지역 → 지역 이름. 시·도 전체는 '경기', 시·군·구는 '경기 구리시'. 전국이면 null */
function toRegionParam(region: InterestRegion): string | null {
  if (region.province === NATIONWIDE) {
    return null;
  }
  return region.district ? `${region.province} ${region.district}` : region.province;
}

/** 탭·필터 → A11·A13 공통 쿼리. 축 안은 OR, 축끼리는 AND로 서버가 거른다. */
function buildNoticeQuery(
  statusTab: AnnouncementStatusTab,
  filters: AnnouncementFilters,
): ApiQuery {
  const regionParams = filters.regions.map(toRegionParam);
  return {
    receiptStatus: [RECEIPT_STATUS_BY_TAB[statusTab]],
    // 전국을 골랐으면 지역으로 거르지 않는다.
    region: regionParams.includes(null) ? [] : (regionParams as string[]),
    applicantType: filters.applicantTypes,
    displayType: filters.supplyTypes,
    agency: filters.agencies,
  };
}

/** A11 공고 목록 한 쪽. page는 0부터. */
export function listNotices(
  statusTab: AnnouncementStatusTab,
  filters: AnnouncementFilters,
  page: number,
): Promise<NoticeListResponse> {
  return requestApi<NoticeListResponse>('GET', '/notices', {
    query: { ...buildNoticeQuery(statusTab, filters), page, size: NOTICE_PAGE_SIZE },
  });
}

/** A12 필터 선택지. */
export function getNoticeFilterOptions(): Promise<NoticeFilterOptions> {
  return requestApi<NoticeFilterOptions>('GET', '/notices/filter-options');
}

/** A13 고르는 중인 조건의 공고 수. 필터 시트의 '공고 n건 보기'. */
export async function countNotices(
  statusTab: AnnouncementStatusTab,
  filters: AnnouncementFilters,
): Promise<number> {
  const response = await requestApi<NoticeCountResponse>('GET', '/notices/count', {
    query: buildNoticeQuery(statusTab, filters),
  });
  return response.totalCount;
}
