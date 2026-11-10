// 서류 상세(10-1a·10-1b) 화면 값. Figma 07 `1642:1739`·`1642:1766`·`1721:3759` 기준.
// B21은 공고에 적힌 값만 내리므로 그 값은 「공고 기준」, 서류 사전 값은 「일반 안내」로 구분한다.

import type { DocumentDetailResponse, GeneralGuideField, IssueCriteria } from './types';

/** 기준이 공고에 없을 때. 날짜를 만들지 않는다(티켓). */
export const MISSING_CRITERIA_TEXT = '발급 기준일 공고 미기재 — 공급기관 확인 필요';

/** 공고문·게시글 양식으로 직접 작성하는 서류인지. 10-1a로 그린다. */
export function isFormDocument(acquireTypes: string[]): boolean {
  return acquireTypes.includes('NOTICE_FORM') || acquireTypes.includes('POST_FORM');
}

/**
 * 발급 기준일 줄. B21 `text`를 그대로 쓴다. 공고일 기준이면 BE가 이미 날짜를 넣었고,
 * 신청일·제출일 기준은 문구만 있다(「신청일 기준 14일 이내 발급분」).
 */
export function getIssueCriteriaText(criteria: IssueCriteria | null): string {
  if (criteria === null || criteria.missing) {
    return MISSING_CRITERIA_TEXT;
  }
  return criteria.text;
}

export type DetailValueSource = 'NOTICE' | 'GENERAL';

export interface DetailRow {
  label: string;
  value: string;
  /** NOTICE 공고 기준, GENERAL 일반 안내. 기준일이 공고에 없으면 null(칩 없음) */
  source: DetailValueSource | null;
}

const ROW_FIELDS: {
  label: string;
  field: keyof DocumentDetailResponse;
  general?: GeneralGuideField;
}[] = [
  { label: '발급처', field: 'issuer', general: 'issuer' },
  { label: '온라인 발급', field: 'onlineIssue', general: 'onlineIssue' },
  { label: '제출 방법', field: 'submitMethods', general: 'submitMethods' },
  { label: '유의사항', field: 'issueNotes' },
  { label: '준비 기간', field: 'leadTimeNote' },
];

/**
 * 10-1b 행. 공고 값이 있으면 「공고 기준」, 없고 일반 안내가 있으면 「일반 안내」, 둘 다 없으면 행을 숨긴다.
 * 발급 기준일은 늘 둘째 줄에 두고, 공고에 없으면 미기재 문구를 칩 없이 보인다.
 */
export function getDetailRows(detail: DocumentDetailResponse): DetailRow[] {
  const rows: DetailRow[] = [];
  for (const { label, field, general } of ROW_FIELDS) {
    const noticeValue = detail[field];
    const generalValue = general ? detail.generalGuides?.[general] : undefined;
    if (typeof noticeValue === 'string' && noticeValue !== '') {
      rows.push({ label, value: noticeValue, source: 'NOTICE' });
    } else if (generalValue) {
      rows.push({ label, value: generalValue, source: 'GENERAL' });
    }
    if (field === 'issuer') {
      const isMissing = detail.issueCriteria === null || detail.issueCriteria.missing;
      rows.push({
        label: '발급 기준일',
        value: getIssueCriteriaText(detail.issueCriteria),
        source: isMissing ? null : 'NOTICE',
      });
    }
  }
  return rows;
}

/** 작성 요령 항목. 줄마다 하나, 앞의 「•」·「-」는 화면이 다시 붙인다. */
export function getFillRuleItems(fillRules: string | null): string[] {
  if (!fillRules) {
    return [];
  }
  return fillRules
    .split('\n')
    .map((line) => line.replace(/^\s*[•\-·]\s*/, '').trim())
    .filter((line) => line !== '');
}
