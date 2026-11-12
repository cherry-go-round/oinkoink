// 코드 → 화면 문구. 필터 선택지 순서도 여기서 정한다(Figma 전체 필터 시트 `358:111` 순서).

import type {
  AgencyCode,
  AnnouncementStatusTab,
  ApplicantTypeCode,
  SupplyDisplayType,
} from './types';

export const STATUS_TAB_LABELS: Record<AnnouncementStatusTab, string> = {
  beforeReceipt: '접수 전',
  receiving: '접수 중',
  closed: '접수 마감',
};

/** 탭별 고정 정렬. -170 정렬 규칙과 같다. */
export const SORT_LABELS: Record<AnnouncementStatusTab, string> = {
  beforeReceipt: '접수 시작 임박순',
  receiving: '마감 임박순',
  closed: '최근 마감순',
};

export const APPLICANT_TYPE_LABELS: Record<ApplicantTypeCode, string> = {
  YOUTH: '청년',
  STUDENT: '대학생',
  JOB_SEEKER: '취업준비생',
  NEWLYWED: '신혼부부',
  SINGLE_PARENT: '한부모',
  ELDERLY: '고령자',
};

export const SUPPLY_TYPE_LABELS: Record<SupplyDisplayType, string> = {
  NATIONAL: '국민임대',
  PERMANENT: '영구임대',
  HAPPY: '행복주택',
  INTEGRATED: '통합공공임대',
  PURCHASE: '매입임대',
  JEONSE_LEASE: '전세임대',
  PUBLIC: '공공임대',
  LONG_JEONSE: '장기전세',
};

export const AGENCY_LABELS: Record<AgencyCode, string> = {
  LH: 'LH',
  SH: 'SH',
  GH: 'GH',
};

/** 칩 시트 제목(-708). 칩 글자와 같다. */
export const FILTER_GROUP_TITLES = {
  applicant: '신청대상',
  supply: '공급유형',
  agency: '공급주체',
} as const;

/** 필터 항목 이름 옆 안내(Figma 11/12). */
export const FILTER_MULTI_SELECT_HINT = '중복 선택 가능';

/** 공고 목록 빈 화면 문구(Figma 공고 목록 11/12). Figma에 없는 칸은 같은 형식으로 맞췄다(-707). */
export const NOTICE_EMPTY_MESSAGES: Record<
  AnnouncementStatusTab,
  { default: string; filtered: string }
> = {
  beforeReceipt: {
    default: '접수 예정인 공고가 없어요.',
    filtered: '조건에 맞는 접수 예정 공고가 없어요.',
  },
  receiving: {
    default: '접수 중인 공고가 없어요.',
    filtered: '조건에 맞는 접수 중 공고가 없어요.',
  },
  closed: {
    default: '접수 마감된 공고가 없어요.',
    filtered: '조건에 맞는 마감 공고가 없어요.',
  },
};
