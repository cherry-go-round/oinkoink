// 신청 관리 화면이 쓰는 타입. 이름·코드는 명세 B2(`docs/api/notice-analysis-api.md`)와 용어사전을 따른다.
// 아래쪽 `…Response` 타입이 API 응답 모양이고, api.ts가 화면용 타입(ApplicationListItem)으로 바꾼다.

import type { ApplicantType, SupplyClass } from '@/features/announcementDetail/types';
import type { HousingApplicationStatus, StatusFlow, TerminationReason } from '@/utils/statusFlow';

/** 목록 탭. ACTIVE 진행 중, CLOSED 종료 목록에 옮긴 기록(B2 `scope`). */
export type ApplicationScope = 'ACTIVE' | 'CLOSED';

/** 종료 사유(B2 `terminationReason`). 진행 단계 수정의 두 사유에 「그 외 종료」가 더 있다. */
export type ClosedReason = TerminationReason | 'OTHER';

/** 일정 날짜 상태. 확정이 아니면 날짜가 없다. */
export type ScheduleDateStatus = 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';

/** 진행 중 카드의 「다음 할 일」 상자. */
export interface NextAction {
  title: string; // '서류 제출하기'
  /** '10.30 (금) 마감', '당첨자 발표 · 추후 공지', '기한 · 별도 안내'. 보일 기한이 없으면 null */
  dueText: string | null;
  /** 확정 날짜까지 남은 날. 0이면 오늘. 확정 날짜가 없거나 지났으면 null */
  daysLeft: number | null;
  /** 서류 준비 진행도. 서류 단계가 아니면 null */
  documents: { prepared: number; total: number } | null;
}

/** 목록 카드 하나. */
export interface ApplicationListItem {
  id: string;
  /** 직접 입력한 기록이면 null */
  announcementId: string | null;
  /** 공급기관 코드. 직접 입력이면 입력한 글자이거나 null */
  agency: string | null;
  title: string;
  isCorrected: boolean;
  statusFlow: StatusFlow | null;
  status: HousingApplicationStatus;
  isCompleted: boolean;
  closedReason: ClosedReason | null;
  /** '청년 · 일반공급 · 예상 2순위', 직접 입력이면 '직접 입력' */
  summary: string;
  /** 진행 중 기록만. 계약 완료·종료 기록은 null */
  nextAction: NextAction | null;
  /** 중복신청 안내 문장. 해당하지 않으면 null */
  multipleApplicationNotice: string | null;
}

// ---- API 응답(B2) ----

export interface HousingApplicationListItemResponse {
  applicationId: string;
  noticeId: string | null; // 직접 입력이면 null
  agency: string | null;
  noticeTitle: string;
  corrected: boolean;
  statusFlow: StatusFlow | null;
  completed: boolean;
  status: HousingApplicationStatus;
  terminationReason: ClosedReason | null;
  statusRecordedAt: string;
  applicantType: ApplicantType | null;
  supplyClass: SupplyClass | null;
  priorityCategory: {
    answerState: 'ANSWERED' | 'UNKNOWN' | 'NOT_PROVIDED';
    rank?: number;
  } | null;
  assessment: {
    assessmentState: 'JUDGED' | 'NOT_EVALUATED' | 'UPDATING' | 'NOT_SUPPORTED' | 'FAILED';
    failureReason: 'ANALYSIS_FAILED' | 'REQUEST_FAILED' | null;
    rank: { state: string; value: number | null } | null;
  } | null;
  nextSchedule: {
    event: string; // DOC_SUBMIT 등
    point: 'START' | 'END' | null;
    sourceLabel: string; // '서류 제출'
    dateStatus: ScheduleDateStatus;
    date: string | null; // YYYY-MM-DD
    time: string | null; // HH:mm
  } | null;
  /**
   * B2에 없는 값. 중복신청 안내는 B15, 서류 준비 수는 서류 API(-187)에서 따로 받는다.
   * API 연동 전까지 mock만 채운다. TODO(S15P31A303-207): 연동 때 B15·서류 API로 바꾼다.
   */
  multipleApplicationNotice?: string | null;
  documentProgress?: { prepared: number; total: number } | null;
}

/** B2 내 신청 목록 응답. */
export interface HousingApplicationListResponse {
  asOf: string; // D-day 기준 시각(KST)
  items: HousingApplicationListItemResponse[];
}
