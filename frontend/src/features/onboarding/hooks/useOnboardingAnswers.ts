import { useEffect, useReducer } from 'react';

import { getOnboardingDraft, saveOnboardingDraft } from '../api';
import { findNextQuestionId, FIRST_QUESTION_ID, updateAnswer } from '../flow';
import type {
  Answer,
  OnboardingAnswers,
  OnboardingDraft,
  OnboardingValues,
  QuestionId,
} from '../types';

interface State {
  isLoaded: boolean;
  answers: OnboardingAnswers;
  /** 지나온 질문. 마지막이 지금 질문이고, 뒤로 가기는 하나씩 꺼낸다. */
  history: QuestionId[];
  isFinished: boolean;
}

type Action =
  | { type: 'restore'; draft: OnboardingDraft | null }
  | { type: 'answer'; id: QuestionId; answer: Answer<unknown> }
  | { type: 'back' };

const initialState: State = {
  isLoaded: false,
  answers: {},
  history: [FIRST_QUESTION_ID],
  isFinished: false,
};

/** 저장된 현재 질문까지 답을 따라 지나온 길을 다시 만든다. */
function listPathToQuestion(answers: OnboardingAnswers, target: QuestionId): QuestionId[] {
  const path: QuestionId[] = [FIRST_QUESTION_ID];
  let current: QuestionId | null = FIRST_QUESTION_ID;
  while (current !== target) {
    current = findNextQuestionId(answers, current);
    if (current === null) {
      return [FIRST_QUESTION_ID];
    }
    path.push(current);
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
        history: listPathToQuestion(action.draft.answers, action.draft.currentQuestionId),
      };
    case 'answer': {
      const answers = updateAnswer(
        state.answers,
        action.id,
        action.answer as Answer<OnboardingValues[QuestionId]>,
      );
      const nextId = findNextQuestionId(answers, action.id);
      if (nextId === null) {
        return { ...state, answers, isFinished: true };
      }
      return { ...state, answers, history: [...state.history, nextId] };
    }
    case 'back':
      return state.history.length > 1 ? { ...state, history: state.history.slice(0, -1) } : state;
  }
}

/**
 * 온보딩 화면 상태. 답을 넣으면 다음 질문으로, 뒤로 가면 앞 질문으로 간다.
 * 뒤로 가도 답은 지우지 않아 다시 들어오면 그대로 보인다.
 */
export function useOnboardingAnswers() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const currentQuestionId = state.history[state.history.length - 1];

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
      saveOnboardingDraft({ answers: state.answers, currentQuestionId });
    }
  }, [state.isLoaded, state.answers, currentQuestionId]);

  return {
    isLoaded: state.isLoaded,
    isFinished: state.isFinished,
    answers: state.answers,
    currentQuestionId,
    canGoBack: state.history.length > 1,
    submitAnswer: <K extends QuestionId>(id: K, answer: Answer<OnboardingValues[K]>) =>
      dispatch({ type: 'answer', id, answer }),
    goBack: () => dispatch({ type: 'back' }),
  };
}
