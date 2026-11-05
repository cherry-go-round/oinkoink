import { useEffect, useReducer } from 'react';

import { getOnboardingDraft, saveOnboardingDraft } from '../api';
import {
  findFirstUnansweredQuestionId,
  findNextQuestionId,
  FIRST_QUESTION_ID,
  updateAnswer,
} from '../flow';
import { findFirstQuestionOfStep, getQuestion } from '../questions';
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
  | { type: 'answer'; id: QuestionId; answer: Answer<unknown> }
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

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'restore':
      if (action.draft === null) {
        return { ...state, isLoaded: true };
      }
      return {
        ...state,
        isLoaded: true,
        answers: action.draft.answers,
        history: listPathToScreen(action.draft.answers, action.draft.currentScreenId),
      };
    case 'answer': {
      const answers = updateAnswer(
        state.answers,
        action.id,
        action.answer as Answer<OnboardingValues[QuestionId]>,
      );
      const nextId = findNextQuestionId(answers, action.id);
      const isStepDone =
        nextId === null ||
        (state.editingStep !== null && getQuestion(nextId).step !== state.editingStep);
      if (isStepDone) {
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
      return { ...state, answers, history: [...state.history, nextId] };
    }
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

/**
 * 온보딩 화면 상태. 답을 넣으면 다음 질문으로, 마지막 질문 다음에는 최종 확인으로 간다.
 * 뒤로 가도 답은 지우지 않아 다시 들어오면 그대로 보인다.
 */
export function useOnboardingAnswers() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const currentScreenId = state.history[state.history.length - 1];

  useEffect(() => {
    let isActive = true;
    getOnboardingDraft().then((draft) => {
      if (isActive) {
        dispatch({ type: 'restore', draft });
      }
    });
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (state.isLoaded) {
      saveOnboardingDraft({ answers: state.answers, currentScreenId });
    }
  }, [state.isLoaded, state.answers, currentScreenId]);

  return {
    isLoaded: state.isLoaded,
    answers: state.answers,
    currentScreenId,
    canGoBack: state.history.length > 1,
    submitAnswer: <K extends QuestionId>(id: K, answer: Answer<OnboardingValues[K]>) =>
      dispatch({ type: 'answer', id, answer }),
    /** 최종 확인에서 그 단계의 첫 질문으로 간다. */
    editStep: (step: number) => dispatch({ type: 'edit', step }),
    goBack: () => dispatch({ type: 'back' }),
  };
}
