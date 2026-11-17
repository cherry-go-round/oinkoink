// 신청 관리 진행 중 카드의 중복신청 안내 한 줄과 안내 시트 문장(-795).
// 기준 시안: Figma 08 「APP-02 중복 신청 안내 시트 · 타임라인 경우별 · ❎ → ✅ 확정 (11/15)」(`2680:4750`).
// 앞으로 영향·지금 제한만 연한 붉은 바 한 줄로 보이고, 누르면 안내 시트(막히는 때 ❎ → 다시 신청할 수 있는 때 ✅)를 연다.
// 상태 확인(label STATUS_CHECK)은 카드에 두지 않는다. 같은 카드의 「진행 단계 알려 주기」·07-5 상태 확인 팝업이 이미 묻는데
// 또 단계를 바꾸라고 하면 지금 단계를 잘 적어 둔 사용자에게 잔소리로 읽혀서다(11/15 결정).
// 문장을 만들지 못하는 안내는 기존 카드 문장(wording.ts)을 쓰고, 그것도 없으면 줄을 숨긴다.

import type { DateKey } from '@/utils/date';
import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type { MultipleApplicationNotice, MultipleApplicationNoticePlace } from './types';
import { getNoticeLine } from './wording';

export interface NoticeBar {
  applicationId: string;
  /** 바 글자와 안내 시트가 쓰는 원본 */
  notice: MultipleApplicationNotice;
}

/** 서류를 내면 막히는 기록 하나의 제한. 경우별 문장을 따로 둔다 */
const RECORD_RESTRICTION_CODES = ['DOC_SUBMITTED', 'RESERVE_HOLD'];

/** 확정이 아닌 문형. 「못할 수 있어요」로 끝낸다 */
const MAYBE_WORDINGS = ['MAY_RESTRICT', 'MAY_BE_RESTRICTED'];

/** '12월 14일'. 날짜가 없으면 null */
function formatMonthDay(date: DateKey | null): string | null {
  if (!date) {
    return null;
  }
  const [, month, day] = date.split('-').map(Number);
  return `${month}월 ${day}일`;
}

/**
 * 다시 신청할 수 있게 되는 날('12월 14일'). 미정·개별 안내면 null.
 * 서류 제출 전 확인 창이 쓴다(-804).
 */
export function getReleaseDateText(notice: MultipleApplicationNotice): string | null {
  return formatMonthDay(notice.releaseDate);
}

/** 예비·당첨 지위로 막히는 제한(RESERVE_HOLD)에서 카드 기록이 예비입주자인지 */
function isReserve(status: HousingApplicationStatus | undefined): boolean {
  return status === 'RESERVE';
}

/** 앞으로 영향인지(서류를 내면 막힘). 예비·당첨 지위 제한은 늘 「지금」이다 */
function isFutureImpact(notice: MultipleApplicationNotice): boolean {
  return notice.label === 'FUTURE_IMPACT' && notice.restrictionCode === 'DOC_SUBMITTED';
}

/**
 * 카드 바 글자. 모든 경우 한 줄에 들어가도록 유형 이름은 빼고 「다른 공고」로 쓴다(11/15).
 * 예비·당첨 지위 제한은 카드 기록의 진행 단계(`status`)로 문장을 가른다.
 */
function getRecordBarText(
  notice: MultipleApplicationNotice,
  status: HousingApplicationStatus | undefined,
): string | null {
  switch (notice.wording) {
    case 'WILL_RESTRICT':
      return '서류를 내면 다른 공고에 신청할 수 없어요';
    case 'MAY_RESTRICT':
      return '서류를 내면 다른 신청이 막힐 수 있어요';
    case 'RESTRICTED':
      if (notice.restrictionCode === 'RESERVE_HOLD' && !isReserve(status)) {
        return '현재 다른 공고에 신청할 수 없어요';
      }
      return '지금은 다른 공고에 신청할 수 없어요';
    case 'MAY_BE_RESTRICTED':
      return '지금은 다른 신청이 막힐 수 있어요';
    default:
      return null;
  }
}

