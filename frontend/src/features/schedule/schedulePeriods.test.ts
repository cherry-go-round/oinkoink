import type { HomeScheduleResponse } from '@/features/home/types';

import {
  filterDayScheduleItems,
  getScheduleDateText,
  getScheduleTitle,
  layoutWeekSegments,
  listMonthWeekStarts,
  toScheduleItems,
  toScheduleItemsInRange,
} from './schedulePeriods';

type EventResponse = HomeScheduleResponse['events'][number];

const MONTH = '2026-11-01';

function createEvent(overrides: Partial<EventResponse>): EventResponse {
  return {
    eventId: 'id',
    date: '2026-11-04',
    time: null,
    event: 'DOC_SUBMIT',
    point: null,
    sourceLabel: '서류 제출',
    noticeId: 'notice-a',
    noticeTitle: '행복주택 A',
    isMyApplication: true,
    ...overrides,
  };
}

function createPeriod(
  noticeId: string,
  event: string,
  start: string,
  end: string,
  isMyApplication = true,
): EventResponse[] {
  const base = { noticeId, noticeTitle: noticeId, event, isMyApplication };
  return [
    createEvent({ ...base, eventId: `${noticeId}:${event}:START`, date: start, point: 'START' }),
    createEvent({ ...base, eventId: `${noticeId}:${event}:END`, date: end, point: 'END' }),
  ];
}

