// 온보딩 1~4단계 질문(Figma `06 최종 Wireframes` v3 `ON 1-1`~`ON 4-1-1a`).
// 순서가 곧 화면 순서다. 5~8단계는 S15P31A303-330에서 이어 붙인다.

import type { CountedRelation, HouseholdRelation, OnboardingAnswers, QuestionId } from './types';

export const STEP_COUNT = 8;

export const STEP_LABELS: Record<number, string> = {
  1: '기본 정보',
  2: '학업·취업',
  3: '혼인',
  4: '자녀',
};

/** 화면에 그릴 입력 형식. 형식마다 입력 부품이 하나씩 있다. */
export type QuestionInput =
  | 'date'
  | 'region'
  | 'yesNo'
  | 'relations'
  | 'counts'
  | 'householdRole'
  | 'marriageRegistration'
  | 'amount'
  | 'children';

export interface Question {
  id: QuestionId;
  step: number;
  title: string;
  description: string;
  input: QuestionInput;
  /** 날짜·금액 입력칸 위 이름 */
  fieldLabel?: string;
  /** 예/아니요 카드 문구 */
  yesLabel?: string;
  noLabel?: string;
  /** 본인이 확실히 아는 질문에는 '잘 모르겠어요, 넘어갈게요'를 두지 않는다. */
  canSkip: boolean;
  /** 이 질문을 보여 줄지 정하는 앞 질문. 그 질문을 넘어가면 이 질문도 '잘 모르겠어요'가 된다. */
  parentId?: QuestionId;
  isVisible?: (answers: OnboardingAnswers) => boolean;
}

export const RELATION_LABELS: Record<HouseholdRelation, string> = {
  spouse: '배우자',
  child: '자녀',
  parent: '부모',
  grandparent: '조부모',
  spouseParentOrGrandparent: '배우자의 부모·조부모',
  grandchild: '손자녀',
  other: '그 외 사람',
};

export const RELATION_ORDER: HouseholdRelation[] = [
  'spouse',
  'child',
  'parent',
  'grandparent',
  'spouseParentOrGrandparent',
  'grandchild',
  'other',
];

/** 관계별로 고를 수 있는 최대 인원. 최소는 1명이다(관계를 골랐으니 한 명은 있다). */
export const COUNTED_RELATION_MAX: Record<CountedRelation, number> = {
  parent: 2,
  grandparent: 4,
  spouseParentOrGrandparent: 4,
  grandchild: 9,
};

export function isCountedRelation(relation: HouseholdRelation): relation is CountedRelation {
  return relation in COUNTED_RELATION_MAX;
}

function isAnsweredYes(answers: OnboardingAnswers, id: QuestionId): boolean {
  const answer = answers[id];
  return answer?.status === 'answered' && answer.value === true;
}

