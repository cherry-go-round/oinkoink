// 신청 기록 등록 목 데이터. mock 모드에서 api/mocks가 이 응답을 돌려준다.
// 검색어로 화면을 고른다: 「제주」 추천 있음 · 「서울」 칸 분기·기록함·재등록 확인 · 「경기」 ② 건너뜀 ·
// 「대구」 취소 공고 · 「실패」 조회 실패 · 그 밖 0건. 기록은 저장하지 않는다.

import { ApiError } from '@/api/apiError';

import type {
  ActiveRecordsResponse,
  ApplicationFormResponse,
  ApplicationNoticeItem,
  ApplicationNoticeSearchResponse,
  PriorityCategoryOption,
  RecordCreatedResponse,
} from './types';

const JEJU_NOTICE: ApplicationNoticeItem = {
  noticeId: 'mock-record-jeju',
  title: '제주 청년 매입임대 예비입주자 모집',
  agency: 'LH',
  region: { nationwide: false, first: { province: '제주', district: '제주시' }, otherCount: 0 },
  noticeDate: '2026-10-02',
  canceled: false,
  recordedCount: 0,
};

const SEOUL_NOTICE: ApplicationNoticeItem = {
  noticeId: 'mock-record-seoul',
  title: '서울 청년 안심주택 입주자 모집',
  agency: 'SH',
  region: { nationwide: false, first: { province: '서울', district: '강서구' }, otherCount: 2 },
  noticeDate: '2026-09-15',
  canceled: false,
  recordedCount: 1,
};

const GYEONGGI_NOTICE: ApplicationNoticeItem = {
  noticeId: 'mock-record-gyeonggi',
  title: '경기 행복주택 입주자 모집',
  agency: 'GH',
  region: { nationwide: false, first: { province: '경기', district: null }, otherCount: 0 },
  noticeDate: '2026-08-20',
  canceled: false,
  recordedCount: 0,
};

const DAEGU_NOTICE: ApplicationNoticeItem = {
  noticeId: 'mock-record-daegu',
  title: '대구 청년 매입임대 입주자 모집',
  agency: 'LH',
  region: null,
  noticeDate: null,
  canceled: true,
  recordedCount: 0,
};

const MOCK_NOTICES = [JEJU_NOTICE, SEOUL_NOTICE, GYEONGGI_NOTICE, DAEGU_NOTICE];

const HIDDEN_FIELD = { inputMode: 'HIDDEN', suggested: null, suggestedBasis: null } as const;
const SELECT_FIELD = { inputMode: 'SELECT', suggested: null, suggestedBasis: null } as const;

function createPriorityOption(
  trackId: string,
  rank: number,
  conditionId: string,
  itemCode: string | null,
  sourceLabel: string,
): PriorityCategoryOption {
  return {
    optionId: `${trackId}:${conditionId}`,
    trackId,
    rank,
    conditionId,
    itemCode,
    sourceLabel,
    regionLabel: null,
    subjectLabel: null,
  };
}

function createJejuPriorityOptions(trackId: string): PriorityCategoryOption[] {
  return [
    createPriorityOption(trackId, 1, 'R-rank1-basic', 'WELFARE_BASIC', '생계·의료·주거급여 수급자'),
    createPriorityOption(trackId, 1, 'R-rank1-single', 'WELFARE_SINGLE_PARENT', '한부모가족'),
    createPriorityOption(trackId, 1, 'R-rank1-near', 'WELFARE_NEAR_POVERTY', '차상위계층'),
    createPriorityOption(trackId, 2, 'R-rank2', null, '본인과 부모의 월평균 소득 100% 이하'),
    createPriorityOption(trackId, 3, 'R-rank3', null, '본인의 월평균 소득 100% 이하'),
  ];
}

