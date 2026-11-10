// 중복신청 안내 문장. BE의 문형 코드(wording)와 값으로 화면 문맥에 맞는 문장을 만든다(ADR 0013).
// 이 티켓(-333)은 DOC_SUBMITTED·RESERVE_HOLD만 그린다. 기록 간 대조 안내(-311·-312·-380·-612)는 -555에서 더한다.
// 모르는 제한·문형이면 null을 돌려 그 줄만 숨긴다. 제한이 없다는 문구는 만들지 않는다.

import { formatMonthDotDay } from '@/utils/date';

import type {
  MultipleApplicationLabel,
  MultipleApplicationNotice,
  MultipleApplicationNoticeAction,
  MultipleApplicationNoticeLine,
  MultipleApplicationNoticePlace,
} from './types';

const SHOWN_RESTRICTION_CODES = ['DOC_SUBMITTED', 'RESERVE_HOLD'];

/**
 * 꼬리표 글자. 02는 지금 보는 공고가 주어라 「지금 신청 불가」, 카드(홈·07·07-6)는 그 신청 때문에 막히는 것이
 * 다른 공고라 「다른 공고 신청 불가」로 쓴다. 카드에서 「지금 신청 불가」는 그 기록 공고를 못 넣는다고 읽혀서다(11/10 결정).
 */
const LABEL_TEXTS: Record<
  MultipleApplicationNoticePlace,
  Record<MultipleApplicationLabel, string>
> = {
  notice: {
    CURRENT_RESTRICTION: '지금 신청 불가',
    FUTURE_IMPACT: '앞으로 영향',
    STATUS_CHECK: '상태 확인',
  },
  card: {
    CURRENT_RESTRICTION: '다른 공고 신청 불가',
    FUTURE_IMPACT: '앞으로 영향',
    STATUS_CHECK: '상태 확인',
  },
};

const REGION_CHECK_TEXT = ' · 적용 지역을 확인해 주세요';

/** 제한이 풀리는 때. STATUS_END는 예비자 유지기간이라 날짜를 쓰지 않는다(명세 B14). */
function getUntilText(notice: MultipleApplicationNotice): string | null {
  const date = notice.releaseDate ? formatMonthDotDay(notice.releaseDate) : null;
  switch (notice.releaseEvent) {
    case 'ANNOUNCEMENT':
      return date ? `${date} 발표까지` : '발표 때까지';
    case 'DOC_SUBMIT_END':
      return date ? `${date} 서류제출 마감까지` : '서류제출 마감까지';
    case 'STATUS_END':
      return '계약하거나 예비 지위가 끝날 때까지';
    default:
      return null;
  }
}

/** 날짜가 지난 뒤 물어볼 말. 발표면 결과 등록, 그 밖에는 상태 등록이다. */
function getResultCheckText(notice: MultipleApplicationNotice): string | null {
  switch (notice.releaseEvent) {
    case 'ANNOUNCEMENT':
      return '발표가 났을 수 있어요';
    case 'DOC_SUBMIT_END':
      return '서류제출 기간이 끝났을 수 있어요';
    case 'STATUS_END':
      return '예비자 지위가 끝났을 수 있어요';
    default:
      return null;
  }
}

/** 02 공고 상세의 문장. 주어는 지금 보는 공고, 원인은 기존 신청 공고(`sourceNoticeName`)다. */
function getNoticeMessage(notice: MultipleApplicationNotice, until: string): string | null {
  const name = notice.sourceNoticeName;
  switch (notice.wording) {
    case 'WILL_RESTRICT':
      return `${name}에 서류를 내면 ${until} 이 공고는 신청할 수 없게 돼요`;
    case 'MAY_RESTRICT':
      return `${name}에 서류를 내면 ${until} 이 공고의 신청이 제한될 수 있어요`;
    case 'RESTRICTED':
      return `${name} 때문에 ${until} 이 공고는 신청할 수 없어요`;
    case 'MAY_BE_RESTRICTED':
      return `${name} 공고 규정에 따라 ${until} 이 공고의 신청이 제한될 수 있어요`;
    case 'STATUS_UNKNOWN':
      return `${name}에 서류를 냈거나 예비·당첨 상태라면 이 공고의 신청이 제한될 수 있어요`;
    case 'ALREADY_APPLIED_MAY_NOT_COUNT':
      return notice.restrictionCode === 'RESERVE_HOLD'
        ? `${name} 예비·당첨 중에 신청했다면 이 신청은 인정되지 않을 수 있어요`
        : `${name}에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요`;
    default:
      return null;
  }
}

