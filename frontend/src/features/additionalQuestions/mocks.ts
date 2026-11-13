// mock 모드의 A22~A27. 입력 형식과 시트 상태를 모두 볼 수 있게 질문을 골라 뒀다.
// 저장한 답은 메모리에 두고 앱을 다시 켜면 비워진다. 판정 결과(A3·A4)는 바뀌지 않는다.

import { ApiError } from '@/api/apiError';
import type { ApiQuery } from '@/api/client';

import { MEMBER_RELATION_LABELS } from './labels';
import { listCatalogQuestions } from './mockCatalog';
import type {
  AdditionalQuestion,
  AdditionalQuestionsResponse,
  ChildAddRequest,
  ChildrenResponse,
  HouseholdMember,
  HouseholdMemberRequest,
  HouseholdMembersResponse,
  ListItem,
  QuestionField,
  QuestionSubject,
  SaveAnswerRequest,
  SaveAnswerResponse,
} from './types';

const YOUTH_TRACKS = ['track-priority-youth', 'track-general-youth'];
// 저장 실패 상태를 보기 위한 질문. 처음 저장만 실패한다.
const FAILS_ONCE_QUESTION_ID = 'Q12-9';

// 서버의 카드 순서(HouseholdMember.RELATION_ORDER)와 같다.
const MEMBER_RELATION_ORDER = [
  'PARENT',
  'GRANDPARENT',
  'SPOUSE_PARENT_OR_GRANDPARENT',
  'GRANDCHILD',
  'OTHER',
];

const SELF: QuestionSubject = { subjectId: 'SELF', relation: 'SELF', label: '본인', child: null };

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

function createQuestion(
  overrides: Partial<AdditionalQuestion> &
    Pick<AdditionalQuestion, 'questionId' | 'label' | 'title' | 'order' | 'inputType' | 'fields'>,
): AdditionalQuestion {
  return {
    questionCode: overrides.questionId.split(':')[0],
    reason: '판정 조건을 확인할 때 사용해요.',
    termHelp: null,
    purpose: 'ELIGIBILITY',
    applyTrackIds: YOUTH_TRACKS,
    target: 'SELF',
    saveScope: 'PROFILE',
    allowUnknown: true,
    checkGuide: null,
    subjects: [SELF],
    list: null,
    flow: null,
    currentAnswers: [],
    ...overrides,
  };
}

function createParentIncomeQuestion(order: number): AdditionalQuestion {
  return createQuestion({
    questionId: 'Q22-1:parents-together',
    label: '부모 월소득',
    title: '함께 거주하는 부모님의 월평균 소득은 얼마인가요?',
    reason: '두 분이면 합쳐서 적어 주세요.',
    order,
    target: 'PARENT',
    inputType: 'AMOUNT',
    checkGuide: { text: '건강보험료 납부확인서', url: null },
    fields: [
      createField('monthly_income', {
        label: '월평균 소득(세전)',
        unit: '원',
        placeholder: '0',
        quickValues: [{ label: '소득 없음', value: 0 }],
      }),
    ],
    subjects: [
      { subjectId: 'parents-together', relation: 'PARENT', label: '같이 사는 부모님', child: null },
    ],
  });
}

const INITIAL_CHILDREN: QuestionSubject[] = [
  {
    subjectId: 'child-1',
    relation: 'CHILD',
    label: '자녀 1',
    child: { birthDate: '2020-03-12', isResidentTogether: true },
  },
  {
    subjectId: 'child-2',
    relation: 'CHILD',
    label: '자녀 2',
    child: { birthDate: '2023-08-01', isResidentTogether: true },
  },
];

const INITIAL_MEMBERS: HouseholdMember[] = [1, 2].map((ordinal) => ({
  memberId: `member-${ordinal}`,
  relation: 'PARENT',
  ordinal,
  label: `부모 ${ordinal}`,
  origin: 'ONBOARDING',
  relationLocked: true,
  deletable: false,
  isComplete: false,
  birthDate: { answerState: 'NOT_ANSWERED', value: null },
  isResidentTogether: { answerState: 'ANSWERED', value: true },
}));

