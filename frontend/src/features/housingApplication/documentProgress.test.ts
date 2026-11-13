import type { DocumentProgressResponse } from '@/features/documentCheck/types';

import {
  getDocumentCountText,
  getDocumentEntryLabel,
  getDocumentProgressSummary,
} from './documentProgress';

describe('목록·상세 서류 준비 n / m(B22)', () => {
  const ready: DocumentProgressResponse = {
    applicationId: '1',
    progress: 'READY',
    stage: 'REVIEW',
    prepared: 1,
    total: 3,
    conditionalCount: 2,
    deadline: null,
  };

  test('지금 단계 대상이 있으면 준비 수와 전체 수를 보인다', () => {
    expect(getDocumentProgressSummary(ready)).toEqual({
      stage: 'REVIEW',
      prepared: 1,
      total: 3,
      conditionalCount: 2,
    });
  });

  test('해당자 서류만 있어 세는 대상이 0이어도 보인다(-649)', () => {
    expect(getDocumentProgressSummary({ ...ready, prepared: 0, total: 0 })).toEqual({
      stage: 'REVIEW',
      prepared: 0,
      total: 0,
      conditionalCount: 2,
    });
  });

  test('서류가 없거나 서류 정보가 없으면 숨긴다', () => {
    expect(
      getDocumentProgressSummary({
        ...ready,
        progress: 'NO_TARGETS',
        prepared: 0,
        total: 0,
        conditionalCount: 0,
      }),
    ).toBeNull();
    expect(
      getDocumentProgressSummary({
        ...ready,
        progress: 'DOCUMENT_INFO_MISSING',
        prepared: 0,
        total: 0,
        conditionalCount: 0,
      }),
    ).toBeNull();
  });
});

describe('서류 준비 글자(-649)', () => {
  test('세는 대상이 있으면 준비 수를 보인다', () => {
    expect(
      getDocumentCountText({ stage: 'REVIEW', prepared: 2, total: 8, conditionalCount: 3 }),
    ).toBe('서류 준비 2 / 8');
  });

  test('세는 대상이 없으면 해당자 서류 수를 보인다', () => {
    expect(
      getDocumentCountText({ stage: 'REVIEW', prepared: 0, total: 0, conditionalCount: 1 }),
    ).toBe('해당하면 내는 서류 1개');
  });
});

describe('신청 상세 서류 체크 입구 글자(-650)', () => {
  test('서류 제출 단계는 지금처럼 단계 이름 없이 보인다', () => {
    expect(
      getDocumentEntryLabel({ stage: 'REVIEW', prepared: 2, total: 8, conditionalCount: 0 }, true),
    ).toBe('서류 준비 2 / 8');
  });

  test('그 밖의 단계는 단계 이름을 붙인다', () => {
    expect(
      getDocumentEntryLabel(
        { stage: 'CONTRACT', prepared: 0, total: 4, conditionalCount: 0 },
        false,
      ),
    ).toBe('계약 서류 준비 0 / 4');
    expect(
      getDocumentEntryLabel({ stage: 'APPLY', prepared: 1, total: 2, conditionalCount: 0 }, false),
    ).toBe('신청 서류 준비 1 / 2');
  });

  test('해당자 서류만 있으면 해당자 서류 수를 보인다(-649)', () => {
    expect(
      getDocumentEntryLabel({ stage: 'REVIEW', prepared: 0, total: 0, conditionalCount: 1 }, true),
    ).toBe('해당하면 내는 서류 1개');
    expect(
      getDocumentEntryLabel(
        { stage: 'CONTRACT', prepared: 0, total: 0, conditionalCount: 2 },
        false,
      ),
    ).toBe('계약 · 해당하면 내는 서류 2개');
  });
});