function getSameNoticeDateBarText(notice: MultipleApplicationNotice): string | null {
  switch (notice.wording) {
    case 'RESTRICTED':
      return '함께 신청할 수 없는 공고가 있어요';
    case 'MAY_BE_RESTRICTED':
      return '함께 신청이 막힐 수 있는 공고가 있어요';
    default:
      return null;
  }
}

/** 카드 바 글자. 그릴 수 없으면 null */
export function getNoticeBarText(
  notice: MultipleApplicationNotice,
  status?: HousingApplicationStatus,
): string | null {
  if (notice.label === 'STATUS_CHECK') {
    return null;
  }
  if (RECORD_RESTRICTION_CODES.includes(notice.restrictionCode)) {
    const text = getRecordBarText(notice, status);
    if (text) {
      return text;
    }
  }
  if (notice.restrictionCode === 'SAME_NOTICE_DATE') {
    const text = getSameNoticeDateBarText(notice);
    if (text) {
      return text;
    }
  }
  return getNoticeLine(notice, 'card')?.message ?? null;
}

/**
 * 막힐지 확실하지 않아 상태 확인으로 오는 문형(B14). 이 공고에도 기록이 있거나, 상대 기록 단계를 모르거나, 해제 날짜가 지났다.
 * 공고 상세 시트는 이 문형에 타임라인 대신 설명 문장을 보인다(-852).
 */
const UNCERTAIN_WORDINGS = ['ALREADY_APPLIED_MAY_NOT_COUNT', 'STATUS_UNKNOWN', 'RESULT_CHECK'];

/**
 * 공고 상세 내 분석의 줄 글자(-846). 카드와 같은 빨간 줄이지만 이 공고가 주어다.
 * 상태 확인도 줄로 보인다(-852). 카드와 달리 공고 상세에는 상태를 묻는 다른 자리가 없고, 이 공고에도 기록이 있거나
 * 지역 범위 조항이면 B14가 안내를 상태 확인으로만 보내서, 숨기면 중복신청 안내가 하나도 안 보인다.
 * 경우별 짧은 문장이 없으면 공고 상세 문장(B14 `notice` 자리)을 쓰고, 그것도 없으면 null.
 */
export function getNoticePlaceBarText(notice: MultipleApplicationNotice): string | null {
  if (RECORD_RESTRICTION_CODES.includes(notice.restrictionCode)) {
    switch (notice.wording) {
      case 'ALREADY_APPLIED_MAY_NOT_COUNT':
        return '이 공고 신청이 인정되지 않을 수 있어요';
      case 'STATUS_UNKNOWN':
        return '다른 공고 진행 단계에 따라 신청이 막힐 수 있어요';
      case 'RESULT_CHECK':
        return '다른 공고 결과에 따라 신청이 막힐 수 있어요';
      case 'WILL_RESTRICT':
        return '다른 공고에 서류를 내면 이 공고에 신청할 수 없어요';
      case 'MAY_RESTRICT':
        return '다른 공고에 서류를 내면 이 공고 신청이 막힐 수 있어요';
      case 'RESTRICTED':
        return '지금은 이 공고에 신청할 수 없어요';
      case 'MAY_BE_RESTRICTED':
        return '지금은 이 공고 신청이 막힐 수 있어요';
    }
  }
  if (notice.restrictionCode === 'SAME_NOTICE_DATE') {
    const text = getSameNoticeDateBarText(notice);
    if (text) {
      return text;
    }
  }
  return getNoticeLine(notice, 'notice')?.message ?? null;
}

/** 공고 상세 줄 하나. 시트가 원본 안내를 쓴다 */
export interface NoticePlaceBar extends NoticeBar {
  message: string;
}

/**
 * B14 안내 → 공고 상세 줄 목록. 그릴 수 없는 안내는 뺀다. 순서는 BE 순서(지금 신청 불가 → 앞으로 영향) 그대로.
 * 이 공고를 막는 기록이 여럿이면 같은 문장이 겹치므로 같은 문장은 첫 줄 하나만 남긴다(11/16). 시트는 그 첫 안내로 연다.
 */
export function listNoticePlaceBars(
  notices: readonly MultipleApplicationNotice[],
): NoticePlaceBar[] {
  const bars: NoticePlaceBar[] = [];
  for (const notice of notices) {
    const message = getNoticePlaceBarText(notice);
    if (message && !bars.some((bar) => bar.message === message)) {
      bars.push({ applicationId: notice.applicationId, notice, message });
    }
  }
  return bars;
}

