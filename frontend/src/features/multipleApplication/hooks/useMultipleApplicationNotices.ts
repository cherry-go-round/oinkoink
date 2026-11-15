// 중복신청 안내 조회 Hook. 실패해도 화면은 그대로 두고 안내 줄만 숨긴다(명세 B14·B15 「대조 오류」).

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';

import {
  listApplicationMultipleApplicationNotices,
  listNoticeMultipleApplicationNotices,
} from '../api';
import { getNoticeBarsByApplication, type NoticeBar } from '../cardBar';
import { multipleApplicationKeys } from '../queryKeys';
import type { MultipleApplicationNoticeLine } from '../types';
import { getCardLinesByApplication, listNoticeLines } from '../wording';

const EMPTY_LINES = new Map<string, MultipleApplicationNoticeLine>();

/** B15. 기록 id → 카드에 그릴 첫 줄. 불러오는 중·실패면 빈 Map이라 줄이 없다. */
export function useApplicationNoticeLines(
  isEnabled = true,
): Map<string, MultipleApplicationNoticeLine> {
  const query = useQuery({
    queryKey: multipleApplicationKeys.applications(),
    queryFn: listApplicationMultipleApplicationNotices,
    enabled: isEnabled,
  });
  useRefetchOnFocus(multipleApplicationKeys.applications());
  return useMemo(
    () => (query.data ? getCardLinesByApplication(query.data.items) : EMPTY_LINES),
    [query.data],
  );
}

const EMPTY_BARS = new Map<string, NoticeBar>();

/**
 * B15. 신청 관리 진행 중 카드의 안내 한 줄(-795). 기록 id → 줄. 키가 같아 홈·상세와 한 번만 받는다.
 * 불러오는 중·실패면 빈 Map이라 줄이 없다.
 */
export function useApplicationNoticeBars(isEnabled = true): Map<string, NoticeBar> {
  const query = useQuery({
    queryKey: multipleApplicationKeys.applications(),
    queryFn: listApplicationMultipleApplicationNotices,
    enabled: isEnabled,
  });
  useRefetchOnFocus(multipleApplicationKeys.applications());
  return useMemo(
    () => (query.data ? getNoticeBarsByApplication(query.data.items) : EMPTY_BARS),
    [query.data],
  );
}

/** B14. 02에 그릴 줄 목록. 불러오는 중·실패면 빈 목록이라 줄이 없다. */
export function useNoticeLines(noticeId: string): MultipleApplicationNoticeLine[] {
  const query = useQuery({
    queryKey: multipleApplicationKeys.notice(noticeId),
    queryFn: () => listNoticeMultipleApplicationNotices(noticeId),
  });
  // 다른 화면에서 신청 상태를 바꾸고 돌아오면 다시 부른다.
  useRefetchOnFocus(multipleApplicationKeys.notice(noticeId));
  return useMemo(() => (query.data ? listNoticeLines(query.data.items) : []), [query.data]);
}
