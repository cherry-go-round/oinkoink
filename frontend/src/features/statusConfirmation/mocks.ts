// 07-5 확인 건 mock(B18·B19). 신청 관리 mock의 진행 중 기록에서 명세 B18 「확인 건」 표대로 만든다.
// 그래서 시트에서 답(B4·B5)을 저장하면 다음 조회에서 그 건이 빠지거나 다음 건으로 바뀐다.
// mock 모드에서 api/mocks가 이 값으로 답하고, 실 API 모드에서는 쓰지 않는다.

import { ApiError } from '@/api/apiError';
import { listMockActiveApplicationStates } from '@/features/housingApplication/mocks';

import type {
  StatusConfirmationHide,
  StatusConfirmationItem,
  StatusConfirmationOption,
  StatusConfirmationsResponse,
} from './types';

const MOCK_AS_OF = '2026-10-28T09:30:00+09:00';

// 지난 공고 일정(mock). 기록마다 일정 종류별 날짜를 둔다. 없는 기록은 확인 건이 없다.
const MOCK_PAST_SCHEDULES: Record<string, Record<string, StatusConfirmationItem['schedule']>> = {
  'mock-record-1': {
    DOC_SUBMIT: {
      event: 'DOC_SUBMIT',
      sourceLabel: '서류 제출',
      point: 'END',
      date: '2026-10-21',
      time: null,
    },
    WINNER_ANNOUNCE: {
      event: 'WINNER_ANNOUNCE',
      sourceLabel: '당첨자 발표',
      point: null,
      date: '2026-10-26',
      time: '10:00',
    },
  },
  'mock-application-reserve': {
    CONTRACT: {
      event: 'CONTRACT',
      sourceLabel: '계약',
      point: 'END',
      date: '2026-10-27',
      time: null,
    },
  },
};

const hiddenKeys = new Set<string>();

function option(
  answer: string,
  save: StatusConfirmationOption['save'],
  overrides: Partial<StatusConfirmationOption> = {},
): StatusConfirmationOption {
  return { answer, save, status: null, terminationReason: null, stage: null, ...overrides };
}

const NOT_YET = option('NOT_YET', 'NONE');
const NOT_SELECTED = option('NOT_SELECTED', 'STATUS', {
  status: 'CLOSED',
  terminationReason: 'NOT_SELECTED',
});
const SUBMISSION_OPTIONS = [
  option('SUBMITTED_DOCUMENTS', 'SUBMISSION', { stage: 'REVIEW' }),
  option('NOT_SUBMITTED', 'STATUS_SHEET'),
  NOT_YET,
];
const WINNER_OPTIONS = [
  option('SELECTED', 'STATUS', { status: 'SELECTED' }),
  option('RESERVE', 'STATUS', { status: 'RESERVE' }),
  NOT_SELECTED,
  NOT_YET,
];
const CONTRACT_OPTIONS = [
  option('CONTRACTED', 'STATUS', { status: 'CONTRACTED' }),
  NOT_YET,
  option('CHANGE_STATUS', 'STATUS_SHEET'),
];

type ActiveState = ReturnType<typeof listMockActiveApplicationStates>[number];

/** 명세 B18 「확인 건」 표에서 이 기록에 맞는 앞 행 하나(mock이 쓰는 행만). */
function findRule(
  state: ActiveState,
): { event: string; options: StatusConfirmationOption[] } | null {
  if (state.status === 'DOCUMENT_TARGET') {
    return state.hasReviewSubmission
      ? { event: 'WINNER_ANNOUNCE', options: WINNER_OPTIONS }
      : { event: 'DOC_SUBMIT', options: SUBMISSION_OPTIONS };
  }
  if (state.status === 'SELECTED' || state.status === 'RESERVE') {
    return { event: 'CONTRACT', options: CONTRACT_OPTIONS };
  }
  return null;
}

/** B18 mock. 숨긴 건은 뺀다. */
export function findMockStatusConfirmations(): StatusConfirmationsResponse {
  const items: StatusConfirmationItem[] = [];
  for (const state of listMockActiveApplicationStates()) {
    const rule = findRule(state);
    const schedule = rule ? MOCK_PAST_SCHEDULES[state.applicationId]?.[rule.event] : undefined;
    if (!rule || !schedule || state.noticeId === null || state.statusFlow === null) {
      continue;
    }
    const confirmationKey = `${state.status}:${rule.event}`;
    if (hiddenKeys.has(`${state.applicationId}|${confirmationKey}`)) {
      continue;
    }
    items.push({
      confirmationKey,
      applicationId: state.applicationId,
      noticeId: state.noticeId,
      title: state.noticeTitle,
      status: state.status,
      statusFlow: state.statusFlow,
      schedule,
      options: rule.options,
    });
  }
  items.sort((a, b) => a.schedule.date.localeCompare(b.schedule.date));
  return { asOf: MOCK_AS_OF, items };
}

/** B19 mock. 오늘 하루·계속 숨김을 구분하지 않고 앱이 켜져 있는 동안 숨긴다. */
export function hideMockStatusConfirmation(
  applicationId: string,
  body: { confirmationKey?: string; hide?: StatusConfirmationHide },
): null {
  if (!body.confirmationKey || !body.hide) {
    throw new ApiError(400, 'VALIDATION_FAILED', '숨길 확인 건을 알 수 없어요.');
  }
  hiddenKeys.add(`${applicationId}|${body.confirmationKey}`);
  return null;
}
