// 화면 답(OnboardingAnswers) ↔ 서버 프로필(U1 요청·U3 응답) 변환. 키는 컬럼 카탈로그 컬럼명이다.
// 서버 규칙: backend ProfileCatalog·OnboardingProfile, 명세 docs/api/notice-analysis-api.md U1~U3.

import { regionEntries } from '@/features/home/regionData';

import { isQuestionVisible } from './flow';
import { QUESTIONS } from './questions';
import type {
  Answer,
  ChildEntry,
  CountedRelation,
  DisabledMember,
  HouseholdRelation,
  OnboardingAnswers,
  OnboardingValues,
  QuestionId,
  SubscriptionAccount,
  WelfareStatus,
} from './types';

/** 서버가 받는 답 상태. 해당 없음·미입력은 서버가 정하므로 보내지 않는다. */
export type AnswerState = 'ANSWERED' | 'UNKNOWN';
export type ProfileItemState = 'ANSWERED' | 'UNKNOWN' | 'NOT_APPLICABLE' | 'NOT_ANSWERED';

export interface ProfileAnswerInput {
  key: string;
  state: AnswerState;
  value?: unknown;
}

export interface ChildInput {
  birthDate: string;
  /** 출생한 자녀만 보낸다. 태아는 서버가 해당 없음으로 둔다. */
  residentTogether?: boolean;
}

/** U1 요청 본문 */
export interface OnboardingStepRequest {
  answers: ProfileAnswerInput[];
  children: ChildInput[] | null;
}

export interface ProfileItem {
  key: string;
  state: ProfileItemState;
  value: unknown;
}

export interface ProfileChild {
  personId: number;
  birthDate: string;
  fetus: boolean;
  residentTogether: boolean | null;
}

/** U3 응답 중 온보딩이 쓰는 부분 */
export interface ProfileResponse {
  onboardingCompleted: boolean;
  resumeStep: number | null;
  categories: { step: number; items: ProfileItem[] }[];
  children: ProfileChild[];
}

const RELATION_CODES: Record<HouseholdRelation, string> = {
  spouse: 'SPOUSE',
  child: 'CHILD',
  parent: 'PARENT',
  grandparent: 'GRANDPARENT',
  spouseParentOrGrandparent: 'SPOUSE_PARENT_OR_GRANDPARENT',
  grandchild: 'GRANDCHILD',
  other: 'OTHER',
};

const WELFARE_CODES: Record<WelfareStatus, string> = {
  livelihood: 'LIVELIHOOD',
  medical: 'MEDICAL',
  housing: 'HOUSING',
  education: 'EDUCATION',
  nearPoverty: 'NEAR_POOR',
  singleParent: 'SINGLE_PARENT',
  other: 'OTHER',
};

const DISABLED_CODES: Record<DisabledMember, string> = {
  self: 'SELF',
  spouse: 'SPOUSE',
  child: 'CHILD',
  parent: 'PARENT',
  grandparent: 'GRANDPARENT',
  spouseParentOrGrandparent: 'SPOUSE_PARENT_OR_GRANDPARENT',
  grandchild: 'GRANDCHILD',
};

function invert<T extends string>(codes: Record<T, string>): Record<string, T> {
  return Object.fromEntries(Object.entries(codes).map(([value, code]) => [code, value])) as Record<
    string,
    T
  >;
}

const RELATION_BY_CODE = invert(RELATION_CODES);
const WELFARE_BY_CODE = invert(WELFARE_CODES);
const DISABLED_BY_CODE = invert(DISABLED_CODES);

