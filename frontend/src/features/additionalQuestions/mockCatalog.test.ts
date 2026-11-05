import {
  buildQuestionAnswers,
  buildUnknownAnswers,
  createQuestionDraft,
  getDraftKey,
  isDraftReady,
} from './answers';
import type { QuestionDraft } from './answers';
import { listCatalogGroups, listCatalogQuestions } from './mockCatalog';
import catalog from './mockCatalog.json';
import { findMockCatalogQuestions, listMockGroupQuestions, saveMockAnswer } from './mocks';
import type {
  AdditionalQuestion,
  AnswerValue,
  HouseholdMember,
  ListItem,
  SaveAnswerRequest,
} from './types';

const CHILDREN = [
  {
    subjectId: 'child-1',
    relation: 'CHILD',
    label: '자녀 1',
    child: { birthDate: '2020-03-12', isResidentTogether: true },
  },
];
const QUESTIONS = listCatalogQuestions({
  trackIds: ['track-a'],
  children: CHILDREN,
  adoptedChildIds: ['child-1'],
  members: [],
});

function getSampleValue(question: AdditionalQuestion): AnswerValue {
  switch (question.inputType) {
    case 'DATE':
      return '2021.03.12';
    case 'NUMBER':
    case 'AMOUNT':
      return 12;
    case 'YES_NO':
      return true;
    case 'SINGLE_CHOICE':
      return question.fields[0].options[0].code;
    case 'MULTI_CHOICE':
      return [question.fields[0].options[0].code];
    case 'REGION':
      return '41310';
    case 'LIST':
      return [{ start_date: '2009-07-10', end_date: '2015-03-01' }] as ListItem[];
  }
}

function createDraft(question: AdditionalQuestion): QuestionDraft {
  const field = question.fields[question.fields.length - 1];
  return Object.fromEntries(
    question.subjects.map((subject) => [
      getDraftKey(subject.subjectId, field.fieldKey),
      getSampleValue(question),
    ]),
  );
}

function createBody(question: AdditionalQuestion, value: AnswerValue): SaveAnswerRequest {
  return {
    answers: question.subjects.map((subject) => ({
      fieldKey: question.fields[0].fieldKey,
      subjectId: subject.subjectId,
      answerState: 'ANSWERED',
      value,
    })),
  };
}

const GATES = QUESTIONS.filter((question) => question.flow?.role === 'GATE');
const FIELD_QUESTIONS = QUESTIONS.filter((question) => question.list?.kind !== 'HOUSEHOLD_MEMBER');

