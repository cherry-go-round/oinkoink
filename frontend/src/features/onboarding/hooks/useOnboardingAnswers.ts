import { useEffect, useReducer, useState } from 'react';

import { ApiError } from '@/api/client';

import { completeOnboarding, getOnboardingDraft, saveOnboardingStep } from '../api';
import {
  findFirstUnansweredQuestionId,
  findNextQuestionId,
  FIRST_QUESTION_ID,
  updateAnswer,
} from '../flow';
import { findFirstQuestionOfStep, getQuestion } from '../questions';
import { getSaveErrorMessage, SAVE_FAILURES_BEFORE_LEAVE } from '../saveErrors';
import type {
  Answer,
  OnboardingAnswers,
  OnboardingDraft,
  OnboardingScreenId,
  OnboardingValues,
  QuestionId,
} from '../types';

interface State {
  isLoaded: boolean;
  answers: OnboardingAnswers;
  /** 지나온 화면. 마지막이 지금 화면이고, 뒤로 가기는 하나씩 꺼낸다. */
  history: OnboardingScreenId[];
  /** 최종 확인에서 '수정'으로 고치는 중인 단계. 그 단계를 마치면 최종 확인으로 돌아간다. */
  editingStep: number | null;
}

type Action =
  | { type: 'restore'; draft: OnboardingDraft | null }
  | { type: 'move'; state: State }
  | { type: 'edit'; step: number }
  | { type: 'back' };

const initialState: State = {
  isLoaded: false,
  answers: {},
  history: [FIRST_QUESTION_ID],
  editingStep: null,
};

/** 저장된 현재 화면까지 답을 따라 지나온 길을 다시 만든다. 길이 끊기면 처음부터다. */
function listPathToScreen(
  answers: OnboardingAnswers,
  target: OnboardingScreenId,
): OnboardingScreenId[] {
  const path: OnboardingScreenId[] = [FIRST_QUESTION_ID];
  let current: QuestionId = FIRST_QUESTION_ID;
  while (current !== target) {
    const next = findNextQuestionId(answers, current);
    if (next === null) {
      return target === 'review' ? [...path, 'review'] : [FIRST_QUESTION_ID];
    }
    path.push(next);
    current = next;
  }
  return path;
}

/** 답을 넣은 뒤의 상태. 다음 질문, 단계를 마쳤으면 최종 확인(또는 수정으로 새로 생긴 질문)으로 간다. */
function applyAnswer<K extends QuestionId>(
  state: State,
  id: K,
  answer: Answer<OnboardingValues[K]>,
): State {
  const answers = updateAnswer(state.answers, id, answer);
  const nextId = findNextQuestionId(answers, id);
  const isStepDone =
    nextId === null ||
    (state.editingStep !== null && getQuestion(nextId).step !== state.editingStep);
  if (!isStepDone) {
    return { ...state, answers, history: [...state.history, nextId] };
  }
  // 수정으로 다른 단계에 새 질문이 생겼으면 그 질문부터 마저 묻고 최종 확인으로 돌아간다.
  const unansweredId = findFirstUnansweredQuestionId(answers);
  if (unansweredId !== null) {
    return {
      ...state,
      answers,
      history: [...state.history, unansweredId],
      editingStep: getQuestion(unansweredId).step,
    };
  }
  return { ...state, answers, history: [...state.history, 'review'], editingStep: null };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'restore':
      if (action.draft === null) {
        return { ...initialState, isLoaded: true };
      }
      return {
        ...initialState,
        isLoaded: true,
        answers: action.draft.answers,
        history: listPathToScreen(action.draft.answers, action.draft.currentScreenId),
      };
    case 'move':
      return action.state;
    case 'edit': {
      const first = findFirstQuestionOfStep(action.step);
      if (first === undefined) {
        return state;
      }
      return { ...state, history: [...state.history, first.id], editingStep: action.step };
    }
    case 'back':
      return state.history.length > 1 ? { ...state, history: state.history.slice(0, -1) } : state;
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function getLastScreen(history: OnboardingScreenId[]): OnboardingScreenId {
  return history[history.length - 1];
}

/**
 * 온보딩 화면 상태. 답을 넣으면 다음 질문으로, 마지막 질문 다음에는 최종 확인으로 간다.
 * 단계를 마칠 때마다 그 단계 답을 서버에 저장하고(U1), 저장이 끝나야 다음 단계로 넘어간다.
 * 뒤로 가도 답은 지우지 않아 다시 들어오면 그대로 보인다.
 */
export function useOnboardingAnswers() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // 연속 저장 실패 횟수. 성공하면 0으로 돌린다.
  const [saveFailureCount, setSaveFailureCount] = useState(0);
  const currentScreenId = getLastScreen(state.history);

  // 처음 열 때 서버에 저장된 답을 불러온다(U3).
  useEffect(() => {
    let isActive = true;
    getOnboardingDraft()
      .then((draft) => {
        if (isActive) {
          dispatch({ type: 'restore', draft });
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          setLoadError(toError(error));
        }
      });
    return () => {
      isActive = false;
    };
  }, []);

  /** 불러오기를 다시 시도한다. 완료가 409로 막혔을 때도 서버 기준으로 다시 불러온다. */
  async function loadDraft() {
    setLoadError(null);
    try {
      dispatch({ type: 'restore', draft: await getOnboardingDraft() });
    } catch (error) {
      setLoadError(toError(error));
    }
  }

  async function submitAnswer<K extends QuestionId>(id: K, answer: Answer<OnboardingValues[K]>) {
    const next = applyAnswer(state, id, answer);
    const nextScreen = getLastScreen(next.history);
    const step = getQuestion(id).step;
    const isLeavingStep = nextScreen === 'review' || getQuestion(nextScreen).step !== step;
    setSaveError(null);
    if (isLeavingStep) {
      setIsSaving(true);
      try {
        await saveOnboardingStep(step, next.answers);
      } catch (error) {
        setSaveError(getSaveErrorMessage(error));
        setSaveFailureCount((count) => count + 1);
        return;
      } finally {
        setIsSaving(false);
      }
      setSaveFailureCount(0);
    }
    dispatch({ type: 'move', state: next });
  }

  /** 최종 확인 '확인했어요'(U2). 성공하면 true. 답이 덜 됐으면 서버 기준으로 다시 불러와 그 질문으로 간다. */
  async function complete(): Promise<boolean> {
    setSaveError(null);
    setIsSaving(true);
    try {
      await completeOnboarding();
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ONBOARDING_INCOMPLETE') {
        await loadDraft();
        return false;
      }
      setSaveError(getSaveErrorMessage(error));
      setSaveFailureCount((count) => count + 1);
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  return {
    isLoaded: state.isLoaded,
    loadError,
    retryLoad: loadDraft,
    isSaving,
    saveError,
    /** 저장이 연속으로 실패하면 '나중에 이어서 하기'를 보여 준다. 저장된 단계까지는 다음에 이어진다. */
    canContinueLater: saveFailureCount >= SAVE_FAILURES_BEFORE_LEAVE,
    answers: state.answers,
    currentScreenId,
    /** 최종 확인에서 '수정'으로 고치는 중인 단계. 아니면 null */
    editingStep: state.editingStep,
    canGoBack: state.history.length > 1,
    submitAnswer,
    complete,
    /** 최종 확인에서 그 단계의 첫 질문으로 간다. */
    editStep: (step: number) => dispatch({ type: 'edit', step }),
    goBack: () => {
      setSaveError(null);
      dispatch({ type: 'back' });
    },
  };
}
