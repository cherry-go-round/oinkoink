import type { HouseLike, SavedHouseItem } from '@/features/houseLike/types';
import type { NoticeReceipt } from '@/features/notice/types';

import {
  getSavedHouseMainAction,
  getSavedHouseName,
  getSavedHouseReceiptLine,
  getSavedHouseRentText,
} from './savedHouseCard';

const ITEM: SavedHouseItem = {
  noticeId: 'n-1',
  agency: 'LH',
  noticeTitle: '2026년 2차 행복주택',
  corrected: false,
  recruitUnitId: 'u-1',
  houseType: '36A',
  savedAt: '2026-11-10T10:00:00+09:00',
  nextSchedule: null,
};

function createReceipt(overrides: Partial<NoticeReceipt>): NoticeReceipt {
  return {
    status: 'UPCOMING',
    dateStatus: 'FIXED',
    start: { date: '2026-11-20' },
    end: { date: '2026-11-24' },
    rolling: false,
    rounds: [],
    ...overrides,
  };
}

const LIKE = {
  recruitUnitId: 'u-1',
  houseType: '36A',
  name: '방화스카이포레',
  rent: { deposit: 24500000, monthlyRent: 120000 },
  rentRange: null,
} as HouseLike;

describe('신청 관리 신청 전 카드 글자(-795)', () => {
  test('주택 줄은 단지명 · 주택형, 찜을 못 찾으면 주택형만', () => {
    expect(getSavedHouseName(LIKE, '36A')).toBe('방화스카이포레 · 36A');
    expect(getSavedHouseName(null, '36A')).toBe('주택형 36A');
  });

  test('금액 줄은 보증금 · 월 임대료, 값이 없으면 숨긴다', () => {
    expect(getSavedHouseRentText(LIKE)).toBe('보증금 2,450만 원 · 월 임대료 12만 원');
    expect(getSavedHouseRentText(null)).toBeNull();
  });

  test('접수 줄: 접수 전은 접수 시작 D-n, 마감은 회색 접수 마감', () => {
    expect(
      getSavedHouseReceiptLine(ITEM, '2026-11-14T09:00:00+09:00', createReceipt({}), '2026-11-14'),
    ).toEqual({
      period: '접수 2026.11.20~2026.11.24',
      status: '접수 시작 D-6',
      tone: 'normal',
    });
    expect(
      getSavedHouseReceiptLine(
        ITEM,
        '2026-11-14T09:00:00+09:00',
        createReceipt({ status: 'CLOSED' }),
        '2026-11-14',
      ),
    ).toMatchObject({ status: '접수 마감', tone: 'muted' });
  });

  test('주요 버튼: 접수 전 밝은 「공고 일정 보기」, 접수 중 「신청하러 가기」, 마감 「신청 기록 남기기」', () => {
    expect(getSavedHouseMainAction(createReceipt({}), true)).toMatchObject({
      label: '공고 일정 보기',
      variant: 'light',
    });
    expect(getSavedHouseMainAction(createReceipt({ status: 'OPEN' }), true)?.label).toBe(
      '신청하러 가기',
    );
    expect(getSavedHouseMainAction(createReceipt({ status: 'OPEN' }), false)).toBeNull();
    expect(getSavedHouseMainAction(createReceipt({ status: 'CLOSED' }), false)?.label).toBe(
      '신청 기록 남기기',
    );
    expect(getSavedHouseMainAction(null, true)).toBeNull();
  });
});
