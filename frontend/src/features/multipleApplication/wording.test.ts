import type { MultipleApplicationNotice } from './types';
import { getCardLinesByApplication, getNoticeLine, listNoticeLines } from './wording';

function notice(overrides: Partial<MultipleApplicationNotice> = {}): MultipleApplicationNotice {
  return {
    applicationId: '1024',
    restrictionId: 'DX-1',
    restrictionCode: 'DOC_SUBMITTED',
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    sourceNoticeId: 'N-JEJU',
    sourceNoticeName: '제주 청년매입',
    releaseEvent: 'ANNOUNCEMENT',
    releaseDate: '2026-12-14',
    regionCheckRequired: false,
    sameTypeNames: ['청년 매입임대', '든든전세주택'],
    ...overrides,
  };
}

describe('getNoticeLine — 02 공고 상세', () => {
  it.each([
    ['WILL_RESTRICT', '제주 청년매입에 서류를 내면 12.14 발표까지 이 공고는 신청할 수 없게 돼요'],
    [
      'MAY_RESTRICT',
      '제주 청년매입에 서류를 내면 12.14 발표까지 이 공고의 신청이 제한될 수 있어요',
    ],
    ['RESTRICTED', '제주 청년매입 때문에 12.14 발표까지 이 공고는 신청할 수 없어요'],
    [
      'MAY_BE_RESTRICTED',
      '제주 청년매입 공고 규정에 따라 12.14 발표까지 이 공고의 신청이 제한될 수 있어요',
    ],
    [
      'STATUS_UNKNOWN',
      '제주 청년매입에 서류를 냈거나 예비·당첨 상태라면 이 공고의 신청이 제한될 수 있어요',
    ],
    ['RESULT_CHECK', '제주 청년매입 발표가 났을 수 있어요'],
    [
      'ALREADY_APPLIED_MAY_NOT_COUNT',
      '제주 청년매입에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요',
    ],
  ])('%s 문장', (wording, message) => {
    expect(getNoticeLine(notice({ wording }), 'notice')?.message).toBe(message);
  });

  it('범위 줄은 02에 넣지 않는다', () => {
    expect(getNoticeLine(notice(), 'notice')?.scopeText).toBeNull();
  });

  it('날짜가 없으면 날짜 없이 「발표 때까지」', () => {
    expect(getNoticeLine(notice({ releaseDate: null }), 'notice')?.message).toBe(
      '제주 청년매입 때문에 발표 때까지 이 공고는 신청할 수 없어요',
    );
  });

  it('서류제출 종료 해제는 마감 날짜를 쓴다', () => {
    expect(
      getNoticeLine(notice({ releaseEvent: 'DOC_SUBMIT_END', releaseDate: '2026-11-20' }), 'notice')
        ?.message,
    ).toBe('제주 청년매입 때문에 11.20 서류제출 마감까지 이 공고는 신청할 수 없어요');
  });

  it('예비 유지(STATUS_END)는 날짜가 있어도 쓰지 않는다', () => {
    const line = getNoticeLine(
      notice({
        restrictionCode: 'RESERVE_HOLD',
        releaseEvent: 'STATUS_END',
        releaseDate: '2027-06-30',
      }),
      'notice',
    );
    expect(line?.message).toBe(
      '제주 청년매입 때문에 계약하거나 예비 지위가 끝날 때까지 이 공고는 신청할 수 없어요',
    );
  });

  it('이미 신청한 공고의 예비·당첨 제한', () => {
    const line = getNoticeLine(
      notice({
        restrictionCode: 'RESERVE_HOLD',
        label: 'STATUS_CHECK',
        wording: 'ALREADY_APPLIED_MAY_NOT_COUNT',
        releaseEvent: 'STATUS_END',
      }),
      'notice',
    );
    expect(line?.message).toBe(
      '제주 청년매입 예비·당첨 중에 신청했다면 이 신청은 인정되지 않을 수 있어요',
    );
    expect(line?.labelText).toBe('상태 확인');
    expect(line?.action).toBeNull();
  });

  it('지역 범위가 있으면 적용 지역 확인을 덧붙인다', () => {
    expect(getNoticeLine(notice({ regionCheckRequired: true }), 'notice')?.message).toBe(
      '제주 청년매입 때문에 12.14 발표까지 이 공고는 신청할 수 없어요 · 적용 지역을 확인해 주세요',
    );
  });
});

