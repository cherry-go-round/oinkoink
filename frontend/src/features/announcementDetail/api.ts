// 공고 상세 데이터를 가져오는 함수. 지금은 목 데이터를 Promise로 돌려준다.
// TODO(S15P31A303-171·179): 같은 반환 타입의 실제 호출로 바꾼다. 화면·훅은 고치지 않는다.
// 실제 API에는 시나리오 인자가 없다. 목 시나리오를 고르는 개발용 값이다.

import { findMockSummary, mockAnalysisScenarios, type MockAnalysisScenarioKey } from './mocks';
import type { AnalysisResponse, AnnouncementSummary } from './types';

/** 공고 상단 요약(공고 상세 API -171 자리). */
export async function getAnnouncementSummary(noticeId: string): Promise<AnnouncementSummary> {
  return findMockSummary(noticeId);
}

/**
 * 내 판정(A1 `GET /me/notices/{noticeId}/analysis`).
 * 실제로는 404 JUDGMENT_NOT_FOUND면 A2 POST로 판정을 실행한다(명세 1.1).
 */
export async function getAnalysis(
  noticeId: string,
  scenario: MockAnalysisScenarioKey,
): Promise<AnalysisResponse> {
  return mockAnalysisScenarios[scenario].analysis;
}
