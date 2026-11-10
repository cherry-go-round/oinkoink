// 홈 화면이 쓰는 데이터 타입. 이름·코드는 명세 A20·A21·B1(`docs/api/notice-analysis-api.md`)과 용어사전을 따른다.
// 아래쪽 `…Response` 타입이 API 응답 모양이고, api.ts가 화면용 타입(ScheduleEvent·MyApplication)으로 바꾼다.

import type {
  MultipleApplicationNotice,
  MultipleApplicationNoticeLine,
} from '@/features/multipleApplication/types';
import type { DateKey } from '@/utils/date';
import type { HousingApplicationStatus, StatusFlow } from '@/utils/statusFlow';

// 신청 상태·진행 단계 타입은 신청 관리 목록과 같이 쓰려고 utils/statusFlow로 옮겼다.
export type {
  HousingApplicationStatus,
  ProgressOption,
  StatusFlow,
  TerminationReason,
} from '@/utils/statusFlow';

export type AgencyCode = 'LH' | 'SH' | 'GH' | 'iH';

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
  /** 중복신청 안내 한 줄(B1을 카드 문장으로 바꾼 것). 없거나 그리지 못하는 안내면 null */
  multipleApplicationNotice: MultipleApplicationNoticeLine | null;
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
    /** 이 기록의 중복신청 안내 한 건(B15 정렬의 첫 항목). 없거나 확인 실패면 null(-376) */
    multipleApplicationNotice: MultipleApplicationNotice | null;
  }[];
}