/** 질문 하나가 쓰는 서버 키. 한 질문이 키 여러 개를 쓰기도 한다(거주지, 혼인신고일, 청약통장). */
const QUESTION_KEYS: Record<QuestionId, string[]> = {
  birthDate: ['birth_date'],
  residenceRegionCode: ['residence_sido', 'residence_sigungu'],
  moveInDate: ['residence_move_in_date'],
  hasHouseholdMembers: ['has_co_registered_members'],
  householdRelations: ['co_registered_relations'],
  householdCounts: ['co_registered_counts'],
  householdRole: ['is_household_head'],
  isCollegeStudent: ['is_university_student'],
  isJobSeeker: ['is_job_seeker'],
  lastSchoolEndDate: ['graduation_date'],
  isMarried: ['is_married_or_engaged'],
  marriageRegistration: ['is_engaged', 'marriage_date'],
  spouseHasIncome: ['spouse_has_income'],
  spouseMonthlyIncome: ['spouse_monthly_income'],
  hasChildren: ['has_children'],
  children: [],
  ownsHouse: ['owns_house'],
  householdOwnsHouse: ['household_member_owns_house'],
  monthlyIncome: ['applicant_monthly_income'],
  totalAssets: ['applicant_total_assets'],
  hasCar: ['owns_car'],
  carValue: ['applicant_car_value'],
  welfareStatuses: ['welfare_qualifications'],
  disabledMembers: ['registered_disabled_relations'],
  hasSubscription: ['has_subscription_account'],
  subscription: [
    'subscription_join_date',
    'subscription_payment_count',
    'subscription_payment_amount',
  ],
};

function findProvinceCode(districtCode: string): string | undefined {
  return regionEntries.find((entry) => entry.code === districtCode)?.provinceCode;
}

/** 답한 값을 서버 키별 값으로 바꾼다. */
function toAnsweredInputs<K extends QuestionId>(
  id: K,
  value: OnboardingValues[K],
): ProfileAnswerInput[] {
  const answered = (key: string, answerValue: unknown): ProfileAnswerInput => ({
    key,
    state: 'ANSWERED',
    value: answerValue,
  });
  switch (id) {
    case 'residenceRegionCode': {
      const code = value as string;
      return [
        answered('residence_sido', findProvinceCode(code)),
        answered('residence_sigungu', code),
      ];
    }
    case 'householdRelations':
      return [
        answered(
          'co_registered_relations',
          (value as HouseholdRelation[]).map((relation) => RELATION_CODES[relation]),
        ),
      ];
    case 'householdCounts':
      return [
        answered(
          'co_registered_counts',
          Object.fromEntries(
            Object.entries(value as Record<CountedRelation, number>).map(([relation, count]) => [
              RELATION_CODES[relation as CountedRelation],
              count,
            ]),
          ),
        ),
      ];
    case 'householdRole':
      return [answered('is_household_head', value === 'head')];
    case 'marriageRegistration': {
      const registration = value as OnboardingValues['marriageRegistration'];
      return registration.kind === 'engaged'
        ? [answered('is_engaged', true)]
        : [answered('is_engaged', false), answered('marriage_date', registration.date)];
    }
    case 'welfareStatuses':
      return [
        answered(
          'welfare_qualifications',
          (value as WelfareStatus[]).map((status) => WELFARE_CODES[status]),
        ),
      ];
    case 'disabledMembers':
      return [
        answered(
          'registered_disabled_relations',
          (value as DisabledMember[]).map((member) => DISABLED_CODES[member]),
        ),
      ];
    case 'subscription': {
      const account = value as SubscriptionAccount;
      const field = (key: string, fieldValue: unknown): ProfileAnswerInput =>
        fieldValue === null ? { key, state: 'UNKNOWN' } : answered(key, fieldValue);
      return [
        field('subscription_join_date', account.joinDate),
        field('subscription_payment_count', account.paymentCount),
        field('subscription_payment_amount', account.paymentAmount),
      ];
    }
    case 'children':
      return [];
    default:
      return [answered(QUESTION_KEYS[id][0], value)];
  }
}

/**
 * U1 요청 본문. 그 단계에서 보이는 질문 중 답했거나 넘어간 것만 보낸다.
 * 묻지 않은 질문(해당 없음)과 넘어간 질문의 후속은 서버가 정하므로 보내지 않는다.
 */
