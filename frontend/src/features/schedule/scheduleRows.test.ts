import type { ScheduleItem } from '@/features/schedule/types';

import {
  getScheduleDetailText,
  getScheduleItemRoute,
  getScheduleKindLabel,
  sortDayItems,
} from './scheduleRows';

function createItem(overrides: Partial<ScheduleItem>): ScheduleItem {
  return {
    id: 'a',
    kind: 'interest',
    noticeId: 'notice-a',
    noticeTitle: '경기 행복주택',
    applicationId: null,
    event: 'APPLY',
    eventName: '접수',
    start: '2026-11-12',
    end: '2026-11-16',
    startTime: '10:00',
    endTime: '18:00',
    hasStart: true,
    hasEnd: true,
    isSingleDay: false,
    periodStart: { date: '2026-11-12', time: '10:00' },
    periodEnd: { date: '2026-11-16', time: '18:00' },
    ...overrides,
  };
}

function createSingleDay(event: string, time: string | null): ScheduleItem {
  return createItem({
    kind: 'mine',
    event,
    eventName: event,
    start: '2026-11-19',
    end: '2026-11-19',
    startTime: time,
    endTime: time,
    isSingleDay: true,
    periodStart: { date: '2026-11-19', time },
    periodEnd: { date: '2026-11-19', time },
  });
}

describe('고른 날 아래 줄', () => {
  const period = createItem({});
  // 아래 일정과 겹치지 않는 오늘
  const today = '2026-11-01';

  test('기간 첫날·중간 날·마지막 날', () => {
    expect(getScheduleDetailText(period, '2026-11-12', today)).toBe(
      '10:00 시작 · 11.16 (월) 18:00 마감',
    );
    expect(getScheduleDetailText(period, '2026-11-14', today)).toBe('11.16 (월) 18:00 마감');
    expect(getScheduleDetailText(period, '2026-11-16', today)).toBe('18:00 마감');
  });

  test('시각이 없으면 시각만 뺀다', () => {
    const noTime = createItem({
      periodStart: { date: '2026-11-12', time: null },
      periodEnd: { date: '2026-11-16', time: null },
    });
    expect(getScheduleDetailText(noTime, '2026-11-12', today)).toBe('시작 · 11.16 (월) 마감');
    expect(getScheduleDetailText(noTime, '2026-11-16', today)).toBe('마감');
  });

  test('하루 안에 시작·마감하는 기간', () => {
    const sameDay = createItem({
      end: '2026-11-12',
      periodEnd: { date: '2026-11-12', time: '18:00' },
    });
    expect(getScheduleDetailText(sameDay, '2026-11-12', today)).toBe('10:00 시작 · 18:00 마감');
  });

  test('끝을 받지 못한 기간은 끝을 쓰지 않는다', () => {
    const open = createItem({ periodEnd: null, hasEnd: false });
    expect(getScheduleDetailText(open, '2026-11-12', today)).toBe('10:00 시작');
    expect(getScheduleDetailText(open, '2026-11-14', today)).toBe('');
  });

  test('하루짜리는 시각 + 동작', () => {
    expect(
      getScheduleDetailText(createSingleDay('WINNER_ANNOUNCE', '14:00'), '2026-11-19', today),
    ).toBe('14:00 발표');
    expect(getScheduleDetailText(createSingleDay('CONTRACT', '10:00'), '2026-11-19', today)).toBe(
      '10:00 계약',
    );
    expect(getScheduleDetailText(createSingleDay('MOVE_IN', null), '2026-11-19', today)).toBe(
      '입주',
    );
    expect(
      getScheduleDetailText(
        createSingleDay('APPLICATION_DELETE_DEADLINE', '18:00'),
        '2026-11-19',
        today,
      ),
    ).toBe('18:00 마감');
    expect(getScheduleDetailText(createSingleDay('OTHER', '15:00'), '2026-11-19', today)).toBe(
      '15:00',
    );
  });

  test('하루짜리 일정이 오늘이면 앞에 「오늘」', () => {
    const singleDay = '2026-11-19';
    expect(
      getScheduleDetailText(createSingleDay('WINNER_ANNOUNCE', '10:00'), singleDay, singleDay),
    ).toBe('오늘 10:00 발표');
    expect(
      getScheduleDetailText(
        createSingleDay('APPLICATION_DELETE_DEADLINE', '18:00'),
        singleDay,
        singleDay,
      ),
    ).toBe('오늘 18:00 마감');
    expect(getScheduleDetailText(createSingleDay('MOVE_IN', null), singleDay, singleDay)).toBe(
      '오늘 입주',
    );
    // 기타는 동작이 없어 시각만 둔다.
    expect(getScheduleDetailText(createSingleDay('OTHER', '15:00'), singleDay, singleDay)).toBe(
      '15:00',
    );
  });

  test('기간 마감이 오늘이면 「오늘 … 마감」, 날짜는 쓰지 않는다', () => {
    const endDay = '2026-11-16';
    expect(getScheduleDetailText(period, endDay, endDay)).toBe('오늘 18:00 마감');
    // 지난 날을 볼 때도 마감 날이 오늘이면 날짜 대신 「오늘」
    expect(getScheduleDetailText(period, '2026-11-12', endDay)).toBe(
      '10:00 시작 · 오늘 18:00 마감',
    );
    expect(getScheduleDetailText(period, '2026-11-14', endDay)).toBe('오늘 18:00 마감');
    const sameDay = createItem({
      end: '2026-11-12',
      periodEnd: { date: '2026-11-12', time: '18:00' },
    });
    expect(getScheduleDetailText(sameDay, '2026-11-12', '2026-11-12')).toBe(
      '10:00 시작 · 오늘 18:00 마감',
    );
  });
});

