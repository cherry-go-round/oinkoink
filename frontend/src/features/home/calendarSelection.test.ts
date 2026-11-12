import type { ScheduleItem } from '@/features/schedule/types';

import {
  createCalendarSelection,
  findFirstScheduleDate,
  getSelectedSchedule,
} from './calendarSelection';

function createItem(id: string, start: string, end = start): ScheduleItem {
  return {
    id,
    kind: 'interest',
    noticeId: `notice-${id}`,
    noticeTitle: `공고 ${id}`,
    applicationId: null,
    event: 'APPLY',
    eventName: '접수',
    start,
    end,
    startTime: null,
    endTime: null,
    hasStart: true,
    hasEnd: true,
    isSingleDay: start === end,
    periodStart: { date: start, time: null },
    periodEnd: { date: end, time: null },
  };
}

const novemberItems = [
  createItem('a', '2026-11-03'),
  createItem('b', '2026-11-05'),
  createItem('c', '2026-11-26'),
];

describe('홈 달력 첫 일정 날짜', () => {
  test('주 안에서 기준일 이후 첫 일정 날짜를 고른다', () => {
    expect(findFirstScheduleDate(novemberItems, '2026-11-01', '2026-11-04')).toBe('2026-11-05');
  });

  test('주 안에 일정이 없으면 null', () => {
    expect(findFirstScheduleDate(novemberItems, '2026-11-08', '2026-11-08')).toBeNull();
  });

  test('기준일 전에 시작해 아직 이어지는 기간이면 기준일이 첫 날짜다', () => {
    const items = [createItem('p', '2026-10-28', '2026-11-06')];
    expect(findFirstScheduleDate(items, '2026-11-01', '2026-11-04')).toBe('2026-11-04');
    expect(findFirstScheduleDate(items, '2026-11-08', '2026-11-08')).toBeNull();
  });
});

describe('홈 달력 고른 날짜', () => {
  test('고르지 않았으면 자동 날짜와 그날 일정을 보여 준다', () => {
    expect(getSelectedSchedule(null, novemberItems, '2026-11-05')).toEqual({
      date: '2026-11-05',
      items: [novemberItems[1]],
    });
    expect(getSelectedSchedule(null, novemberItems, null)).toBeNull();
  });

  test('기간 중간 날짜를 고르면 그 기간이 그날 일정이다', () => {
    const period = createItem('p', '2026-11-02', '2026-11-10');
    expect(createCalendarSelection('2026-11-06', [period, ...novemberItems]).items).toEqual([
      period,
    ]);
  });

  test('고른 날짜는 자동 날짜보다 먼저다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberItems);
    expect(getSelectedSchedule(selection, novemberItems, '2026-11-03')).toEqual({
      date: '2026-11-26',
      items: [novemberItems[2]],
    });
  });

  test('다시 불러온 일정 범위에 고른 날짜가 없으면 고를 때 기억한 일정을 쓴다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberItems);
    const octoberItems = [createItem('d', '2026-10-15')];
    expect(getSelectedSchedule(selection, octoberItems, '2026-10-15')).toEqual(selection);
  });

  test('받은 일정에 고른 날짜가 있으면 새 일정을 쓴다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberItems);
    const refreshed = [createItem('c', '2026-11-26'), createItem('e', '2026-11-26')];
    expect(getSelectedSchedule(selection, refreshed, null)?.items).toEqual(refreshed);
  });
});