export function buildStepRequest(step: number, answers: OnboardingAnswers): OnboardingStepRequest {
  const inputs: ProfileAnswerInput[] = [];
  let children: ChildInput[] | null = null;

  for (const question of QUESTIONS.filter((item) => item.step === step)) {
    const answer = answers[question.id] as Answer<OnboardingValues[QuestionId]> | undefined;
    if (!isQuestionVisible(question, answers) || answer === undefined) {
      continue;
    }
    if (answer.status === 'unknown') {
      inputs.push(...QUESTION_KEYS[question.id].map((key) => ({ key, state: 'UNKNOWN' as const })));
    } else if (answer.status === 'answered') {
      inputs.push(...toAnsweredInputs(question.id, answer.value));
    }
  }

  if (step === 4) {
    const hasChildren = answers.hasChildren;
    const childrenAnswer = answers.children;
    if (hasChildren?.status === 'answered' && !hasChildren.value) {
      // 자녀가 없다고 바꾸면 전에 넣은 자녀 목록도 지운다.
      children = [];
    } else if (childrenAnswer?.status === 'answered') {
      children = childrenAnswer.value.map((child) =>
        child.isSameHousehold === null
          ? { birthDate: child.date }
          : { birthDate: child.date, residentTogether: child.isSameHousehold },
      );
    }
  }
  return { answers: inputs, children };
}

type ItemMap = Map<string, ProfileItem>;

function toAnswer<T>(
  items: ItemMap,
  key: string,
  convert: (value: unknown) => T,
): Answer<T> | undefined {
  const item = items.get(key);
  switch (item?.state) {
    case 'ANSWERED':
      return { status: 'answered', value: convert(item.value) };
    case 'UNKNOWN':
      return { status: 'unknown' };
    case 'NOT_APPLICABLE':
      return { status: 'notApplicable' };
    default:
      return undefined;
  }
}

const asIs = <T>(value: unknown) => value as T;

/** U3 응답을 화면 답으로 되돌린다. 서버의 미입력(NOT_ANSWERED)은 키를 두지 않는다. */
export function toOnboardingAnswers(profile: ProfileResponse): OnboardingAnswers {
  const items: ItemMap = new Map(
    profile.categories.flatMap((category) => category.items).map((item) => [item.key, item]),
  );
  const answers: OnboardingAnswers = {};
  const set = <K extends QuestionId>(id: K, answer: Answer<OnboardingValues[K]> | undefined) => {
    if (answer !== undefined) {
      (answers as Record<QuestionId, Answer<unknown>>)[id] = answer;
    }
  };

  set('birthDate', toAnswer(items, 'birth_date', asIs<string>));
  set('residenceRegionCode', toAnswer(items, 'residence_sigungu', asIs<string>));
  set('moveInDate', toAnswer(items, 'residence_move_in_date', asIs<string>));
  set('hasHouseholdMembers', toAnswer(items, 'has_co_registered_members', asIs<boolean>));
  set(
    'householdRelations',
    toAnswer(items, 'co_registered_relations', (codes) =>
      (codes as string[]).map((code) => RELATION_BY_CODE[code]).filter(Boolean),
    ),
  );
  set(
    'householdCounts',
    toAnswer(items, 'co_registered_counts', (counts) =>
      Object.fromEntries(
        Object.entries(counts as Record<string, number>)
          .filter(([, count]) => count > 0)
          .map(([code, count]) => [RELATION_BY_CODE[code], count]),
      ),
    ),
  );
  set(
    'householdRole',
    toAnswer(items, 'is_household_head', (isHead): OnboardingValues['householdRole'] =>
      isHead ? 'head' : 'member',
    ),
  );
  set('isCollegeStudent', toAnswer(items, 'is_university_student', asIs<boolean>));
  set('isJobSeeker', toAnswer(items, 'is_job_seeker', asIs<boolean>));
  set('lastSchoolEndDate', toAnswer(items, 'graduation_date', asIs<string>));
  set('isMarried', toAnswer(items, 'is_married_or_engaged', asIs<boolean>));
  set('marriageRegistration', toMarriageRegistration(items));
  set('spouseHasIncome', toAnswer(items, 'spouse_has_income', asIs<boolean>));
  set('spouseMonthlyIncome', toAnswer(items, 'spouse_monthly_income', asIs<number>));
  set('hasChildren', toAnswer(items, 'has_children', asIs<boolean>));
  set('children', toChildren(answers.hasChildren, profile.children));
  set('ownsHouse', toAnswer(items, 'owns_house', asIs<boolean>));
  set('householdOwnsHouse', toAnswer(items, 'household_member_owns_house', asIs<boolean>));
  set('monthlyIncome', toAnswer(items, 'applicant_monthly_income', asIs<number>));
  set('totalAssets', toAnswer(items, 'applicant_total_assets', asIs<number>));
  set('hasCar', toAnswer(items, 'owns_car', asIs<boolean>));
  set('carValue', toAnswer(items, 'applicant_car_value', asIs<number>));
  set(
    'welfareStatuses',
    toAnswer(items, 'welfare_qualifications', (codes) =>
      (codes as string[]).map((code) => WELFARE_BY_CODE[code]).filter(Boolean),
    ),
  );
  set(
    'disabledMembers',
    toAnswer(items, 'registered_disabled_relations', (codes) =>
      (codes as string[]).map((code) => DISABLED_BY_CODE[code]).filter(Boolean),
    ),
  );
  set('hasSubscription', toAnswer(items, 'has_subscription_account', asIs<boolean>));
  set('subscription', toSubscription(items));
  return answers;
}

