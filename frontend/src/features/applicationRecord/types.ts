// 신청 기록 등록(07-3) 타입. 응답 이름은 명세 B2·B8·B9를 따른다.

import type { ApplicantType, SupplyClass } from '@/features/announcementDetail/types';
import type { NoticeRegionSummary } from '@/features/announcements/types';
import type { HousingApplicationStatus, StatusFlow } from '@/features/home/types';

/** ① 공고 검색 결과 카드 하나(B8). ②·④ 공고 카드(B9 `notice`)도 같은 이름을 쓴다. */
export interface ApplicationNoticeCard {
  noticeId: string;
  title: string;
  agency: string;
  region: NoticeRegionSummary | null;
  noticeDate: string | null;
}

export interface ApplicationNoticeItem extends ApplicationNoticeCard {
  canceled: boolean;
  /** 이 회원이 이 공고에 남긴 기록 수. 1 이상이면 「기록함」을 보인다 */
  recordedCount: number;
}

/** B8 응답. */
export interface ApplicationNoticeSearchResponse {
  page: number;
  size: number;
  hasNext: boolean;
  totalCount: number;
  items: ApplicationNoticeItem[];
}

export type FieldInputMode = 'HIDDEN' | 'PREFILLED' | 'SELECT';

export type SuggestedBasis = 'MY_TRACK' | 'ASSESSMENT';

interface FormField<T> {
  inputMode: FieldInputMode;
  suggested: T | null;
  suggestedBasis: SuggestedBasis | null;
}

export interface ApplicationFormTrack {
  trackId: string;
  applicantType: ApplicantType;
  supplyClass: SupplyClass;
}

export interface PriorityCategoryOption {
  optionId: string;
  trackId: string;
  rank: number;
  conditionId: string;
  itemCode: string | null;
  sourceLabel: string;
  /** 규칙 거주지 조건의 지역 요약(예: 「대전광역시 유성구 거주」). 거주지 조건이 없으면 null(-672) */
  regionLabel: string | null;
  /** 규칙 대상 이름을 다듬은 값(예: 「국가유공자 등 또는 그 유족」). 원문 표기가 번호뿐일 때 쓴다. 없으면 null(-672) */
  subjectLabel: string | null;
}

/** B9 응답. */
export interface ApplicationFormResponse {
  notice: ApplicationNoticeCard;
  statusFlow: StatusFlow | null;
  tracks: ApplicationFormTrack[];
  fields: {
    applicantType: FormField<ApplicantType>;
    supplyClass: FormField<SupplyClass>;
    priorityCategory: FormField<string>;
  };
  priorityCategoryOptions: PriorityCategoryOption[];
}

export type AnswerBasis = SuggestedBasis | 'AUTO' | 'USER';

/** 칸 하나의 답. 「기억나지 않아요」는 UNKNOWN, 답하지 않은 칸은 NOT_PROVIDED이고 값으로 채우지 않는다. */
export type FieldAnswer<T extends string> =
  | { answerState: 'ANSWERED'; value: T; basis: AnswerBasis }
  | { answerState: 'UNKNOWN' }
  | { answerState: 'NOT_PROVIDED' };

/** ② 칸별 답. 선정순위의 값은 B9 `optionId`다. */
export interface RecordAnswers {
  applicantType: FieldAnswer<ApplicantType>;
  supplyClass: FieldAnswer<SupplyClass>;
  priorityCategory: FieldAnswer<string>;
}

export type RecordField = keyof RecordAnswers;

/** 등록에서 고르는 종료 사유. */
export type RecordTerminationReason = 'NOT_SELECTED' | 'WITHDRAWN' | 'OTHER';

/**
 * ③ 고른 현재 상태. 진행 중 상태와 종료를 나눠 들고 있는다.
 * 요청에는 `getRecordStatusFields`로 B10·B11의 `status`·`terminationReason`으로 바꿔 보낸다.
 */
export type RecordStatusChoice =
  | { kind: 'PROGRESS'; status: HousingApplicationStatus }
  | { kind: 'TERMINATED'; reason: RecordTerminationReason };

/** B10·B11 요청의 상태 칸. 사유가 있으면 서버가 종료 목록 기록으로 저장한다. */
export interface RecordStatusFields {
  status: HousingApplicationStatus;
  terminationReason: RecordTerminationReason | null;
}

/** 직접 입력 1/2에서 적는 값. */
export interface ManualNoticeInput {
  name: string;
  agency: string;
  url: string;
  statusChoice: RecordStatusChoice | null;
}

/** 진행 중 기록 하나(B2에서 이 화면이 쓰는 값만). */
export interface ActiveRecordItem {
  applicationId: string;
  noticeId: string | null;
  statusRecordedAt: string;
  applicantType: ApplicantType | null;
  supplyClass: SupplyClass | null;
}

/** B2 응답. */
export interface ActiveRecordsResponse {
  asOf: string;
  items: ActiveRecordItem[];
}

/** 등록 응답(B10·B11)에서 이 화면이 쓰는 값. */
export interface RecordCreatedResponse {
  applicationId: string;
}

/** 공고 연결 등록 입력. */
export interface LinkedRecordInput {
  noticeId: string;
  answers: RecordAnswers;
  statusChoice: RecordStatusChoice;
}

/** 직접 입력 등록 입력. */
export interface ManualRecordInput {
  name: string;
  agency: string | null;
  url: string | null;
  statusChoice: RecordStatusChoice;
}
