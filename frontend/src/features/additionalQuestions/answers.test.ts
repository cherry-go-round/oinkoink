import {
  buildQuestionAnswers,
  buildUnknownAnswers,
  createQuestionDraft,
  FUTURE_DATE_MESSAGE,
  getDateMessage,
  getDraftKey,
  getLatestDate,
  getNumberMaxDigits,
  isDraftReady,
} from './answers';
import type { AdditionalQuestion, QuestionField, QuestionOption } from './types';

const OPTIONS: QuestionOption[] = [
  { code: 'RECIPIENT', label: '수급자', answerState: 'ANSWERED', exclusive: false },
  { code: 'NONE', label: '해당 없음', answerState: 'NOT_APPLICABLE', exclusive: true },
];

function createField(fieldKey: string, overrides: Partial<QuestionField> = {}): QuestionField {
  return {
    fieldKey,
    label: null,
    unit: null,
    placeholder: null,
    regionLevel: null,
    options: [],
    quickValues: [],
    ...overrides,
  };
}

function createQuestion(overrides: Partial<AdditionalQuestion>): AdditionalQuestion {
  return {
    questionId: 'Q1',
    inputType: 'YES_NO',
    fields: [createField('field')],
    subjects: [{ subjectId: 'SELF', relation: 'SELF', label: '본인', child: null }],
    currentAnswers: [],
    ...overrides,
  } as AdditionalQuestion;
}

const REGION_QUESTION = createQuestion({
  inputType: 'REGION',
  fields: [
    createField('sido', { regionLevel: 'SIDO' }),
    createField('sigungu', { regionLevel: 'SIGUNGU' }),
  ],
});

describe('buildQuestionAnswers', () => {
  it('날짜를 서버 형식으로 바꾼다', () => {
    const question = createQuestion({ inputType: 'DATE' });

    const answers = buildQuestionAnswers(question, {
      [getDraftKey('SELF', 'field')]: '2021.03.12',
    });

    expect(answers).toEqual([
      { fieldKey: 'field', subjectId: 'SELF', answerState: 'ANSWERED', value: '2021-03-12' },
    ]);
  });

  it('아니요와 소득 없음은 값으로 보낸다', () => {
    const yesNo = createQuestion({ inputType: 'YES_NO' });
    const amount = createQuestion({ inputType: 'AMOUNT' });
    const key = getDraftKey('SELF', 'field');

    expect(buildQuestionAnswers(yesNo, { [key]: false })[0].value).toBe(false);
    expect(buildQuestionAnswers(amount, { [key]: 0 })[0].value).toBe(0);
  });

  it('해당 없음 선택지는 코드를 보내지 않는다', () => {
    const question = createQuestion({
      inputType: 'SINGLE_CHOICE',
      fields: [createField('field', { options: OPTIONS })],
    });

    const answers = buildQuestionAnswers(question, { [getDraftKey('SELF', 'field')]: 'NONE' });

    expect(answers).toEqual([
      { fieldKey: 'field', subjectId: 'SELF', answerState: 'NOT_APPLICABLE', value: null },
    ]);
  });

  it('지역은 칸마다 5자리 코드로 보낸다', () => {
    const answers = buildQuestionAnswers(REGION_QUESTION, {
      [getDraftKey('SELF', 'sigungu')]: '41310',
    });

    expect(answers.map((answer) => answer.value)).toEqual(['41000', '41310']);
  });

  it('자녀가 여럿이면 자녀마다 담는다', () => {
    const question = createQuestion({
      subjects: [
        { subjectId: 'child-1', relation: 'CHILD', label: '자녀 1', child: null },
        { subjectId: 'child-2', relation: 'CHILD', label: '자녀 2', child: null },
      ],
    });

    const answers = buildQuestionAnswers(question, {
      [getDraftKey('child-1', 'field')]: true,
      [getDraftKey('child-2', 'field')]: false,
    });

    expect(answers.map(({ subjectId, value }) => [subjectId, value])).toEqual([
      ['child-1', true],
      ['child-2', false],
    ]);
  });
});

describe('buildUnknownAnswers', () => {
  it('모든 칸을 UNKNOWN으로 보낸다', () => {
    const answers = buildUnknownAnswers(REGION_QUESTION);

    expect(answers).toEqual([
      { fieldKey: 'sido', subjectId: 'SELF', answerState: 'UNKNOWN', value: null },
      { fieldKey: 'sigungu', subjectId: 'SELF', answerState: 'UNKNOWN', value: null },
    ]);
  });
});

