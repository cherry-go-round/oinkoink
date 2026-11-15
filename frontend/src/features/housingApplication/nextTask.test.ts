import { getDaysLeft, getDueText, getNextTask } from './nextTask';
import type { HousingApplicationListItemResponse } from './types';

type Item = HousingApplicationListItemResponse;
type Schedule = NonNullable<Item['nextSchedule']>;

const TODAY = '2026-10-23';

const fixedEnd: Schedule = {
  event: 'DOC_SUBMIT',
  point: 'END',
  sourceLabel: '서류 제출',
  dateStatus: 'FIXED',
  date: '2026-10-30',
  time: null,
};

const base: Item = {
  applicationId: '1',
  noticeId: 'notice-1',
  agency: 'LH',
  noticeTitle: '행복주택',
  corrected: false,
  statusFlow: 'STANDARD',
  completed: false,
  status: 'SUBMITTED',
  terminationReason: null,
  statusRecordedAt: '2026-10-20T09:00:00+09:00',
  applicantType: null,
  supplyClass: null,
  priorityCategory: null,
  assessment: null,
  nextSchedule: null,
};

describe('기한 줄', () => {
  test.each<[string, Schedule, string]>([
    ['확정 마감일', fixedEnd, '10.30 (금) 마감'],
    [
      '확정 시작일',
      { ...fixedEnd, event: 'WINNER', point: 'START', sourceLabel: '당첨자 발표' },
      '10.30 (금) 당첨자 발표',
    ],
    [
      '추후 공지',
      { ...fixedEnd, sourceLabel: '계약', dateStatus: 'TBD', date: null },
      '계약 · 일정 미정',
    ],
    [
      '개별 안내',
      { ...fixedEnd, sourceLabel: '계약', dateStatus: 'INDIVIDUAL_NOTICE', date: null },
      '계약 · 개별 안내',
    ],
  ])('%s', (_, schedule, expected) => {
    expect(getDueText(schedule)).toBe(expected);
  });
});

describe('남은 날', () => {
  test('확정 날짜만 센다', () => {
    expect(getDaysLeft(fixedEnd, TODAY)).toBe(7);
    expect(getDaysLeft({ ...fixedEnd, date: TODAY }, TODAY)).toBe(0);
    expect(getDaysLeft({ ...fixedEnd, dateStatus: 'TBD', date: null }, TODAY)).toBeNull();
  });

  test('지난 날짜는 null', () => {
    expect(getDaysLeft({ ...fixedEnd, date: '2026-10-22' }, TODAY)).toBeNull();
  });
});

describe('다음 할 일', () => {
  test('서류 제출 대상은 서류 제출하기와 마감을 보인다', () => {
    expect(
      getNextTask({ ...base, status: 'DOCUMENT_TARGET', nextSchedule: fixedEnd }, TODAY),
    ).toEqual({
      title: '서류 제출하기',
      dueText: '10.30 (금) 마감',
      daysLeft: 7,
    });
  });

  test('일정이 없어도 기관이 따로 연락하는 단계는 별도 안내를 보인다', () => {
    expect(getNextTask({ ...base, status: 'SELECTED' }, TODAY)).toMatchObject({
      title: '계약 준비하기',
      dueText: '계약 일정 · 별도 안내',
      daysLeft: null,
    });
    expect(getNextTask(base, TODAY)?.dueText).toBeNull();
  });

  test('예비입주자는 공고 일정과 상관없이 순번에 따라 개별 안내다', () => {
    expect(getNextTask({ ...base, status: 'RESERVE' }, TODAY)).toEqual({
      title: '입주 순번 기다리기',
      dueText: '순번에 따라 개별 안내',
      daysLeft: null,
    });
  });

  test('계약 완료와 종료 기록은 할 일이 없다', () => {
    expect(getNextTask({ ...base, status: 'CONTRACTED' }, TODAY)).toBeNull();
    expect(getNextTask({ ...base, completed: true }, TODAY)).toBeNull();
  });
});
