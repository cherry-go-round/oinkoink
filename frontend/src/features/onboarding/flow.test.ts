import { formatDateInput, getFullAge, parseDateInput } from './dates';
import {
  findFirstUnansweredQuestionId,
  findNextQuestionId,
  FIRST_QUESTION_ID,
  updateAnswer,
} from './flow';
import type { OnboardingAnswers, QuestionId } from './types';

const yes = { status: 'answered', value: true } as const;
const no = { status: 'answered', value: false } as const;
const unknown = { status: 'unknown' } as const;

/** 답을 따라가며 지나간 질문 순서. */
function walk(answers: OnboardingAnswers): QuestionId[] {
  const visited: QuestionId[] = [];
  let current: QuestionId | null = FIRST_QUESTION_ID;
  while (current !== null) {
    visited.push(current);
    current = findNextQuestionId(answers, current);
  }
  return visited;
}

describe('온보딩 1~4단계 분기', () => {
  test('함께 등록된 사람이 없으면 관계·인원을 건너뛰고 해당 없음으로 남긴다', () => {
    const answers = updateAnswer({}, 'hasHouseholdMembers', no);

    expect(walk(answers)).not.toContain('householdRelations');
    expect(walk(answers)).not.toContain('householdCounts');
    expect(answers.householdRelations).toEqual({ status: 'notApplicable' });
    expect(answers.householdCounts).toEqual({ status: 'notApplicable' });
  });

  test("'그 외 사람'·배우자·자녀만 고르면 인원 질문을 건너뛴다", () => {
    let answers = updateAnswer({}, 'hasHouseholdMembers', yes);
    answers = updateAnswer(answers, 'householdRelations', {
      status: 'answered',
      value: ['spouse', 'child', 'other'],
    });

    expect(findNextQuestionId(answers, 'householdRelations')).toBe('householdRole');
    expect(answers.householdCounts).toEqual({ status: 'notApplicable' });
  });

  test('부모를 고르면 인원을 묻고, 관계에서 빼면 그 인원도 지운다', () => {
    let answers = updateAnswer({}, 'hasHouseholdMembers', yes);
    answers = updateAnswer(answers, 'householdRelations', {
      status: 'answered',
      value: ['parent', 'grandparent'],
    });
    expect(findNextQuestionId(answers, 'householdRelations')).toBe('householdCounts');

    answers = updateAnswer(answers, 'householdCounts', {
      status: 'answered',
      value: { parent: 2, grandparent: 1 },
    });
    answers = updateAnswer(answers, 'householdRelations', {
      status: 'answered',
      value: ['parent'],
    });

    expect(answers.householdCounts).toEqual({ status: 'answered', value: { parent: 2 } });
  });

  test('취업 준비 중이 아니면 졸업·중퇴일을 묻지 않는다', () => {
    const answers = updateAnswer({}, 'isJobSeeker', no);
    expect(findNextQuestionId(answers, 'isJobSeeker')).toBe('isMarried');

    const seeking = updateAnswer({}, 'isJobSeeker', yes);
    expect(findNextQuestionId(seeking, 'isJobSeeker')).toBe('lastSchoolEndDate');
  });

  test('결혼 아니요면 혼인 질문을 모두 건너뛰고 자녀로 간다', () => {
    const answers = updateAnswer({}, 'isMarried', no);

    expect(findNextQuestionId(answers, 'isMarried')).toBe('hasChildren');
    expect(answers.marriageRegistration).toEqual({ status: 'notApplicable' });
    expect(answers.spouseHasIncome).toEqual({ status: 'notApplicable' });
    expect(answers.spouseMonthlyIncome).toEqual({ status: 'notApplicable' });
  });

  test('예비부부·배우자 소득 없음이면 소득 금액을 건너뛴다', () => {
    let answers = updateAnswer({}, 'isMarried', yes);
    answers = updateAnswer(answers, 'marriageRegistration', {
      status: 'answered',
      value: { kind: 'engaged' },
    });
    answers = updateAnswer(answers, 'spouseHasIncome', no);

    expect(findNextQuestionId(answers, 'spouseHasIncome')).toBe('hasChildren');
    expect(answers.spouseMonthlyIncome).toEqual({ status: 'notApplicable' });
  });

  test('자녀가 없으면 자녀 정보를 건너뛰고 주택 단계로 간다', () => {
    const answers = updateAnswer({}, 'hasChildren', no);

    expect(findNextQuestionId(answers, 'hasChildren')).toBe('ownsHouse');
    expect(answers.children).toEqual({ status: 'notApplicable' });
  });

  test('함께 등록된 사람이 없고 미혼이면 세대원 주택을 건너뛴다', () => {
    let answers = updateAnswer({}, 'hasHouseholdMembers', no);
    answers = updateAnswer(answers, 'isMarried', no);

    expect(findNextQuestionId(answers, 'ownsHouse')).toBe('monthlyIncome');
    expect(answers.householdOwnsHouse).toEqual({ status: 'notApplicable' });
  });

  test('함께 등록된 사람이 있거나 결혼했으면 묻고, 1-4를 넘긴 미혼이면 잘 모르겠어요로 둔다', () => {
    const alone = updateAnswer({}, 'hasHouseholdMembers', no);

    expect(findNextQuestionId(updateAnswer(alone, 'isMarried', yes), 'ownsHouse')).toBe(
      'householdOwnsHouse',
    );
    let skipped = updateAnswer({}, 'hasHouseholdMembers', unknown);
    skipped = updateAnswer(skipped, 'isMarried', no);
    expect(findNextQuestionId(skipped, 'ownsHouse')).toBe('monthlyIncome');
    expect(skipped.householdOwnsHouse).toEqual({ status: 'unknown' });
  });

  test('자동차가 없으면 자동차가액을 건너뛴다', () => {
    const answers = updateAnswer({}, 'hasCar', no);

    expect(findNextQuestionId(answers, 'hasCar')).toBe('welfareStatuses');
    expect(answers.carValue).toEqual({ status: 'notApplicable' });
  });

  test('청약통장이 없으면 마지막 질문이고, 있으면 통장 정보를 묻는다', () => {
    expect(
      findNextQuestionId(updateAnswer({}, 'hasSubscription', no), 'hasSubscription'),
    ).toBeNull();
    expect(findNextQuestionId(updateAnswer({}, 'hasSubscription', yes), 'hasSubscription')).toBe(
      'subscription',
    );
    expect(findNextQuestionId({}, 'subscription')).toBeNull();
  });
});