describe('toScheduleItems', () => {
  it('같은 공고·같은 일정의 시작·끝을 한 기간으로 묶는다', () => {
    const items = toScheduleItems(
      [
        createEvent({ eventId: 'a:END', date: '2026-11-10', point: 'END', time: '18:00' }),
        createEvent({ eventId: 'a:START', date: '2026-11-04', point: 'START', time: '09:00' }),
      ],
      MONTH,
    );
    expect(items).toEqual([
      expect.objectContaining({
        id: 'a:START',
        start: '2026-11-04',
        end: '2026-11-10',
        startTime: '09:00',
        endTime: '18:00',
        hasStart: true,
        hasEnd: true,
        isSingleDay: false,
      }),
    ]);
  });

  it('하루짜리 일정(point null)은 그날 하루다', () => {
    const [item] = toScheduleItems(
      [createEvent({ event: 'WINNER_ANNOUNCE', sourceLabel: '발표', date: '2026-11-20' })],
      MONTH,
    );
    expect(item).toMatchObject({ start: '2026-11-20', end: '2026-11-20', isSingleDay: true });
    expect(item.eventName).toBe('당첨 발표');
  });

  it('같은 날 시작·끝이면 한 쌍으로 묶는다', () => {
    const items = toScheduleItems(createPeriod('a', 'APPLY', '2026-11-05', '2026-11-05'), MONTH);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ start: '2026-11-05', end: '2026-11-05', hasEnd: true });
  });

  it('끝점만 받았으면 그달 1일부터, 시작점만 받았으면 그달 마지막 날까지 잇는다', () => {
    const items = toScheduleItems(
      [
        createEvent({ eventId: 'a:END', noticeId: 'a', date: '2026-11-03', point: 'END' }),
        createEvent({ eventId: 'b:START', noticeId: 'b', date: '2026-11-25', point: 'START' }),
      ],
      MONTH,
    );
    expect(items).toEqual([
      expect.objectContaining({ id: 'a:END', start: '2026-11-01', hasStart: false, hasEnd: true }),
      expect.objectContaining({ id: 'b:START', end: '2026-11-30', hasStart: true, hasEnd: false }),
    ]);
  });

  it('같은 공고에 같은 코드의 일정이 둘이어도 일정 항목별로 묶는다', () => {
    const items = toScheduleItems(
      [
        createEvent({ eventId: 'n:si-1:START', date: '2026-11-02', point: 'START' }),
        createEvent({ eventId: 'n:si-2:START', date: '2026-11-03', point: 'START' }),
        createEvent({ eventId: 'n:si-1:END', date: '2026-11-04', point: 'END' }),
        createEvent({ eventId: 'n:si-2:END', date: '2026-11-20', point: 'END' }),
      ],
      MONTH,
    );
    expect(items.map((item) => [item.start, item.end])).toEqual([
      ['2026-11-02', '2026-11-04'],
      ['2026-11-03', '2026-11-20'],
    ]);
  });

  it('시작·끝이 모두 달 밖인 기간은 그달 전체로 잇고, 달과 겹치지 않으면 그리지 않는다', () => {
    const items = toScheduleItems(
      [
        ...createPeriod('span', 'APPLY', '2026-02-24', '2026-12-31', false),
        ...createPeriod('before', 'APPLY', '2026-10-01', '2026-10-20', false),
        createEvent({ eventId: 'past:DAY', date: '2026-10-30' }),
      ],
      MONTH,
    );
    expect(items).toEqual([
      expect.objectContaining({
        noticeId: 'span',
        start: '2026-11-01',
        end: '2026-11-30',
        startTime: null,
        hasStart: false,
        hasEnd: false,
      }),
    ]);
    expect(getScheduleDateText(items[0], '2026-11-10')).toBe('02.24 (화) ~ 12.31 (목)');
  });

  it('범위 밖 시작점은 시각을 보이지 않고, 달 안의 끝점은 그대로 잇는다', () => {
    const [item] = toScheduleItems(
      [
        createEvent({ eventId: 'p:START', date: '2026-10-25', point: 'START', time: '10:00' }),
        createEvent({ eventId: 'p:END', date: '2026-11-05', point: 'END', time: '17:00' }),
      ],
      MONTH,
    );
    expect(item).toMatchObject({
      start: '2026-11-01',
      end: '2026-11-05',
      startTime: null,
      endTime: '17:00',
      hasStart: false,
      hasEnd: true,
    });
  });

  it('달이 아닌 범위(홈 4주)로도 자르고, 범위 밖 하루짜리 일정은 뺀다', () => {
    const items = toScheduleItemsInRange(
      [
        ...createPeriod('span', 'APPLY', '2026-10-20', '2026-12-10', false),
        createEvent({ eventId: 'in:DAY', noticeId: 'in', date: '2026-11-20' }),
        createEvent({ eventId: 'out:DAY', noticeId: 'out', date: '2026-11-29' }),
      ],
      '2026-11-01',
      '2026-11-28',
    );
    expect(items.map((item) => [item.noticeId, item.start, item.end])).toEqual([
      ['in', '2026-11-20', '2026-11-20'],
      ['span', '2026-11-01', '2026-11-28'],
    ]);
  });

  it('모르는 일정 코드는 원문 표기를 이름으로 쓴다', () => {
    const [item] = toScheduleItems([createEvent({ event: 'X', sourceLabel: '현장 접수' })], MONTH);
    expect(item.eventName).toBe('현장 접수');
  });

  it('내 신청 일정을 먼저, 그 안에서는 일찍 시작하는 순으로 둔다', () => {
    const items = toScheduleItems(
      [
        ...createPeriod('interest', 'APPLY', '2026-11-01', '2026-11-03', false),
        ...createPeriod('late', 'DOC_SUBMIT', '2026-11-10', '2026-11-12'),
        ...createPeriod('early', 'DOC_SUBMIT', '2026-11-02', '2026-11-04'),
      ],
      MONTH,
    );
    expect(items.map((item) => item.noticeId)).toEqual(['early', 'late', 'interest']);
  });
});

describe('listMonthWeekStarts', () => {
  it('1일이 든 주부터 마지막 날이 든 주까지 일요일을 준다', () => {
    expect(listMonthWeekStarts('2026-11-01')).toEqual([
      '2026-11-01',
      '2026-11-08',
      '2026-11-15',
      '2026-11-22',
      '2026-11-29',
    ]);
    expect(listMonthWeekStarts('2026-10-01')).toEqual([
      '2026-09-27',
      '2026-10-04',
      '2026-10-11',
      '2026-10-18',
      '2026-10-25',
    ]);
  });
});