/** 3-1-1: 예비부부면 is_engaged만, 혼인신고일이 있으면 marriage_date까지 있다. */
function toMarriageRegistration(
  items: ItemMap,
): Answer<OnboardingValues['marriageRegistration']> | undefined {
  const engaged = items.get('is_engaged');
  const date = items.get('marriage_date');
  if (engaged?.state === 'ANSWERED' && engaged.value === true) {
    return { status: 'answered', value: { kind: 'engaged' } };
  }
  if (date?.state === 'ANSWERED') {
    return { status: 'answered', value: { kind: 'registered', date: date.value as string } };
  }
  return toAnswer(items, 'is_engaged', () => ({ kind: 'engaged' }) as const) ?? undefined;
}

function toChildren(
  hasChildren: Answer<boolean> | undefined,
  children: ProfileChild[],
): Answer<ChildEntry[]> | undefined {
  if (hasChildren?.status !== 'answered') {
    return hasChildren === undefined ? undefined : { status: hasChildren.status };
  }
  if (!hasChildren.value) {
    return { status: 'notApplicable' };
  }
  return children.length === 0
    ? undefined
    : {
        status: 'answered',
        value: children.map((child) => ({
          id: `child-${child.personId}`,
          date: child.birthDate,
          isSameHousehold: child.fetus ? null : child.residentTogether,
        })),
      };
}

/** 8-1-1: 칸마다 UNKNOWN이면 null. 세 칸 모두 해당 없음·미입력이면 그 상태를 따른다. */
function toSubscription(items: ItemMap): Answer<SubscriptionAccount> | undefined {
  const keys = QUESTION_KEYS.subscription;
  const states = keys.map((key) => items.get(key)?.state);
  if (states.every((state) => state === 'NOT_APPLICABLE')) {
    return { status: 'notApplicable' };
  }
  if (states.every((state) => state === undefined || state === 'NOT_ANSWERED')) {
    return undefined;
  }
  if (states.every((state) => state === 'UNKNOWN')) {
    return { status: 'unknown' };
  }
  const read = <T>(key: string) => {
    const item = items.get(key);
    return item?.state === 'ANSWERED' ? (item.value as T) : null;
  };
  return {
    status: 'answered',
    value: {
      joinDate: read<string>('subscription_join_date'),
      paymentCount: read<number>('subscription_payment_count'),
      paymentAmount: read<number>('subscription_payment_amount'),
    },
  };
}