let children = INITIAL_CHILDREN;
let members = INITIAL_MEMBERS;
let adoptedChildIds: string[] = [];
// 값을 저장해 더 묻지 않는 질문과 모름으로 넘긴 질문.
const answeredQuestionIds = new Set<string>();
const unknownQuestionIds = new Set<string>();
let hasFailedOnce = false;
// 질문별로 저장한 답. 다음에 시트를 열면 A22 `currentAnswers`로 돌려준다.
const savedAnswers = new Map<string, SaveAnswerRequest['answers']>();

function listAllQuestions(): AdditionalQuestion[] {
  return [
    createQuestion({
      questionId: 'Q09-1',
      label: '결혼 예정 여부',
      title: '결혼할 예정이 있나요?',
      reason: '이 유형에 해당하는지 확인할 때 사용해요.',
      purpose: 'TRACK_ID',
      order: 1,
      applyTrackIds: ['track-priority-newlywed'],
      inputType: 'YES_NO',
      fields: [createField('marriage_planned')],
    }),
    createQuestion({
      questionId: 'Q01-1',
      label: '현재 거주지 전입일',
      title: '전입일을 알려주세요',
      reason: '경기도에 언제부터 살았는지에 따라 순위가 정해져요.',
      purpose: 'RANK',
      order: 2,
      inputType: 'DATE',
      checkGuide: { text: '주민등록표초본', url: null },
      fields: [createField('sido_residence_start_date', { label: '현재 거주지 전입일' })],
    }),
    createQuestion({
      questionId: 'Q23-2',
      label: '청약통장 납입 횟수',
      title: '청약통장 납입 횟수를 알려주세요',
      reason: '납입 횟수에 따라 가점이 달라져요.',
      purpose: 'POINTS',
      order: 3,
      inputType: 'NUMBER',
      fields: [
        createField('subscription_payment_count', {
          label: '인정 납입 횟수',
          unit: '회',
          placeholder: '0',
        }),
      ],
    }),
    createQuestion({
      questionId: 'Q02-1',
      label: '소득 근거지',
      title: '근무지가 어디인가요?',
      order: 4,
      inputType: 'REGION',
      fields: [
        createField('workplace_sido', { label: '시·도', regionLevel: 'SIDO' }),
        createField('workplace_sigungu', { label: '시·군·구', regionLevel: 'SIGUNGU' }),
      ],
    }),
    createQuestion({
      questionId: 'Q06-1p',
      label: '주택 처분 여부',
      title: '이전에 소유했던 주택을 팔거나 다른 사람에게 넘긴 적이 있나요?',
      order: 5,
      inputType: 'YES_NO',
      fields: [createField('house_disposed')],
      flow: { role: 'GATE', opensOn: [true], dependentQuestionIds: ['Q06-1'] },
    }),
    createQuestion({
      questionId: 'Q10-2',
      label: '부모 수급 자격',
      title: '부모님의 수급 자격을 알려주세요',
      order: 6,
      target: 'PARENT',
      inputType: 'SINGLE_CHOICE',
      fields: [
        createField('parent_benefit_status', {
          options: [
            { code: 'RECIPIENT', label: '수급자', answerState: 'ANSWERED', exclusive: false },
            { code: 'NEAR_POOR', label: '차상위', answerState: 'ANSWERED', exclusive: false },
            {
              code: 'NOT_APPLICABLE',
              label: '해당 없음',
              answerState: 'NOT_APPLICABLE',
              exclusive: true,
            },
          ],
        }),
      ],
      flow: { role: 'GATE', opensOn: ['RECIPIENT'], dependentQuestionIds: ['Q10-3'] },
    }),
    createQuestion({
      questionId: FAILS_ONCE_QUESTION_ID,
      label: '국가유공자 등',
      title: '해당하는 대상을 모두 골라 주세요',
      termHelp: '국가보훈부에 등록된 대상이에요.',
      order: 7,
      allowUnknown: false,
      inputType: 'MULTI_CHOICE',
      fields: [
        createField('veteran_types', {
          options: [
            { code: 'MERIT', label: '국가유공자', answerState: 'ANSWERED', exclusive: false },
            { code: 'FAMILY', label: '유족', answerState: 'ANSWERED', exclusive: false },
            {
              code: 'NOT_APPLICABLE',
              label: '해당 없음',
              answerState: 'NOT_APPLICABLE',
              exclusive: true,
            },
          ],
        }),
      ],
    }),
    createParentIncomeQuestion(8),
    createQuestion({
      questionId: 'Q19-1',
      label: '입양 여부',
      title: '해당 자녀는 입양한 자녀인가요?',
      reason: '자녀별로 확인해 주세요.',
      order: 10,
      target: 'CHILD',
      inputType: 'YES_NO',
      checkGuide: { text: '가족관계증명서', url: null },
      fields: [createField('children[].is_adopted')],
      subjects: children,
    }),
    createQuestion({
      questionId: 'Q21-6',
      label: '거주 기간',
      title: '이 지역에 살았던 기간을 알려주세요',
      order: 11,
      saveScope: 'NOTICE_ONLY',
      inputType: 'LIST',
      fields: [createField('district_residence_periods')],
      list: {
        kind: 'PERIOD',
        itemFields: [
          { fieldKey: 'start_date', label: '시작일', inputType: 'DATE' },
          { fieldKey: 'end_date', label: '종료일', inputType: 'DATE' },
        ],
        items: [],
      },
    }),
    createQuestion({
      questionId: 'Q05-1',
      label: '세대 구성원',
      title: '신청 자격을 함께 확인할 가족(세대원)을 알려주세요.',
      order: 12,
      allowUnknown: false,
      target: 'HOUSEHOLD_MEMBER',
      inputType: 'LIST',
      fields: [createField('household_members')],
      list: { kind: 'HOUSEHOLD_MEMBER', itemFields: null, items: members },
    }),
  ];
}