describe('최종 확인에서 수정', () => {
  test('미혼·혼자 등록이었다가 결혼으로 바꾸면 세대원 주택이 새로 묻는 질문이 된다', () => {
    let answers = updateAnswer({}, 'hasHouseholdMembers', no);
    answers = updateAnswer(answers, 'isMarried', no);
    answers = updateAnswer(answers, 'ownsHouse', no);
    expect(findFirstUnansweredQuestionId(answers)).toBe('birthDate');

    answers = updateAnswer(answers, 'isMarried', yes);
    expect(answers).not.toHaveProperty('householdOwnsHouse');
    expect(findNextQuestionId(answers, 'ownsHouse')).toBe('householdOwnsHouse');
  });
});

describe('없음·모름·건너뛰기 구분', () => {
  test('넘어가기로 건너뛴 질문의 세부 질문은 잘 모르겠어요, 분기로 안 물은 질문은 해당 없음이다', () => {
    const married = updateAnswer({}, 'isMarried', yes);

    const skipped = updateAnswer(married, 'spouseHasIncome', unknown);
    expect(skipped.spouseHasIncome).toEqual({ status: 'unknown' });
    expect(skipped.spouseMonthlyIncome).toEqual({ status: 'unknown' });

    const none = updateAnswer(married, 'spouseHasIncome', no);
    expect(none.spouseHasIncome).toEqual({ status: 'answered', value: false });
    expect(none.spouseMonthlyIncome).toEqual({ status: 'notApplicable' });
  });

  test('답하지 않은 질문은 키가 없다(미입력)', () => {
    const answers = updateAnswer({}, 'birthDate', { status: 'answered', value: '1998-03-15' });
    expect(answers).not.toHaveProperty('moveInDate');
  });

  test('앞 답을 바꿔 다시 보이게 된 질문은 해당 없음이 지워져 다시 묻는다', () => {
    let answers = updateAnswer({}, 'hasChildren', no);
    answers = updateAnswer(answers, 'hasChildren', yes);

    expect(answers).not.toHaveProperty('children');
    expect(findNextQuestionId(answers, 'hasChildren')).toBe('children');
  });

  test('앞 답을 바꿔도 다른 질문의 답은 남는다(뒤로 가기 후 값 유지)', () => {
    let answers = updateAnswer({}, 'birthDate', { status: 'answered', value: '1998-03-15' });
    answers = updateAnswer(answers, 'isMarried', yes);
    answers = updateAnswer(answers, 'isMarried', no);

    expect(answers.birthDate).toEqual({ status: 'answered', value: '1998-03-15' });
  });
});

describe('날짜 입력', () => {
  test('숫자만 받아 점을 찍고 실제 있는 날짜만 받는다', () => {
    expect(formatDateInput('19980315')).toBe('1998.03.15');
    expect(formatDateInput('1998.0')).toBe('1998.0');
    expect(parseDateInput('1998.03.15')).toBe('1998-03-15');
    expect(parseDateInput('2023.02.30')).toBeNull();
    expect(parseDateInput('1998.03')).toBeNull();
  });

  test('만 나이는 생일이 지나야 한 살 오른다', () => {
    expect(getFullAge('2020-03-12', '2026-03-11')).toBe(5);
    expect(getFullAge('2020-03-12', '2026-03-12')).toBe(6);
  });
});
