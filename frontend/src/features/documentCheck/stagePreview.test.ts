import { DOCUMENT_STAGE_LABELS } from './checklist';
import {
  findMockApplicationDocuments,
  findMockDocumentDetail,
  getMockDocumentStage,
} from './mocks';

const ID = 'mock-record-1';

describe('서류 단계(명세 B20 「서류 단계」 표)', () => {
  test.each([
    ['SUBMITTED', 'STANDARD', 'APPLY'],
    ['UNKNOWN', 'STANDARD', 'APPLY'],
    ['DOCUMENT_TARGET', 'STANDARD', 'REVIEW'],
    ['SELECTED', 'STANDARD', 'CONTRACT'],
    ['RESERVE', 'STANDARD', 'CONTRACT'],
    ['SELECTED', 'STANDARD_NO_DOC_TARGET', 'REVIEW'],
    ['HOUSING_SELECTED', 'HOUSING_SEARCH', 'CONTRACT'],
    ['CONTRACTED', 'STANDARD', 'AFTER_HOUSING'],
  ] as const)('%s · %s → %s', (status, statusFlow, stage) => {
    expect(getMockDocumentStage({ status, statusFlow })).toBe(stage);
  });

  test('절차를 모르면 STANDARD로 본다', () => {
    expect(getMockDocumentStage({ status: 'SELECTED', statusFlow: null })).toBe('CONTRACT');
  });
});

describe('B20 미리 보기 mock', () => {
  test('서류제출 대상이면 심사 서류를 체크하고 계약 서류를 미리 본다', () => {
    const current = findMockApplicationDocuments(ID, {
      status: 'DOCUMENT_TARGET',
      statusFlow: 'STANDARD',
    });
    expect(current).toMatchObject({ currentStage: 'REVIEW', stage: 'REVIEW', preview: false });
    expect(current.nextStage).toBe('CONTRACT');

    const preview = findMockApplicationDocuments(
      ID,
      { status: 'DOCUMENT_TARGET', statusFlow: 'STANDARD' },
      'CONTRACT',
    );
    expect(preview).toMatchObject({ stage: 'CONTRACT', preview: true });
    expect(preview.groups.flatMap((group) => group.documents.map((item) => item.name))).toEqual(
      expect.arrayContaining(['임대차계약서', '인감증명서']),
    );
  });

  test('당첨으로 바꾸면 계약 서류가 체크 대상이 된다', () => {
    const current = findMockApplicationDocuments(ID, {
      status: 'SELECTED',
      statusFlow: 'STANDARD',
    });
    expect(current).toMatchObject({ currentStage: 'CONTRACT', preview: false, nextStage: null });
    expect(current.totalCount).toBe(2);
  });

  test('신청 완료면 지금 서류가 없고 심사 서류를 미리 본다', () => {
    const current = findMockApplicationDocuments(ID, {
      status: 'SUBMITTED',
      statusFlow: 'STANDARD',
    });
    expect(current).toMatchObject({ currentStage: 'APPLY', totalCount: 0, nextStage: 'REVIEW' });
  });

  test('미리 보기 서류도 상세(B21)를 연다', () => {
    expect(findMockDocumentDetail(ID, 'DR-MOCK-LEASE')).toMatchObject({
      stage: 'CONTRACT',
      name: '임대차계약서',
    });
  });

  test('단계 이름', () => {
    expect(DOCUMENT_STAGE_LABELS.CONTRACT).toBe('계약');
  });
});