/** 판정 mock이 쓴다. 값으로 답한 질문만 결과에 반영하고, 모름은 다시 열 수 있게 그대로 둔다. */
export function areMockQuestionsAnswered(questionIds: readonly string[]): boolean {
  return (
    questionIds.length > 0 && questionIds.every((questionId) => answeredQuestionIds.has(questionId))
  );
}

function isMemberListDone(): boolean {
  return members.every((member) => member.isComplete);
}

function isQuestionOpen(question: AdditionalQuestion, isRequested: boolean): boolean {
  if (answeredQuestionIds.has(question.questionId)) {
    return false;
  }
  if (question.list?.kind === 'HOUSEHOLD_MEMBER') {
    return !isMemberListDone();
  }
  return isRequested || !unknownQuestionIds.has(question.questionId);
}

/** 저장한 답을 돌려준다. 기간 목록은 `list.items`로 돌려준다. */
function applySavedAnswers(question: AdditionalQuestion): AdditionalQuestion {
  const answers = savedAnswers.get(question.questionId);
  if (!answers) {
    return question;
  }
  const { list } = question;
  const [{ value }] = answers;
  return {
    ...question,
    currentAnswers: answers,
    list:
      list?.kind === 'PERIOD' && Array.isArray(value)
        ? { ...list, items: value as ListItem[] }
        : list,
  };
}

function listCatalog(): AdditionalQuestion[] {
  return listCatalogQuestions({
    trackIds: YOUTH_TRACKS,
    children,
    adoptedChildIds,
    members,
  }).map(applySavedAnswers);
}

function findCatalogQuestion(questionId: string): AdditionalQuestion | undefined {
  return listCatalog().find((question) => question.questionId === questionId);
}

