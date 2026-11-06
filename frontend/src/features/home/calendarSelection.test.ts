import {
  createCalendarSelection,
  findFirstEventDate,
  getSelectedSchedule,
} from './calendarSelection';
import type { ScheduleEvent } from './types';

function createEvent(id: string, date: string): ScheduleEvent {
  return {
    id,
    date,
    label: '접수 마감',
    announcementId: `notice-${id}`,
    announcementTitle: `공고 ${id}`,
  };
}

const novemberEvents = [
  createEvent('a', '2026-11-03'),
  createEvent('b', '2026-11-05'),
  createEvent('c', '2026-11-26'),
];

describe('홈 달력 첫 일정 날짜', () => {
  test('주 안에서 기준일 이후 첫 일정 날짜를 고른다', () => {
    expect(findFirstEventDate(novemberEvents, '2026-11-01', '2026-11-04')).toBe('2026-11-05');
  });

  test('주 안에 일정이 없으면 null', () => {
    expect(findFirstEventDate(novemberEvents, '2026-11-08', '2026-11-08')).toBeNull();
  });
});

describe('홈 달력 고른 날짜', () => {
  test('고르지 않았으면 자동 날짜와 그날 일정을 보여 준다', () => {
    expect(getSelectedSchedule(null, novemberEvents, '2026-11-05')).toEqual({
      date: '2026-11-05',
      events: [novemberEvents[1]],
    });
    expect(getSelectedSchedule(null, novemberEvents, null)).toBeNull();
  });

  test('고른 날짜는 자동 날짜보다 먼저다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberEvents);
    expect(getSelectedSchedule(selection, novemberEvents, '2026-11-03')).toEqual({
      date: '2026-11-26',
      events: [novemberEvents[2]],
    });
  });

  test('다시 불러온 일정 범위에 고른 날짜가 없으면 고를 때 기억한 일정을 쓴다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberEvents);
    const octoberEvents = [createEvent('d', '2026-10-15')];
    expect(getSelectedSchedule(selection, octoberEvents, '2026-10-15')).toEqual(selection);
  });

  test('받은 일정에 고른 날짜가 있으면 새 일정을 쓴다', () => {
    const selection = createCalendarSelection('2026-11-26', novemberEvents);
    const refreshed = [createEvent('c', '2026-11-26'), createEvent('e', '2026-11-26')];
    expect(getSelectedSchedule(selection, refreshed, null)?.events).toEqual(refreshed);
  });
});
