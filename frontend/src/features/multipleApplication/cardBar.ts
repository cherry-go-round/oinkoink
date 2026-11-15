// 신청 관리 진행 중 카드의 중복신청 안내 한 줄과 안내 시트 문장(Figma 08 세 탭 확정 `2478:2638`, -795).
// 모양은 제한 종류가 아니라 꼬리표(label) 셋으로 나눈다.
// - 앞으로 영향·지금 제한: 연한 붉은 바 → 누르면 안내 시트(어떤 유형을 언제까지 신청할 수 없는지)
// - 상태 확인: 연한 남색 줄 → 누르면 진행 단계 바꾸기
// 문장을 만들지 못하는 안내는 기존 카드 문장(wording.ts)을 한 줄로 쓰고, 그것도 없으면 줄을 숨긴다.

import type { DateKey } from '@/utils/date';

import type { MultipleApplicationNotice } from './types';
import { getNoticeLine } from './wording';

/** warning 붉은 바, check 남색 줄 */
export type NoticeBarTone = 'warning' | 'check';

export interface NoticeBar {
  applicationId: string;
  tone: NoticeBarTone;
  /** 두 줄로 끊어 보이는 문장. 끊을 자리가 없으면 한 줄 */
  lines: string[];
  /** 굵게 보일 첫 줄 수. 상태 확인은 첫 줄을 굵게 한다 */
  boldLineCount: number;
  /** 안내 시트에 그대로 넘기는 원본 */
  notice: MultipleApplicationNotice;
}

/** 서류를 내면 막히는 기록 하나의 제한. 문장을 따로 둔다 */
const RECORD_RESTRICTION_CODES = ['DOC_SUBMITTED', 'RESERVE_HOLD'];

