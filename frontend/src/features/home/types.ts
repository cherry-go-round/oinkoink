// 홈 화면이 쓰는 데이터 타입. 이름·코드는 명세 A20·A21(`docs/api/notice-analysis-api.md`)과 용어사전을 따른다.
// 아래쪽 `…Response` 타입이 API 응답 모양이고, api.ts가 화면용 타입으로 바꾼다.
// 공고 일정은 일정 탭과 같은 기간 단위 `ScheduleItem`(schedule/types)을 쓴다(-669).

import type { DateKey } from '@/utils/date';

// 신청 상태·진행 단계 타입은 신청 관리 목록과 같이 쓰려고 utils/statusFlow로 옮겼다.
export type {
  HousingApplicationStatus,
  ProgressOption,
  StatusFlow,
  TerminationReason,
} from '@/utils/statusFlow';

/** 내게 맞는 공고 두 칸(A20). */
export interface NoticeSummary {
  upcomingCount: number; // 접수 예정(UPCOMING) → 화면 「접수 전」
  openCount: number; // 접수 중(OPEN)
  closedCount: number; // 마감(CLOSED). 마감 후 30일 안의 공고만 센다 → 화면 「접수 마감」
}

// ---- API 응답(A20·A21) ----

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