const MOCK_FORMS: Record<string, ApplicationFormResponse> = {
  // 추천 있음(신청자 유형)·공급구분 숨김·같은 순위 여럿
  [JEJU_NOTICE.noticeId]: {
    notice: JEJU_NOTICE,
    statusFlow: 'STANDARD',
    tracks: [
      { trackId: 'jeju-youth', applicantType: 'YOUTH', supplyClass: 'GENERAL' },
      { trackId: 'jeju-student', applicantType: 'STUDENT', supplyClass: 'GENERAL' },
      { trackId: 'jeju-seeker', applicantType: 'JOB_SEEKER', supplyClass: 'GENERAL' },
    ],
    fields: {
      applicantType: { inputMode: 'PREFILLED', suggested: 'YOUTH', suggestedBasis: 'ASSESSMENT' },
      supplyClass: HIDDEN_FIELD,
      priorityCategory: SELECT_FIELD,
    },
    priorityCategoryOptions: [
      ...createJejuPriorityOptions('jeju-youth'),
      ...createJejuPriorityOptions('jeju-student'),
      ...createJejuPriorityOptions('jeju-seeker'),
    ],
  },
  // 세 칸 모두 선택·앞 칸에 따라 뒤 칸이 줄어듦·선택지 하나면 자동 선택
  [SEOUL_NOTICE.noticeId]: {
    notice: SEOUL_NOTICE,
    statusFlow: 'STANDARD_NO_DOC_TARGET',
    tracks: [
      { trackId: 'seoul-youth-general', applicantType: 'YOUTH', supplyClass: 'GENERAL' },
      { trackId: 'seoul-youth-priority', applicantType: 'YOUTH', supplyClass: 'PRIORITY' },
      { trackId: 'seoul-newlywed', applicantType: 'NEWLYWED', supplyClass: 'GENERAL' },
    ],
    fields: {
      applicantType: SELECT_FIELD,
      supplyClass: SELECT_FIELD,
      priorityCategory: SELECT_FIELD,
    },
    priorityCategoryOptions: [
      createPriorityOption('seoul-youth-general', 1, 'R1', null, '소득 50% 이하'),
      createPriorityOption('seoul-youth-general', 2, 'R2', null, '소득 100% 이하'),
      createPriorityOption('seoul-youth-priority', 1, 'R1', null, '소득 70% 이하'),
      createPriorityOption('seoul-newlywed', 1, 'R1', null, '소득 100% 이하'),
      createPriorityOption('seoul-newlywed', 2, 'R2', null, '소득 120% 이하'),
    ],
  },
  // 세 칸 모두 숨김 → ② 건너뜀. 물색형
  [GYEONGGI_NOTICE.noticeId]: {
    notice: GYEONGGI_NOTICE,
    statusFlow: 'HOUSING_SEARCH',
    tracks: [{ trackId: 'gyeonggi-youth', applicantType: 'YOUTH', supplyClass: 'GENERAL' }],
    fields: {
      applicantType: HIDDEN_FIELD,
      supplyClass: HIDDEN_FIELD,
      priorityCategory: HIDDEN_FIELD,
    },
    priorityCategoryOptions: [],
  },
  // 공개한 분석 결과가 없는 공고. 신청 구분이 없고 절차도 모른다
  [DAEGU_NOTICE.noticeId]: {
    notice: DAEGU_NOTICE,
    statusFlow: null,
    tracks: [],
    fields: {
      applicantType: HIDDEN_FIELD,
      supplyClass: HIDDEN_FIELD,
      priorityCategory: HIDDEN_FIELD,
    },
    priorityCategoryOptions: [],
  },
};

/** 진행 중 기록. 서울 공고의 「청년 · 일반공급」을 고르면 재등록 확인이 보인다. */
export const mockActiveRecords: ActiveRecordsResponse = {
  asOf: '2026-11-05T09:30:00+09:00',
  items: [
    {
      applicationId: 'mock-record-1',
      noticeId: SEOUL_NOTICE.noticeId,
      statusRecordedAt: '2026-10-25T09:30:00+09:00',
      applicantType: 'YOUTH',
      supplyClass: 'GENERAL',
    },
  ],
};

export const mockRecordCreated: RecordCreatedResponse = { applicationId: 'mock-record-new' };

function isNoticeMatched(notice: ApplicationNoticeItem, keyword: string): boolean {
  const { region } = notice;
  const regionText = region?.first ? `${region.first.province} ${region.first.district ?? ''}` : '';
  return `${notice.title} ${notice.agency} ${regionText}`.includes(keyword);
}

/** B8. 검색어에 「실패」가 있으면 조회 실패를 흉내 낸다. */
export function searchMockApplicationNotices(keyword: string): ApplicationNoticeSearchResponse {
  if (keyword.includes('실패')) {
    throw new ApiError(500, 'INTERNAL_SERVER_ERROR', '공고를 불러오지 못했어요.');
  }
  const items = MOCK_NOTICES.filter((notice) => isNoticeMatched(notice, keyword));
  return { page: 0, size: 20, hasNext: false, totalCount: items.length, items };
}

/** B9. */
export function findMockApplicationForm(noticeId: string): ApplicationFormResponse {
  const form = MOCK_FORMS[noticeId];
  if (!form) {
    throw new ApiError(404, 'NOTICE_NOT_FOUND', '공고를 찾을 수 없어요.');
  }
  return form;
}