describe('isDraftReady', () => {
  it('자녀 한 명이라도 답이 없으면 저장할 수 없다', () => {
    const question = createQuestion({
      subjects: [
        { subjectId: 'child-1', relation: 'CHILD', label: '자녀 1', child: null },
        { subjectId: 'child-2', relation: 'CHILD', label: '자녀 2', child: null },
      ],
    });

    expect(isDraftReady(question, { [getDraftKey('child-1', 'field')]: true })).toBe(false);
  });

  it('false와 0도 답이다', () => {
    const key = getDraftKey('SELF', 'field');

    expect(isDraftReady(createQuestion({ inputType: 'YES_NO' }), { [key]: false })).toBe(true);
    expect(isDraftReady(createQuestion({ inputType: 'AMOUNT' }), { [key]: 0 })).toBe(true);
  });

  it('덜 입력한 날짜와 빈 복수 선택은 답이 아니다', () => {
    const key = getDraftKey('SELF', 'field');

    expect(isDraftReady(createQuestion({ inputType: 'DATE' }), { [key]: '2021.03' })).toBe(false);
    expect(isDraftReady(createQuestion({ inputType: 'MULTI_CHOICE' }), { [key]: [] })).toBe(false);
  });

  it('지역은 시·군·구까지 골라야 한다', () => {
    expect(isDraftReady(REGION_QUESTION, {})).toBe(false);
    expect(isDraftReady(REGION_QUESTION, { [getDraftKey('SELF', 'sigungu')]: '41310' })).toBe(true);
  });
});

describe('입력값 범위', () => {
  const TODAY = '2026-11-05';
  const key = getDraftKey('SELF', 'field');

  function createNumberQuestion(unit: string) {
    return createQuestion({ inputType: 'NUMBER', fields: [createField('field', { unit })] });
  }

  it('미래 날짜는 저장할 수 없고 오늘은 된다', () => {
    const question = createQuestion({ inputType: 'DATE', questionCode: 'Q01-1' });

    expect(isDraftReady(question, { [key]: '2026.11.06' }, TODAY)).toBe(false);
    expect(isDraftReady(question, { [key]: '2026.11.05' }, TODAY)).toBe(true);
  });

  it('보호종료일은 앞으로의 날짜도 된다', () => {
    const question = createQuestion({ inputType: 'DATE', questionCode: 'Q14-2' });

    expect(getLatestDate(question, TODAY)).toBeNull();
    expect(isDraftReady(question, { [key]: '2027.03.01' }, TODAY)).toBe(true);
  });

  it('미래 날짜 안내를 보여 준다', () => {
    expect(getDateMessage('2026.11.06', TODAY)).toBe(FUTURE_DATE_MESSAGE);
    expect(getDateMessage('2026.11.06')).toBeNull();
  });

  it('일수만 다섯 자리까지 받는다', () => {
    expect(getNumberMaxDigits('일')).toBe(5);
    expect(getNumberMaxDigits('회')).toBe(3);
    expect(getNumberMaxDigits('개월')).toBe(3);
  });

  it('순위는 1 이상이고 횟수는 0도 된다', () => {
    expect(isDraftReady(createNumberQuestion('순위'), { [key]: 0 }, TODAY)).toBe(false);
    expect(isDraftReady(createNumberQuestion('순위'), { [key]: 1 }, TODAY)).toBe(true);
    expect(isDraftReady(createNumberQuestion('회'), { [key]: 0 }, TODAY)).toBe(true);
  });
});

describe('createQuestionDraft', () => {
  it('저장된 날짜를 입력 형식으로 채운다', () => {
    const question = createQuestion({
      inputType: 'DATE',
      currentAnswers: [
        { fieldKey: 'field', subjectId: 'SELF', answerState: 'ANSWERED', value: '2021-03-12' },
      ],
    });

    expect(createQuestionDraft(question)).toEqual({
      [getDraftKey('SELF', 'field')]: '2021.03.12',
    });
  });

  it('모름은 채우지 않아 다시 고르게 한다', () => {
    const question = createQuestion({
      currentAnswers: [
        { fieldKey: 'field', subjectId: 'SELF', answerState: 'UNKNOWN', value: null },
      ],
    });

    expect(createQuestionDraft(question)).toEqual({});
  });

  it('해당 없음은 그 선택지로 채운다', () => {
    const question = createQuestion({
      inputType: 'SINGLE_CHOICE',
      fields: [createField('field', { options: OPTIONS })],
      currentAnswers: [
        { fieldKey: 'field', subjectId: 'SELF', answerState: 'NOT_APPLICABLE', value: null },
      ],
    });

    expect(createQuestionDraft(question)).toEqual({ [getDraftKey('SELF', 'field')]: 'NONE' });
  });

  it('저장된 지역 코드로 가장 아래 칸을 채운다', () => {
    const question = {
      ...REGION_QUESTION,
      currentAnswers: [
        { fieldKey: 'sido', subjectId: 'SELF', answerState: 'ANSWERED', value: '41000' },
        { fieldKey: 'sigungu', subjectId: 'SELF', answerState: 'ANSWERED', value: '41310' },
      ],
    } as AdditionalQuestion;

    expect(createQuestionDraft(question)).toEqual({ [getDraftKey('SELF', 'sigungu')]: '41310' });
  });
});

describe('getDateMessage', () => {
  it('다 입력했는데 없는 날짜일 때만 알린다', () => {
    expect(getDateMessage('2021.13.40')).not.toBeNull();
    expect(getDateMessage('2021.13')).toBeNull();
    expect(getDateMessage('2021.03.12')).toBeNull();
  });
});