/** 카드의 문장. 주어는 그 신청 기록이라 공고 이름을 넣지 않는다. */
function getCardMessage(notice: MultipleApplicationNotice, until: string): string | null {
  switch (notice.wording) {
    case 'WILL_RESTRICT':
      return `서류를 내면 ${until} 같은 유형의 다른 공고에 신청할 수 없게 돼요`;
    case 'MAY_RESTRICT':
      return `서류를 내면 ${until} 같은 유형의 다른 공고 신청이 제한될 수 있어요`;
    case 'RESTRICTED':
      return `${until} 같은 유형의 다른 공고에 신청할 수 없어요`;
    case 'MAY_BE_RESTRICTED':
      return `${until} 같은 유형의 다른 공고 신청이 제한될 수 있어요`;
    case 'STATUS_UNKNOWN':
      return '서류를 냈거나 예비·당첨 상태라면 같은 유형의 다른 공고 신청이 제한될 수 있어요';
    default:
      return null;
  }
}

function getMessage(
  notice: MultipleApplicationNotice,
  place: MultipleApplicationNoticePlace,
): string | null {
  if (notice.wording === 'RESULT_CHECK') {
    const text = getResultCheckText(notice);
    if (!text) {
      return null;
    }
    return place === 'notice' ? `${notice.sourceNoticeName} ${text}` : text;
  }
  const until = getUntilText(notice);
  if (!until) {
    return null;
  }
  return place === 'notice' ? getNoticeMessage(notice, until) : getCardMessage(notice, until);
}

function getAction(notice: MultipleApplicationNotice): MultipleApplicationNoticeAction {
  if (notice.wording === 'STATUS_UNKNOWN') {
    return 'STATUS';
  }
  if (notice.wording === 'RESULT_CHECK') {
    return notice.releaseEvent === 'ANNOUNCEMENT' ? 'RESULT' : 'STATUS';
  }
  return null;
}

/**
 * 안내 한 건을 화면 한 줄로 바꾼다. 이 화면이 그리지 않는 제한·문형·꼬리표면 null(그 줄만 숨김).
 */
export function getNoticeLine(
  notice: MultipleApplicationNotice,
  place: MultipleApplicationNoticePlace,
): MultipleApplicationNoticeLine | null {
  if (!SHOWN_RESTRICTION_CODES.includes(notice.restrictionCode)) {
    return null;
  }
  const labelText = LABEL_TEXTS[place][notice.label];
  const message = getMessage(notice, place);
  if (!labelText || !message) {
    return null;
  }
  const scopeText =
    place === 'card' && notice.sameTypeNames.length > 0
      ? `같은 유형: ${notice.sameTypeNames.join(' · ')}`
      : null;
  return {
    key: `${notice.applicationId}:${notice.restrictionId}:${notice.restrictionCode}`,
    applicationId: notice.applicationId,
    label: notice.label,
    labelText,
    message: notice.regionCheckRequired ? `${message}${REGION_CHECK_TEXT}` : message,
    scopeText,
    action: getAction(notice),
    restrictionId: notice.restrictionId,
    sourceNoticeId: notice.sourceNoticeId,
  };
}

/** 02 공고 상세의 줄 목록. BE 순서를 지키고 그리지 못하는 안내는 뺀다. */
export function listNoticeLines(
  notices: readonly MultipleApplicationNotice[],
): MultipleApplicationNoticeLine[] {
  return notices
    .map((notice) => getNoticeLine(notice, 'notice'))
    .filter((line): line is MultipleApplicationNoticeLine => line !== null);
}

/** 카드마다 그릴 수 있는 첫 안내 한 줄(B15). 기록 id → 줄. */
export function getCardLinesByApplication(
  notices: readonly MultipleApplicationNotice[],
): Map<string, MultipleApplicationNoticeLine> {
  const lines = new Map<string, MultipleApplicationNoticeLine>();
  for (const notice of notices) {
    if (lines.has(notice.applicationId)) {
      continue;
    }
    const line = getNoticeLine(notice, 'card');
    if (line) {
      lines.set(notice.applicationId, line);
    }
  }
  return lines;
}
