// 공고 목록 API(A11·A13). mock 모드에서는 같은 모양의 목 응답이 온다(api/mocks).

import { requestApi, requestApiWithoutData, type ApiQuery } from '@/api/client';
import { toRegionCodes } from '@/utils/region/regionCode';

import type {
  NoticeFilters,
  NoticeStatusTab,
  NoticeCountResponse,
  NoticeListResponse,
  ReceiptStatus,
} from './types';

/** 한 번에 불러오는 카드 수. 계약의 기본·최대값이다. */
const NOTICE_PAGE_SIZE = 20;

const RECEIPT_STATUS_BY_TAB: Record<NoticeStatusTab, ReceiptStatus> = {
  beforeReceipt: 'UPCOMING',
  receiving: 'OPEN',
  closed: 'CLOSED',
};

/** 탭·필터 → A11·A13 공통 쿼리. 축 안은 OR, 축끼리는 AND로 서버가 거른다. */
function buildNoticeQuery(statusTab: NoticeStatusTab, filters: NoticeFilters): ApiQuery {
  return {
    receiptStatus: [RECEIPT_STATUS_BY_TAB[statusTab]],
    // 홈 A20·A21과 같은 5자리 지역 코드. 전국을 골랐으면 지역으로 거르지 않는다.
    region: toRegionCodes(filters.regions),
    applicantType: filters.applicantTypes,
    displayType: filters.supplyTypes,
    agency: filters.agencies,
  };
}

/** A11 공고 목록 한 쪽. page는 0부터. */
export function listNotices(
  statusTab: NoticeStatusTab,
  filters: NoticeFilters,
  page: number,
): Promise<NoticeListResponse> {
  return requestApi<NoticeListResponse>('GET', '/notices', {
    query: { ...buildNoticeQuery(statusTab, filters), page, size: NOTICE_PAGE_SIZE },
  });
}

/**
 * 스크랩한 공고만 한 쪽. A11과 같은 카드·페이지 응답이고 정렬만 저장 시각 내림차순이다.
 * 탭·필터는 A11과 같은 이름으로 보낸다(BE -738 확장, 11/15). 서버가 조건을 아직 안 받으면
 * 거르지 않은 스크랩 목록이 올 뿐 화면은 그대로 그린다.
 */
export function listBookmarkedNotices(
  statusTab: NoticeStatusTab,
  filters: NoticeFilters,
  page: number,
): Promise<NoticeListResponse> {
  return requestApi<NoticeListResponse>('GET', '/me/notice-bookmarks', {
    query: { ...buildNoticeQuery(statusTab, filters), page, size: NOTICE_PAGE_SIZE },
  });
}

/** 검색은 필터·관심 지역 없이 접수 상태와 검색어만으로 찾는다(-327 검색 화면). */
function buildSearchQuery(statusTab: NoticeStatusTab, keyword: string): ApiQuery {
  return { receiptStatus: [RECEIPT_STATUS_BY_TAB[statusTab]], q: keyword.trim() };
}

/** A11 공고 검색 한 쪽. 검색어는 공고명·지역명·단지명·주소 부분 일치(서버). page는 0부터. */
export function searchNotices(
  statusTab: NoticeStatusTab,
  keyword: string,
  page: number,
): Promise<NoticeListResponse> {
  return requestApi<NoticeListResponse>('GET', '/notices', {
    query: { ...buildSearchQuery(statusTab, keyword), page, size: NOTICE_PAGE_SIZE },
  });
}

/** A13 검색어에 맞는 공고 수. 검색 화면 상태 탭의 건수. */
export async function countSearchedNotices(
  statusTab: NoticeStatusTab,
  keyword: string,
): Promise<number> {
  const response = await requestApi<NoticeCountResponse>('GET', '/notices/count', {
    query: buildSearchQuery(statusTab, keyword),
  });
  return response.totalCount;
}

/** A13 고르는 중인 조건의 공고 수. 필터 시트의 '공고 n건 보기'. */
export async function countNotices(
  statusTab: NoticeStatusTab,
  filters: NoticeFilters,
): Promise<number> {
  const response = await requestApi<NoticeCountResponse>('GET', '/notices/count', {
    query: buildNoticeQuery(statusTab, filters),
  });
  return response.totalCount;
}

/** 공고 스크랩 저장(-738 `PUT /me/notices/{noticeId}/bookmark`). 여러 번 불러도 같은 상태다. */
export function saveNoticeBookmark(noticeId: string): Promise<void> {
  return requestApiWithoutData('PUT', `/me/notices/${encodeURIComponent(noticeId)}/bookmark`);
}

/** 공고 스크랩 해제(-738 `DELETE /me/notices/{noticeId}/bookmark`). 여러 번 불러도 같은 상태다. */
export function removeNoticeBookmark(noticeId: string): Promise<void> {
  return requestApiWithoutData('DELETE', `/me/notices/${encodeURIComponent(noticeId)}/bookmark`);
}
