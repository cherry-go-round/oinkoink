// 공고 목록(A11) 쪽 넘김 계산. react-query와 무관한 순수 함수라 따로 둔다.

import type { NoticeListItem, NoticeListResponse } from './types';

/** 다음에 부를 쪽 번호. 마지막 쪽이면 undefined(react-query가 다음 쪽이 없다고 본다). */
export function getNextNoticePage(lastResponse: NoticeListResponse): number | undefined {
  return lastResponse.hasNext ? lastResponse.page + 1 : undefined;
}

/** 받은 쪽을 차례로 이어 붙인 카드 목록. */
export function joinNoticePages(pages: readonly NoticeListResponse[]): NoticeListItem[] {
  return pages.flatMap((response) => response.items);
}
