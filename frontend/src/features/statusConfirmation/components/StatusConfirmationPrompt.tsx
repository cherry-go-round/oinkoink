import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { changeApplicationStatus, recordReviewSubmission } from '@/features/application/api';
import { applicationKeys } from '@/features/application/queryKeys';
import type { StatusChangeRequest } from '@/features/application/types';
import { homeKeys } from '@/features/home/queryKeys';
import { scheduleKeys } from '@/features/schedule/queryKeys';

import { hideStatusConfirmation, listStatusConfirmations } from '../api';
import {
  listConfirmationQuestions,
  type ConfirmationAnswer,
  type ConfirmationQuestion,
} from '../questions';
import { statusConfirmationKeys } from '../queryKeys';
import type { StatusConfirmationHide, StatusConfirmationOption } from '../types';
import { StatusConfirmationSheet } from './StatusConfirmationSheet';

// 앱 실행마다 한 번만 묻는다. 탭을 오가거나 홈에 다시 들어와도 같은 실행 동안은 띄우지 않는다.
let hasAskedThisLaunch = false;

/** B18 답(STATUS) → B4 본문. 저장할 수 없는 모양이면 null. */
function toStatusChangeRequest(option: StatusConfirmationOption): StatusChangeRequest | null {
  if (option.status === 'CLOSED') {
    return option.terminationReason
      ? { status: 'CLOSED', terminationReason: option.terminationReason }
      : null;
  }
  return option.status ? { status: option.status } : null;
}

/**
 * 07-5 지난 일정 결과 확인(PRE-04·APP, BE -313). 홈에 처음 들어올 때 B18을 한 번 부르고,
 * 물어볼 건이 있으면 시트를 띄운다. 날짜가 지났다고 상태를 바꾸지 않고, 사용자가 고른 답만 저장한다.
 */
export function StatusConfirmationPrompt() {
  const queryClient = useQueryClient();
  const [isActive, setIsActive] = useState(() => !hasAskedThisLaunch);
  const confirmationsQuery = useQuery({
    queryKey: statusConfirmationKeys.list(),
    queryFn: listStatusConfirmations,
    enabled: isActive,
    staleTime: Infinity,
    retry: false,
  });
  const questions = confirmationsQuery.data
    ? listConfirmationQuestions(confirmationsQuery.data.items)
    : [];
  const isSettled = confirmationsQuery.isSuccess || confirmationsQuery.isError;

  // 물어볼 건이 없거나 부르지 못했으면 이번 실행에서는 다시 부르지 않는다(팝업이라 오류는 띄우지 않는다).
  useEffect(() => {
    if (isActive && isSettled && questions.length === 0) {
      hasAskedThisLaunch = true;
    }
  }, [isActive, isSettled, questions.length]);

  function refreshAfterSave() {
    queryClient.invalidateQueries({ queryKey: homeKeys.all });
    queryClient.invalidateQueries({ queryKey: applicationKeys.all });
    queryClient.invalidateQueries({ queryKey: scheduleKeys.all });
  }

  async function handleSaveAnswer(question: ConfirmationQuestion, answer: ConfirmationAnswer) {
    const { applicationId } = question.item;
    if (answer.option.save === 'SUBMISSION') {
      await recordReviewSubmission(applicationId);
    } else {
      const request = toStatusChangeRequest(answer.option);
      if (!request) {
        throw new Error('저장할 수 없는 답이에요.');
      }
      await changeApplicationStatus(applicationId, request);
    }
    refreshAfterSave();
  }

  async function handleHide(question: ConfirmationQuestion, hide: StatusConfirmationHide) {
    await hideStatusConfirmation(question.item.applicationId, question.item.confirmationKey, hide);
  }

  function handleClose(applicationIdToOpen: string | null) {
    hasAskedThisLaunch = true;
    setIsActive(false);
    queryClient.removeQueries({ queryKey: statusConfirmationKeys.list() });
    if (applicationIdToOpen) {
      router.push({
        pathname: '/applications/[applicationId]',
        params: { applicationId: applicationIdToOpen },
      });
    }
  }

  if (!isActive || questions.length === 0) {
    return null;
  }
  return (
    <StatusConfirmationSheet
      questions={questions}
      onSaveAnswer={handleSaveAnswer}
      onHide={handleHide}
      onClose={handleClose}
    />
  );
}
