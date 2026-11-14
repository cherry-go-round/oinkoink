import type { NoticeReceipt } from '@/features/notice/types';

import { getSavedHouseNextStep, getSavedHouseReceiptText } from './savedHouseSheet';
import type { SavedHouseItem } from './types';

function createReceipt(receipt: Partial<NoticeReceipt> = {}): NoticeReceipt {
  return {
    status: 'OPEN',
    dateStatus: 'FIXED',
    start: { date: '2026-11-20' },
    end: { date: '2026-11-26' },
    rolling: false,
    rounds: [],
    ...receipt,
  };
}

function createItem(item: Partial<SavedHouseItem> = {}): SavedHouseItem {
  return {
    noticeId: 'notice-1',
    agency: 'LH',
    noticeTitle: '제주 청년 매입임대주택 입주자 모집 공고',
    corrected: false,
    recruitUnitId: 'unit-1',
    houseType: '26A',
    savedAt: '2026-11-14T10:00:00+09:00',
    nextSchedule: {
      event: '접수 마감',
      point: 'END',
      sourceLabel: '청약 접수',
      dateStatus: 'FIXED',
      date: '2026-11-26',
      time: null,
    },
    ...item,
  };
}

describe('getSavedHouseNextStep', () => {
  it('접수 중이면 공급기관 페이지로 나가는 줄', () => {
    expect(getSavedHouseNextStep(createReceipt(), true)).toEqual({
      kind: 'APPLY',
      title: '신청하러 가기',
      caption: '공급기관 페이지에서 신청해요',
      isExternal: true,
    });
  });

  it('접수 중인데 공급기관 주소가 없으면 첫 줄을 두지 않는다', () => {
    expect(getSavedHouseNextStep(createReceipt(), false)).toBeNull();
  });

  it('접수 전이면 일정, 마감이면 기록 남기기', () => {
    expect(getSavedHouseNextStep(createReceipt({ status: 'UPCOMING' }), true)).toMatchObject({
      kind: 'SCHEDULE',
      title: '접수 일정 보기',
      isExternal: false,
    });
    expect(getSavedHouseNextStep(createReceipt({ status: 'CLOSED' }), true)).toMatchObject({
      kind: 'RECORD',
      title: '신청 기록 남기기',
      isExternal: false,
    });
  });

  it('접수 정보를 모르면 접수 중과 같게 본다', () => {
    expect(getSavedHouseNextStep(null, true)?.kind).toBe('APPLY');
    expect(getSavedHouseNextStep(null, false)).toBeNull();
  });
});

describe('getSavedHouseReceiptText', () => {
  const asOf = '2026-11-14T09:00:00+09:00';

  it('접수 전은 시작일까지 센다', () => {
    expect(
      getSavedHouseReceiptText(createItem(), asOf, createReceipt({ status: 'UPCOMING' })),
    ).toBe('접수 시작 D-6');
    expect(
      getSavedHouseReceiptText(
        createItem(),
        asOf,
        createReceipt({ status: 'UPCOMING', start: { date: '2026-11-14' } }),
      ),
    ).toBe('접수 시작 D-day');
  });

  it('접수 전인데 시작일을 모르면 「접수 전」', () => {
    expect(
      getSavedHouseReceiptText(
        createItem(),
        asOf,
        createReceipt({ status: 'UPCOMING', start: null }),
      ),
    ).toBe('접수 전');
  });

  it('그 밖에는 F6 일정으로 마감을 센다', () => {
    expect(getSavedHouseReceiptText(createItem(), asOf, createReceipt())).toBe('접수 마감 D-12');
    expect(
      getSavedHouseReceiptText(createItem({ nextSchedule: null }), asOf, createReceipt()),
    ).toBe('접수 마감');
  });

  it('F6 항목을 받지 못했으면 줄을 두지 않는다', () => {
    expect(getSavedHouseReceiptText(null, null, createReceipt())).toBeNull();
  });
});
