// 코드 → 화면 문구. 필터 선택지 순서도 여기서 정한다(Figma 전체 필터 시트 `358:111` 순서).

import type { AgencyCode, NoticeStatusTab, ApplicantTypeCode, SupplyDisplayType } from './types';

export const STATUS_TAB_LABELS: Record<NoticeStatusTab, string> = {
  beforeReceipt: '접수 전',
  receiving: '접수 중',
  closed: '접수 마감',
};

/** 공고 목록 개수 줄 오른쪽 스위치(-797). 정렬 안내 글자가 있던 자리다 */
export const SCRAP_ONLY_LABEL = '스크랩만 보기';

/** 스크랩만 보기를 켰을 때 개수 줄. 상태 탭 이름은 이미 위에 있어 붙이지 않는다 */
export const SCRAP_ONLY_COUNT_PREFIX = '스크랩한 공고 ';

/** 스크랩만 보기 빈 화면(설계 5-4) */
export const SCRAP_ONLY_EMPTY = {
  message: '아직 스크랩한 공고가 없어요',
  description: '관심 있는 공고의 북마크를 눌러\n모아 보세요.',
  filtered: '조건에 맞는 스크랩 공고가 없어요.',
} as const;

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
export const NOTICE_EMPTY_MESSAGES: Record<NoticeStatusTab, { default: string; filtered: string }> =
  {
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

export interface NoticeEmptyCopy {
  message: string;
  /** 제목 아래 안내. 없으면 한 줄만 가운데 둔다 */
  description?: string;
}

interface NoticeEmptyCopyInput {
  statusTab: NoticeStatusTab;
  isScrapOnly: boolean;
  /** 상세 필터(지역 밖 조건)가 하나라도 걸려 있는지 */
  isFiltered: boolean;
  /** 조건을 걸지 않은 내 전체 스크랩 수. 아직 받지 못했으면 null */
  bookmarkTotalCount: number | null;
}

/**
 * 목록이 비었을 때 보일 문구(-797). 스크랩만 보기에서는 「스크랩이 아예 없다」와 「이 조건에만 없다」를
 * 갈라야 하는데, 지금 쪽의 `totalCount`만으로는 알 수 없어 전체 스크랩 수(`bookmarkTotalCount`)로 가른다.
 * 그 값을 아직 받지 못했으면 상세 필터 유무로 어림잡는다.
 */
export function getNoticeEmptyCopy({
  statusTab,
  isScrapOnly,
  isFiltered,
  bookmarkTotalCount,
}: NoticeEmptyCopyInput): NoticeEmptyCopy {
  if (!isScrapOnly) {
    const messages = NOTICE_EMPTY_MESSAGES[statusTab];
    return { message: isFiltered ? messages.filtered : messages.default };
  }
  const hasNoScrapAtAll = bookmarkTotalCount === null ? !isFiltered : bookmarkTotalCount === 0;
  return hasNoScrapAtAll
    ? { message: SCRAP_ONLY_EMPTY.message, description: SCRAP_ONLY_EMPTY.description }
    : { message: SCRAP_ONLY_EMPTY.filtered };
}
