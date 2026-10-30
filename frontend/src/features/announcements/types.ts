// 공고 목록 화면이 쓰는 데이터 타입. 지금은 mocks.ts가 채운다.
// 공고 목록 API(S15P31A303-170)가 나오면 이 파일을 응답 타입에 맞춰 바꾸고,
// 화면 컴포넌트는 이 파일의 타입만 바라보게 유지한다.

import type { InterestRegion } from '@/features/home/types';
import type { DateKey } from '@/utils/date';

/** 목록 탭. 홈의 '접수 전'·'접수 중' 칸이 같은 값을 `status` 파라미터로 넘긴다. */
export type AnnouncementStatusTab = 'beforeReceipt' | 'receiving' | 'closed';

/** 공급주체. AI 수집 기관 코드(`Agency`)와 같다. */
export type AgencyCode = 'LH' | 'SH' | 'GH';

/** 신청대상. 신청자 유형 코드(`ApplicantType`) 중 목록 필터에 보이는 것만. */
export type ApplicantTypeCode = 'YOUTH' | 'STUDENT' | 'NEWLYWED' | 'SINGLE_PARENT' | 'ELDERLY';

/**
 * 공급유형(표시 유형). -170의 표시 유형 8개에 맞춘 임시 코드다.
 * TODO(S15P31A303-170): 백엔드 표시 유형 코드가 정해지면 바꾼다.
 */
export type SupplyDisplayType =
  | 'NATIONAL'
  | 'PERMANENT'
  | 'HAPPY'
  | 'INTEGRATED'
  | 'PURCHASE'
  | 'JEONSE_LEASE'
  | 'PUBLIC'
  | 'LONG_JEONSE';

/** 카드 접수일 줄. 일정이 확정되지 않았으면 D-day를 만들지 않고 문구만 보여 준다. */
export type ReceiptSchedule =
  | { kind: 'period'; startDate: DateKey; endDate: DateKey }
  | { kind: 'variesByType' } // 신청자 유형·순위별로 접수일이 다름
  | { kind: 'toBeAnnounced' } // 공고문에 '추후 공지'
  | { kind: 'individualNotice' } // 공고문에 '개별 안내'
  | { kind: 'unknown' }; // 일정을 읽지 못함

/** 카드 배지. 날짜 계산은 서버(지금은 목 데이터)가 하고 화면은 표시만 한다. */
export type AnnouncementBadge =
  | { kind: 'receiptStartsIn'; days: number } // 접수 시작 D-n (2일 이상 전)
  | { kind: 'receiptStartsTomorrow' }
  | { kind: 'closesIn'; days: number } // 마감 D-n
  | { kind: 'closesToday'; time: string } // 'HH:MM'
  | { kind: 'canceled' }
  | { kind: 'corrected' };

/** 지역 하나. 목 데이터의 지역 필터에만 쓴다. district가 null이면 그 시·도 전체. */
export type AnnouncementRegion = InterestRegion;

export interface AnnouncementListItem {
  id: string;
  title: string;
  agency: AgencyCode;
  regionSummary: string; // '서울 강서구 외 2곳', '전국'
  receiptSchedule: ReceiptSchedule;
  badges: AnnouncementBadge[];
  statusTab: AnnouncementStatusTab;
  // 아래는 목 데이터 안에서 필터를 흉내 내는 값이다. API를 연결하면 서버가 거른다.
  regions: AnnouncementRegion[];
  applicantTypes: ApplicantTypeCode[];
  supplyType: SupplyDisplayType;
}

/** 목록 필터. 지역은 홈의 관심 지역을 그대로 쓴다. */
export interface AnnouncementFilters {
  regions: InterestRegion[];
  applicantTypes: ApplicantTypeCode[];
  supplyTypes: SupplyDisplayType[];
  agencies: AgencyCode[];
}
