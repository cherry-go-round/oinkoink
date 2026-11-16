import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { changeApplicationStatus, recordReviewSubmission } from '@/features/housingApplication/api';
import { Toast } from '@/components/Toast';
import { applicationKeys } from '@/features/housingApplication/queryKeys';
import type { StatusChangeRequest } from '@/features/housingApplication/types';
import { homeKeys } from '@/features/home/queryKeys';
import { scheduleKeys } from '@/features/schedule/queryKeys';
import { spacing } from '@/theme/spacing';

import { hideStatusConfirmation } from '../api';
import { useStatusConfirmations } from '../hooks/useStatusConfirmations';
import {
  listConfirmationQuestions,
  type ConfirmationAnswer,
  type ConfirmationQuestion,
} from '../questions';
import { statusConfirmationKeys } from '../queryKeys';
import type { StatusConfirmationHide, StatusConfirmationOption } from '../types';
import {
  StatusConfirmationPopup,
  type StatusConfirmationCloseResult,
} from './StatusConfirmationPopup';

// 앱 실행마다 한 번만 묻는다. 탭을 오가거나 홈에 다시 들어와도 같은 실행 동안은 띄우지 않는다.
let hasAskedThisLaunch = false;

/** 홈 주요 콘텐츠가 그려진 뒤 팝업을 띄우기까지 기다리는 시간(150~250ms, Figma 모션 ①) */
const OPEN_DELAY_MS = 200;
const SAVED_TOAST_MESSAGE = '신청 상태를 업데이트했어요';

interface StatusConfirmationPromptProps {
  /** 홈 주요 콘텐츠(접수 현황·공고 일정)를 다 그렸는지. 그 뒤에 팝업을 띄운다 */
  isHomeReady: boolean;
}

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
 * 물어볼 건이 있으면 홈이 그려진 뒤 가운데 팝업을 띄운다(-801). 날짜가 지났다고 상태를 바꾸지 않고,
 * 사용자가 고른 답만 저장한다. 하나라도 저장했으면 팝업이 닫힌 뒤 토스트로 알린다.
 */
export function StatusConfirmationPrompt({ isHomeReady }: StatusConfirmationPromptProps) {
  const queryClient = useQueryClient();
  const [isActive, setIsActive] = useState(() => !hasAskedThisLaunch);
  const [isPopupOpen, setIsPopupOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const homeReadyAt = useRef<number | null>(null);
  const confirmationsQuery = useStatusConfirmations(isActive);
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

  // 홈이 그려진 뒤 OPEN_DELAY_MS가 지나면 띄운다. B18이 그보다 늦게 오면 오는 즉시 띄운다.
  useEffect(() => {
    if (isHomeReady && homeReadyAt.current === null) {
      homeReadyAt.current = Date.now();
    }
  }, [isHomeReady]);
  const canOpen = isActive && isHomeReady && questions.length > 0 && !isPopupOpen;
  useEffect(() => {
    if (!canOpen) {
      return;
    }
    const readyAt = homeReadyAt.current ?? Date.now();
    const delay = Math.max(0, readyAt + OPEN_DELAY_MS - Date.now());
    const timer = setTimeout(() => setIsPopupOpen(true), delay);
    return () => clearTimeout(timer);
  }, [canOpen]);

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

  function handleClose({ hasSaved, applicationIdToOpen }: StatusConfirmationCloseResult) {
    hasAskedThisLaunch = true;
    setIsActive(false);
    setIsPopupOpen(false);
    queryClient.removeQueries({ queryKey: statusConfirmationKeys.list() });
    if (applicationIdToOpen) {
      // 「다른 상태예요」: 신청 관리 진행 중 탭 카드의 「수정」에서 고른다(신청 상세는 -821에서 없앴다).
      // 상태는 거기서 고르므로 여기서는 토스트를 띄우지 않는다.
      router.navigate({ pathname: '/applications', params: { tab: 'ACTIVE' } });
      return;
    }
    if (hasSaved) {
      setToastMessage(SAVED_TOAST_MESSAGE);
    }
  }

  const hideToastMessage = useCallback(() => setToastMessage(null), []);

  return (
    <>
      {isPopupOpen ? (
        <StatusConfirmationPopup
          questions={questions}
          onSaveAnswer={handleSaveAnswer}
          onHide={handleHide}
          onClose={handleClose}
        />
      ) : null}
      {toastMessage ? (
        <Toast message={toastMessage} bottomOffset={spacing[16]} onHide={hideToastMessage} />
      ) : null}
    </>
  );
}
