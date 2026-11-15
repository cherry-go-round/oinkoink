// 신청 관리 진행 중 카드의 중복신청 안내 한 줄과 안내 시트 문장(Figma 08 세 탭 확정 `2478:2638`, -795).
// 앞으로 영향·지금 제한만 연한 붉은 바로 보이고, 누르면 안내 시트(어떤 유형을 언제까지 신청할 수 없는지)를 연다.
// 서류 제출 전(확정)은 「서류를 내면 다른 공고에 신청할 수 없어요」 한 줄이다(11/15).
// 상태 확인(label STATUS_CHECK)은 카드에 두지 않는다. 같은 카드의 「진행 단계 알려 주기」·07-5 상태 확인 팝업이 이미 묻는데
// 또 단계를 바꾸라고 하면 지금 단계를 잘 적어 둔 사용자에게 잔소리로 읽혀서다(11/15 결정).
// 문장을 만들지 못하는 안내는 기존 카드 문장(wording.ts)을 한 줄로 쓰고, 그것도 없으면 줄을 숨긴다.

import type { DateKey } from '@/utils/date';

import type { MultipleApplicationNotice } from './types';
import { getNoticeLine } from './wording';

export interface NoticeBar {
  applicationId: string;
  /** 줄마다 끊어 보이는 문장. 한 줄에 들어가면 하나 */
  lines: string[];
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

function getWarningLines(notice: MultipleApplicationNotice): string[] | null {
  if (!RECORD_RESTRICTION_CODES.includes(notice.restrictionCode)) {
    return null;
  }
  // 카드 한 줄에 들어가도록 유형 이름은 빼고 「다른 공고」로 쓴다. 어떤 유형인지는 안내 시트에서 보인다(11/15).
  switch (notice.wording) {
    case 'WILL_RESTRICT':
      return ['서류를 내면 다른 공고에 신청할 수 없어요'];
    case 'MAY_RESTRICT':
      return ['서류를 내면 다른 공고에', '신청하지 못할 수 있어요'];
    case 'RESTRICTED':
      return ['지금은 다른 공고에 신청할 수 없어요'];
    case 'MAY_BE_RESTRICTED':
      return ['지금은 다른 공고에', '신청하지 못할 수 있어요'];
    default:
      return null;
  }
}

/** 안내 한 건 → 카드 한 줄. 상태 확인이거나 그리지 못하면 null. */
export function getNoticeBar(notice: MultipleApplicationNotice): NoticeBar | null {
  if (notice.label === 'STATUS_CHECK') {
    return null;
  }
  const lines = getWarningLines(notice) ?? getFallbackLines(notice);
  return lines ? { applicationId: notice.applicationId, lines, notice } : null;
}

function getFallbackLines(notice: MultipleApplicationNotice): string[] | null {
  const line = getNoticeLine(notice, 'card');
  return line ? [line.message] : null;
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
