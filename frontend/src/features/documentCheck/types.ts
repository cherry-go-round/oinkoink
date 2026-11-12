// 서류 체크(10) 타입. 이름·코드는 명세 B16·B20·B22(`docs/api/notice-analysis-api.md`)를 따른다.

import type { SchedulePoint } from '@/features/home/types';

/** 서류 단계. */
export type DocumentStage = 'APPLY' | 'REVIEW' | 'CONTRACT' | 'AFTER_HOUSING';

/** 사람별 체크 상태(B16). */
export type DocumentCheckState = 'UNPREPARED' | 'PREPARED' | 'REPLACED_BY_MYMY';

/** 필수 서류인지, 해당할 때만 내는 서류인지. 공고 추출의 서류 묶음으로 정하고 판정과 무관하다(-638). */
export type DocumentDecision = 'REQUIRED' | 'CONDITIONAL';

/** 서류 한 건의 체크 항목(B20 `targets[]`). */
export interface DocumentTarget {
  /** B16에 그대로 보낸다. SELF 또는 HOUSEHOLD(세대원별 서류) */
  targetKey: string;
  /** 「본인」·「세대원 수만큼」 */
  label: string;
  state: DocumentCheckState;
  issuedOn: string | null;
  /** 정정 뒤 다시 확인해야 하는지 */
  needsReconfirmation: boolean;
}

/** 서류 한 건(B20 `documents[]`). */
export interface ApplicationDocument {
  requirementId: string;
  stage: DocumentStage;
  name: string;
  decision: DocumentDecision;
  /** 해당자 서류의 대상 유형(「신혼부부·신생아」 등, -642). 정하지 못하면 「그 밖의 경우」, 필수 서류면 null */
  conditionGroup: string | null;
  /** 필요 이유. 해당자 서류면 누가 내는지(공고 원문 조건) */
  reasonText: string | null;
  /** 해당자 서류일 때 해당하는지 묻는 질문. 공고에 없으면 null */
  checkQuestion: string | null;
  acquireTypes: string[];
  myMyAvailable: boolean;
  copies: number | null;
  disqualifyNotes: string | null;
  evidenceClauseIds: string[];
  targets: DocumentTarget[];
}

/** 출처별 묶음. 표시 이름은 FE가 정한다(checklist.ts). */
export interface DocumentGroup {
  acquireType: string;
  count: number;
  documents: ApplicationDocument[];
}

/** B20 서류 목록 응답. */
export interface ApplicationDocumentsResponse {
  applicationId: string;
  /** MISSING이면 groups가 비고 원문 주소만 쓴다(10-2) */
  documentInfo: 'AVAILABLE' | 'MISSING';
  sourceUrl: string | null;
  currentStage: DocumentStage;
  nextStage: DocumentStage | null;
  stage: DocumentStage;
  preview: boolean;
  /** 신청 구분이 없어 공통 서류만 담았는지 */
  trackNeeded: boolean;
  /** 이 기록의 선정순위·신청자 유형에 맞는 해당자 서류 묶음(-642). 맨 위에 펼친다 */
  myConditionGroups: string[];
  totalCount: number;
  groups: DocumentGroup[];
}

/** B16 체크 저장 요청. 발급일은 받지 않는다(11/09). */
export interface DocumentCheckRequest {
  requirementId: string;
  stage: DocumentStage;
  targetKey: string;
  state: DocumentCheckState;
  issuedOn: null;
}

/** B22 진행률 응답. 서류 체크 화면은 제출 마감(deadline)만 쓰고 진행률은 B20 목록에서 센다(같은 대상). 신청 목록·상세는 prepared·total을 쓴다(-621). */
export interface DocumentProgressResponse {
  applicationId: string;
  progress: 'READY' | 'NO_TARGETS' | 'DOCUMENT_INFO_MISSING';
  stage: DocumentStage;
  prepared: number;
  total: number;
  /** 지금 단계의 해당자 서류 수. `total`이 0이어도 서류 체크 입구 글자에 쓴다(-649) */
  conditionalCount: number;
  deadline: {
    event: string;
    point: SchedulePoint;
    sourceLabel: string;
    dateStatus: 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';
    date: string | null;
    time: string | null;
  } | null;
}

/** 발급 기준일(B21 `issueCriteria`). 화면은 `text`를 그대로 보이고 날짜를 새로 만들지 않는다. */
export interface IssueCriteria {
  /** NOTICE_DATE 공고일, APPLY_DATE 신청일, SUBMIT_DATE 제출일. 공고에 기준이 없으면 null */
  anchor: 'NOTICE_DATE' | 'APPLY_DATE' | 'SUBMIT_DATE' | null;
  windowKind: 'AFTER' | 'WITHIN_DAYS' | null;
  days: number | null;
  /** 공고일 기준 + AFTER일 때만 날짜가 있다 */
  issuedFrom: string | null;
  /** 「2026.10.02 이후 발급분」·「신청일 기준 14일 이내 발급분」 */
  text: string;
  /** 공고에 기준일이 없음 */
  missing: boolean;
}

/** 서류 사전의 일반 안내로 채울 수 있는 칸. */
export type GeneralGuideField = 'issuer' | 'onlineIssue' | 'submitMethods';

/** B21 서류 발급 기준 상세. 공고에 적힌 값만 내리고 없는 값은 null이다. */
export interface DocumentDetailResponse {
  requirementId: string;
  stage: DocumentStage;
  name: string;
  acquireTypes: string[];
  myMyAvailable: boolean;
  sourceUrl: string | null;
  issuer: string | null;
  issueCriteria: IssueCriteria | null;
  onlineIssue: string | null;
  /** 작성 요령. 줄바꿈으로 항목을 나눈다 */
  fillRules: string | null;
  submitMethods: string | null;
  issueNotes: string | null;
  leadTimeNote: string | null;
  disqualifyNotes: string | null;
  evidenceClauseIds: string[];
  /** 서류 양식 파일(-614). 양식이 공고문 PDF 안에만 있거나 연결하지 못했으면 null */
  formFile: {
    fileId: string;
    kind: string;
    format: string;
    categoryLabel: string;
    fileName: string;
    openAction: 'PDF_VIEWER' | 'DOWNLOAD';
    sourceUrl: string | null;
    pageFrom: number | null;
  } | null;
  /**
   * B21에 없는 값. 서류 사전(일반 안내)은 명세에서 「미정(데이터 없음)」이라 mock만 채운다(11/10 결정).
   * TODO: 서류 사전 API가 생기면 거기서 받는다.
   */
  generalGuides?: Partial<Record<GeneralGuideField, string>>;
}
