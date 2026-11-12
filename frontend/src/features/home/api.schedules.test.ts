import { requestApi } from '@/api/client';

import { listHomeSchedules } from './api';
import type { HomeScheduleResponse } from './types';

jest.mock('@/api/client', () => ({ requestApi: jest.fn() }));

const request = jest.mocked(requestApi);

type EventResponse = HomeScheduleResponse['events'][number];

function createEvent(overrides: Partial<EventResponse>): EventResponse {
  return {
    eventId: 'notice-a:APPLY:START',
    date: '2026-11-03',
    time: null,
    event: 'APPLY',
    point: 'START',
    sourceLabel: '접수',
    noticeId: 'notice-a',
    noticeTitle: '경기 행복주택',
    isMyApplication: false,
    ...overrides,
  };
}

function mockEvents(events: EventResponse[]) {
  request.mockResolvedValue({
    asOf: '2026-11-04T09:00:00+09:00',
    from: '2026-11-01',
    to: '2026-11-28',
    events,
  });
}

beforeEach(() => {
  request.mockReset();
});

describe('홈 공고 일정(A21)', () => {
  test('범위를 걸친 접수 기간은 범위 끝까지 이어진 기간 하나가 된다', async () => {
    mockEvents([
      createEvent({ eventId: 'notice-a:APPLY:START', date: '2026-10-20', point: 'START' }),
      createEvent({ eventId: 'notice-a:APPLY:END', date: '2026-12-10', point: 'END' }),
    ]);

    const { today, items } = await listHomeSchedules('2026-11-01', '2026-11-28', []);

    expect(today).toBe('2026-11-04');
    expect(items).toEqual([
      expect.objectContaining({
        kind: 'interest',
        start: '2026-11-01',
        end: '2026-11-28',
        hasStart: false,
        hasEnd: false,
        periodStart: { date: '2026-10-20', time: null },
        periodEnd: { date: '2026-12-10', time: null },
      }),
    ]);
  });

  test('내 신청 일정이 있는 공고는 관심 지역 일정을 빼고 한 번만 보인다', async () => {
    mockEvents([
      createEvent({ eventId: 'notice-a:APPLY:START', date: '2026-11-02', point: 'START' }),
      createEvent({ eventId: 'notice-a:APPLY:END', date: '2026-11-06', point: 'END' }),
      createEvent({
        eventId: 'notice-a:DOC_SUBMIT:DAY',
        date: '2026-11-12',
        point: null,
        event: 'DOC_SUBMIT',
        sourceLabel: '서류 제출',
        isMyApplication: true,
      }),
      createEvent({
        eventId: 'notice-b:APPLY:END',
        date: '2026-11-05',
        point: 'END',
        noticeId: 'notice-b',
      }),
    ]);

    const { items } = await listHomeSchedules('2026-11-01', '2026-11-28', []);

    expect(items.map((item) => [item.noticeId, item.kind, item.event])).toEqual([
      ['notice-a', 'mine', 'DOC_SUBMIT'],
      ['notice-b', 'interest', 'APPLY'],
    ]);
  });
});
