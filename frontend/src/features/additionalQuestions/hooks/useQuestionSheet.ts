import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { ApiError } from '@/api/apiError';
import { noticeDetailKeys } from '@/features/announcementDetail/queryKeys';
import { MY_PROFILE_QUERY_KEY } from '@/features/profile/hooks/useMyProfile';

import { getAdditionalQuestions, saveAnswer } from '../api';
import { buildUnknownAnswers } from '../answers';
import {
  createQuestionQueue,
  getCurrentQuestion,
  moveToNextQuestion,
  replaceCurrentSubjects,
  type QuestionQueue,
} from '../flow';
import {
  ALL_SAVED_MESSAGE,
  QUESTION_GONE_MESSAGE,
  QUESTION_LOAD_FAILED_MESSAGE,
  SAVE_FAILED_MESSAGE,
} from '../labels';
import { additionalQuestionKeys } from '../queryKeys';
import type {
  AdditionalQuestion,
  HouseholdMember,
  QuestionSubject,
  SaveAnswerRequest,
} from '../types';

const QUESTION_GONE_CODES = ['QUESTION_NOT_FOUND', 'QUESTION_NOT_AVAILABLE', 'GATE_NOT_ANSWERED'];

function isQuestionGone(error: unknown): boolean {
  return error instanceof ApiError && QUESTION_GONE_CODES.includes(error.code);
}

/**
 * 추가 질문 시트의 상태. `✕`는 API를 부르지 않고 지금 질문만 버린다. 앞에서 저장한 답은 유지한다.
 * 저장한 것이 있거나 질문이 사라졌으면 시트를 닫은 뒤 판정 결과(A1·A3·A4)와 남은 질문을 다시 부른다.
 * 저장한 답은 내 정보(U3)에도 보이므로 내 정보도 다음에 열 때 다시 받는다.
 */
export function useQuestionSheet(noticeId: string, onMessage: (message: string) => void) {
  const queryClient = useQueryClient();
  const [queue, setQueue] = useState<QuestionQueue | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const hasChangesRef = useRef(false);
  const isStaleRef = useRef(false);
  const isOpeningRef = useRef(false);
  // 저장 중에 뒤 막으로 닫으면 응답이 와도 시트를 다시 열지 않는다.
  const isOpenRef = useRef(false);

  function refreshResults() {
    queryClient.invalidateQueries({ queryKey: noticeDetailKeys.all });
    queryClient.invalidateQueries({ queryKey: additionalQuestionKeys.all });
    queryClient.invalidateQueries({ queryKey: MY_PROFILE_QUERY_KEY });
  }

  function closeSheet() {
    isOpenRef.current = false;
    setQueue(null);
    setSaveErrorMessage(null);
    if (hasChangesRef.current || isStaleRef.current) {
      hasChangesRef.current = false;
      isStaleRef.current = false;
      refreshResults();
    }
  }

  function openQuestions(questions: AdditionalQuestion[]) {
    if (questions.length > 0) {
      isOpenRef.current = true;
      setQueue(createQuestionQueue(questions));
    }
  }

  /** 줄의 `입력하기`: 그 줄의 질문만 불러서 연다. */
  async function openQuestionIds(questionIds: string[]) {
    if (isOpeningRef.current) {
      return;
    }
    isOpeningRef.current = true;
    try {
      const { questions } = await getAdditionalQuestions(noticeId, questionIds);
      if (questions.length === 0) {
        onMessage(QUESTION_GONE_MESSAGE);
        refreshResults();
      } else {
        openQuestions(questions);
      }
    } catch {
      onMessage(QUESTION_LOAD_FAILED_MESSAGE);
    } finally {
      isOpeningRef.current = false;
    }
  }

  function goToNext(
    currentQueue: QuestionQueue,
    followUpQuestion: AdditionalQuestion | null,
    remainingQuestionIds: string[] | null = null,
  ) {
    const nextQueue = moveToNextQuestion(currentQueue, followUpQuestion, remainingQuestionIds);
    if (nextQueue) {
      setQueue(nextQueue);
      return;
    }
    const hadChanges = hasChangesRef.current;
    closeSheet();
    if (hadChanges) {
      onMessage(ALL_SAVED_MESSAGE);
    }
  }

  async function submitAnswers(answers: SaveAnswerRequest['answers']) {
    if (!queue || isSaving) {
      return;
    }
    setIsSaving(true);
    setSaveErrorMessage(null);
    try {
      const { questionId } = getCurrentQuestion(queue);
      const { followUpQuestion, remainingQuestionIds } = await saveAnswer(noticeId, questionId, {
        answers,
      });
      hasChangesRef.current = true;
      if (isOpenRef.current) {
        goToNext(queue, followUpQuestion, remainingQuestionIds);
      } else {
        closeSheet();
      }
    } catch (error) {
      if (isQuestionGone(error)) {
        isStaleRef.current = true;
        onMessage(QUESTION_GONE_MESSAGE);
        goToNext(queue, null);
      } else {
        setSaveErrorMessage(SAVE_FAILED_MESSAGE);
      }
    } finally {
      setIsSaving(false);
    }
  }

  function skipQuestion() {
    if (queue) {
      submitAnswers(buildUnknownAnswers(getCurrentQuestion(queue)));
    }
  }

  /** 세대원 목록의 `완료`: 카드는 이미 저장했으므로 API를 부르지 않는다. */
  function completeList() {
    if (queue) {
      goToNext(queue, null);
    }
  }

  /** 세대원·자녀를 바로 저장했을 때 알린다. 시트를 닫으면 결과를 다시 부른다. */
  function markChanged() {
    hasChangesRef.current = true;
  }

  /** 지금 질문의 세대원 카드를 서버에서 다시 받는다. 질문이 사라졌으면 null이다. */
  async function reloadMembers(): Promise<HouseholdMember[] | null> {
    if (!queue) {
      return null;
    }
    const { questionId } = getCurrentQuestion(queue);
    const { questions } = await getAdditionalQuestions(noticeId, [questionId]);
    const list = questions[0]?.list;
    return list?.kind === 'HOUSEHOLD_MEMBER' ? list.items : null;
  }

  function replaceSubjects(subjects: QuestionSubject[]) {
    markChanged();
    setQueue((current) => current && replaceCurrentSubjects(current, subjects));
  }

  return {
    queue,
    isSaving,
    saveErrorMessage,
    openQuestions,
    openQuestionIds,
    submitAnswers,
    skipQuestion,
    completeList,
    markChanged,
    reloadMembers,
    replaceSubjects,
    closeSheet,
  };
}
