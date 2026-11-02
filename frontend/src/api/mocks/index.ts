// mock 모드에서 쓰는 경로별 응답. 백엔드 응답의 `data` 부분만 둔다(껍데기는 client가 씌운다).
// 새 엔드포인트를 mock으로 쓰려면 JSON 파일(또는 응답을 만드는 함수)을 두고 아래 표에 한 줄 더한다.

import { findMockConditions, mockAnalysisScenarios } from '@/features/announcementDetail/mocks';

import selectionMethods from './selection-methods.json';

interface MockRoute {
  method: string;
  /** `:이름` 자리는 아무 값이나 받는다. 예: /notices/:noticeId/selection-methods */
  pattern: string;
  /** 응답. 경로 값마다 응답이 다르면 `:이름` 값을 받아 응답을 만드는 함수로 둔다. */
  data: unknown | ((params: Record<string, string>) => unknown);
}

// 공고 상세 A1·A2·A3는 화면 목 데이터(features/announcementDetail/mocks.ts)의 기본 시나리오를 그대로 쓴다.
const MOCK_ROUTES: MockRoute[] = [
  { method: 'GET', pattern: '/notices/:noticeId/selection-methods', data: selectionMethods },
  {
    method: 'GET',
    pattern: '/me/notices/:noticeId/analysis',
    data: mockAnalysisScenarios.ready.analysis,
  },
  {
    method: 'POST',
    pattern: '/me/notices/:noticeId/analysis',
    data: mockAnalysisScenarios.ready.analysis,
  },
  {
    method: 'GET',
    pattern: '/me/evaluations/:evaluationId/conditions',
    data: ({ evaluationId }: Record<string, string>) => findMockConditions(evaluationId, 'ready'),
  },
];

/** 경로에 맞는 mock 응답. 없으면 undefined. */
export function findMockResponse(method: string, path: string): unknown {
  const pathParts = path.split('?')[0].split('/');
  const route = MOCK_ROUTES.find((candidate) => {
    const patternParts = candidate.pattern.split('/');
    return (
      candidate.method === method &&
      patternParts.length === pathParts.length &&
      patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index])
    );
  });
  if (!route) {
    return undefined;
  }
  if (typeof route.data !== 'function') {
    return route.data;
  }
  const params: Record<string, string> = {};
  route.pattern.split('/').forEach((part, index) => {
    if (part.startsWith(':')) {
      params[part.slice(1)] = decodeURIComponent(pathParts[index]);
    }
  });
  return route.data(params);
}