export function findMockAdditionalQuestions(query: ApiQuery): AdditionalQuestionsResponse {
  const { questionIds } = query;
  const requestedIds = Array.isArray(questionIds) ? (questionIds as readonly string[]) : null;
  const defaultQuestions = listAllQuestions().map(applySavedAnswers);
  const defaultIds = defaultQuestions.map((question) => question.questionId);
  const allQuestions = [
    ...defaultQuestions,
    ...listCatalog().filter((question) => !defaultIds.includes(question.questionId)),
  ];
  const openQuestions = requestedIds
    ? allQuestions.filter(
        (question) => requestedIds.includes(question.questionId) && isQuestionOpen(question, true),
      )
    : defaultQuestions.filter((question) => isQuestionOpen(question, false));
  return {
    assessmentState: 'JUDGED',
    freshness: 'CURRENT',
    totalCount: defaultQuestions.filter((question) => isQuestionOpen(question, false)).length,
    questions: openQuestions,
  };
}

/** 「추가 질문 전체」 시나리오의 입구 카드. 뒤 질문은 선행 질문의 답으로만 열린다. */
export function findMockCatalogQuestions(): AdditionalQuestionsResponse {
  const questions = listCatalog().filter(
    (question) => question.flow?.role !== 'DEPENDENT' && isQuestionOpen(question, false),
  );
  return {
    assessmentState: 'JUDGED',
    freshness: 'CURRENT',
    totalCount: questions.length,
    questions,
  };
}

/** 개발용 칩: 그 묶음의 질문을 답과 상관없이 처음부터 연다. */
export function listMockGroupQuestions(group: string): AdditionalQuestion[] {
  return listCatalog().filter(
    (question) =>
      question.questionCode.split('-')[0] === group && question.flow?.role !== 'DEPENDENT',
  );
}

function markDependentsClosed(dependentIds: string[], body: SaveAnswerRequest) {
  const isUnknown = body.answers.every((answer) => answer.answerState === 'UNKNOWN');
  dependentIds.forEach((questionId) =>
    (isUnknown ? unknownQuestionIds : answeredQuestionIds).add(questionId),
  );
}

function getOpeningAnswers(
  opensOn: (boolean | string)[],
  body: SaveAnswerRequest,
): SaveAnswerRequest['answers'] {
  return body.answers.filter(
    ({ value }) =>
      (typeof value === 'boolean' || typeof value === 'string') && opensOn.includes(value),
  );
}

/**
 * 뒤 질문을 찾는다. 선행의 첫 뒤 질문을 열고, 뒤 질문이 둘이면 앞 뒤 질문을 저장할 때 다음 것을 연다.
 * API 문서는 「여러 개면 첫 질문」까지만 정해서 두 번째를 여는 방식은 mock의 가정이다.
 */
function findFollowUpQuestion(
  question: AdditionalQuestion | undefined,
  body: SaveAnswerRequest,
): AdditionalQuestion | null {
  const flow = question?.flow;
  if (flow?.role === 'GATE') {
    const openingAnswers = getOpeningAnswers(flow.opensOn, body);
    if (openingAnswers.length === 0) {
      markDependentsClosed(flow.dependentQuestionIds, body);
      return null;
    }
    if (question?.questionCode === 'Q19-1') {
      adoptedChildIds = openingAnswers.map((answer) => answer.subjectId);
    }
    return findCatalogQuestion(flow.dependentQuestionIds[0]) ?? null;
  }
  if (flow?.role === 'DEPENDENT' && question) {
    const gateFlow = findCatalogQuestion(flow.gateQuestionId)?.flow;
    if (gateFlow?.role !== 'GATE') {
      return null;
    }
    const position = gateFlow.dependentQuestionIds.indexOf(question.questionId);
    const nextId = gateFlow.dependentQuestionIds[position + 1];
    return nextId ? (findCatalogQuestion(nextId) ?? null) : null;
  }
  return null;
}

/** 입구 카드 목록의 질문이면 서버처럼 남은 질문을 준다. 개발용 전체 질문은 처음 목록을 이어 묻도록 null이다. */
function listRemainingQuestionIds(questionId: string): string[] | null {
  const questions = listAllQuestions().map(applySavedAnswers);
  if (!questions.some((question) => question.questionId === questionId)) {
    return null;
  }
  return questions
    .filter((question) => question.questionId !== questionId && isQuestionOpen(question, false))
    .map((question) => question.questionId);
}

