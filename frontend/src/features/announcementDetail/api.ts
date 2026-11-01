// 공고 상세 데이터를 가져오는 함수. 지금은 대부분 목 데이터를 Promise로 돌려준다.
// A5 선정 방식은 공통 호출 함수(`@/api/client`)를 거친다. mock 모드면 src/api/mocks의 JSON이 온다.
// TODO(S15P31A303-171·179): 같은 반환 타입의 실제 호출로 바꾼다. 화면·훅은 고치지 않는다.
// 실제 API에는 시나리오 인자가 없다. 목 시나리오를 고르는 개발용 값이다.

import { requestApi } from '@/api/client';

import {
  findMockConditions,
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
  ConditionsResponse,
  MyTrackRequest,
  MyTrackResponse,
  RankingResponse,
  SelectionMethodsResponse,
} from './types';

// A6로 저장한 내 경로(공고 id → 경로 id). 서버 저장을 흉내 내며 앱을 다시 켜면 비워진다.
const savedMyTracks = new Map<string, string>();

/** 공고 상단 요약(공고 상세 API -171 자리). */
export async function getAnnouncementSummary(noticeId: string): Promise<AnnouncementSummary> {
  return findMockSummary(noticeId);
}

/**
 * 내 판정(A1 `GET /me/notices/{noticeId}/analysis`).
 * 실제로는 404 JUDGMENT_NOT_FOUND면 A2 POST로 판정을 실행한다(명세 1.1).
 * 목: A6로 저장한 경로가 응답에 있으면 서버처럼 `defaultTrack`·`isMyTrack`에 반영한다.
 */
export async function getAnalysis(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<AnalysisResponse> {
  const analysis: AnalysisResponse = mockAnalysisScenarios[scenario].analysis;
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

/** 내 신청 경로 지정(A6 `PUT /me/notices/{noticeId}/my-track`). */
export async function updateMyTrack(
  noticeId: string,
  request: MyTrackRequest,
): Promise<MyTrackResponse> {
  savedMyTracks.set(noticeId, request.trackId);
  return { trackId: request.trackId, isMyTrack: true };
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

/** 보는 경로의 조건별 판정(A3 `GET /me/evaluations/{evaluationId}/conditions`). */
export async function getConditions(
  evaluationId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<ConditionsResponse> {
  return findMockConditions(evaluationId, scenario);
}

/** 보는 경로의 예상 순위·가점(A4 `GET /me/evaluations/{evaluationId}/ranking`). */
export async function getRanking(
  evaluationId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<RankingResponse> {
  return findMockRanking(evaluationId, scenario);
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