describe('주 막대 줄 배치', () => {
  // 줄 수 제한 없이 배치한 한 주의 막대 조각
  function listWeekSegments(
    items: Parameters<typeof layoutWeekSegments>[0],
    weekStart: Parameters<typeof layoutWeekSegments>[1],
  ) {
    return layoutWeekSegments(items, weekStart, Number.POSITIVE_INFINITY).segments;
  }

  // Figma 11월 둘째 주(11.08~14)와 같은 배치
  const items = toScheduleItems(
    [
      ...createPeriod('happy-a', 'DOC_SUBMIT', '2026-11-04', '2026-11-10'),
      ...createPeriod('jeju', 'DOC_SUBMIT', '2026-11-12', '2026-11-16'),
      ...createPeriod('lh-jeonse', 'APPLY', '2026-11-09', '2026-11-12', false),
    ],
    MONTH,
  );

  it('주 경계에서 막대를 자르고 이어지는 쪽은 끝이 아니라고 표시한다', () => {
    const segments = listWeekSegments(items, '2026-11-08');
    expect(segments).toEqual([
      expect.objectContaining({
        startColumn: 0,
        endColumn: 2,
        lane: 0,
        isStart: false,
        isEnd: true,
      }),
      expect.objectContaining({
        startColumn: 4,
        endColumn: 6,
        lane: 0,
        isStart: true,
        isEnd: false,
      }),
      expect.objectContaining({
        startColumn: 1,
        endColumn: 4,
        lane: 1,
        isStart: true,
        isEnd: true,
      }),
    ]);
  });

  it('관심 지역 공고 접수는 내 신청 일정 줄 아래에 둔다', () => {
    const fourthWeek = toScheduleItems(
      [
        createEvent({ eventId: 'win', date: '2026-11-27' }),
        ...createPeriod('seoul', 'APPLY', '2026-11-18', '2026-11-25', false),
      ],
      MONTH,
    );
    const segments = listWeekSegments(fourthWeek, '2026-11-22');
    expect(segments.map((segment) => [segment.item.kind, segment.lane])).toEqual([
      ['mine', 0],
      ['interest', 1],
    ]);
  });

  it('겹치는 내 신청 일정은 아래 줄로 내린다', () => {
    const overlapping = toScheduleItems(
      [
        ...createPeriod('a', 'DOC_SUBMIT', '2026-11-02', '2026-11-05'),
        ...createPeriod('b', 'DOC_SUBMIT', '2026-11-04', '2026-11-06'),
        createEvent({ eventId: 'c', noticeId: 'c', date: '2026-11-06' }),
      ],
      MONTH,
    );
    const lanes = listWeekSegments(overlapping, '2026-11-01').map((segment) => segment.lane);
    expect(lanes).toEqual([0, 1, 0]);
  });

  it('달 첫날부터 이어진 기간(시작을 받지 못함)은 첫 조각도 시작이 아니다', () => {
    const [item] = toScheduleItems(
      [createEvent({ eventId: 'a:END', date: '2026-11-03', point: 'END' })],
      MONTH,
    );
    expect(listWeekSegments([item], '2026-11-01')[0]).toMatchObject({
      startColumn: 0,
      isStart: false,
      isEnd: true,
    });
  });
});

describe('layoutWeekSegments', () => {
  // 11.15~21 주. 19일(목, 칸 4)에 일정이 몰린다.
  const WEEK = '2026-11-15';

  function createSingles(date: string, count: number, isMyApplication = false) {
    return Array.from({ length: count }, (_, index) =>
      createEvent({
        eventId: `${date}:${index}:DAY`,
        noticeId: `${date}-${index}`,
        date,
        isMyApplication,
      }),
    );
  }

  it('하루 3개까지는 모두 막대로 그리고 「+n」이 없다', () => {
    const items = toScheduleItems(createSingles('2026-11-19', 3), MONTH);
    const { segments, hiddenCounts } = layoutWeekSegments(items, WEEK);
    expect(segments).toHaveLength(3);
    expect(hiddenCounts.size).toBe(0);
  });

  it('하루 4개면 막대 2개 + 「+2」, 5개면 「+3」', () => {
    const four = layoutWeekSegments(toScheduleItems(createSingles('2026-11-19', 4), MONTH), WEEK);
    expect(four.segments.map((segment) => segment.lane)).toEqual([0, 1]);
    expect([...four.hiddenCounts]).toEqual([[4, 2]]);

    const five = layoutWeekSegments(toScheduleItems(createSingles('2026-11-19', 5), MONTH), WEEK);
    expect([...five.hiddenCounts]).toEqual([[4, 3]]);
  });

  it('3번째 줄 기간 막대가 넘치는 날을 걸치면 그리지 않고, 걸친 날마다 「+n」으로 센다', () => {
    const items = toScheduleItems(
      [
        ...createSingles('2026-11-19', 2, true),
        createEvent({ eventId: 'x:DAY', noticeId: 'x', date: '2026-11-19' }),
        ...createPeriod('long', 'APPLY', '2026-11-17', '2026-11-20', false),
      ],
      MONTH,
    );
    const { segments, hiddenCounts } = layoutWeekSegments(items, WEEK);
    // 내 신청 두 개(0·1번째 줄)만 그리고, 3번째 줄 관심 지역 둘은 19일이 넘쳐 뺀다.
    expect(segments.map((segment) => segment.item.kind)).toEqual(['mine', 'mine']);
    expect([...hiddenCounts]).toEqual([
      [2, 1],
      [3, 1],
      [4, 2],
      [5, 1],
    ]);
  });
});

