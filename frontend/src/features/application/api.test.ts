import { getSummary, toApplicationList } from './api';
import type { HousingApplicationListItemResponse } from './types';

type Item = HousingApplicationListItemResponse;

const base: Item = {
  applicationId: '1024',
  noticeId: 'notice-lh-jeju',
  agency: 'LH',
  noticeTitle: '제주 청년 매입임대',
  corrected: false,
  statusFlow: 'STANDARD',
  completed: false,
  status: 'DOCUMENT_TARGET',
  terminationReason: null,
  statusRecordedAt: '2026-10-25T09:30:00+09:00',
  applicantType: 'YOUTH',
  supplyClass: 'GENERAL',
  priorityCategory: null,
  assessment: {
    assessmentState: 'JUDGED',
    failureReason: null,
    rank: { state: 'RANKED', value: 2 },
  },
  nextSchedule: {
    event: 'DOC_SUBMIT',
    point: 'END',
    sourceLabel: '서류 제출',
    dateStatus: 'FIXED',
    date: '2026-10-30',
    time: null,
  },
  multipleApplicationNotice: '서류를 내면 다른 공고에 신청할 수 없어요',
  documentProgress: { prepared: 2, total: 8 },
};

function convert(item: Item) {
  return toApplicationList({ asOf: '2026-10-23T09:30:00+09:00', items: [item] })[0];
}

describe('B2 신청 카드 요약 줄', () => {
  test('등록할 때 고른 순위가 판정 순위보다 먼저다', () => {
    expect(getSummary({ ...base, priorityCategory: { answerState: 'ANSWERED', rank: 1 } })).toBe(
      '청년 · 일반공급 · 1순위',
    );
  });

  test('고른 순위가 없으면 판정이 끝났을 때만 예상 순위를 붙인다', () => {
    expect(getSummary(base)).toBe('청년 · 일반공급 · 예상 2순위');
    expect(
      getSummary({
        ...base,
        assessment: { assessmentState: 'UPDATING', failureReason: null, rank: null },
      }),
    ).toBe('청년 · 일반공급');
  });

  test('공고를 연결하지 않은 기록은 직접 입력이다', () => {
    expect(getSummary({ ...base, noticeId: null })).toBe('직접 입력');
  });
});

describe('B2 응답 → 카드', () => {
  test('진행 중 기록은 다음 할 일과 중복 신청 안내를 보인다', () => {
    expect(convert(base)).toMatchObject({
      id: '1024',
      isCompleted: false,
      nextAction: {
        title: '서류 제출하기',
        dueText: '10.30 (금) 마감',
        daysLeft: 7,
        documents: { prepared: 2, total: 8 },
      },
      multipleApplicationNotice: '서류를 내면 다른 공고에 신청할 수 없어요',
    });
  });

  test('종료 기록은 다음 할 일과 중복 신청 안내가 없고 종료 이유를 넘긴다', () => {
    expect(
      convert({
        ...base,
        completed: true,
        terminationReason: 'NOT_SELECTED',
        nextSchedule: null,
      }),
    ).toMatchObject({
      isCompleted: true,
      closedReason: 'NOT_SELECTED',
      nextAction: null,
      multipleApplicationNotice: null,
    });
  });
});
