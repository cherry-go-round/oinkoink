// 홈 화면이 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// Home 화면 API(S15P31A303-247) 등이 나오면 이 파일을 응답 타입에 맞춰 바꾸고,
// 화면 컴포넌트는 이 파일의 타입만 바라보게 유지한다.

import type { DateKey } from '@/utils/date';

export type AgencyCode = 'LH' | 'SH' | 'GH' | 'iH';

/** 공급 방식. 진행 단계 구성이 다르다. */
export type SupplyType =
  | 'complex' // 단지형·호별형: 신청 완료 → 서류제출 대상 → 당첨·예비 → 계약 완료
  | 'search' // 물색형: 신청 완료 → 입주대상자 선정 → 계약 완료
  | 'waitlist'; // 대기자 모집: 신청 완료 → 입주 대기 → 계약 완료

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

/** 내게 맞는 공고 3칸. */
export interface AnnouncementSummary {
  beforeReceiptCount: number; // 접수 전
  receivingCount: number; // 접수 중
  supplyPlanCount: number; // 공급계획
  supplyPlanBaseMonth: number; // 공급계획 기준 월. '10월 기준'
}

/** 공고 일정 달력의 일정 하나. */
export interface ScheduleEvent {
  id: string;
  date: DateKey;
  label: string; // '접수 마감'
  announcementId: string;
  announcementTitle: string;
  isScrapped: boolean;
}

/** 카드의 다음 일정. 확정 날짜는 'MM.DD · D-n', 미정이면 안내 문구만 보인다. */
export type NextSchedule =
  | { type: 'dated'; label: string; date: DateKey } // '서류 제출 마감' + 10.30 · D-2
  | { type: 'message'; message: string }; // '추후 공지', '계약 일정은 개별 안내예요'

export interface DuplicateApplicationNotice {
  message: string; // '서류 제출 시 다른 공고 신청이 제한될 수 있어요.'
}

/** 진행 단계 수정 선택지. 당첨·예비입주자처럼 여러 선택지가 한 단계(stepIndex)를 가리킬 수 있다. */
export interface ProgressOption {
  key: string; // 'documentTarget', 'contractCompleted'
  label: string; // '서류제출 대상'
  stepIndex: number; // steps 안의 위치
}

/** 진행 단계 수정에서 신청을 끝내는 선택지. 고르면 카드가 내 공고에서 빠진다. */
export type ProgressEndKey = 'notSelected' | 'canceled';

/** 계약 완료 선택지의 key. 이 단계면 카드가 축하 안내로 바뀐다. */
export const CONTRACT_COMPLETED_KEY = 'contractCompleted';

/** 내 공고 카드 하나. 진행 중 신청만 최근 등록순으로 온다. */
export interface MyApplication {
  id: string;
  announcementId: string;
  agency: AgencyCode;
  announcementTitle: string;
  supplyType: SupplyType;
  summary: string; // '청년 · 일반공급 · 예상 2순위'
  steps: string[]; // 진행 막대 아래 이름
  progressOptions: ProgressOption[];
  progressKey: string; // 지금 선택된 progressOptions의 key
  nextSchedule: NextSchedule | null;
  isCorrected: boolean; // 정정 공고
  duplicateNotice: DuplicateApplicationNotice | null;
}

export interface HomeData {
  interestRegions: InterestRegion[];
  announcementSummary: AnnouncementSummary;
  scheduleEvents: ScheduleEvent[];
  myApplications: MyApplication[];
}
