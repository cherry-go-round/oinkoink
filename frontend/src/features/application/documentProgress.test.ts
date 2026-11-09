import type { DocumentProgressResponse } from '@/features/documentCheck/types';

import { getDocumentProgressSummary } from './documentProgress';

describe('목록·상세 서류 준비 n / m(B22)', () => {
  const ready: DocumentProgressResponse = {
    applicationId: '1',
    progress: 'READY',
    stage: 'REVIEW',
    prepared: 1,
    total: 3,
    deadline: null,
  };

  test('지금 단계 대상이 있으면 준비 수와 전체 수를 보인다', () => {
    expect(getDocumentProgressSummary(ready)).toEqual({ prepared: 1, total: 3 });
  });

  test('대상이 없거나 서류 정보가 없으면 숨긴다', () => {
    expect(
      getDocumentProgressSummary({ ...ready, progress: 'NO_TARGETS', prepared: 0, total: 0 }),
    ).toBeNull();
    expect(
      getDocumentProgressSummary({
        ...ready,
        progress: 'DOCUMENT_INFO_MISSING',
        prepared: 0,
        total: 0,
      }),
    ).toBeNull();
  });
});
