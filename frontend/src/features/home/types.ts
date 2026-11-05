// 홈 화면이 쓰는 데이터 타입. 이름·코드는 명세 A20·A21·B1(`docs/api/notice-analysis-api.md`)과 용어사전을 따른다.
// 아래쪽 `…Response` 타입이 API 응답 모양이고, api.ts가 화면용 타입(ScheduleEvent·MyApplication)으로 바꾼다.

import type { DateKey } from '@/utils/date';

export type AgencyCode = 'LH' | 'SH' | 'GH' | 'iH';

/**
 * 신청 상태 구성(B1 `statusFlow`). 공고 절차마다 진행 막대·선택지가 다르다.
 * 직접 입력·절차를 정하지 못한 기록은 null이고 진행 막대를 숨긴다.
 */
export type StatusFlow =
  | 'STANDARD' // 단지형·호별형, 서류 먼저: 신청 완료 → 서류제출 대상 → 당첨·예비 → 계약 완료
  | 'STANDARD_NO_DOC_TARGET' // 단지형·호별형, 당첨 먼저: 신청 완료 → 당첨·예비 → 계약 완료
  | 'HOUSING_SEARCH'; // 물색형: 신청 완료 → 입주대상자 선정 → 계약 완료

/** 신청 상태(용어사전 「신청 상태」 코드). 종료 여부는 따로 저장하고, 종료한 신청은 홈에 오지 않는다. */
export type HousingApplicationStatus =
  | 'SUBMITTED' // 신청 완료
  | 'DOCUMENT_TARGET' // 서류제출 대상
  | 'SELECTED' // 당첨
  | 'RESERVE' // 예비입주자
  | 'HOUSING_SELECTED' // 입주대상자 선정
  | 'CONTRACTED' // 계약 완료
  | 'UNKNOWN'; // 현재 상태 모름

/** 관심 지역 하나. district가 null이면 그 시·도 전체. */
export interface InterestRegion {
  province: string; // '서울', '경기', 전국이면 '전국'
  district: string | null; // '구리시'
  code?: string; // 지역 사전의 5자리 코드. 전국은 없음
}

/** 관심 지역 선택 시트의 시·도와 그 아래 시·군·구 목록. */
export interface RegionOption {
  province: string;
  districts: string[];
}

/** 내게 맞는 공고 두 칸(A20). */
export interface AnnouncementSummary {
  upcomingCount: number; // 접수 예정(UPCOMING) → 화면 「접수 전」
  openCount: number; // 접수 중(OPEN)
  closedCount: number; // 마감(CLOSED). 마감 후 30일 안의 공고만 센다 → 화면 「접수 마감」
}

/** 공고 일정 달력의 일정 하나. */
export interface ScheduleEvent {
  id: string;
  date: DateKey;
  label: string; // '접수 마감'
  announcementId: string;
  announcementTitle: string;
}

/** 중복신청 검토 결과 한 줄(B1 `multipleApplicationNotice`). */
export interface MultipleApplicationNotice {
  message: string; // '서류 제출 시 다른 공고 신청이 제한될 수 있어요.'
}

/** 진행 단계 수정 선택지. 당첨·예비입주자처럼 여러 선택지가 한 단계(stepIndex)를 가리킬 수 있다. */
export interface ProgressOption {
  status: HousingApplicationStatus;
  label: string; // '서류제출 대상'
  stepIndex: number; // 진행 막대 안의 위치
}

/** 진행 단계 수정에서 신청을 끝내는 종료 사유. 고르면 신청이 종료되고 카드가 내 공고에서 빠진다. */
export type TerminationReason = 'NOT_SELECTED' | 'WITHDRAWN';

/** 내 공고 카드 하나(B1). 종료하지 않은 신청 기록만 최근 등록순으로 온다. */
export interface MyApplication {
  id: string;
  /** 직접 입력한 신청 기록이면 null */
  announcementId: string | null;
  /** 공급기관 코드. 직접 입력이면 입력한 글자이거나 null */
  agency: string | null;
  announcementTitle: string;
  statusFlow: StatusFlow | null;
  summary: string; // '청년 · 일반공급 · 예상 2순위', 직접 입력이면 '직접 입력'
  status: HousingApplicationStatus;
  isCorrected: boolean; // 정정공고로 공고 버전이 2개 이상
  multipleApplicationNotice: MultipleApplicationNotice | null;
}

// ---- API 응답(A20·A21·B1) ----

/** A21 `events[].point`. 기간 일정을 나눈 점. 하루짜리면 null */
export type SchedulePoint = 'START' | 'END' | null;

/** A21 홈 공고 일정 응답. */
export interface HomeScheduleResponse {
  asOf: string; // 기준 시각(KST). FE는 이 날짜를 오늘로 쓴다
  from: DateKey;
  to: DateKey;
  events: {
    eventId: string;
    date: DateKey;
    time: string | null;
    event: string; // notice_schedule.event 코드. APPLY·DOC_SUBMIT 등
    point: SchedulePoint;
    sourceLabel: string;
    noticeId: string;
    noticeTitle: string;
    isMyApplication: boolean;
  }[];
}

/** B1 홈 신청 기록 카드 응답(-375). 홈 카드에는 다음 일정이 없다. */
export interface HomeApplicationsResponse {
  asOf: string;
  items: {
    applicationId: string;
    noticeId: string | null; // 직접 입력이면 null
    agency: string | null; // 공급기관 코드. 직접 입력이면 입력값 또는 null
    noticeTitle: string;
    corrected: boolean;
    statusFlow: StatusFlow | null;
    status: HousingApplicationStatus;
    applicantType: string | null; // A1 tracks[].applicantType과 같은 코드
    supplyClass: string | null;
    assessment: {
      assessmentState: 'JUDGED' | 'NOT_EVALUATED' | 'UPDATING' | 'NOT_SUPPORTED' | 'FAILED';
      failureReason: 'ANALYSIS_FAILED' | 'REQUEST_FAILED' | null;
      rank: { state: string; value: number | null } | null;
    } | null;
    multipleApplicationNotice: MultipleApplicationNotice | null;
  }[];
}
