// 시트에서 묻는 질문의 순서. 화면과 떼어 두어 테스트한다.

import type { AdditionalQuestion, QuestionSubject } from './types';

export interface QuestionQueue {
  questions: AdditionalQuestion[];
  position: number;
}

export function createQuestionQueue(questions: AdditionalQuestion[]): QuestionQueue {
  return { questions, position: 0 };
}

export function getCurrentQuestion(queue: QuestionQueue): AdditionalQuestion {
  return queue.questions[queue.position];
}

/**
 * 저장 뒤 다음 질문으로 간다. 방금 답으로 열린 뒤 질문이 있으면 바로 다음에 끼워 넣는다.
 * `remainingQuestionIds`가 있으면 뒤에 남은 질문 중 그 목록에 있는 것만 이어 묻는다.
 * 남은 질문이 없으면 null이다.
 */
export function moveToNextQuestion(
  queue: QuestionQueue,
  followUpQuestion: AdditionalQuestion | null,
  remainingQuestionIds: string[] | null = null,
): QuestionQueue | null {
  const answered = queue.questions.slice(0, queue.position + 1);
  const rest = queue.questions
    .slice(queue.position + 1)
    .filter(
      ({ questionId }) =>
        questionId !== followUpQuestion?.questionId &&
        (remainingQuestionIds === null || remainingQuestionIds.includes(questionId)),
    );
  const questions = [...answered, ...(followUpQuestion ? [followUpQuestion] : []), ...rest];
  const position = queue.position + 1;
  return position < questions.length ? { questions, position } : null;
}

/** 자녀를 더한 뒤 열린 질문의 자녀 카드를 A27 응답으로 바꾼다. */
export function replaceCurrentSubjects(
  queue: QuestionQueue,
  subjects: QuestionSubject[],
): QuestionQueue {
  return {
    ...queue,
    questions: queue.questions.map((question, index) =>
      index === queue.position ? { ...question, subjects } : question,
    ),
  };
}

/** 입구 카드: 보고 있는 신청 구분에 쓰이는 질문만 남긴다. 순서는 서버 `order`를 따른다. */
export function filterTrackQuestions(
  questions: AdditionalQuestion[],
  trackId: string,
): AdditionalQuestion[] {
  return questions
    .filter((question) => question.applyTrackIds.includes(trackId))
    .sort((first, second) => first.order - second.order);
}