/** 안내 한 건 → 카드 한 줄. 상태 확인이거나 그리지 못하면 null. 그릴 수 있는지는 진행 단계와 무관하다. */
export function getNoticeBar(notice: MultipleApplicationNotice): NoticeBar | null {
  return getNoticeBarText(notice) ? { applicationId: notice.applicationId, notice } : null;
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

/** 타임라인 한 단계. BLOCKED는 ❎(막히는 때), REOPEN은 ✅(다시 신청할 수 있는 때) */
export interface NoticeTimelineStep {
  kind: 'BLOCKED' | 'REOPEN';
  heading: string;
  text: string;
}

export interface NoticeSheetContent {
  title: string;
  /** 타임라인 없이 문장만 보일 때(공고일이 같은 동일 상품 등). 타임라인이 있으면 null */
  body: string | null;
  steps: NoticeTimelineStep[];
  /** 지역 범위가 있는 조항이면 타임라인 아래 덧붙이는 안내 */
  regionNote: string | null;
}

function getTitle(
  notice: MultipleApplicationNotice,
  status: HousingApplicationStatus | undefined,
): string {
  if (isFutureImpact(notice)) {
    return '서류 제출 전에 확인해 주세요';
  }
  if (MAYBE_WORDINGS.includes(notice.wording)) {
    return '다른 공고 신청을 확인해 주세요';
  }
  if (notice.restrictionCode === 'RESERVE_HOLD') {
    return isReserve(status)
      ? '지금은 신청할 수 없는 공고가 있어요'
      : '현재 다른 공고에 신청할 수 없어요';
  }
  return '일부 공고에는 잠시 신청할 수 없어요';
}

function getBlockedHeading(
  notice: MultipleApplicationNotice,
  status: HousingApplicationStatus | undefined,
): string {
  if (isFutureImpact(notice)) {
    return '서류 제출 후';
  }
  if (notice.restrictionCode === 'RESERVE_HOLD') {
    return isReserve(status) ? '현재 예비입주자' : '현재 당첨 상태';
  }
  return '현재';
}

/** 공고 상세 시트 제목(-846). 막히는 쪽이 이 공고다 */
function getNoticePlaceTitle(notice: MultipleApplicationNotice): string {
  if (isFutureImpact(notice)) {
    return '서류 제출 전에 확인해 주세요';
  }
  if (MAYBE_WORDINGS.includes(notice.wording)) {
    return '이 공고 신청을 확인해 주세요';
  }
  return '지금은 이 공고에 신청할 수 없어요';
}

/** 공고 상세 시트의 막히는 때. 조항이 있는 다른 공고 이름으로 쓴다(예: 「경기 청년 매입임대 2차에 서류 제출 후」) */
function getNoticePlaceBlockedHeading(notice: MultipleApplicationNotice): string {
  const name = notice.sourceNoticeName;
  if (isFutureImpact(notice)) {
    return `${name}에 서류 제출 후`;
  }
  if (notice.restrictionCode === 'RESERVE_HOLD') {
    return `${name} 예비·당첨 상태`;
  }
  return `${name} 신청 진행 중`;
}

function getNoticePlaceBlockedText(notice: MultipleApplicationNotice): string {
  return MAYBE_WORDINGS.includes(notice.wording)
    ? '이 공고에 신청하지 못할 수 있어요'
    : '이 공고에 신청할 수 없어요';
}

/** 「청년 매입임대 · 든든전세주택에 신청할 수 없어요」. 유형 이름이 없으면 「일부 다른 공고에」 */
function getBlockedText(notice: MultipleApplicationNotice): string {
  const target =
    notice.sameTypeNames.length > 0 ? `${notice.sameTypeNames.join(' · ')}에` : '일부 다른 공고에';
  const ending = MAYBE_WORDINGS.includes(notice.wording)
    ? '신청하지 못할 수 있어요'
    : '신청할 수 없어요';
  return `${target} ${ending}`;
}

/** 다시 신청할 수 있는 때. 정할 수 없으면 null(단계를 그리지 않는다) */
function getReopenHeading(
  notice: MultipleApplicationNotice,
  status: HousingApplicationStatus | undefined,
): string | null {
  const date = formatMonthDay(notice.releaseDate);
  const prefix = date ? `${date} ` : '';
  switch (notice.releaseEvent) {
    case 'ANNOUNCEMENT':
      return `${prefix}당첨자 발표 후`;
    case 'DOC_SUBMIT_END':
      return `${prefix}서류 제출 마감 후`;
    case 'STATUS_END':
      return isReserve(status) ? '예비입주자 지위가 끝나면' : '계약하거나 현재 지위가 끝나면';
    default:
      return null;
  }
}

/** 공고일이 같은 동일 상품(SAME_NOTICE_DATE). 타임라인 없이 문장만 쓴다. */
function getSameNoticeDateBody(notice: MultipleApplicationNotice): string {
  const target =
    notice.sameTypeNames.length > 0
      ? `공고일이 같은 ${notice.sameTypeNames.join(' · ')} 공고에는`
      : '공고일이 같은 같은 상품 공고에는';
  const ending = MAYBE_WORDINGS.includes(notice.wording)
    ? '동시에 신청하지 못할 수 있어요.'
    : '동시에 신청할 수 없어요.';
  return `${target} ${ending}\n이 신청이 진행되는 동안 적용돼요.`;
}

/**
 * 안내 시트 내용(Figma `2680:4750`). 막히는 때(❎) → 다시 신청할 수 있는 때(✅)를 순서대로 보인다.
 * 카드 기록의 진행 단계(`status`)로 예비입주자·당첨 상태 문장을 가른다.
 * 공고 상세 내 분석(`place: 'notice'`, -846)은 막히는 쪽이 이 공고라 조항이 있는 공고 이름과 「이 공고에」로 쓴다.
 */
export function getNoticeSheetContent(
  notice: MultipleApplicationNotice,
  status?: HousingApplicationStatus,
  place: MultipleApplicationNoticePlace = 'card',
): NoticeSheetContent {
  const regionNote = notice.regionCheckRequired ? '지역에 따라 적용 범위가 달라요.' : null;
  const isNoticePlace = place === 'notice';

  if (notice.restrictionCode === 'SAME_NOTICE_DATE') {
    // 공고 상세는 그 기록 공고 이름이 들어간 공고 상세 문장을 본문으로 쓴다
    const noticeLine = isNoticePlace ? getNoticeLine(notice, 'notice') : null;
    return {
      title: '함께 신청할 수 없는 공고가 있어요',
      body: noticeLine ? `${noticeLine.message}.` : getSameNoticeDateBody(notice),
      steps: [],
      regionNote,
    };
  }

  const isUncertainInNotice = isNoticePlace && UNCERTAIN_WORDINGS.includes(notice.wording);
  if (!RECORD_RESTRICTION_CODES.includes(notice.restrictionCode) || isUncertainInNotice) {
    // 경우별 문장이 없는 안내와 공고 상세의 확실하지 않은 안내(-852)는 그 자리 문장을 그대로 본문으로 쓴다.
    const fallback = getNoticeLine(notice, place);
    return {
      title: isNoticePlace ? '이 공고 신청을 확인해 주세요' : '다른 공고 신청을 확인해 주세요',
      body: fallback ? `${fallback.message}.` : null,
      steps: [],
      regionNote: null,
    };
  }

  const steps: NoticeTimelineStep[] = [
    isNoticePlace
      ? {
          kind: 'BLOCKED',
          heading: getNoticePlaceBlockedHeading(notice),
          text: getNoticePlaceBlockedText(notice),
        }
      : {
          kind: 'BLOCKED',
          heading: getBlockedHeading(notice, status),
          text: getBlockedText(notice),
        },
  ];
  const reopenHeading = getReopenHeading(notice, status);
  if (reopenHeading) {
    steps.push({ kind: 'REOPEN', heading: reopenHeading, text: '다시 신청할 수 있어요' });
  }
  const title = isNoticePlace ? getNoticePlaceTitle(notice) : getTitle(notice, status);
  return { title, body: null, steps, regionNote };
}