export function saveMockAnswer(questionId: string, body: SaveAnswerRequest): SaveAnswerResponse {
  if (questionId === FAILS_ONCE_QUESTION_ID && !hasFailedOnce) {
    hasFailedOnce = true;
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', '저장에 실패했어요.');
  }
  const isUnknown = body.answers.every((answer) => answer.answerState === 'UNKNOWN');
  (isUnknown ? unknownQuestionIds : answeredQuestionIds).add(questionId);
  savedAnswers.set(questionId, body.answers);
  return {
    savedQuestionId: questionId,
    followUpQuestion: findFollowUpQuestion(findCatalogQuestion(questionId), body),
    remainingQuestionIds: listRemainingQuestionIds(questionId),
  };
}

function getMemberFields(body: HouseholdMemberRequest) {
  return {
    relation: body.relation,
    birthDate: body.birthDate,
    isResidentTogether: body.isResidentTogether,
    isComplete: true,
  };
}

function compareMembers(left: HouseholdMember, right: HouseholdMember): number {
  return (
    MEMBER_RELATION_ORDER.indexOf(left.relation) - MEMBER_RELATION_ORDER.indexOf(right.relation) ||
    Number(left.origin === 'MANUAL') - Number(right.origin === 'MANUAL')
  );
}

/** 서버처럼 관계 순서, 온보딩 카드, 따로 사는 가족 순서로 세우고 번호를 다시 매긴다. */
function relabelMembers(nextMembers: HouseholdMember[]): HouseholdMember[] {
  const counts = new Map<string, number>();
  return [...nextMembers].sort(compareMembers).map((member) => {
    const ordinal = (counts.get(member.relation) ?? 0) + 1;
    counts.set(member.relation, ordinal);
    const relationLabel =
      member.relation === 'OTHER' ? '그 외 사람' : MEMBER_RELATION_LABELS[member.relation];
    return { ...member, ordinal, label: `${relationLabel} ${ordinal}` };
  });
}

function getMockMember(memberId: string): HouseholdMember {
  const member = members.find((candidate) => candidate.memberId === memberId);
  if (!member) {
    throw new ApiError(404, 'MEMBER_NOT_FOUND', '세대원을 찾지 못했습니다.');
  }
  return member;
}

export function addMockHouseholdMember(body: HouseholdMemberRequest): HouseholdMembersResponse {
  const added: HouseholdMember = {
    memberId: `member-${Date.now()}`,
    ordinal: 1,
    label: '따로 사는 가족',
    origin: 'MANUAL',
    relationLocked: false,
    deletable: true,
    ...getMemberFields(body),
  };
  members = relabelMembers([...members, added]);
  return { members };
}

export function updateMockHouseholdMember(
  memberId: string,
  body: HouseholdMemberRequest,
): HouseholdMembersResponse {
  getMockMember(memberId);
  members = relabelMembers(
    members.map((member) =>
      member.memberId === memberId ? { ...member, ...getMemberFields(body) } : member,
    ),
  );
  return { members };
}

export function deleteMockHouseholdMember(memberId: string): HouseholdMembersResponse {
  if (!getMockMember(memberId).deletable) {
    throw new ApiError(409, 'MEMBER_NOT_DELETABLE', '온보딩에서 입력한 세대원은 지울 수 없습니다.');
  }
  members = relabelMembers(members.filter((member) => member.memberId !== memberId));
  return { members };
}

export function addMockChild(body: ChildAddRequest): ChildrenResponse {
  const ordinal = children.length + 1;
  children = [
    ...children,
    {
      subjectId: `child-${ordinal}`,
      relation: 'CHILD',
      label: `자녀 ${ordinal}`,
      child: { birthDate: body.birthDate, isResidentTogether: body.isResidentTogether },
    },
  ];
  return { children };
}
