import {
  getDetailRows,
  getFillRuleItems,
  getFormDetailRows,
  isFormDocument,
} from './documentDetail';
import { findMockDocumentDetail } from './mocks';
import type { DocumentDetailResponse } from './types';

/** 기준이 공고에 없을 때의 문구 */
const MISSING_CRITERIA_TEXT = '발급 기준일 공고 미기재 — 공급기관 확인 필요';

const base: DocumentDetailResponse = {
  requirementId: 'DR-1',
  stage: 'REVIEW',
  name: '소득금액증명',
  acquireTypes: ['EXTERNAL_ISSUE'],
  myMyAvailable: false,
  sourceUrl: null,
  issuer: '홈택스·세무서',
  issueCriteria: {
    anchor: 'APPLY_DATE',
    windowKind: 'WITHIN_DAYS',
    days: 14,
    issuedFrom: null,
    text: '신청일 기준 14일 이내 발급분',
    missing: false,
  },
  onlineIssue: null,
  fillRules: null,
  submitMethods: '청약플러스 온라인 업로드',
  issueNotes: null,
  leadTimeNote: null,
  disqualifyNotes: null,
  evidenceClauseIds: [],
  formFile: null,
};

describe('발급 기준일', () => {
  function getCriteriaValue(detail: DocumentDetailResponse): string | undefined {
    return getDetailRows(detail).find((row) => row.label === '발급 기준일')?.value;
  }

  test('신청일 기준은 문구 그대로이고 날짜를 만들지 않는다', () => {
    const text = getCriteriaValue(base);
    expect(text).toBe('신청일 기준 14일 이내 발급분');
    expect(text).not.toMatch(/d{4}.d{2}.d{2}/);
  });

  test('기준이 없거나 미기재면 공급기관 확인 문구', () => {
    expect(getCriteriaValue({ ...base, issueCriteria: null })).toBe(MISSING_CRITERIA_TEXT);
    expect(
      getCriteriaValue({
        ...base,
        issueCriteria: { ...base.issueCriteria!, missing: true, text: '' },
      }),
    ).toBe(MISSING_CRITERIA_TEXT);
  });
});

describe('10-1b 행', () => {
  test('공고 값은 공고 기준, 서류 사전 값은 일반 안내, 둘 다 없으면 숨긴다', () => {
    const rows = getDetailRows({
      ...base,
      generalGuides: { onlineIssue: '홈택스에서 바로 발급 가능' },
    });
    expect(rows).toEqual([
      { label: '발급처', value: '홈택스·세무서', source: 'NOTICE' },
      { label: '발급 기준일', value: '신청일 기준 14일 이내 발급분', source: 'NOTICE' },
      { label: '온라인 발급', value: '홈택스에서 바로 발급 가능', source: 'GENERAL' },
      { label: '제출 방법', value: '청약플러스 온라인 업로드', source: 'NOTICE' },
    ]);
  });

  test('공고 값이 있으면 일반 안내보다 먼저다', () => {
    const rows = getDetailRows({
      ...base,
      onlineIssue: '정부24 온라인 발급',
      generalGuides: { onlineIssue: '홈택스에서 바로 발급 가능' },
    });
    expect(rows.find((row) => row.label === '온라인 발급')).toEqual({
      label: '온라인 발급',
      value: '정부24 온라인 발급',
      source: 'NOTICE',
    });
  });

  test('기준일이 공고에 없으면 칩 없이 미기재 문구', () => {
    const rows = getDetailRows({ ...base, issueCriteria: null });
    expect(rows.find((row) => row.label === '발급 기준일')).toEqual({
      label: '발급 기준일',
      value: MISSING_CRITERIA_TEXT,
      source: null,
    });
  });

  test('도장·신분증·온라인 동의처럼 떼지 않는 서류는 기준일 줄을 숨긴다(-630)', () => {
    const missing = { ...base.issueCriteria!, missing: true, text: MISSING_CRITERIA_TEXT };
    for (const acquireTypes of [['SELF'], ['ONLINE_SIGN']]) {
      const rows = getDetailRows({ ...base, acquireTypes, issueCriteria: missing });
      expect(rows.map((row) => row.label)).not.toContain('발급 기준일');
    }
    for (const acquireTypes of [['EXTERNAL_ISSUE'], ['MYMY']]) {
      const rows = getDetailRows({ ...base, acquireTypes, issueCriteria: missing });
      expect(rows.map((row) => row.label)).toContain('발급 기준일');
    }
  });
});

describe('10-1a', () => {
  test('양식 서류는 제출 방법만 행으로 보이고, 없으면 행이 없다(-630)', () => {
    const form = { ...base, acquireTypes: ['NOTICE_FORM', 'ONLINE_SIGN'] };
    expect(getFormDetailRows(form)).toEqual([
      { label: '제출 방법', value: '청약플러스 온라인 업로드', source: 'NOTICE' },
    ]);
    expect(getFormDetailRows({ ...form, submitMethods: null })).toEqual([]);
  });

  test('공고문·게시 양식이면 양식 서류다', () => {
    expect(isFormDocument(['NOTICE_FORM'])).toBe(true);
    expect(isFormDocument(['POST_FORM'])).toBe(true);
    expect(isFormDocument(['EXTERNAL_ISSUE', 'MYMY'])).toBe(false);
  });

  test('작성 요령은 줄마다 한 항목이고 앞 기호를 뗀다', () => {
    expect(getFillRuleItems('• 모든 동의란에 체크해요\n- 각자 서명해요\n\n')).toEqual([
      '모든 동의란에 체크해요',
      '각자 서명해요',
    ]);
    expect(getFillRuleItems(null)).toEqual([]);
  });
});

describe('B21 mock', () => {
  test('완료 기준 서류: 신청일 기준·일반 안내·실격 사유', () => {
    expect(
      findMockDocumentDetail('mock-record-1', 'DR-MOCK-FAMILY').issueCriteria?.issuedFrom,
    ).toBe(null);
    const livelihood = findMockDocumentDetail('mock-record-1', 'DR-MOCK-BASIC-LIVELIHOOD');
    expect(livelihood.generalGuides?.onlineIssue).toBeTruthy();
    expect(livelihood.disqualifyNotes).toBeTruthy();
  });

  test('목록에 없는 서류는 404', () => {
    expect(() => findMockDocumentDetail('mock-record-1', 'DR-NONE')).toThrow();
  });
});
