import { getAsOfDate, getNoticeTopLine, getReceiptBadge, getReceiptLine } from './receipt';
import type { NoticeReceipt } from './types';

function createReceipt(overrides: Partial<NoticeReceipt> = {}): NoticeReceipt {
  return {
    status: 'OPEN',
    dateStatus: 'FIXED',
    start: { date: '2026-11-03' },
    end: { date: '2026-11-07' },
    rolling: false,
    rounds: [],
    ...overrides,
  };
}

describe('getAsOfDate', () => {
  it('KST 시각에서 날짜만 남긴다', () => {
    expect(getAsOfDate('2026-10-28T23:30:00+09:00')).toBe('2026-10-28');
  });
});

describe('getReceiptLine', () => {
  it.each([
    [null, '일정 확인 필요'],
    ['TBD', '접수일 추후 공지'],
    ['INDIVIDUAL_NOTICE', '접수일 개별 안내'],
  ] as const)('일정이 확정되지 않았으면(%s) 날짜 없이 문구만 보인다', (dateStatus, expected) => {
    expect(getReceiptLine(createReceipt({ dateStatus }))).toBe(expected);
  });

  it('시작·끝이 있으면 기간을 점 날짜로 보인다', () => {
    expect(getReceiptLine(createReceipt())).toBe('접수일 2026.11.03 ~ 2026.11.07');
  });

  it('공고 카드는 날짜 앞말을 「접수」로 쓴다', () => {
    expect(getReceiptLine(createReceipt(), '접수')).toBe('접수 2026.11.03 ~ 2026.11.07');
    expect(getReceiptLine(createReceipt({ end: null }), '접수')).toBe('접수 2026.11.03 ~');
    expect(getReceiptLine(createReceipt({ dateStatus: 'TBD' }), '접수')).toBe('접수일 추후 공지');
  });

  it('접수 행이 여러 개면 한 줄로 줄인다', () => {
    const round = {
      applyTrackId: 'T1',
      sourceLabel: '1순위 접수',
      start: null,
      end: null,
      status: 'OPEN' as const,
    };
    expect(getReceiptLine(createReceipt({ rounds: [round, round] }))).toBe('유형별 접수일 상이');
  });

  it('수시 접수는 끝 날짜가 있을 때만 붙인다', () => {
    expect(getReceiptLine(createReceipt({ rolling: true }))).toBe('수시 접수 · 2026.11.07까지');
    expect(getReceiptLine(createReceipt({ rolling: true, end: null }))).toBe('수시 접수');
  });

  it('시작이나 끝 하나만 있으면 있는 쪽만 보인다', () => {
    expect(getReceiptLine(createReceipt({ end: null }))).toBe('접수일 2026.11.03 ~');
    expect(getReceiptLine(createReceipt({ start: null }))).toBe('접수일 ~ 2026.11.07');
    expect(getReceiptLine(createReceipt({ start: null, end: null }))).toBe('일정 확인 필요');
  });
});

describe('getReceiptBadge', () => {
  it('날짜가 확정이 아니면 배지를 만들지 않는다', () => {
    expect(getReceiptBadge(createReceipt({ dateStatus: 'TBD' }), '2026-11-03')).toBeNull();
  });

  it('접수 시작 전이면 내일 시작과 D-n을 나눈다', () => {
    const receipt = createReceipt({ status: 'UPCOMING', start: { date: '2026-11-10' } });
    expect(getReceiptBadge(receipt, '2026-11-09')).toEqual({ kind: 'receiptStartsTomorrow' });
    expect(getReceiptBadge(receipt, '2026-11-07')).toEqual({ kind: 'receiptStartsIn', days: 3 });
  });

  it('접수 중이면 마감까지 남은 날을 센다(월 경계 포함)', () => {
    const receipt = createReceipt({ end: { date: '2026-12-02' } });
    expect(getReceiptBadge(receipt, '2026-11-29')).toEqual({ kind: 'closesIn', days: 3 });
  });

  it('오늘 마감이면 원문 시각을 붙이고, 없으면 null로 둔다', () => {
    const withTime = createReceipt({ end: { date: '2026-11-07', time: '17:00' } });
    expect(getReceiptBadge(withTime, '2026-11-07')).toEqual({ kind: 'closesToday', time: '17:00' });
    expect(getReceiptBadge(createReceipt(), '2026-11-07')).toEqual({
      kind: 'closesToday',
      time: null,
    });
  });

  it('마감이 지났거나 접수가 끝났으면 배지가 없다', () => {
    expect(getReceiptBadge(createReceipt(), '2026-11-08')).toBeNull();
    expect(getReceiptBadge(createReceipt({ status: 'CLOSED' }), '2026-11-05')).toBeNull();
  });
});

describe('getNoticeTopLine', () => {
  const open = {
    canceled: false,
    receipt: createReceipt({ end: { date: '2026-11-10', time: '17:00' } }),
  };

  it.each([
    ['2026-11-10', '오늘 17:00 마감', 'urgent'],
    ['2026-11-09', '마감 D-1', 'urgent'],
    ['2026-11-08', '마감 D-2', 'urgent'],
    ['2026-11-07', '마감 D-3', 'normal'],
  ] as const)('접수 중이면 %s 기준 「%s」(%s)', (today, text, tone) => {
    expect(getNoticeTopLine(open, today)).toEqual({ text, tone });
  });

  it('오늘 마감인데 원문 시각이 없으면 「오늘 마감」', () => {
    const notice = { canceled: false, receipt: createReceipt() };
    expect(getNoticeTopLine(notice, '2026-11-07')).toEqual({ text: '오늘 마감', tone: 'urgent' });
  });

  it('접수 전이면 내일 시작과 D-n을 남색으로 나눈다', () => {
    const notice = {
      canceled: false,
      receipt: createReceipt({ status: 'UPCOMING', start: { date: '2026-11-10' } }),
    };
    expect(getNoticeTopLine(notice, '2026-11-09')).toEqual({
      text: '내일 접수 시작!',
      tone: 'normal',
    });
    expect(getNoticeTopLine(notice, '2026-11-02')).toEqual({
      text: '접수 시작 D-8',
      tone: 'normal',
    });
  });

  it('일정이 확정되지 않은 접수 전 공고는 회색 「접수 예정」', () => {
    const notice = {
      canceled: false,
      receipt: createReceipt({ status: 'UPCOMING', dateStatus: 'TBD' }),
    };
    expect(getNoticeTopLine(notice, '2026-11-02')).toEqual({ text: '접수 예정', tone: 'muted' });
  });

  it('마감일이 없는 접수 중 공고(수시)는 남색 「접수 중」', () => {
    const notice = { canceled: false, receipt: createReceipt({ rolling: true, end: null }) };
    expect(getNoticeTopLine(notice, '2026-11-05')).toEqual({ text: '접수 중', tone: 'normal' });
  });

  it('취소된 공고는 접수 상태와 상관없이 빨간 「공고 취소」', () => {
    expect(getNoticeTopLine({ ...open, canceled: true }, '2026-11-07')).toEqual({
      text: '공고 취소',
      tone: 'urgent',
    });
  });

  it('접수가 끝났으면 회색 「접수 마감」', () => {
    const notice = { canceled: false, receipt: createReceipt({ status: 'CLOSED' }) };
    expect(getNoticeTopLine(notice, '2026-11-20')).toEqual({ text: '접수 마감', tone: 'muted' });
  });
});
