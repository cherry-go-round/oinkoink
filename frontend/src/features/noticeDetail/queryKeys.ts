// 공고 상세·주택 상세 서버 데이터의 react-query 키. 판정이 바뀌는 저장 뒤에는 noticeDetailKeys.all로 무효화한다.

import type { MockAssessmentScenarioKey } from './mocks';

export const noticeDetailKeys = {
  all: ['noticeDetail'] as const,
  /** A14 공고 요약 전체(스크랩을 바꾸면 다시 받는다) */
  summaries: ['noticeDetail', 'summary'] as const,
  /** A14 공고 요약 */
  summary: (noticeId: string) => ['noticeDetail', 'summary', noticeId] as const,
  /** A1 내 판정과 정정으로 없어진 내 유형 */
  analysis: (noticeId: string, scenario: MockAssessmentScenarioKey) =>
    ['noticeDetail', 'analysis', noticeId, scenario] as const,
  /** A3 모든 경로. 직접 확인 체크(A31·A32)는 같은 규칙이 있는 다른 경로 줄도 바꾸므로 저장 뒤 모두 새로 받는다 */
  allConditions: ['noticeDetail', 'conditions'] as const,
  /** A3 경로별 조건 판정 */
  conditions: (assessmentId: string | null, scenario: MockAssessmentScenarioKey) =>
    ['noticeDetail', 'conditions', assessmentId, scenario] as const,
  /** A4 경로별 예상 순위·가점 */
  ranking: (assessmentId: string | null, scenario: MockAssessmentScenarioKey) =>
    ['noticeDetail', 'ranking', assessmentId, scenario] as const,
  /** A5 선정 방식 */
  selectionMethods: (noticeId: string, scenario: MockAssessmentScenarioKey) =>
    ['noticeDetail', 'selectionMethods', noticeId, scenario] as const,
  /** 공고 정보 탭(공고 정보·원문·첨부) */
  info: (noticeId: string) => ['noticeDetail', 'info', noticeId] as const,
  /** 일정 탭 */
  schedule: (noticeId: string, trackId: string | null) =>
    ['noticeDetail', 'schedule', noticeId, trackId] as const,
  /** 주택 탭 목록 */
  recruitUnits: (noticeId: string, trackId: string | null) =>
    ['noticeDetail', 'housingUnits', noticeId, trackId] as const,
  /** A28 주택 탭 단지 위치 */
  complexes: (noticeId: string) => ['noticeDetail', 'complexes', noticeId] as const,
  /** A30 공고 평면도 */
  floorPlans: (noticeId: string) => ['noticeDetail', 'floorPlans', noticeId] as const,
  /** 주택 상세 */
  recruitUnit: (noticeId: string, recruitUnitId: string, trackId: string | null) =>
    ['noticeDetail', 'housingUnit', noticeId, recruitUnitId, trackId] as const,
  /** A18 주택 상세의 보증금 전환 */
  conversions: (noticeId: string, recruitUnitId: string, trackId: string | null) =>
    ['noticeDetail', 'conversions', noticeId, recruitUnitId, trackId] as const,
};