describe('getNoticeLine — 카드', () => {
  it.each([
    ['WILL_RESTRICT', '서류를 내면 12.14 발표까지 같은 유형의 다른 공고에 신청할 수 없게 돼요'],
    ['MAY_RESTRICT', '서류를 내면 12.14 발표까지 같은 유형의 다른 공고 신청이 제한될 수 있어요'],
    ['RESTRICTED', '12.14 발표까지 같은 유형의 다른 공고에 신청할 수 없어요'],
    ['MAY_BE_RESTRICTED', '12.14 발표까지 같은 유형의 다른 공고 신청이 제한될 수 있어요'],
    [
      'STATUS_UNKNOWN',
      '서류를 냈거나 예비·당첨 상태라면 같은 유형의 다른 공고 신청이 제한될 수 있어요',
    ],
    ['RESULT_CHECK', '발표가 났을 수 있어요'],
  ])('%s 문장', (wording, message) => {
    expect(getNoticeLine(notice({ wording }), 'card')?.message).toBe(message);
  });

  it('지금 제한은 카드에서 「다른 공고 신청 불가」, 02에서 「지금 신청 불가」', () => {
    expect(getNoticeLine(notice(), 'card')?.labelText).toBe('다른 공고 신청 불가');
    expect(getNoticeLine(notice(), 'notice')?.labelText).toBe('지금 신청 불가');
    expect(
      getNoticeLine(notice({ label: 'FUTURE_IMPACT', wording: 'WILL_RESTRICT' }), 'card')
        ?.labelText,
    ).toBe('앞으로 영향');
  });

  it('범위 줄을 넣고, 범위가 비면 뺀다', () => {
    expect(getNoticeLine(notice(), 'card')?.scopeText).toBe(
      '같은 유형: 청년 매입임대 · 든든전세주택',
    );
    expect(getNoticeLine(notice({ sameTypeNames: [] }), 'card')?.scopeText).toBeNull();
  });

  it('카드에는 이미 신청한 공고 문형이 오지 않으므로 숨긴다', () => {
    expect(getNoticeLine(notice({ wording: 'ALREADY_APPLIED_MAY_NOT_COUNT' }), 'card')).toBeNull();
  });
});

describe('버튼과 숨김', () => {
  it('상태 모름은 상태 등록, 날짜 경과는 발표면 결과 등록·그 밖은 상태 등록', () => {
    expect(getNoticeLine(notice({ wording: 'STATUS_UNKNOWN' }), 'card')?.action).toBe('STATUS');
    expect(getNoticeLine(notice({ wording: 'RESULT_CHECK' }), 'card')?.action).toBe('RESULT');
    expect(
      getNoticeLine(notice({ wording: 'RESULT_CHECK', releaseEvent: 'STATUS_END' }), 'card')
        ?.action,
    ).toBe('STATUS');
    expect(getNoticeLine(notice(), 'card')?.action).toBeNull();
  });

  it.each([
    ['기록 간 대조 안내(-555)', { restrictionCode: 'SAME_NOTICE_DATE' }],
    ['모르는 문형', { wording: 'SOMETHING_NEW' }],
    ['모르는 해제 기준', { releaseEvent: 'APPLICATION_RECORD_END' as const }],
  ])('%s: 그 줄만 숨긴다', (_name, overrides) => {
    expect(getNoticeLine(notice(overrides), 'notice')).toBeNull();
  });
});

describe('목록', () => {
  it('02는 BE 순서대로 그릴 수 있는 것만 남긴다', () => {
    const lines = listNoticeLines([
      notice({ restrictionId: 'a' }),
      notice({ restrictionId: 'b', restrictionCode: 'RESERVE_REPLACED' }),
      notice({ restrictionId: 'c', wording: 'WILL_RESTRICT', label: 'FUTURE_IMPACT' }),
    ]);
    expect(lines.map((line) => line.restrictionId)).toEqual(['a', 'c']);
  });

  it('카드는 기록마다 그릴 수 있는 첫 항목 하나', () => {
    const lines = getCardLinesByApplication([
      notice({ applicationId: '1', restrictionId: 'x', restrictionCode: 'MOVE_IN_CLEAR' }),
      notice({ applicationId: '1', restrictionId: 'y' }),
      notice({ applicationId: '1', restrictionId: 'z' }),
      notice({ applicationId: '2', restrictionId: 'w' }),
    ]);
    expect(lines.get('1')?.restrictionId).toBe('y');
    expect(lines.get('2')?.restrictionId).toBe('w');
  });
});
