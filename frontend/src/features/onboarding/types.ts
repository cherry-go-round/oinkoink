import type { DateKey } from '@/utils/date';

/** 등본에 함께 등록된 사람의 관계(1-4-1). '그 외 사람'은 형제자매·친척처럼 소득을 합산하지 않는 사람이다. */
export type HouseholdRelation =
  | 'spouse'
  | 'child'
  | 'parent'
  | 'grandparent'
  | 'spouseParentOrGrandparent'
  | 'grandchild'
  | 'other';

/** 인원을 따로 묻는 관계(1-4-2). 배우자는 한 명이고 자녀 수는 자녀 단계에서 받는다. */
export type CountedRelation = 'parent' | 'grandparent' | 'spouseParentOrGrandparent' | 'grandchild';

/** 오늘 이후 날짜면 태아다. 태아는 같은 세대 여부를 묻지 않아 null이다. */
export interface ChildEntry {
  id: string;
  date: DateKey;
  isSameHousehold: boolean | null;
}

/** 혼인신고일(3-1-1). 예비부부는 날짜 대신 '아직 혼인신고 전'을 고른다. */
export type MarriageRegistration = { kind: 'registered'; date: DateKey } | { kind: 'engaged' };

/** 복지 자격(7-1). 급여 종류를 하나라도 고르면 수급자로 계산한다. */
export type WelfareStatus =
  'livelihood' | 'medical' | 'housing' | 'education' | 'nearPoverty' | 'singleParent' | 'other';

/** 등록 장애인이 있는 세대구성원(7-2). 1-4-1 관계에서 '그 외 사람'을 빼고 본인을 더한 목록이다. */
export type DisabledMember = 'self' | Exclude<HouseholdRelation, 'other'>;

/** 청약통장 정보(8-1-1). 비워 둔 칸은 null(잘 모르겠어요)이다. */
export interface SubscriptionAccount {
  joinDate: DateKey | null;
  paymentCount: number | null;
  paymentAmount: number | null;
}

/** 질문별로 받는 값. 아니요·0·빈 목록도 답한 값이다. */
export interface OnboardingValues {
  birthDate: DateKey;
  residenceRegionCode: string;
  moveInDate: DateKey;
  hasHouseholdMembers: boolean;
  householdRelations: HouseholdRelation[];
  householdCounts: Partial<Record<CountedRelation, number>>;
  householdRole: 'head' | 'member';
  isCollegeStudent: boolean;
  isJobSeeker: boolean;
  lastSchoolEndDate: DateKey;
  isMarried: boolean;
  marriageRegistration: MarriageRegistration;
  spouseHasIncome: boolean;
  spouseMonthlyIncome: number;
  hasChildren: boolean;
  children: ChildEntry[];
  ownsHouse: boolean;
  householdOwnsHouse: boolean;
  /** 0이면 '소득이 없어요' */
  monthlyIncome: number;
  totalAssets: number;
  hasCar: boolean;
  carValue: number;
  /** 빈 목록이면 '해당 없음' */
  welfareStatuses: WelfareStatus[];
  /** 빈 목록이면 '없음' */
  disabledMembers: DisabledMember[];
  hasSubscription: boolean;
  subscription: SubscriptionAccount;
}

export type QuestionId = keyof OnboardingValues;

/**
 * 질문 하나의 저장 상태. 키가 없으면 미입력이다.
 * - answered: 사용자가 값을 골랐다(아니요·0 포함)
 * - unknown: '잘 모르겠어요, 넘어갈게요'를 눌렀거나, 그 링크로 건너뛴 세부 질문이다
 * - notApplicable: 이전 답 때문에 묻지 않은 질문이다
 */
export type Answer<T> =
  { status: 'answered'; value: T } | { status: 'unknown' } | { status: 'notApplicable' };

export type OnboardingAnswers = { [K in QuestionId]?: Answer<OnboardingValues[K]> };

/** 지금 보고 있는 화면. 질문이거나 최종 확인(review)이다. */
export type OnboardingScreenId = QuestionId | 'review';

/** 서버에 저장하고 다시 불러오는 온보딩 진행 상태. */
export interface OnboardingDraft {
  answers: OnboardingAnswers;
  currentScreenId: OnboardingScreenId;
}