describe('윗줄 일정 종류', () => {
  test('내 신청은 공고 상세와 같은 이름, 기타는 원문 표기', () => {
    expect(getScheduleKindLabel(createItem({}))).toBe('접수');
    expect(
      getScheduleKindLabel(createItem({ event: 'WINNER_ANNOUNCE', eventName: '당첨 발표' })),
    ).toBe('당첨자 발표');
    expect(getScheduleKindLabel(createItem({ event: 'OTHER', eventName: '현장 접수' }))).toBe(
      '현장 접수',
    );
  });
});

describe('줄을 누르면 가는 곳', () => {
  const byNotice = new Map([['notice-a', 'application-1']]);

  test('관심 지역 공고는 공고 상세', () => {
    expect(getScheduleItemRoute(createItem({}), byNotice)).toEqual({
      pathname: '/announcements/[id]',
      params: { id: 'notice-a' },
    });
  });

  test('내 신청은 공고 상세 일정 탭, 서류 제출은 찾은 신청 기록의 서류 탭', () => {
    expect(getScheduleItemRoute(createItem({ kind: 'mine', event: 'CONTRACT' }), byNotice)).toEqual(
      { pathname: '/announcements/[id]', params: { id: 'notice-a', tab: 'schedule' } },
    );
    expect(
      getScheduleItemRoute(createItem({ kind: 'mine', event: 'DOC_SUBMIT' }), byNotice),
    ).toEqual({
      pathname: '/applications/[applicationId]/tasks',
      params: { applicationId: 'application-1', tab: 'documents' },
    });
  });

  test('신청 기록을 찾지 못한 서류 제출은 공고 상세 일정 탭', () => {
    expect(
      getScheduleItemRoute(createItem({ kind: 'mine', event: 'DOC_SUBMIT' }), new Map()),
    ).toEqual({
      pathname: '/announcements/[id]',
      params: { id: 'notice-a', tab: 'schedule' },
    });
  });
});

describe('그날 줄 순서', () => {
  test('내 신청 먼저, 그 안에서 마감이 빠른 순', () => {
    const items = [
      createItem({ id: 'late', periodEnd: { date: '2026-11-20', time: '18:00' } }),
      createItem({ id: 'mine', kind: 'mine', periodEnd: { date: '2026-11-30', time: null } }),
      createItem({ id: 'early', periodEnd: { date: '2026-11-16', time: '17:00' } }),
      createItem({ id: 'open', periodEnd: null }),
    ];
    expect(sortDayItems(items).map((item) => item.id)).toEqual(['mine', 'early', 'late', 'open']);
  });
});
