// 공고 상세 데이터를 가져오는 함수.
// 기본 시나리오(`ready`)의 A1~A5와 A6은 공통 호출 함수(`@/api/client`)를 거친다.
// mock 모드면 src/api/mocks의 응답이, 실 API 모드(EXPO_PUBLIC_USE_MOCK=false)면 서버 응답이 온다.
// 실제 API에는 시나리오 인자가 없다. 그 밖의 시나리오는 화면 상태를 확인하는 개발용 목 데이터다.
// TODO(S15P31A303-328): 공고 요약도 같은 방식으로 바꾼다.

import { ApiError, requestApi } from '@/api/client';
import { isMockApi } from '@/api/config';

import {
  findMockConditions,
  findMockHousingUnitDetail,
  findMockHousingUnits,
  findMockNoticeInfo,
  findMockNoticeSchedule,
  findMockRanking,
  findMockSelectionMethods,
  findMockSummary,
  mockAnalysisScenarios,
  mockRemovedMyTrackNames,
  type MockAnalysisScenarioKey,
} from './mocks';
import type {
  AnalysisResponse,
  AnnouncementSummary,
  ApplicantType,
  ConditionsResponse,
  HousingUnitDetail,
  HousingUnitList,
  MyTrackRequest,
  MyTrackResponse,
  NoticeInfo,
  NoticeSchedule,
  RankingResponse,
  SelectionMethodsResponse,
} from './types';

// mock 모드에서 A6로 저장한 내 경로(공고 id → 경로 id). 서버 저장을 흉내 내며 앱을 다시 켜면 비워진다.
const savedMyTracks = new Map<string, string>();

/** 공고 상단 요약(공고 상세 API -171 자리). */
export async function getAnnouncementSummary(noticeId: string): Promise<AnnouncementSummary> {
  return findMockSummary(noticeId);
}

/**
 * 주택 탭 목록. 보는 신청 유형에 배정된 주택만 온다. 유형을 모르면 null을 넘긴다.
 * TODO(S15P31A303-328): 공고 상세·임대조건 API(-299)로 바꾼다.
 */
export async function listHousingUnits(
  noticeId: string,
  applicantType: ApplicantType | null,
): Promise<HousingUnitList> {
  return findMockHousingUnits(noticeId, applicantType);
}

/** 주택 상세(주택형별 임대조건·보증금 전환 기준). TODO(S15P31A303-328·345): -299·-250 API로 바꾼다. */
export async function getHousingUnit(noticeId: string, unitId: string): Promise<HousingUnitDetail> {
  return findMockHousingUnitDetail(noticeId, unitId);
}

/** 공고 정보 탭의 공고 정보·원문·첨부. TODO(S15P31A303-347): 공고 상세(-299)·첨부(-301) API로 바꾼다. */
export async function getNoticeInfo(noticeId: string): Promise<NoticeInfo> {
  return findMockNoticeInfo(noticeId);
}

/**
 * 일정·서류 탭의 공고 일정·서류 미리보기.
 * TODO(S15P31A303-346): 일정은 공고 상세 API(-299)로 바꾼다. 신청 전 공고 기준 서류 API는 아직 없다.
 */
export async function getNoticeSchedule(noticeId: string): Promise<NoticeSchedule> {
  return findMockNoticeSchedule(noticeId);
}

/**
 * 내 판정(A1 `GET /me/notices/{noticeId}/assessment`).
 * 404 ASSESSMENT_NOT_FOUND면 A2 `POST` 같은 경로로 판정을 한 번 실행하고 그 결과를 쓴다(명세 1.1).
 */
export async function getAnalysis(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<AnalysisResponse> {
  if (scenario !== 'ready') {
    return applyMockMyTrack(noticeId, mockAnalysisScenarios[scenario].analysis);
  }
  const path = `/me/notices/${encodeURIComponent(noticeId)}/assessment`;
  let analysis: AnalysisResponse;
  try {
    analysis = await requestApi<AnalysisResponse>('GET', path);
  } catch (error) {
    if (!(
      error instanceof ApiError &&
      error.status === 404 &&
      error.code === 'ASSESSMENT_NOT_FOUND'
    )) {
      throw error;
    }
    analysis = await requestApi<AnalysisResponse>('POST', path);
  }
  return isMockApi ? applyMockMyTrack(noticeId, analysis) : analysis;
}

/** 목: A6로 저장한 경로가 응답에 있으면 서버처럼 `defaultTrack`·`isMyTrack`에 반영한다. */
function applyMockMyTrack(noticeId: string, analysis: AnalysisResponse): AnalysisResponse {
  const savedTrackId = savedMyTracks.get(noticeId);
  if (!savedTrackId || !analysis.tracks.some((track) => track.trackId === savedTrackId)) {
    return analysis;
  }
  return {
    ...analysis,
    defaultTrack: { trackId: savedTrackId, source: 'MY_TRACK' },
    tracks: analysis.tracks.map((track) => ({
      ...track,
      isMyTrack: track.trackId === savedTrackId,
    })),
  };
}

/**
 * 내 신청 경로 지정(A6 `PUT /me/notices/{noticeId}/my-track`).
 * 정정으로 경로가 사라졌으면 409 `TRACK_NOT_AVAILABLE`로 실패한다(명세 Reference · 오류 코드).
 */
export async function updateMyTrack(
  noticeId: string,
  request: MyTrackRequest,
): Promise<MyTrackResponse> {
  const response = await requestApi<MyTrackResponse>(
    'PUT',
    `/me/notices/${encodeURIComponent(noticeId)}/my-track`,
    { body: request },
  );
  if (isMockApi) {
    savedMyTracks.set(noticeId, response.trackId);
  }
  return response;
}

/**
 * 정정으로 없어진 내 경로 이름. 없으면 null.
 * TODO(백엔드 질문): A1에 칸이 생기면 이 함수를 지우고 응답 값을 쓴다.
 */
export async function getRemovedMyTrackName(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<string | null> {
  if (savedMyTracks.has(noticeId)) {
    return null;
  }
  return mockRemovedMyTrackNames[scenario] ?? null;
}

/** 보는 경로의 조건별 판정(A3 `GET /me/assessments/{assessmentId}/conditions`). */
export async function getConditions(
  assessmentId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<ConditionsResponse> {
  if (scenario === 'ready') {
    return requestApi<ConditionsResponse>(
      'GET',
      `/me/assessments/${encodeURIComponent(assessmentId)}/conditions`,
    );
  }
  return findMockConditions(assessmentId, scenario);
}

/** 보는 경로의 예상 순위·가점(A4 `GET /me/assessments/{assessmentId}/ranking`). */
export async function getRanking(
  assessmentId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<RankingResponse> {
  if (scenario === 'ready') {
    return requestApi<RankingResponse>(
      'GET',
      `/me/assessments/${encodeURIComponent(assessmentId)}/ranking`,
    );
  }
  return findMockRanking(assessmentId, scenario);
}

/**
 * 공고의 선정 방식(A5 `GET /notices/{noticeId}/selection-methods`). 로그인 없이 부른다.
 * 기본 시나리오는 공통 호출 함수로 부르고(mock JSON ↔ 실 API), 개발용 시나리오만 TS 목 데이터를 쓴다.
 */
export async function getSelectionMethods(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<SelectionMethodsResponse> {
  if (scenario === 'ready') {
    return requestApi<SelectionMethodsResponse>(
      'GET',
      `/notices/${encodeURIComponent(noticeId)}/selection-methods`,
    );
  }
  return findMockSelectionMethods(noticeId, scenario);
}
