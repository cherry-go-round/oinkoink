// 추가 질문 A22~A27 타입(docs/api/notice-analysis-api.md). 서버 응답 이름을 그대로 쓴다.

export type QuestionPurpose = 'TRACK_ID' | 'ELIGIBILITY' | 'RANK' | 'POINTS';
export type QuestionTarget =
  'SELF' | 'SPOUSE' | 'PARENT' | 'CHILD' | 'HOUSEHOLD_MEMBER' | 'HOUSEHOLD';
export type SaveScope = 'PROFILE' | 'NOTICE_ONLY';
export type QuestionInputType =
  'DATE' | 'NUMBER' | 'YES_NO' | 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'REGION' | 'LIST' | 'AMOUNT';
/** `NOT_ANSWERED`는 조회에서만 보이고 A23으로 보내면 400이다. */
export type AnswerState = 'ANSWERED' | 'UNKNOWN' | 'NOT_APPLICABLE' | 'NOT_ANSWERED';
export type SendableAnswerState = Exclude<AnswerState, 'NOT_ANSWERED'>;

/** T7 기간 목록 항목. 키는 `list.itemFields[].fieldKey`다. */
export type ListItem = Record<string, string>;
export type AnswerValue = string | number | boolean | string[] | ListItem[] | null;

export interface QuestionOption {
  code: string;
  label: string;
  answerState: 'ANSWERED' | 'NOT_APPLICABLE';
  exclusive: boolean;
}

export interface QuestionField {
  fieldKey: string;
  label: string | null;
  unit: string | null;
  placeholder: string | null;
  regionLevel: 'SIDO' | 'SIGUNGU' | null;
  options: QuestionOption[];
  quickValues: { label: string; value: number }[];
}

export interface QuestionSubject {
  subjectId: string;
  relation: string;
  label: string;
  child: { birthDate: string; isResidentTogether: boolean | null } | null;
}

export type MemberRelation =
  'PARENT' | 'GRANDPARENT' | 'SPOUSE_PARENT_OR_GRANDPARENT' | 'GRANDCHILD' | 'OTHER';

export interface MemberValue<T> {
  answerState: AnswerState;
  value: T | null;
}

/** 세대원 카드(Q05-1). */
export interface HouseholdMember {
  memberId: string;
  relation: MemberRelation;
  ordinal: number;
  label: string;
  origin: 'ONBOARDING' | 'MANUAL';
  relationLocked: boolean;
  deletable: boolean;
  isComplete: boolean;
  birthDate: MemberValue<string>;
  isResidentTogether: MemberValue<boolean>;
}

export type QuestionList =
  | {
      kind: 'PERIOD';
      itemFields: { fieldKey: string; label: string; inputType: 'DATE' }[];
      items: ListItem[];
    }
  | { kind: 'HOUSEHOLD_MEMBER'; itemFields: null; items: HouseholdMember[] };

export type QuestionFlow =
  | { role: 'GATE'; opensOn: (boolean | string)[]; dependentQuestionIds: string[] }
  | { role: 'DEPENDENT'; gateQuestionId: string };

export interface QuestionAnswer {
  fieldKey: string;
  subjectId: string;
  answerState: AnswerState;
  value: AnswerValue;
}

export interface AdditionalQuestion {
  questionId: string;
  questionCode: string;
  label: string;
  title: string;
  reason: string;
  termHelp: string | null;
  purpose: QuestionPurpose;
  order: number;
  applyTrackIds: string[];
  target: QuestionTarget;
  saveScope: SaveScope;
  allowUnknown: boolean;
  checkGuide: { text: string; url: string | null } | null;
  inputType: QuestionInputType;
  fields: QuestionField[];
  subjects: QuestionSubject[];
  list: QuestionList | null;
  flow: QuestionFlow | null;
  currentAnswers: QuestionAnswer[];
}

/** A22 응답. */
export interface AdditionalQuestionsResponse {
  assessmentState: string;
  freshness: string;
  totalCount: number;
  questions: AdditionalQuestion[];
}

/** A23 요청. */
export interface SaveAnswerRequest {
  answers: (Omit<QuestionAnswer, 'answerState'> & { answerState: SendableAnswerState })[];
}

/** A23 응답. */
export interface SaveAnswerResponse {
  savedQuestionId: string;
  followUpQuestion: AdditionalQuestion | null;
}

/** A24·A25 요청. */
export interface HouseholdMemberRequest {
  relation: MemberRelation;
  birthDate: { answerState: SendableAnswerState; value: string | null };
  isResidentTogether: { answerState: SendableAnswerState; value: boolean | null };
}

/** A24~A26 응답. */
export interface HouseholdMembersResponse {
  members: HouseholdMember[];
}

/** A27 요청. 태아면 `isResidentTogether`가 null이다. */
export interface ChildAddRequest {
  birthDate: string;
  isResidentTogether: boolean | null;
}

/** A27 응답. */
export interface ChildrenResponse {
  children: QuestionSubject[];
}
