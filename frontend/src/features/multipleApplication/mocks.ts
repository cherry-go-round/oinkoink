// 중복신청 안내 mock(B14·B15). 신청 관리 mock 기록의 상태·「제출했어요」를 읽어 만든다.
// 그래서 mock 모드에서도 상태를 바꾸면 안내가 바뀌거나 사라진다(-333 완료 기준).
// 가짜 값: 해제일·조항 id·범위는 mock 화면용으로 지은 값이다.

import { findMockNoticeTitle } from '@/features/announcements/mocks';
import {
  DUPLICATE_SHOWCASE_ITEMS,
  getMockApplicationScenario,
  listMockActiveApplicationStates,
} from '@/features/application/mocks';

import type { MultipleApplicationNotice, MultipleApplicationNoticesResponse } from './types';

type MockState = ReturnType<typeof listMockActiveApplicationStates>[number];

const ANNOUNCEMENT_DATE = '2026-12-14';
const WAITLIST_END_DATE = '2027-06-30';

/**
 * 공고 이름으로 고른 상품 표시명. BE의 상품 키(product_key) 대신 쓴다.
 * 가짜 값: 이름에 든 낱말로만 고르므로 실제 상품 분류와 다를 수 있다.
 */
function getMockProductName(title: string): string {
  if (title.includes('기숙사')) return '기숙사형 청년주택';
  if (title.includes('든든')) return '든든전세주택';
  if (title.includes('신혼')) {
    return title.includes('Ⅱ') ? '신혼·신생아 매입임대Ⅱ' : '신혼·신생아 매입임대Ⅰ';
  }
  if (title.includes('다자녀')) return '다자녀 매입임대';
  if (title.includes('행복')) return '행복주택';
  if (title.includes('국민')) return '국민임대';
  if (title.includes('통합')) return '통합공공임대';
  if (title.includes('청년') && title.includes('전세')) return '청년 전세임대';
  if (title.includes('청년')) return '청년 매입임대';
  return '매입임대';
}

/** 조항의 비교 범위. 청년 매입임대는 원문 열거(든든전세 포함)가 있는 공고처럼, 그 밖은 같은 상품만. */
function getMockSameTypeNames(title: string): string[] {
  const product = getMockProductName(title);
  return product === '청년 매입임대' ? [product, '든든전세주택'] : [product];
}

function baseNotice(state: MockState): Omit<MultipleApplicationNotice, 'label' | 'wording'> {
  return {
    applicationId: state.applicationId,
    restrictionId: `DX-${state.applicationId}`,
    restrictionCode: 'DOC_SUBMITTED',
    sourceNoticeId: state.noticeId ?? '',
    sourceNoticeName: state.noticeTitle,
    releaseEvent: 'ANNOUNCEMENT',
    releaseDate: ANNOUNCEMENT_DATE,
    regionCheckRequired: false,
    sameTypeNames: getMockSameTypeNames(state.noticeTitle),
  };
}

