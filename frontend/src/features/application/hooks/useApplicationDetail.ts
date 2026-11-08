import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getAnnouncementSummary } from '@/features/announcementDetail/api';
import { noticeDetailKeys } from '@/features/announcementDetail/queryKeys';

import {
  cancelReviewSubmission,
  getHousingApplicationDetail,
  getNextTasks,
  recordReviewSubmission,
} from '../api';
import { applicationKeys } from '../queryKeys';

/**
 * 신청 상세 07-6. 기록 정보(B3)·다음 할 일(B17)·공고 정보(A14)를 컴포넌트마다 따로 부른다.
 * A14는 공고에 연결한 기록만 부른다(명세 「신청 관리 호출 구성」).
 */
export function useApplicationDetail(applicationId: string) {
  const detailQuery = useQuery({
    queryKey: applicationKeys.detail(applicationId),
    queryFn: () => getHousingApplicationDetail(applicationId),
  });
  const nextTasksQuery = useQuery({
    queryKey: applicationKeys.nextTasks(applicationId),
    queryFn: () => getNextTasks(applicationId),
  });
  const noticeId = detailQuery.data?.noticeId ?? null;
  const noticeQuery = useQuery({
    queryKey: noticeDetailKeys.summary(noticeId ?? ''),
    queryFn: () => getAnnouncementSummary(noticeId ?? ''),
    enabled: noticeId !== null,
  });
  return { detailQuery, nextTasksQuery, noticeQuery };
}

/** 「제출했어요」(B5)·「제출 취소」(B6). 성공하면 상세·다음 할 일·목록을 새로 받는다. */
export function useReviewSubmission(applicationId: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (isSubmitted: boolean) =>
      isSubmitted ? recordReviewSubmission(applicationId) : cancelReviewSubmission(applicationId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: applicationKeys.all }),
  });
  return {
    submit: () => mutation.mutate(true),
    cancel: () => mutation.mutate(false),
    isSaving: mutation.isPending,
    hasSaveError: mutation.isError,
  };
}