describe('추가 질문 전체 카탈로그', () => {
  it('v1 질문 113개와 선행 19개가 있다', () => {
    expect(catalog).toHaveLength(113);
    expect(catalog.filter((entry) => entry.gate)).toHaveLength(19);
  });

  it('입력 형식을 모르는 질문이 없다', () => {
    expect(catalog.filter((entry) => entry.inputType === 'UNKNOWN')).toEqual([]);
  });

  it('입력 칸이 없는 질문은 없고, 제목에 자리표시자가 남지 않는다', () => {
    QUESTIONS.forEach((question) => {
      expect(question.fields.length).toBeGreaterThan(0);
      expect(question.title).not.toMatch(/[{}]/);
      expect(question.reason).not.toMatch(/\{(?!판정)/);
    });
  });

  it.each(FIELD_QUESTIONS.map((question) => [question.questionId, question] as const))(
    '%s: 입력값을 A23 요청으로 만들 수 있다',
    (_questionId, question) => {
      if (question.subjects.length === 0) {
        return;
      }
      const draft = createDraft(question);

      expect(isDraftReady(question, draft)).toBe(true);
      const answers = buildQuestionAnswers(question, draft);
      expect(answers).toHaveLength(question.subjects.length * question.fields.length);
      answers.forEach((answer) => {
        expect(answer.answerState).toBe('ANSWERED');
        expect(answer.value).not.toBeNull();
      });
      expect(buildUnknownAnswers(question)).toHaveLength(answers.length);
    },
  );
});

describe('부모 질문', () => {
  const PERSON_CODES = ['Q22-1', 'Q22-2', 'Q22-3p', 'Q22-3', 'Q22-4'];

  function listParentQuestions(members: HouseholdMember[]) {
    return listCatalogQuestions({
      trackIds: ['track-a'],
      children: [],
      adoptedChildIds: [],
      members,
    }).filter((question) => PERSON_CODES.includes(question.questionCode));
  }

  function createParent(overrides: Partial<HouseholdMember>): HouseholdMember {
    return {
      memberId: 'member-1',
      relation: 'PARENT',
      label: '부모 1',
      origin: 'ONBOARDING',
      ...overrides,
    } as HouseholdMember;
  }

  it('같은 등본 부모는 몇 분이든 질문마다 한 건이다', () => {
    const questions = listParentQuestions([
      createParent({ memberId: 'member-1' }),
      createParent({ memberId: 'member-2', label: '부모 2' }),
    ]);

    expect(questions.map((question) => question.questionId)).toEqual(
      PERSON_CODES.map((code) => `${code}:parents-together`),
    );
    expect(questions[0].subjects[0]).toMatchObject({
      subjectId: 'parents-together',
      label: '같이 사는 부모님',
    });
  });

  it('따로 사는 부모는 한 분씩 묻고 선행도 그 사람끼리 잇는다', () => {
    const questions = listParentQuestions([
      createParent({ memberId: 'member-9', label: '부모 3', origin: 'MANUAL' }),
    ]);
    const income = questions.find((question) => question.questionId === 'Q22-1:member-9');
    const carGate = questions.find((question) => question.questionId === 'Q22-3p:member-9');

    expect(income).toMatchObject({
      title: '부모 3의 월평균 소득은 얼마인가요?',
      reason: '따로 사는 부모님은 한 분씩 물어요.',
    });
    expect(carGate?.flow).toMatchObject({ dependentQuestionIds: ['Q22-3:member-9'] });
  });
});

describe('세대원 질문', () => {
  const MEMBER_CODES = ['Q22-8', 'Q22-9', 'Q22-10p', 'Q22-10'];

  function listMemberQuestions(members: HouseholdMember[]) {
    return listCatalogQuestions({
      trackIds: ['track-a'],
      children: [],
      adoptedChildIds: [],
      members,
    }).filter((question) => [...MEMBER_CODES, 'Q22-11'].includes(question.questionCode));
  }

  it('같은 등본 세대원은 질문마다 한 건이고 Q22-11은 묻지 않는다', () => {
    const questions = listMemberQuestions([
      {
        memberId: 'member-5',
        relation: 'GRANDPARENT',
        label: '조부모 1',
        origin: 'ONBOARDING',
      } as HouseholdMember,
    ]);

    expect(questions.map((question) => question.questionId)).toEqual(
      MEMBER_CODES.map((code) => `${code}:members-together`),
    );
  });

  it('따로 사는 가족은 한 분씩 묻고 Q22-11도 묻는다', () => {
    const questions = listMemberQuestions([
      {
        memberId: 'member-9',
        relation: 'SPOUSE_PARENT_OR_GRANDPARENT',
        label: '배우자의 부모·조부모 1',
        origin: 'MANUAL',
      } as HouseholdMember,
    ]);

    expect(questions.find((item) => item.questionId === 'Q22-8:member-9')).toMatchObject({
      title: '배우자의 부모·조부모 1의 월평균 소득은 얼마인가요?',
      reason: '따로 사는 가족은 한 분씩 물어요.',
    });
    expect(questions.find((item) => item.questionId === 'Q22-11:member-9')).toBeDefined();
  });
});

describe('선행 질문 흐름', () => {
  it.each(GATES.map((question) => [question.questionId, question] as const))(
    '%s: 여는 답이면 뒤 질문이 차례로 열린다',
    (questionId, gate) => {
      if (gate.flow?.role !== 'GATE') {
        throw new Error('선행 질문이 아니다');
      }
      const { dependentQuestionIds, opensOn } = gate.flow;

      let saved = saveMockAnswer(questionId, createBody(gate, opensOn[0]));

      dependentQuestionIds.forEach((dependentId) => {
        expect(saved.followUpQuestion?.questionId).toBe(dependentId);
        const dependent = saved.followUpQuestion as AdditionalQuestion;
        expect(dependent.flow).toEqual({ role: 'DEPENDENT', gateQuestionId: questionId });
        saved = saveMockAnswer(dependentId, createBody(dependent, 1));
      });
      expect(saved.followUpQuestion).toBeNull();
    },
  );

  it.each(GATES.map((question) => [question.questionId, question] as const))(
    '%s: 닫는 답이면 뒤 질문이 없다',
    (questionId, gate) => {
      const closingValue = gate.inputType === 'YES_NO' ? false : 'NEAR_POOR';

      expect(
        saveMockAnswer(questionId, createBody(gate, closingValue)).followUpQuestion,
      ).toBeNull();
    },
  );

  it('모름이면 뒤 질문이 없다', () => {
    const gate = GATES[0];

    const saved = saveMockAnswer(gate.questionId, { answers: buildUnknownAnswers(gate) });

    expect(saved.followUpQuestion).toBeNull();
  });
});

describe('저장한 답 돌려주기', () => {
  it('자녀별 답을 저장하면 다시 열 때 채워진다', () => {
    const question = listMockGroupQuestions('Q19')[0];
    const body = createBody(question, true);

    saveMockAnswer(question.questionId, body);

    const reopened = listMockGroupQuestions('Q19')[0];
    expect(reopened.currentAnswers).toEqual(body.answers);
    expect(
      createQuestionDraft(reopened)[
        getDraftKey(reopened.subjects[0].subjectId, reopened.fields[0].fieldKey)
      ],
    ).toBe(true);
  });

  it('부모 금액을 다시 열면 채워진다', () => {
    const question = listMockGroupQuestions('Q22')[0];

    saveMockAnswer(question.questionId, createBody(question, 2800000));

    const draft = createQuestionDraft(listMockGroupQuestions('Q22')[0]);
    expect(Object.values(draft)).toEqual([2800000]);
  });

  it('기간 목록은 저장한 항목으로 다시 열린다', () => {
    const question = listMockGroupQuestions('Q21').find(({ list }) => list?.kind === 'PERIOD');
    const items = [{ start_date: '2009-07-10', end_date: '2015-03-01' }];

    saveMockAnswer(question!.questionId, createBody(question!, items));

    const reopened = listMockGroupQuestions('Q21').find(({ list }) => list?.kind === 'PERIOD');
    expect(reopened?.list?.items).toEqual(items);
  });
});

describe('묶음 칩', () => {
  it('모든 묶음을 열 수 있고 뒤 질문은 처음에 나오지 않는다', () => {
    listCatalogGroups().forEach((group) => {
      const questions = listMockGroupQuestions(group);

      expect(questions.length).toBeGreaterThan(0);
      expect(questions.filter((question) => question.flow?.role === 'DEPENDENT')).toEqual([]);
    });
  });

  it('입구 카드에도 뒤 질문이 나오지 않는다', () => {
    const { questions } = findMockCatalogQuestions();

    expect(questions.filter((question) => question.flow?.role === 'DEPENDENT')).toEqual([]);
  });
});