/** 기록 하나의 안내(188 규칙을 mock 상태에 맞춰 흉내 낸다). 해당 없으면 빈 배열. */
function listRecordNotices(state: MockState): MultipleApplicationNotice[] {
  if (state.noticeId === null) {
    return [];
  }
  const base = baseNotice(state);
  switch (state.status) {
    case 'DOCUMENT_TARGET':
      return [
        state.hasReviewSubmission
          ? { ...base, label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' }
          : { ...base, label: 'FUTURE_IMPACT', wording: 'WILL_RESTRICT' },
      ];
    case 'RESERVE':
    case 'SELECTED':
      return [
        {
          ...base,
          restrictionCode: 'RESERVE_HOLD',
          label: 'CURRENT_RESTRICTION',
          wording: 'RESTRICTED',
          releaseEvent: 'STATUS_END',
          releaseDate: WAITLIST_END_DATE,
        },
        // 상대 공고 이름이 없는 예비 교체 안내. 그릴 수 없어 숨는지 본다.
        {
          ...base,
          restrictionId: `RR-${state.applicationId}`,
          restrictionCode: 'RESERVE_REPLACED',
          label: 'STATUS_CHECK',
          wording: 'RESERVE_MAY_BE_REPLACED',
          releaseEvent: 'STATUS_END',
          releaseDate: null,
          sameTypeNames: [],
        },
      ];
    case 'UNKNOWN':
      return [{ ...base, label: 'STATUS_CHECK', wording: 'STATUS_UNKNOWN', releaseDate: null }];
    default:
      return [];
  }
}

/**
 * 「중복신청 모음」 시나리오(07 개발용 칩). 기록마다 다른 문형·해제 기준·값을 하나씩 붙여 카드와 02에서 비교해 본다.
 * 청년 매입임대 공고를 열면 기록 하나의 제한과 같은 공고일 안내가, 국민임대·행복주택 공고를 열면 예비 지위
 * 앞으로 영향이 모인다. 마지막 하나는 모르는 문형이라 화면에서 숨어야 한다.
 */
type ShowcaseNotice = Partial<MultipleApplicationNotice> &
  Pick<MultipleApplicationNotice, 'label' | 'wording'>;

/** 카드의 예비 교체(-312)·입주 대기명부(-380) 공통 값. 상태 확인이고 해제일·범위가 없다. */
const RESERVE_PAIR: Pick<
  MultipleApplicationNotice,
  'restrictionCode' | 'label' | 'releaseEvent' | 'releaseDate' | 'sameTypeNames'
> = {
  restrictionCode: 'RESERVE_REPLACED',
  label: 'STATUS_CHECK',
  releaseEvent: 'STATUS_END',
  releaseDate: null,
  sameTypeNames: [],
};
const MOVE_IN: typeof RESERVE_PAIR = { ...RESERVE_PAIR, restrictionCode: 'MOVE_IN_CLEAR' };

const SHOWCASE_NOTICES: Record<string, ShowcaseNotice> = {
  'dup-will': { label: 'FUTURE_IMPACT', wording: 'WILL_RESTRICT' },
  'dup-may-will': { label: 'FUTURE_IMPACT', wording: 'MAY_RESTRICT', regionCheckRequired: true },
  'dup-restricted': { label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' },
  'dup-doc-end': {
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    releaseEvent: 'DOC_SUBMIT_END',
    releaseDate: '2026-11-20',
    sameTypeNames: ['신혼·신생아 매입임대Ⅰ', '신혼·신생아 매입임대Ⅱ', '청년 매입임대'],
  },
  'dup-no-date': {
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    releaseDate: null,
    sameTypeNames: [],
  },
  'dup-conflict': {
    label: 'CURRENT_RESTRICTION',
    wording: 'MAY_BE_RESTRICTED',
    releaseDate: null,
    sameTypeNames: ['다자녀 매입임대', '청년 매입임대'],
  },
  'dup-region': {
    label: 'STATUS_CHECK',
    wording: 'MAY_BE_RESTRICTED',
    regionCheckRequired: true,
    sameTypeNames: ['든든전세주택', '공공전세', '청년 매입임대'],
  },
  'dup-reserve': {
    restrictionCode: 'RESERVE_HOLD',
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    releaseEvent: 'STATUS_END',
    releaseDate: WAITLIST_END_DATE,
    sameTypeNames: ['기숙사형 청년주택', '청년 매입임대'],
  },
  'dup-unknown': { label: 'STATUS_CHECK', wording: 'STATUS_UNKNOWN', releaseDate: null },
  'dup-result': { label: 'STATUS_CHECK', wording: 'RESULT_CHECK', releaseDate: '2026-10-14' },
  'dup-same-date': {
    restrictionCode: 'SAME_NOTICE_DATE',
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    releaseEvent: 'APPLICATION_RECORD_END',
    releaseDate: null,
    sameTypeNames: [],
    recordNoticeId: 'notice-dup-same-date',
    recordNoticeName: '서울 청년 매입임대',
    recordStatus: 'DOCUMENT_TARGET',
    recordNoticeDate: '2026-10-02',
  },
  'dup-same-date-unknown': {
    restrictionCode: 'SAME_NOTICE_DATE',
    label: 'STATUS_CHECK',
    wording: 'STATUS_UNKNOWN',
    releaseEvent: 'APPLICATION_RECORD_END',
    releaseDate: null,
    sameTypeNames: [],
    recordNoticeId: 'notice-dup-same-date-unknown',
    recordNoticeName: '세종 청년 매입임대',
    recordStatus: 'UNKNOWN',
    recordNoticeDate: '2026-10-02',
  },
  'dup-reserve-replaced': {
    ...RESERVE_PAIR,
    wording: 'RESERVE_MAY_BE_REPLACED',
    counterpartNoticeId: 'notice-seoul-national',
    counterpartNoticeName: '서울 국민임대',
  },
  'dup-one-of-two': {
    ...RESERVE_PAIR,
    wording: 'RESERVE_ONE_OF_TWO',
    counterpartNoticeId: 'notice-hwaseong-happy',
    counterpartNoticeName: '화성 행복주택',
  },
  'dup-move-in': {
    ...MOVE_IN,
    wording: 'MOVE_IN_WILL_CLEAR',
    counterpartNoticeId: 'notice-seoul-happy',
    counterpartNoticeName: '서울 행복주택',
    counterpartStatus: 'CONTRACTED',
  },
  'dup-move-in-may': {
    ...MOVE_IN,
    wording: 'MOVE_IN_MAY_CLEAR',
    counterpartNoticeId: 'notice-sejong-national',
    counterpartNoticeName: '세종 국민임대',
    counterpartStatus: 'SELECTED',
  },
  'dup-status-end': {
    restrictionCode: 'RESERVE_HOLD',
    label: 'STATUS_CHECK',
    wording: 'RESULT_CHECK',
    releaseEvent: 'STATUS_END',
    releaseDate: '2026-10-01',
  },
};

const SHOWCASE_FIRST_STATUS = new Map(
  DUPLICATE_SHOWCASE_ITEMS.map((item) => [item.applicationId, item.status]),
);

/**
 * 모음 기록의 안내. 처음 상태 그대로면 위 표의 안내를 쓰고, 진행 단계를 바꾸거나 「제출했어요」를 누르면
 * 기본 규칙(listRecordNotices)으로 다시 계산한다. 그래서 모음에서도 상태를 바꾸면 안내가 바뀌거나 사라진다.
 */
function listShowcaseNotices(states: MockState[]): MultipleApplicationNotice[] {
  const notices = states.flatMap((state): MultipleApplicationNotice[] => {
    const showcase = SHOWCASE_NOTICES[state.applicationId];
    const isFirstState =
      showcase !== undefined &&
      SHOWCASE_FIRST_STATUS.get(state.applicationId) === state.status &&
      !state.hasReviewSubmission;
    return isFirstState ? [{ ...baseNotice(state), ...showcase }] : listRecordNotices(state);
  });
  const will = notices.find((item) => item.applicationId === 'dup-will');
  return [
    ...notices,
    ...listShowcaseFutureNotices(notices),
    // 숨어야 하는 안내: 모르는 문형.
    ...(will
      ? [
          {
            ...will,
            restrictionId: 'XX-dup-will',
            label: 'STATUS_CHECK' as const,
            wording: 'SOMETHING_NEW',
          },
        ]
      : []),
  ];
}

/**
 * 02 전용 예비 지위 앞으로 영향(-612). 모음의 예비 교체 기록이 그대로 남아 있을 때만 붙인다.
 * 카드에서는 그리지 않는 문형이라 카드 줄에는 영향이 없다.
 */
function listShowcaseFutureNotices(
  notices: MultipleApplicationNotice[],
): MultipleApplicationNotice[] {
  const replaced = notices.find((item) => item.wording === 'RESERVE_MAY_BE_REPLACED');
  const oneOfTwo = notices.find((item) => item.wording === 'RESERVE_ONE_OF_TWO');
  return [
    ...(replaced
      ? [
          {
            ...replaced,
            restrictionId: `RF-${replaced.applicationId}`,
            label: 'FUTURE_IMPACT' as const,
            wording: 'RESERVE_FUTURE_MAY_BE_REPLACED',
            recordNoticeId: replaced.sourceNoticeId,
            recordNoticeName: replaced.sourceNoticeName,
            affectedNoticeId: replaced.sourceNoticeId,
            affectedNoticeName: replaced.sourceNoticeName,
          },
        ]
      : []),
    ...(oneOfTwo
      ? [
          {
            ...oneOfTwo,
            restrictionId: `RF-${oneOfTwo.applicationId}`,
            label: 'FUTURE_IMPACT' as const,
            wording: 'RESERVE_FUTURE_ONE_OF_TWO',
            recordNoticeId: oneOfTwo.sourceNoticeId,
            recordNoticeName: oneOfTwo.sourceNoticeName,
            affectedNoticeId: null,
            affectedNoticeName: null,
          },
        ]
      : []),
  ];
}

const LABEL_ORDER = ['CURRENT_RESTRICTION', 'FUTURE_IMPACT', 'STATUS_CHECK'];

function toResponse(items: MultipleApplicationNotice[]): MultipleApplicationNoticesResponse {
  const sorted = [...items].sort(
    (a, b) => LABEL_ORDER.indexOf(a.label) - LABEL_ORDER.indexOf(b.label),
  );
  return { totalCount: sorted.length, items: sorted };
}

/** B15 카드 안내. */
export function findMockApplicationNotices(): MultipleApplicationNoticesResponse {
  if (getMockApplicationScenario() === 'duplicateShowcase') {
    return toResponse(listShowcaseNotices(listMockActiveApplicationStates()));
  }
  return toResponse(listMockActiveApplicationStates().flatMap(listRecordNotices));
}

/** 이 공고가 조항의 비교 범위에 드는지(BE: 범위 목록이 있으면 그 안, 없으면 같은 상품). */
function isSameType(notice: MultipleApplicationNotice, targetProduct: string): boolean {
  return notice.sameTypeNames.length > 0
    ? notice.sameTypeNames.includes(targetProduct)
    : getMockProductName(notice.sourceNoticeName) === targetProduct;
}

/**
 * B14 공고 상세 안내. BE처럼 이 공고와 같은 유형인 기록만 대조한다. 그래서 대부분의 공고에는 줄이 없다.
 * 이 공고의 기록은 대조하지 않고, 이 공고에 기록이 있으면 앞으로 영향은 빼고 지금 제한은
 * 상태 확인(ALREADY_APPLIED_MAY_NOT_COUNT)으로 바꾼다. 공고 유형을 모르면 안내를 생략한다.
 * 「중복신청 모음」은 청년 매입임대 공고(예: 제주 청년 매입임대)를 열면 모든 문형이 모인다.
 */
export function findMockNoticeNotices(noticeId: string): MultipleApplicationNoticesResponse {
  const states = listMockActiveApplicationStates();
  const targetTitle =
    findMockNoticeTitle(noticeId) ??
    states.find((state) => state.noticeId === noticeId)?.noticeTitle ??
    null;
  if (targetTitle === null) {
    return toResponse([]);
  }
  const targetProduct = getMockProductName(targetTitle);
  const isApplied = states.some((state) => state.noticeId === noticeId);
  const others = states.filter((state) => state.noticeId !== noticeId);
  const notices =
    getMockApplicationScenario() === 'duplicateShowcase'
      ? listShowcaseNotices(others)
      : others.flatMap(listRecordNotices);
  const items = notices
    .filter((item) => isSameType(item, targetProduct))
    .flatMap((item): MultipleApplicationNotice[] => {
      if (!isApplied || !['DOC_SUBMITTED', 'RESERVE_HOLD'].includes(item.restrictionCode)) {
        return [item];
      }
      if (item.label === 'FUTURE_IMPACT') {
        return [];
      }
      if (item.wording === 'RESTRICTED' || item.wording === 'MAY_BE_RESTRICTED') {
        return [{ ...item, label: 'STATUS_CHECK', wording: 'ALREADY_APPLIED_MAY_NOT_COUNT' }];
      }
      return [item];
    });
  return toResponse(items);
}