describe('filterDayScheduleItems', () => {
  it('그날 걸친 기간과 하루짜리 일정을 고른다', () => {
    const items = toScheduleItems(
      [
        ...createPeriod('jeju', 'DOC_SUBMIT', '2026-11-12', '2026-11-16'),
        ...createPeriod('lh', 'APPLY', '2026-11-09', '2026-11-12', false),
        createEvent({ eventId: 'win', date: '2026-11-20' }),
      ],
      MONTH,
    );
    expect(filterDayScheduleItems(items, '2026-11-12').map((item) => item.noticeId)).toEqual([
      'jeju',
      'lh',
    ]);
    expect(filterDayScheduleItems(items, '2026-11-19')).toEqual([]);
  });
});

describe('getScheduleTitle·getScheduleDateText', () => {
  it('내 신청 일정은 「공고 · 일정」, 관심 지역 공고 접수는 「공고 접수」', () => {
    const [mine, interest] = toScheduleItems(
      [
        ...createPeriod('제주 청년 매입임대', 'DOC_SUBMIT', '2026-11-12', '2026-11-16'),
        ...createPeriod('LH 청년 전세임대', 'APPLY', '2026-11-09', '2026-11-12', false),
      ],
      MONTH,
    );
    expect(getScheduleTitle(mine)).toBe('제주 청년 매입임대 서류 제출');
    expect(getScheduleTitle(interest)).toBe('LH 청년 전세임대 접수');
  });

  it('기간·시각과 오늘 시작·오늘 마감을 붙인다', () => {
    const [mine, interest] = toScheduleItems(
      [
        createEvent({ eventId: 'm:S', date: '2026-11-12', point: 'START', time: '09:00' }),
        createEvent({ eventId: 'm:E', date: '2026-11-16', point: 'END' }),
        createEvent({
          eventId: 'i:S',
          noticeId: 'i',
          event: 'APPLY',
          date: '2026-11-09',
          point: 'START',
          isMyApplication: false,
        }),
        createEvent({
          eventId: 'i:E',
          noticeId: 'i',
          event: 'APPLY',
          date: '2026-11-12',
          point: 'END',
          time: '18:00',
          isMyApplication: false,
        }),
      ],
      MONTH,
    );
    expect(getScheduleDateText(mine, '2026-11-12')).toBe(
      '11.12 (목) 09:00 ~ 11.16 (월) · 오늘 시작',
    );
    expect(getScheduleDateText(interest, '2026-11-12')).toBe(
      '11.09 (월) ~ 11.12 (목) 18:00 · 오늘 마감',
    );
    expect(getScheduleDateText(mine, '2026-11-13')).toBe('11.12 (목) 09:00 ~ 11.16 (월)');
  });

  it('받지 못한 끝은 비우고, 하루짜리는 날짜 하나다', () => {
    const items = toScheduleItems(
      [
        createEvent({ eventId: 'a:END', noticeId: 'a', date: '2026-11-03', point: 'END' }),
        createEvent({ eventId: 'b:START', noticeId: 'b', date: '2026-11-25', point: 'START' }),
        createEvent({ eventId: 'c', noticeId: 'c', date: '2026-11-20', time: '10:00' }),
      ],
      MONTH,
    );
    expect(items.map((item) => getScheduleDateText(item, '2026-11-20'))).toEqual([
      '~ 11.03 (화)',
      '11.20 (금) 10:00 · 오늘',
      '11.25 (수) ~',
    ]);
  });
});
