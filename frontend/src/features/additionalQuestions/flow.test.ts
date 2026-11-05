import {
  createQuestionQueue,
  filterTrackQuestions,
  getCurrentQuestion,
  moveToNextQuestion,
  replaceCurrentSubjects,
} from './flow';
import type { AdditionalQuestion } from './types';

function createQuestion(
  questionId: string,
  order = 1,
  applyTrackIds = ['track-a'],
): AdditionalQuestion {
  return { questionId, order, applyTrackIds, subjects: [] } as unknown as AdditionalQuestion;
}

describe('moveToNextQuestion', () => {
  it('다시 판정해 남은 질문만 이어 묻는다', () => {
    const queue = createQuestionQueue(['Q1', 'Q2', 'Q3'].map((id) => createQuestion(id)));

    const next = moveToNextQuestion(queue, null, ['Q3']);

    expect(next?.questions.map((question) => question.questionId)).toEqual(['Q1', 'Q3']);
    expect(next && getCurrentQuestion(next).questionId).toBe('Q3');
  });

  it('남은 질문이 비어 있으면 끝낸다', () => {
    const queue = createQuestionQueue(['Q1', 'Q2'].map((id) => createQuestion(id)));

    expect(moveToNextQuestion(queue, null, [])).toBeNull();
  });

  it('남은 질문 목록에 없어도 뒤 질문은 이어 묻는다', () => {
    const queue = createQuestionQueue(['Q1', 'Q2'].map((id) => createQuestion(id)));

    const next = moveToNextQuestion(queue, createQuestion('Q1-1'), []);

    expect(next?.questions.map((question) => question.questionId)).toEqual(['Q1', 'Q1-1']);
  });

  it('판정하지 못해 null이면 처음 목록을 이어 묻는다', () => {
    const queue = createQuestionQueue(['Q1', 'Q2'].map((id) => createQuestion(id)));

    expect(moveToNextQuestion(queue, null, null)?.questions).toHaveLength(2);
  });

  it('뒤 질문이 없으면 다음 질문으로 간다', () => {
    const queue = createQuestionQueue([createQuestion('Q1'), createQuestion('Q2')]);

    const next = moveToNextQuestion(queue, null);

    expect(next && getCurrentQuestion(next).questionId).toBe('Q2');
  });

  it('마지막 질문이면 null이다', () => {
    const queue = createQuestionQueue([createQuestion('Q1')]);

    expect(moveToNextQuestion(queue, null)).toBeNull();
  });

  it('뒤 질문을 바로 다음에 끼워 넣고 전체 수를 늘린다', () => {
    const queue = createQuestionQueue([createQuestion('Q1p'), createQuestion('Q2')]);

    const next = moveToNextQuestion(queue, createQuestion('Q1'));

    expect(next?.questions.map((question) => question.questionId)).toEqual(['Q1p', 'Q1', 'Q2']);
    expect(next?.position).toBe(1);
  });

  it('뒤 질문이 이미 대기열에 있으면 한 번만 묻는다', () => {
    const queue = createQuestionQueue([
      createQuestion('Q1p'),
      createQuestion('Q2'),
      createQuestion('Q1'),
    ]);

    const next = moveToNextQuestion(queue, createQuestion('Q1'));

    expect(next?.questions.map((question) => question.questionId)).toEqual(['Q1p', 'Q1', 'Q2']);
  });

  it('마지막 질문의 답으로 뒤 질문이 열리면 끝나지 않는다', () => {
    const queue = createQuestionQueue([createQuestion('Q1p')]);

    const next = moveToNextQuestion(queue, createQuestion('Q1'));

    expect(next && getCurrentQuestion(next).questionId).toBe('Q1');
  });
});

describe('replaceCurrentSubjects', () => {
  it('열린 질문의 대상만 바꾼다', () => {
    const queue = createQuestionQueue([createQuestion('Q1'), createQuestion('Q2')]);
    const subjects = [{ subjectId: 'child-3', relation: 'CHILD', label: '자녀 3', child: null }];

    const next = replaceCurrentSubjects(queue, subjects);

    expect(next.questions[0].subjects).toEqual(subjects);
    expect(next.questions[1].subjects).toEqual([]);
  });
});

describe('filterTrackQuestions', () => {
  it('보는 신청 구분의 질문만 order 순서로 남긴다', () => {
    const questions = [
      createQuestion('Q3', 3),
      createQuestion('Q1', 1),
      createQuestion('Q2', 2, ['track-b']),
    ];

    const result = filterTrackQuestions(questions, 'track-a');

    expect(result.map((question) => question.questionId)).toEqual(['Q1', 'Q3']);
  });
});
