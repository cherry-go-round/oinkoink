// 공고 목록 화면이 쓰는 데이터 타입. A11~A13(`docs/api/notice-analysis-api.md` 17~19장) 응답 모양이다.
// 서버(S15P31A303-353)가 생기기 전에는 mock 모드에서 mocks.ts가 같은 모양으로 채운다.

import type { InterestRegion } from '@/features/home/types';
import type { DateKey } from '@/utils/date';

/** 목록 탭. 홈의 '접수 전'·'접수 중' 칸이 같은 값을 `status` 파라미터로 넘긴다. */
export type AnnouncementStatusTab = 'beforeReceipt' | 'receiving' | 'closed';

/** 접수 상태. 탭 하나가 값 하나에 대응한다. */
export type ReceiptStatus = 'UPCOMING' | 'OPEN' | 'CLOSED';

/** 공급주체. AI 수집 기관 코드(`Agency`)와 같다. */
export type AgencyCode = 'LH' | 'SH' | 'GH';

/** 신청대상. 신청자 유형 코드(`ApplicantType`) 중 목록 필터에 쓰는 것(`GENERAL`·`OTHER` 제외). */
export type ApplicantTypeCode =
  'YOUTH' | 'STUDENT' | 'JOB_SEEKER' | 'NEWLYWED' | 'SINGLE_PARENT' | 'ELDERLY';

/** 공급유형(표시 유형, `supply_type_mapping.display_type`). */
export type SupplyDisplayType =
  | 'NATIONAL'
  | 'PERMANENT'
  | 'HAPPY'
  | 'INTEGRATED'
  | 'PURCHASE'
  | 'JEONSE_LEASE'
  | 'PUBLIC'
  | 'LONG_JEONSE';

/** 일정 날짜 상태. 확정·추후 공지·개별 안내. */
export type ReceiptDateStatus = 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';

/** 날짜와 시각. 시각은 원문에 있을 때만 온다. */
export interface ReceiptDateTime {
  date: DateKey;
  time?: string | null; // 'HH:MM'
}

/** 접수 일정 행이 여러 개일 때 한 행. 순위 칸이 없어 순위는 원문 표기(`sourceLabel`)로 보인다. */
export interface ReceiptRound {
  applyTrackId: string;
  sourceLabel: string; // '1순위 접수'
  start: ReceiptDateTime | null;
  end: ReceiptDateTime | null;
  status: ReceiptStatus;
}

/** 전체 접수 기간(첫 접수 시작 ~ 마지막 접수 종료). A14 공고 요약과 같은 모양이다. */
export interface NoticeReceipt {
  status: ReceiptStatus;
  dateStatus: ReceiptDateStatus | null; // 접수 일정을 못 읽었으면 null
  start: ReceiptDateTime | null;
  end: ReceiptDateTime | null;
  rolling: boolean; // 수시 접수
  rounds: ReceiptRound[]; // 행이 하나면 빈 배열
}

/** 카드 지역 줄 재료. 지역을 확인하지 못했으면 카드의 `region`이 null이다. */
export interface NoticeRegionSummary {
  nationwide: boolean;
  first: InterestRegion | null; // district가 null이면 시·도 전체
  otherCount: number;
}

export type AssessmentState = 'JUDGED' | 'NOT_EVALUATED' | 'UPDATING' | 'NOT_SUPPORTED' | 'FAILED';

export type OverallResult = 'ELIGIBLE' | 'INELIGIBLE' | 'NEEDS_INPUT' | 'NEEDS_REVIEW';

/**
 * 카드 판정 배지 재료. 판정 배지·결과 필터는 Figma에서 보류라 화면에는 아직 그리지 않는다(-327 열린 질문 1).
 */
export interface NoticeListAssessment {
  assessmentState: AssessmentState;
  failureReason: 'ANALYSIS_FAILED' | 'REQUEST_FAILED' | null;
  result: OverallResult | null;
  bestRank: number | null;
  eligibleUnitCount: number | null;
  totalUnitCount: number | null;
}

/** 공고 카드 한 장(A11 `items[]`). */
export interface NoticeListItem {
  noticeId: string;
  title: string;
  agency: AgencyCode;
  displayType: SupplyDisplayType | null; // null이면 유형 확인 중
  supplyTypeName: string | null;
  region: NoticeRegionSummary | null;
  receipt: NoticeReceipt;
  firstComeFirstServed: boolean;
  canceled: boolean;
  corrected: boolean;
  applicantTypes: ApplicantTypeCode[];
  totalUnits: number | null;
  assessment: NoticeListAssessment;
}

/** A11 공고 목록 응답. */
export interface NoticeListResponse {
  asOf: string; // 접수 상태를 계산한 시각(KST). D-day는 기기 시계 대신 이 날짜로 센다
  page: number;
  size: number;
  hasNext: boolean;
  totalCount: number;
  regionUnknownCount: number;
  resultFilter: {
    available: boolean;
    unavailableReason: 'NOT_EVALUATED' | 'LOAD_FAILED' | null;
  };
  items: NoticeListItem[];
}

/** A12 필터 선택지. 노출 범위 안에 공고가 있는 값만 온다. */
export interface NoticeFilterOptions {
  agencies: AgencyCode[];
  displayTypes: SupplyDisplayType[];
  applicantTypes: ApplicantTypeCode[];
}

/** A13 건수. */
export interface NoticeCountResponse {
  totalCount: number;
}

/** 목록 필터. 지역은 홈의 관심 지역을 그대로 쓴다. */
export interface AnnouncementFilters {
  regions: InterestRegion[];
  applicantTypes: ApplicantTypeCode[];
  supplyTypes: SupplyDisplayType[];
  agencies: AgencyCode[];
}

/** 카드 배지. 서버는 `asOf`·`receipt`만 주고 배지 종류는 FE가 정한다(receipt.ts). */
export type NoticeBadge =
  | { kind: 'receiptStartsIn'; days: number } // 접수 시작 D-n (2일 이상 전)
  | { kind: 'receiptStartsTomorrow' }
  | { kind: 'closesIn'; days: number } // 마감 D-n
  | { kind: 'closesToday'; time: string | null } // 'HH:MM'. 원문에 시각이 없으면 null
  | { kind: 'firstComeFirstServed' }
  | { kind: 'canceled' }
  | { kind: 'corrected' };
