import {
  addReceivedNotifications,
  createReceivedNotification,
  formatReceivedTime,
  parseReceivedNotifications,
  type ReceivedNotification,
} from './receivedNotifications';

/** 받은 알림 최대 보관 개수 */
const RECEIVED_NOTIFICATION_LIMIT = 50;

function makeItem(id: string, receivedAt: string): ReceivedNotification {
  return { id, title: `제목 ${id}`, body: '본문', receivedAt, data: {} };
}

describe('createReceivedNotification', () => {
  it('기기 알림을 목록 한 건으로 바꾼다', () => {
    const date = Date.UTC(2026, 10, 12, 0, 0);
    expect(
      createReceivedNotification({
        identifier: 'a',
        title: ' 오늘 서류 제출 마감이에요 ',
        body: '행복주택 강서 A · 오늘 18:00까지',
        date,
        data: { version: 1, type: 'DOCUMENT_DEADLINE', applicationId: '7' },
      }),
    ).toEqual({
      id: 'a',
      title: '오늘 서류 제출 마감이에요',
      body: '행복주택 강서 A · 오늘 18:00까지',
      receivedAt: '2026-11-12T00:00:00.000Z',
      data: { version: 1, type: 'DOCUMENT_DEADLINE', applicationId: '7' },
    });
  });

  it('본문·data가 없으면 빈 값으로 둔다', () => {
    const item = createReceivedNotification({
      identifier: 'a',
      title: '제목',
      body: null,
      date: 0,
      data: null,
    });
    expect(item?.body).toBe('');
    expect(item?.data).toEqual({});
  });

  it('제목이 없거나 시각이 잘못되면 넣지 않는다', () => {
    const base = { identifier: 'a', body: '본문', data: {} };
    expect(createReceivedNotification({ ...base, title: '  ', date: 0 })).toBeNull();
    expect(createReceivedNotification({ ...base, title: null, date: 0 })).toBeNull();
    expect(createReceivedNotification({ ...base, title: '제목', date: Number.NaN })).toBeNull();
  });
});

describe('addReceivedNotifications', () => {
  it('받은 시각 최신순으로 더한다', () => {
    const list = [makeItem('a', '2026-11-10T00:00:00.000Z')];
    const next = addReceivedNotifications(list, [
      makeItem('b', '2026-11-12T00:00:00.000Z'),
      makeItem('c', '2026-11-09T00:00:00.000Z'),
    ]);
    expect(next.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('같은 id는 한 번만 남기고, 새 것이 없으면 처음 목록을 그대로 돌려준다', () => {
    const list = [makeItem('a', '2026-11-10T00:00:00.000Z')];
    expect(addReceivedNotifications(list, [makeItem('a', '2026-11-12T00:00:00.000Z')])).toBe(list);
    const next = addReceivedNotifications(
      [],
      [makeItem('b', '2026-11-10T00:00:00.000Z'), makeItem('b', '2026-11-11T00:00:00.000Z')],
    );
    expect(next).toHaveLength(1);
  });

  it(`최대 ${RECEIVED_NOTIFICATION_LIMIT}개만 남기고 오래된 것을 버린다`, () => {
    const items = Array.from({ length: RECEIVED_NOTIFICATION_LIMIT + 2 }, (_, index) =>
      makeItem(String(index), new Date(Date.UTC(2026, 9, 1) + index * 60_000).toISOString()),
    );
    const next = addReceivedNotifications([], items);
    expect(next).toHaveLength(RECEIVED_NOTIFICATION_LIMIT);
    expect(next[0].id).toBe(String(RECEIVED_NOTIFICATION_LIMIT + 1));
    expect(next.some((item) => item.id === '0')).toBe(false);
  });
});

describe('parseReceivedNotifications', () => {
  it('저장값을 읽는다', () => {
    const stored = JSON.stringify([makeItem('a', '2026-11-10T00:00:00.000Z')]);
    expect(parseReceivedNotifications(stored)).toEqual([makeItem('a', '2026-11-10T00:00:00.000Z')]);
  });

  it('없거나 깨졌으면 빈 목록, 모양이 틀린 항목은 뺀다', () => {
    expect(parseReceivedNotifications(null)).toEqual([]);
    expect(parseReceivedNotifications('{')).toEqual([]);
    expect(parseReceivedNotifications('{"id":"a"}')).toEqual([]);
    expect(
      parseReceivedNotifications(
        JSON.stringify([{ id: 'a' }, makeItem('b', '2026-11-10T00:00:00.000Z')]),
      ).map((item) => item.id),
    ).toEqual(['b']);
  });
});

describe('formatReceivedTime', () => {
  const now = new Date(2026, 10, 12, 15, 30);

  it('오늘 받았으면 「오늘 09:00」', () => {
    expect(formatReceivedTime(new Date(2026, 10, 12, 9, 0).toISOString(), now)).toBe('오늘 09:00');
  });

  it('다른 날이면 「11.09 (월)」', () => {
    expect(formatReceivedTime(new Date(2026, 10, 9, 9, 0).toISOString(), now)).toBe('11.09 (월)');
  });
});
