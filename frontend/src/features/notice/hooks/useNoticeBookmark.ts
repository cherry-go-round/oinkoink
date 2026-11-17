import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';

import { removeNoticeBookmark, saveNoticeBookmark } from '../api';
import { setNoticeBookmarkInCache } from '../bookmark';
import { noticeKeys } from '../queryKeys';

export interface NoticeBookmarkState {
  /** 스크랩을 바꾼다. 화면은 바로 바뀌고, 실패하면 되돌린 뒤 `onFailure`로 안내한다 */
  toggleBookmark: (noticeId: string, isBookmarked: boolean) => void;
  /** 저장·해제 요청 중인 공고. 그동안은 다시 누를 수 없다 */
  isPending: (noticeId: string) => boolean;
}

/**
 * 공고 스크랩 저장·해제(-778, BE -738). 공고 목록·검색 카드와 공고 상세 상단 바가 같이 쓴다.
 * 누르면 받아 둔 목록·상세 응답의 `bookmarked`를 먼저 바꾸고 API를 부른다.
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
      setNoticeBookmarkInCache(queryClient, noticeId, next);
      try {
        await (next ? saveNoticeBookmark(noticeId) : removeNoticeBookmark(noticeId));
      } catch {
        setNoticeBookmarkInCache(queryClient, noticeId, isBookmarked);
        // 스크랩 목록에서는 푼 카드를 이미 뺐다. 되돌릴 수 없으니 그 목록만 다시 받는다(-797)
        queryClient.invalidateQueries({ queryKey: noticeKeys.bookmarkLists });
        onFailure(
          next
            ? '스크랩하지 못했어요. 다시 시도해 주세요'
            : '스크랩을 풀지 못했어요. 다시 시도해 주세요',
        );
      } finally {
        setPending(noticeId, false);
      }
    },
    [queryClient, onFailure, setPending],
  );

  const isPending = useCallback((noticeId: string) => pendingIds.has(noticeId), [pendingIds]);

  return { toggleBookmark, isPending };
}
