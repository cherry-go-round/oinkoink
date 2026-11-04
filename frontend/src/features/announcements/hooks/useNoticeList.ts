import { useCallback, useEffect, useState } from 'react';

import { listNotices } from '../api';
import type {
  AnnouncementFilters,
  AnnouncementStatusTab,
  NoticeListItem,
  NoticeListResponse,
} from '../types';

interface LoadedPages {
  /** 어떤 탭·필터의 결과인지 */
  requestKey: string;
  items: NoticeListItem[];
  lastResponse: NoticeListResponse | null;
  /** 마지막으로 끝난 요청(성공·실패 모두). 지금 요청과 같으면 불러오기가 끝난 것이다 */
  settledLoadKey: string | null;
  error: Error | null;
}

const EMPTY_PAGES: LoadedPages = {
  requestKey: '',
  items: [],
  lastResponse: null,
  settledLoadKey: null,
  error: null,
};

export interface NoticeListState {
  items: NoticeListItem[];
  /** 마지막으로 받은 쪽의 응답. 첫 쪽을 받기 전에는 null */
  response: NoticeListResponse | null;
  isLoading: boolean;
  error: Error | null;
  /** 다음 쪽이 있으면 불러온다. 불러오는 중이거나 실패 상태면 무시한다 */
  loadMore: () => void;
  /** 실패한 쪽을 다시 부른다 */
  reload: () => void;
}

/**
 * 공고 목록(A11)을 20건씩 이어 붙인다. 탭·필터가 바뀌면 첫 쪽부터 다시 부르고,
 * 늦게 도착한 이전 조건의 응답은 버린다. filters가 null이면(관심 지역을 아직 모름) 부르지 않는다.
 */
export function useNoticeList(
  statusTab: AnnouncementStatusTab,
  filters: AnnouncementFilters | null,
): NoticeListState {
  const requestKey = JSON.stringify({ statusTab, filters });
  const [pageRequest, setPageRequest] = useState({ requestKey, page: 0 });
  const [reloadCount, setReloadCount] = useState(0);
  const [loaded, setLoaded] = useState<LoadedPages>(EMPTY_PAGES);
  // 조건이 바뀌면 첫 쪽부터
  const page = pageRequest.requestKey === requestKey ? pageRequest.page : 0;
  const loadKey = `${requestKey}|${page}|${reloadCount}`;

  useEffect(() => {
    if (filters === null) {
      return;
    }
    let isCancelled = false;
    listNotices(statusTab, filters, page)
      .then((response) => {
        if (isCancelled) {
          return;
        }
        setLoaded((previous) => ({
          requestKey,
          items:
            page > 0 && previous.requestKey === requestKey
              ? [...previous.items, ...response.items]
              : response.items,
          lastResponse: response,
          settledLoadKey: loadKey,
          error: null,
        }));
      })
      .catch((error: Error) => {
        if (isCancelled) {
          return;
        }
        // 다음 쪽이 실패해도 이미 받은 카드는 그대로 둔다.
        setLoaded((previous) =>
          previous.requestKey === requestKey
            ? { ...previous, settledLoadKey: loadKey, error }
            : { ...EMPTY_PAGES, requestKey, settledLoadKey: loadKey, error },
        );
      });
    return () => {
      isCancelled = true;
    };
    // statusTab·filters·page는 loadKey에 모두 들어 있어 loadKey가 바뀔 때만 다시 부른다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey]);

  const current = loaded.requestKey === requestKey ? loaded : EMPTY_PAGES;
  const isLoading = loaded.settledLoadKey !== loadKey;
  const error = isLoading ? null : current.error;
  const hasNext = current.lastResponse?.hasNext ?? false;

  const loadMore = useCallback(() => {
    if (!isLoading && error === null && hasNext) {
      setPageRequest({ requestKey, page: page + 1 });
    }
  }, [isLoading, error, hasNext, requestKey, page]);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  return {
    items: current.items,
    response: current.lastResponse,
    isLoading,
    error,
    loadMore,
    reload,
  };
}
