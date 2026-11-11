import type { DocumentProgressResponse } from '@/features/documentCheck/types';

import { getDocumentEntryLabel, getDocumentProgressSummary } from './documentProgress';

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
    expect(getDocumentProgressSummary(ready)).toEqual({ stage: 'REVIEW', prepared: 1, total: 3 });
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

describe('신청 상세 서류 체크 입구 글자(-650)', () => {
  test('서류 제출 단계는 지금처럼 단계 이름 없이 보인다', () => {
    expect(getDocumentEntryLabel({ stage: 'REVIEW', prepared: 2, total: 8 }, true)).toBe(
      '서류 준비 2 / 8',
    );
  });

  test('그 밖의 단계는 단계 이름을 붙인다', () => {
    expect(getDocumentEntryLabel({ stage: 'CONTRACT', prepared: 0, total: 4 }, false)).toBe(
      '계약 서류 준비 0 / 4',
    );
    expect(getDocumentEntryLabel({ stage: 'APPLY', prepared: 1, total: 2 }, false)).toBe(
      '신청 서류 준비 1 / 2',
    );
  });
});
