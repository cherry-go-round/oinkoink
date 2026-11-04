// 답에 따라 다음 질문을 고르고, 보이지 않게 된 질문의 저장 상태를 맞춘다. 화면과 상관없는 순수 함수다.

import { getQuestion, isCountedRelation, QUESTIONS, type Question } from './questions';
import type { Answer, OnboardingAnswers, OnboardingValues, QuestionId } from './types';

export function isQuestionVisible(question: Question, answers: OnboardingAnswers): boolean {
  return question.isVisible?.(answers) ?? true;
}

/**
 * 보이지 않는 질문의 상태. 앞 질문을 '잘 모르겠어요'로 넘겼다면 세부 질문도 '잘 모르겠어요',
 * 앞 답 때문에 물을 필요가 없어졌다면 '해당 없음'이다.
 */
function getHiddenStatus(
  question: Question,
  answers: OnboardingAnswers,
): 'unknown' | 'notApplicable' {
  let parentId = question.parentId;
  while (parentId !== undefined) {
    if (answers[parentId]?.status === 'unknown') {
      return 'unknown';
    }
    parentId = getQuestion(parentId).parentId;
  }
  return 'notApplicable';
}

/**
 * 앞 답이 바뀐 뒤 상태를 맞춘다.
 * - 보이지 않는 질문: '해당 없음' 또는 '잘 모르겠어요'로 둔다.
 * - 다시 보이게 된 질문: 자동으로 넣었던 '해당 없음'을 지워 미입력으로 돌린다.
 * - 인원(1-4-2): 관계 선택에서 뺀 관계의 인원을 지운다.
 * 질문 순서상 앞 질문이 먼저 정리되므로 한 번 돌면 된다.
 */
export function normalizeAnswers(answers: OnboardingAnswers): OnboardingAnswers {
  const next: OnboardingAnswers = { ...answers };
  for (const question of QUESTIONS) {
    if (!isQuestionVisible(question, next)) {
      setAnswerValue(next, question.id, { status: getHiddenStatus(question, next) });
    } else if (next[question.id]?.status === 'notApplicable') {
      delete next[question.id];
    }
  }

  const relations = next.householdRelations;
  const counts = next.householdCounts;
  if (relations?.status === 'answered' && counts?.status === 'answered') {
    const selected = new Set(relations.value.filter(isCountedRelation));
    next.householdCounts = {
      status: 'answered',
      value: Object.fromEntries(
        Object.entries(counts.value).filter(([relation]) =>
          selected.has(relation as keyof typeof counts.value),
        ),
      ),
    };
  }
  return next;
}

// 질문 ID와 값 타입을 함께 좁히기 어려워 한곳에서만 넓은 타입으로 넣는다.
function setAnswerValue<K extends QuestionId>(
  answers: OnboardingAnswers,
  id: K,
  answer: Answer<OnboardingValues[K]>,
) {
  (answers as Record<QuestionId, Answer<unknown>>)[id] = answer;
}

/** 한 질문의 답을 넣고 나머지 질문의 상태를 맞춘다. */
export function updateAnswer<K extends QuestionId>(
  answers: OnboardingAnswers,
  id: K,
  answer: Answer<OnboardingValues[K]>,
): OnboardingAnswers {
  const next = { ...answers };
  setAnswerValue(next, id, answer);
  return normalizeAnswers(next);
}

/** 지금 질문 다음에 보여 줄 질문. 4단계 끝이면 null이다. */
export function findNextQuestionId(
  answers: OnboardingAnswers,
  currentId: QuestionId,
): QuestionId | null {
  const currentIndex = QUESTIONS.findIndex((question) => question.id === currentId);
  const next = QUESTIONS.slice(currentIndex + 1).find((question) =>
    isQuestionVisible(question, answers),
  );
  return next?.id ?? null;
}

/** 보여야 하는데 아직 답하지 않은(미입력) 첫 질문. 수정으로 앞 답이 바뀌어 새로 생긴 질문을 찾는다. */
export function findFirstUnansweredQuestionId(answers: OnboardingAnswers): QuestionId | null {
  const question = QUESTIONS.find(
    (item) => isQuestionVisible(item, answers) && answers[item.id] === undefined,
  );
  return question?.id ?? null;
}

export const FIRST_QUESTION_ID: QuestionId = QUESTIONS[0].id;
