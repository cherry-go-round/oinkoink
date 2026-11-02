// 홈 화면이 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 이름·코드는 명세 A20~A22(`docs/api/notice-analysis-api.md`)와 용어사전을 따른다.
// API를 연결할 때(S15P31A303-332) 이 파일을 응답 타입에 맞춰 바꾸고,
// 화면 컴포넌트는 이 파일의 타입만 바라보게 유지한다.

import type { DateKey } from '@/utils/date';

export type AgencyCode = 'LH' | 'SH' | 'GH' | 'iH';

/** 신청 상태 구성(A22 `statusFlow`). 공고 절차마다 진행 막대·선택지가 다르다. */
export type StatusFlow =
  | 'STANDARD' // 단지형·호별형: 신청 완료 → 서류제출 대상 → 당첨·예비 → 계약 완료
  | 'HOUSING_SEARCH' // 물색형: 신청 완료 → 입주대상자 선정 → 계약 완료
  | 'WAITLIST'; // 대기자 모집: 신청 완료 → 입주 대기 → 계약 완료

/** 진행 중 신청 상태(용어사전 「신청 상태」 코드). 종료(`CLOSED`)된 신청은 홈에 오지 않는다. */
export type HousingApplicationStatus =
  | 'SUBMITTED' // 신청 완료
  | 'DOCUMENT_TARGET' // 서류제출 대상
  | 'SELECTED' // 당첨
  | 'RESERVE' // 예비입주자
  | 'HOUSING_SELECTED' // 입주대상자 선정
  | 'AWAITING_OCCUPANCY' // 입주 대기
  | 'CONTRACTED' // 계약 완료
  | 'UNKNOWN'; // 현재 상태 모름

/** 관심 지역 하나. district가 null이면 그 시·도 전체. */
export interface InterestRegion {
  province: string; // '서울', '경기', 전국이면 '전국'
  district: string | null; // '구리시'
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
}

/** 공고 일정 달력의 일정 하나. */
export interface ScheduleEvent {
  id: string;
  date: DateKey;
  label: string; // '접수 마감'
  announcementId: string;
  announcementTitle: string;
}

/** 카드의 다음 일정. 확정 날짜는 'MM.DD · D-n', 미정이면 안내 문구만 보인다. */
export type NextSchedule =
  | { type: 'dated'; label: string; date: DateKey } // '서류 제출 마감' + 10.30 · D-2
  | { type: 'message'; message: string }; // '추후 공지', '계약 일정은 개별 안내예요'

/** 중복신청 검토 결과 한 줄(A22 `multipleApplicationNotice`). */
export interface MultipleApplicationNotice {
  message: string; // '서류 제출 시 다른 공고 신청이 제한될 수 있어요.'
}

/** 진행 단계 수정 선택지. 당첨·예비입주자처럼 여러 선택지가 한 단계(stepIndex)를 가리킬 수 있다. */
export interface ProgressOption {
  status: HousingApplicationStatus;
  label: string; // '서류제출 대상'
  stepIndex: number; // 진행 막대 안의 위치
}

/** 진행 단계 수정에서 신청을 끝내는 종료 사유. 고르면 신청 상태가 `CLOSED`가 되고 카드가 내 공고에서 빠진다. */
export type TerminationReason = 'NOT_SELECTED' | 'WITHDRAWN';

/** 내 공고 카드 하나(A22). 진행 중 신청 기록만 최근 등록순으로 온다. */
export interface MyApplication {
  id: string;
  announcementId: string;
  agency: AgencyCode;
  announcementTitle: string;
  statusFlow: StatusFlow;
  summary: string; // '청년 · 일반공급 · 예상 2순위'
  status: HousingApplicationStatus;
  nextSchedule: NextSchedule | null;
  isCorrected: boolean; // 정정공고로 공고 버전이 2개 이상
  multipleApplicationNotice: MultipleApplicationNotice | null;
}

export interface HomeData {
  interestRegions: InterestRegion[];
  announcementSummary: AnnouncementSummary;
  scheduleEvents: ScheduleEvent[];
  myApplications: MyApplication[];
}
