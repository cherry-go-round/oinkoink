import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { documentCheckKeys } from '@/features/documentCheck/queryKeys';
import { getNoticeSummary } from '@/features/noticeDetail/api';
import { noticeDetailKeys } from '@/features/noticeDetail/queryKeys';

import {
  cancelReviewSubmission,
  deleteHousingApplication,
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
    queryFn: () => getNoticeSummary(noticeId ?? ''),
    enabled: noticeId !== null,
  });
  return { detailQuery, nextTasksQuery, noticeQuery };
}

/** 「제출했어요」(B5)·「제출 취소」(B6). 성공하면 상세·다음 할 일·목록을 새로 받는다. */
export function useReviewSubmission(
  applicationId: string,
  /** 저장이 끝나고 새로 받은 뒤. 할 일 화면이 토스트를 띄운다(-840) */
  onSaved?: (isSubmitted: boolean) => void,
) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (isSubmitted: boolean) =>
      isSubmitted ? recordReviewSubmission(applicationId) : cancelReviewSubmission(applicationId),
    onSuccess: async (_, isSubmitted) => {
      // 서류 탭은 제출 뒤 읽기 전용이 되므로 서류 목록·진행률(B20·B22)도 새로 받는다.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: applicationKeys.all }),
        queryClient.invalidateQueries({ queryKey: documentCheckKeys.all }),
      ]);
      onSaved?.(isSubmitted);
    },
  });
  return {
    submit: () => mutation.mutate(true),
    cancel: () => mutation.mutate(false),
    isSaving: mutation.isPending,
    hasSaveError: mutation.isError,
  };
}

/** 「앱에서 기록 삭제」(B7). 성공하면 목록을 다시 받고 onDeleted를 부른다(화면은 종료 탭으로 간다). */
export function useDeleteApplication(applicationId: string, onDeleted: () => void) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => deleteHousingApplication(applicationId),
    onSuccess: () => {
      // 지운 기록의 상세·다음 할 일은 다시 부르면 404라 지우고, 목록만 다시 받는다.
      queryClient.removeQueries({ queryKey: applicationKeys.detail(applicationId) });
      queryClient.removeQueries({ queryKey: applicationKeys.nextTasks(applicationId) });
      onDeleted();
      return queryClient.invalidateQueries({ queryKey: ['application', 'list'] });
    },
  });
  return {
    deleteRecord: () => mutation.mutate(),
    isDeleting: mutation.isPending,
    hasDeleteError: mutation.isError,
  };
}
