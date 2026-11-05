// 온보딩 질문(Figma `06 최종 Wireframes` v3 `ON 1-1`~`ON 8-1-1`).
// 순서가 곧 화면 순서다. 마지막 질문 다음에 최종 확인(`ON 9`)을 연다.

import type {
  CountedRelation,
  DisabledMember,
  HouseholdRelation,
  OnboardingAnswers,
  QuestionId,
  WelfareStatus,
} from './types';

export const STEP_COUNT = 8;

export const STEP_LABELS: Record<number, string> = {
  1: '기본 정보',
  2: '학업·취업',
  3: '혼인',
  4: '자녀',
  5: '주택',
  6: '소득·자산',
  7: '복지·우선공급',
  8: '청약',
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
  | 'children'
  | 'income'
  | 'welfare'
  | 'disabledMembers'
  | 'subscription';

export interface Question {
  id: QuestionId;
  step: number;
  title: string;
  description: string;
  input: QuestionInput;
  /** 날짜·금액 입력칸 위 이름 */
  fieldLabel?: string;
  /** 금액 앞 글자(예: 월) */
  amountPrefix?: string;
  /** 예/아니요 카드 문구 */
  yesLabel?: string;
  noLabel?: string;
  /** 본인이 확실히 아는 질문에는 '잘 모르겠어요, 넘어갈게요'를 두지 않는다. */
  canSkip: boolean;
  /** 이 질문을 보여 줄지 정하는 앞 질문. 그 질문을 넘어가면 이 질문도 '잘 모르겠어요'가 된다. */
  parentId?: QuestionId;
  isVisible?: (answers: OnboardingAnswers) => boolean;
  /** 입력 아래 안내 카드(Figma Info Card Tone=Help) */
  info?: { title: string; body: string };
  /** 입력 아래 그림 안내. householdScope: 5-2 세대구성원 범위 */
  guide?: 'householdScope';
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
    amountPrefix: '월',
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
  {
    id: 'ownsHouse',
    step: 5,
    title: '본인 명의로 주택을\n보유하고 있나요?',
    description: '분양권·입주권과 공동명의도 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: false,
  },
  {
    id: 'householdOwnsHouse',
    step: 5,
    title: '본인 외 세대구성원이\n주택을 보유하고 있나요?',
    description: '분양권·입주권과 공동명의도 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: true,
    guide: 'householdScope',
    // 1-4(함께 등록된 사람) 또는 3-1(결혼)이 '네'일 때만 묻는다(UX 최종안·서버 규칙 S15P31A303-281).
    // 1-4를 넘기고 미혼이면 묻지 않고 '잘 모르겠어요'로 둔다.
    parentId: 'hasHouseholdMembers',
    isVisible: (answers) =>
      isAnsweredYes(answers, 'hasHouseholdMembers') || isAnsweredYes(answers, 'isMarried'),
  },
  {
    id: 'monthlyIncome',
    step: 6,
    title: '본인의 세전 월평균 소득을\n입력해 주세요',
    description: '세금과 보험료를 공제하기 전 금액을 기준으로 입력해 주세요.',
    input: 'income',
    fieldLabel: '월평균소득',
    amountPrefix: '월',
    canSkip: true,
  },
  {
    id: 'totalAssets',
    step: 6,
    title: '본인 명의의 총자산을\n입력해 주세요',
    description: '예금·주식·보험·부동산 등 확인 가능한 자산의 합계를 입력해 주세요.',
    input: 'amount',
    fieldLabel: '총자산',
    canSkip: true,
  },
  {
    id: 'hasCar',
    step: 6,
    title: '본인 명의의 자동차가\n있나요?',
    description: '공동명의 차량도 포함해 주세요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: false,
  },
  {
    id: 'carValue',
    step: 6,
    title: '자동차가액을 입력해 주세요',
    description: '여러 대라면 가장 높은 차량가액을 입력해 주세요.',
    input: 'amount',
    fieldLabel: '자동차 가액',
    canSkip: true,
    parentId: 'hasCar',
    isVisible: (answers) => isAnsweredYes(answers, 'hasCar'),
  },
  {
    id: 'welfareStatuses',
    step: 7,
    title: '해당하는 복지 자격을\n모두 선택해 주세요',
    description: "없으면 '해당 없음'을 골라 주세요.",
    input: 'welfare',
    canSkip: true,
  },
  {
    id: 'disabledMembers',
    step: 7,
    title: '본인을 포함한 세대구성원 중\n등록 장애인을 모두 선택해 주세요',
    description: "없으면 '없음'을 골라 주세요.",
    input: 'disabledMembers',
    canSkip: true,
  },
  {
    id: 'hasSubscription',
    step: 8,
    title: '청약통장을 보유하고 있나요?',
    description: '주택청약종합저축과 청약저축을 모두 포함해요.',
    input: 'yesNo',
    yesLabel: '네, 있어요',
    noLabel: '아니요, 없어요',
    canSkip: false,
    info: { title: '잘 모르겠다면', body: '청약홈에서 청약통장 가입 내역을 확인할 수 있어요.' },
  },
  {
    id: 'subscription',
    step: 8,
    title: '청약통장 정보를\n알려주세요',
    description: '청약홈 순위확인서에 적힌 내용 그대로 입력하면 돼요.',
    input: 'subscription',
    canSkip: true,
    parentId: 'hasSubscription',
    isVisible: (answers) => isAnsweredYes(answers, 'hasSubscription'),
    info: { title: '잘 모르겠다면', body: '모르는 항목은 비워 두고 다음으로 넘어가도 돼요.' },
  },
];

export const WELFARE_LABELS: Record<WelfareStatus, string> = {
  livelihood: '생계급여',
  medical: '의료급여',
  housing: '주거급여',
  education: '교육급여',
  nearPoverty: '차상위계층',
  singleParent: '한부모가족 지원',
  other: '그 외',
};

export const DISABLED_MEMBER_LABELS: Record<DisabledMember, string> = {
  self: '본인',
  spouse: '배우자',
  child: '자녀',
  parent: '부모',
  grandparent: '조부모',
  spouseParentOrGrandparent: '배우자의 부모·조부모',
  grandchild: '손자녀',
};

/** 그 단계의 첫 질문. 최종 확인에서 '수정'을 누르면 여기로 간다. */
export function findFirstQuestionOfStep(step: number): Question | undefined {
  return QUESTIONS.find((question) => question.step === step);
}

export function getQuestion(id: QuestionId): Question {
  const question = QUESTIONS.find((item) => item.id === id);
  if (question === undefined) {
    throw new Error(`알 수 없는 온보딩 질문: ${id}`);
  }
  return question;
}