/** '12월 14일'. 날짜가 없으면 null */
function formatMonthDay(date: DateKey | null): string | null {
  if (!date) {
    return null;
  }
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/** 이름이 하나면 「다른 청년 매입임대에」, 여럿이거나 없으면 「같은 유형의 다른 공고에」 */
function getOtherTypeText(sameTypeNames: readonly string[]): string {
  return sameTypeNames.length === 1 ? `다른 ${sameTypeNames[0]}에` : '같은 유형의 다른 공고에';
}

function getWarningLines(notice: MultipleApplicationNotice): string[] | null {
  if (!RECORD_RESTRICTION_CODES.includes(notice.restrictionCode)) {
    return null;
  }
  const other = getOtherTypeText(notice.sameTypeNames);
  switch (notice.wording) {
    case 'WILL_RESTRICT':
      return ['서류를 내면', `${other} 신청할 수 없어요`];
    case 'MAY_RESTRICT':
      return [`서류를 내면 ${other}`, '신청하지 못할 수 있어요'];
    case 'RESTRICTED':
      return ['현재 같은 유형의 다른 공고에', '신청할 수 없어요'];
    case 'MAY_BE_RESTRICTED':
      return ['현재 같은 유형의 다른 공고에', '신청하지 못할 수 있어요'];
    default:
      return null;
  }
}

/** 안내 한 건 → 카드 한 줄. 그리지 못하면 null. */
export function getNoticeBar(notice: MultipleApplicationNotice): NoticeBar | null {
  const base = { applicationId: notice.applicationId, notice };
  if (notice.label === 'STATUS_CHECK') {
    // 상태를 알아야 판단할 수 있는 안내는 문장 하나로 눈길을 끌고 상태 등록으로 보낸다(11/15 결정).
    return getNoticeLine(notice, 'card') === null
      ? null
      : {
          ...base,
          tone: 'check',
          lines: ['중복 신청이면 당첨돼도 취소될 수 있어요', '상태를 등록하고 확인해 보세요'],
          boldLineCount: 1,
        };
  }
  const lines = getWarningLines(notice);
  if (lines) {
    return { ...base, tone: 'warning', lines, boldLineCount: 0 };
  }
  const fallback = getNoticeLine(notice, 'card');
  return fallback
    ? { ...base, tone: 'warning', lines: [fallback.message], boldLineCount: 0 }
    : null;
}

/** 카드마다 그릴 수 있는 첫 안내(B15 순서). 기록 id → 줄. */
export function getNoticeBarsByApplication(
  notices: readonly MultipleApplicationNotice[],
): Map<string, NoticeBar> {
  const bars = new Map<string, NoticeBar>();
  for (const notice of notices) {
    if (bars.has(notice.applicationId)) {
      continue;
    }
    const bar = getNoticeBar(notice);
    if (bar) {
      bars.set(notice.applicationId, bar);
    }
  }
  return bars;
}

/** 시트 본문의 한 조각. bold면 굵게 */
export interface SheetTextPart {
  text: string;
  isBold: boolean;
}

export interface NoticeSheetContent {
  title: string;
  body: SheetTextPart[];
  /** 신청할 수 없는 유형. 이름이 없으면 null(줄을 숨긴다) */
  typeText: string | null;
  /** 다시 신청할 수 있는 때. 정할 수 없으면 null */
  reopenText: string | null;
  /** 확인한 공고문 줄 글자 */
  sourceText: string;
  /** 지역 범위가 있는 조항이면 덧붙이는 안내 */
  regionNote: string | null;
}

/** 제한이 풀리는 때. 「12월 14일 당첨자 발표 전까지」처럼 앞에 날짜를 둔다. 날짜는 굵게 보인다. */
function getUntilParts(notice: MultipleApplicationNotice): SheetTextPart[] | null {
  const date = formatMonthDay(notice.releaseDate);
  const withDate = (rest: string): SheetTextPart[] =>
    date
      ? [
          { text: date, isBold: true },
          { text: ` ${rest}`, isBold: false },
        ]
      : [{ text: rest, isBold: false }];
  switch (notice.releaseEvent) {
    case 'ANNOUNCEMENT':
      return withDate('당첨자 발표 전까지');
    case 'DOC_SUBMIT_END':
      return withDate('서류 제출 마감까지');
    case 'STATUS_END':
      return [{ text: '계약하거나 예비 지위가 끝날 때까지', isBold: false }];
    default:
      return null;
  }
}

function getReopenText(notice: MultipleApplicationNotice): string | null {
  const date = formatMonthDay(notice.releaseDate);
  const prefix = date ? `${date} ` : '';
  switch (notice.releaseEvent) {
    case 'ANNOUNCEMENT':
      return `${prefix}당첨자 발표 후`;
    case 'DOC_SUBMIT_END':
      return `${prefix}서류 제출 마감 후`;
    case 'STATUS_END':
      return '계약하거나 예비 지위가 끝난 뒤';
    default:
      return null;
  }
}

/** 문장 끝. 확정이 아니면 「못할 수 있어요」 */
function getEnding(wording: string): string {
  return wording === 'MAY_RESTRICT' || wording === 'MAY_BE_RESTRICTED'
    ? '다른 공고에 신청하지 못할 수 있어요.'
    : '다른 공고에 신청할 수 없어요.';
}

/**
 * 안내 시트 내용(Figma `2657:4843`). 어떤 유형을 언제까지 신청할 수 없는지 그대로 말한다.
 * 서류를 내면 막히는 안내는 「이 공고에 서류를 제출하면」으로 시작한다.
 */
export function getNoticeSheetContent(notice: MultipleApplicationNotice): NoticeSheetContent {
  const until = RECORD_RESTRICTION_CODES.includes(notice.restrictionCode)
    ? getUntilParts(notice)
    : null;
  const isFuture = notice.label === 'FUTURE_IMPACT' && notice.restrictionCode === 'DOC_SUBMITTED';
  let body: SheetTextPart[];
  if (until) {
    body = [
      ...(isFuture ? [{ text: '이 공고에 서류를 제출하면\n', isBold: false }] : []),
      ...until,
      // 유형 이름이 없으면 아래 줄을 숨기므로 「아래」라고 하지 않는다
      {
        text: notice.sameTypeNames.length > 0 ? ' 아래 유형의\n' : ' 같은 유형의\n',
        isBold: false,
      },
      { text: getEnding(notice.wording), isBold: false },
    ];
  } else {
    const fallback = getNoticeLine(notice, 'card');
    body = [{ text: fallback ? `${fallback.message}.` : '', isBold: false }];
  }
  return {
    title: '신청할 수 없는 공고가 있어요',
    body,
    typeText: notice.sameTypeNames.length > 0 ? notice.sameTypeNames.join(' · ') : null,
    reopenText: until ? getReopenText(notice) : null,
    sourceText: `${notice.sourceNoticeName} 공고문`,
    regionNote: notice.regionCheckRequired ? '적용 지역을 확인해 주세요.' : null,
  };
}
