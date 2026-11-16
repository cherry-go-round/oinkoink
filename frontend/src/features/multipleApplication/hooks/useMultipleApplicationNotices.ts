// 중복신청 안내 조회 Hook. 실패해도 화면은 그대로 두고 안내 줄만 숨긴다(명세 B14·B15 「대조 오류」).

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useRefetchOnFocus } from '@/hooks/useRefetchOnFocus';

import {
  listApplicationMultipleApplicationNotices,
  listNoticeMultipleApplicationNotices,
} from '../api';
import {
  getNoticeBarsByApplication,
  listNoticePlaceBars,
  type NoticeBar,
  type NoticePlaceBar,
} from '../cardBar';
import { multipleApplicationKeys } from '../queryKeys';

const EMPTY_BARS = new Map<string, NoticeBar>();

/**
 * B15. 신청 관리 진행 중 카드의 안내 한 줄(-795). 기록 id → 줄. 키가 같아 홈과 한 번만 받는다.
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

/**
 * B14. 공고 상세 내 분석에 그릴 빨간 줄 목록(-846, 신청 관리 카드와 같은 모양). 시트가 원본 안내를 쓴다.
 * 불러오는 중·실패면 빈 목록이라 줄이 없다.
 */
export function useNoticeBars(noticeId: string): NoticePlaceBar[] {
  const query = useQuery({
    queryKey: multipleApplicationKeys.notice(noticeId),
    queryFn: () => listNoticeMultipleApplicationNotices(noticeId),
  });
  // 다른 화면에서 신청 상태를 바꾸고 돌아오면 다시 부른다.
  useRefetchOnFocus(multipleApplicationKeys.notice(noticeId));
  return useMemo(() => (query.data ? listNoticePlaceBars(query.data.items) : []), [query.data]);
}
