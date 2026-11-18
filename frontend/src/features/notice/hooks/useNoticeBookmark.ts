import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';

import { removeNoticeBookmark, saveNoticeBookmark } from '../api';
import { setNoticeBookmarkInCache } from '../bookmark';
import { noticeKeys } from '../queryKeys';

export interface NoticeBookmarkState {
  /** 스크랩을 바꾼다. 화면은 바로 바뀌고, 실패하면 되돌린 뒤 `onFailure`로 안내한다 */
  toggleBookmark: (noticeId: string, isBookmarked: boolean) => void;
  /** 저장·해제 요청 중인 공고. 그동안은 다시 누를 수 없다 */
  isPending: (noticeId: string) => boolean;
}

/** 스크랩 표시가 들어 있는 응답: 공고 목록·검색(A11), 스크랩 목록(-797), 공고 상세 요약(A14) */
const BOOKMARK_QUERY_KEYS: readonly QueryKey[] = [
  noticeKeys.lists,
  noticeKeys.searches,
  noticeKeys.bookmarkLists,
  noticeDetailKeys.summaries,
];

/**
 * 공고 스크랩 저장·해제(-778, BE -738). 공고 목록·검색 카드와 공고 상세 상단 바가 같이 쓴다.
 * 누르면 받아 둔 목록·상세 응답의 `bookmarked`를 먼저 바꾸고 API를 부른다.
 * 누르기 전에 나간 다시 받기는 멈추고, 요청이 끝나면 다시 받는다(-818). 멈추지 않으면 늦게 온
 * 응답이 누르기 전 상태로 덮는다.
 */
export function useNoticeBookmark(onFailure: (message: string) => void): NoticeBookmarkState {
  const queryClient = useQueryClient();
  const pendingRef = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(() => new Set());

  const setPending = useCallback((noticeId: string, isPending: boolean) => {
    if (isPending) {
      pendingRef.current.add(noticeId);
    } else {
      pendingRef.current.delete(noticeId);
    }
    setPendingIds(new Set(pendingRef.current));
  }, []);

  const toggleBookmark = useCallback(
    async (noticeId: string, isBookmarked: boolean) => {
      if (pendingRef.current.has(noticeId)) {
        return;
      }
      const next = !isBookmarked;
      setPending(noticeId, true);
      try {
        await Promise.all(
          BOOKMARK_QUERY_KEYS.map((queryKey) => queryClient.cancelQueries({ queryKey })),
        );
        setNoticeBookmarkInCache(queryClient, noticeId, next);
        await (next ? saveNoticeBookmark(noticeId) : removeNoticeBookmark(noticeId));
      } catch {
        // 스크랩 목록에서는 푼 카드를 이미 뺐다. 되돌릴 수 없어 아래에서 다시 받는다(-797)
        setNoticeBookmarkInCache(queryClient, noticeId, isBookmarked);
        onFailure(
          next
            ? '스크랩하지 못했어요. 다시 시도해 주세요'
            : '스크랩을 풀지 못했어요. 다시 시도해 주세요',
        );
      } finally {
        setPending(noticeId, false);
        // 다른 공고 요청이 남았으면 그 공고 표시가 저장 전 값으로 덮이니, 마지막 요청이 끝날 때 다시 받는다
        if (pendingRef.current.size === 0) {
          for (const queryKey of BOOKMARK_QUERY_KEYS) {
            queryClient.invalidateQueries({ queryKey });
          }
        }
      }
    },
    [queryClient, onFailure, setPending],
  );

  const isPending = useCallback((noticeId: string) => pendingIds.has(noticeId), [pendingIds]);

  return { toggleBookmark, isPending };
}