export const QUESTIONS: Question[] = [
  {
    id: 'birthDate',
    step: 1,
    title: '생년월일을 알려주세요',
    description: '연령에 따라 신청할 수 있는 공고가 달라져요.',
    input: 'date',
    fieldLabel: '생년월일',
    canSkip: false,
  },
  {
    id: 'residenceRegionCode',
    step: 1,
    title: '주민등록상 거주지를\n알려주세요',
    description: '지역 자격과 거주지 우선순위를 확인할 때 사용해요.',
    input: 'region',
    canSkip: false,
  },
  {
    id: 'moveInDate',
    step: 1,
    title: '현재 주소의 전입일을\n알려주세요',
    description: '주민등록등본에 표시된 전입일을 입력해 주세요.',
    input: 'date',
    fieldLabel: '전입일',
    canSkip: true,
  },
  {
    id: 'hasHouseholdMembers',
    step: 1,
    title: '주민등록등본에 본인 말고\n함께 등록된 사람이 있나요?',
    description: '배우자·자녀·부모 등 가족을 모두 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: true,
  },
  {
    id: 'householdRelations',
    step: 1,
    title: '누가 함께 등록되어 있나요?',
    description: "형제자매·친척은 '그 외 사람'을 골라 주세요.",
    input: 'relations',
    canSkip: true,
    parentId: 'hasHouseholdMembers',
    isVisible: (answers) => isAnsweredYes(answers, 'hasHouseholdMembers'),
  },
  {
    id: 'householdCounts',
    step: 1,
    title: '각각 몇 명인가요?',
    description: '자녀 수는 자녀 단계에서 따로 받아요.',
    input: 'counts',
    canSkip: true,
    parentId: 'householdRelations',
    // 인원을 셀 관계(부모·조부모·배우자의 부모·조부모·손자녀)를 골랐을 때만 묻는다.
    isVisible: (answers) => {
      const answer = answers.householdRelations;
      return answer?.status === 'answered' && answer.value.some(isCountedRelation);
    },
  },
  {
    id: 'householdRole',
    step: 1,
    title: '주민등록등본에서 본인은\n어떻게 표시되어 있나요?',
    description: '주민등록등본 맨 위에 적힌 사람이 세대주예요.',
    input: 'householdRole',
    canSkip: true,
  },
  {
    id: 'isCollegeStudent',
    step: 2,
    title: '현재 대학생인가요?',
    description:
      "재학 중이거나 다음 학기 입학·복학 예정이면 '네'예요. 휴학 중이면 복학 예정일 때만 해당돼요.",
    input: 'yesNo',
    yesLabel: '네, 대학생이에요',
    noLabel: '아니에요',
    canSkip: false,
  },
  {
    id: 'isJobSeeker',
    step: 2,
    title: '현재 취업을 준비하고 있나요?',
    description: "지금 직장에 다니지 않고 취업을 준비 중이면 '네'예요.",
    input: 'yesNo',
    yesLabel: '네, 준비 중이에요',
    noLabel: '아니에요',
    canSkip: false,
  },
  {
    id: 'lastSchoolEndDate',
    step: 2,
    title: '최종 학교를 졸업·중퇴한\n날을 알려주세요',
    description: '고등학교·대학교 등 마지막으로 다닌 학교 기준이에요.',
    input: 'date',
    fieldLabel: '졸업·중퇴일',
    canSkip: true,
    parentId: 'isJobSeeker',
    isVisible: (answers) => isAnsweredYes(answers, 'isJobSeeker'),
  },
  {
    id: 'isMarried',
    step: 3,
    title: '결혼했거나 결혼할 예정인가요?',
    description: "예비부부도 '네'를 골라 주세요.",
    input: 'yesNo',
    yesLabel: '네',
    noLabel: '아니요',
    canSkip: false,
  },
  {
    id: 'marriageRegistration',
    step: 3,
    title: '혼인신고일을 입력해 주세요',
    description: '혼인관계증명서에 표시된 날짜를 입력해 주세요.',
    input: 'marriageRegistration',
    fieldLabel: '혼인신고일',
    canSkip: true,
    parentId: 'isMarried',
    isVisible: (answers) => isAnsweredYes(answers, 'isMarried'),
  },
  {
    id: 'spouseHasIncome',
    step: 3,
    title: '배우자에게 현재 소득이 있나요?',
    description: '근로·사업 소득 등을 모두 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: true,
    parentId: 'isMarried',
    isVisible: (answers) => isAnsweredYes(answers, 'isMarried'),
  },
  {
    id: 'spouseMonthlyIncome',
    step: 3,
    title: '배우자의 세전 월평균 소득을\n입력해 주세요',
    description: '본인 소득은 빼고 배우자 소득만 입력해 주세요.',
    input: 'amount',
    fieldLabel: '월평균소득',
    canSkip: true,
    parentId: 'spouseHasIncome',
    isVisible: (answers) => isAnsweredYes(answers, 'spouseHasIncome'),
  },
  {
    id: 'hasChildren',
    step: 4,
    title: '자녀가 있나요?',
    description: '임신 중인 태아도 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: false,
  },
  {
    id: 'children',
    step: 4,
    title: '자녀 정보를 입력해 주세요',
    description: '태아도 함께 추가해 주세요. 출산 예정일로 태아를 구분해요.',
    input: 'children',
    canSkip: false,
    parentId: 'hasChildren',
    isVisible: (answers) => isAnsweredYes(answers, 'hasChildren'),
  },
];

export function getQuestion(id: QuestionId): Question {
  const question = QUESTIONS.find((item) => item.id === id);
  if (question === undefined) {
    throw new Error(`알 수 없는 온보딩 질문: ${id}`);
  }
  return question;
}
