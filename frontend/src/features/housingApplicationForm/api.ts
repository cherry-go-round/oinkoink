// 신청 기록 등록 B2·B8~B11. 공통 호출 함수를 거치므로 mock 모드면 mocks.ts가 답한다.
// 등록(B10·B11)은 ③ 선택을 서버의 `status`·`terminationReason`으로 바꿔 보낸다(-310 계약).

import { requestApi } from '@/api/client';

import { getRecordStatusFields } from './flow';

import type {
  ActiveRecordItem,
  ActiveRecordsResponse,
  ApplicationFormResponse,
  ApplicationNoticeSearchResponse,
  LinkedRecordInput,
  ManualRecordInput,
  RecordCreatedResponse,
} from './types';

/** 한 번에 받는 검색 결과 수(명세 기본·최대). */
const SEARCH_PAGE_SIZE = 20;

/** B8. 마감·취소 공고까지 찾는다. */
export function searchApplicationNotices(
  keyword: string,
): Promise<ApplicationNoticeSearchResponse> {
  return requestApi<ApplicationNoticeSearchResponse>(
    'GET',
    '/me/housing-applications/notice-search',
    { query: { q: keyword, page: 0, size: SEARCH_PAGE_SIZE } },
  );
}

/** B9. ② 칸·선택지와 ③에 쓸 `statusFlow`를 한 번에 받는다. */
export function getApplicationForm(noticeId: string): Promise<ApplicationFormResponse> {
  return requestApi<ApplicationFormResponse>(
    'GET',
    `/me/notices/${encodeURIComponent(noticeId)}/housing-application-form`,
  );
}

/** B2 진행 중 기록. ④ 중복 안내와 재등록 확인에 쓴다. */
export async function listActiveRecords(): Promise<ActiveRecordItem[]> {
  const response = await requestApi<ActiveRecordsResponse>('GET', '/me/housing-applications', {
    query: { scope: 'ACTIVE' },
  });
  return response.items;
}

/** B10 공고 연결 등록. */
export function createLinkedRecord(input: LinkedRecordInput): Promise<RecordCreatedResponse> {
  return requestApi<RecordCreatedResponse>('POST', '/me/housing-applications', {
    body: {
      noticeId: input.noticeId,
      answers: input.answers,
      ...getRecordStatusFields(input.statusChoice),
    },
  });
}

/** B11 직접 입력 등록. */
export function createManualRecord(input: ManualRecordInput): Promise<RecordCreatedResponse> {
  return requestApi<RecordCreatedResponse>('POST', '/me/housing-applications/manual', {
    body: {
      name: input.name,
      agency: input.agency,
      url: input.url,
      ...getRecordStatusFields(input.statusChoice),
    },
  });
}
