import { getNoticeBar, getNoticeSheetContent } from './cardBar';
import type { MultipleApplicationNotice } from './types';

function createNotice(
  overrides: Partial<MultipleApplicationNotice> = {},
): MultipleApplicationNotice {
  return {
    applicationId: '1024',
    restrictionId: 'DX-1',
    restrictionCode: 'DOC_SUBMITTED',
    label: 'FUTURE_IMPACT',
    wording: 'WILL_RESTRICT',
    sourceNoticeId: 'N-1',
    sourceNoticeName: '제주 청년 매입임대',
    releaseEvent: 'ANNOUNCEMENT',
    releaseDate: '2026-12-14',
    regionCheckRequired: false,
    sameTypeNames: ['매입임대'],
    ...overrides,
  };
}

describe('신청 관리 카드의 중복신청 안내 한 줄(-795)', () => {
  test('앞으로 영향(확정)은 붉은 바, 유형 이름이 하나면 그 이름을 넣는다', () => {
    const bar = getNoticeBar(createNotice());
    expect(bar?.tone).toBe('warning');
    expect(bar?.lines).toEqual(['서류를 내면', '다른 매입임대에 신청할 수 없어요']);
  });

  test('앞으로 영향(가능성)은 「못할 수 있어요」, 유형이 여럿이면 「같은 유형의 다른 공고」', () => {
    const bar = getNoticeBar(
      createNotice({ wording: 'MAY_RESTRICT', sameTypeNames: ['청년 매입임대', '든든전세주택'] }),
    );
    expect(bar?.lines).toEqual(['서류를 내면 같은 유형의 다른 공고에', '신청하지 못할 수 있어요']);
  });

  test('지금 제한도 붉은 바다', () => {
    const bar = getNoticeBar(createNotice({ label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' }));
    expect(bar?.tone).toBe('warning');
    expect(bar?.lines).toEqual(['현재 같은 유형의 다른 공고에', '신청할 수 없어요']);
  });

  test('상태 확인은 남색 줄이고 첫 줄을 굵게 한다', () => {
    const bar = getNoticeBar(createNotice({ label: 'STATUS_CHECK', wording: 'STATUS_UNKNOWN' }));
    expect(bar?.tone).toBe('check');
    expect(bar?.boldLineCount).toBe(1);
    expect(bar?.lines[0]).toBe('중복 신청이면 당첨돼도 취소될 수 있어요');
  });

  test('모르는 제한 코드는 줄을 숨긴다', () => {
    expect(getNoticeBar(createNotice({ restrictionCode: 'NEW_CODE' }))).toBeNull();
  });
});

describe('중복신청 안내 시트(-795)', () => {
  test('서류를 내면 막히는 안내는 날짜를 굵게, 유형·다시 신청할 때·공고문을 보인다', () => {
    const content = getNoticeSheetContent(
      createNotice({ sameTypeNames: ['청년 매입임대', '든든전세주택'] }),
    );
    expect(content.title).toBe('신청할 수 없는 공고가 있어요');
    expect(content.body.map((part) => part.text).join('')).toBe(
      '이 공고에 서류를 제출하면\n12월 14일 당첨자 발표 전까지 아래 유형의\n다른 공고에 신청할 수 없어요.',
    );
    expect(content.body.find((part) => part.isBold)?.text).toBe('12월 14일');
    expect(content.typeText).toBe('청년 매입임대 · 든든전세주택');
    expect(content.reopenText).toBe('12월 14일 당첨자 발표 후');
    expect(content.sourceText).toBe('제주 청년 매입임대 공고문');
  });

  test('유형 이름이 없으면 줄을 숨기고 「같은 유형의」라고 쓴다', () => {
    const content = getNoticeSheetContent(createNotice({ sameTypeNames: [] }));
    expect(content.typeText).toBeNull();
    expect(content.body.map((part) => part.text).join('')).toContain('같은 유형의\n');
  });

  test('계약·예비 지위로 풀리는 제한은 날짜 없이 쓴다', () => {
    const content = getNoticeSheetContent(
      createNotice({
        restrictionCode: 'RESERVE_HOLD',
        label: 'CURRENT_RESTRICTION',
        wording: 'RESTRICTED',
        releaseEvent: 'STATUS_END',
        releaseDate: null,
      }),
    );
    expect(content.reopenText).toBe('계약하거나 예비 지위가 끝난 뒤');
    expect(content.body.some((part) => part.isBold)).toBe(false);
  });
});
