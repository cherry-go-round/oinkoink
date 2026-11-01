// mock 모드에서 쓰는 경로별 응답 JSON. 백엔드 응답의 `data` 부분만 둔다(껍데기는 client가 씌운다).
// 새 엔드포인트를 mock으로 쓰려면 JSON 파일을 두고 아래 표에 한 줄 더한다.

import selectionMethods from './selection-methods.json';

interface MockRoute {
  method: string;
  /** `:이름` 자리는 아무 값이나 받는다. 예: /notices/:noticeId/selection-methods */
  pattern: string;
  data: unknown;
}

const MOCK_ROUTES: MockRoute[] = [
  { method: 'GET', pattern: '/notices/:noticeId/selection-methods', data: selectionMethods },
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
  return route?.data;
}
