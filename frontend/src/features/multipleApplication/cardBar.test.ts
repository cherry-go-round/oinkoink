import {
  getNoticeBar,
  getNoticeBarText,
  getNoticePlaceBarText,
  getNoticeSheetContent,
  listNoticePlaceBars,
} from './cardBar';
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
  test.each<[string, Partial<MultipleApplicationNotice>, string]>([
    ['A 서류 제출 전 · 확정', {}, '서류를 내면 다른 공고에 신청할 수 없어요'],
    [
      'A 서류 제출 전 · 가능성',
      { wording: 'MAY_RESTRICT' },
      '서류를 내면 다른 신청이 막힐 수 있어요',
    ],
    [
      'B 서류 제출 후 · 확정',
      { label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' },
      '지금은 다른 공고에 신청할 수 없어요',
    ],
    [
      'B 서류 제출 후 · 가능성',
      { label: 'CURRENT_RESTRICTION', wording: 'MAY_BE_RESTRICTED' },
      '지금은 다른 신청이 막힐 수 있어요',
    ],
    [
      'D 공고일이 같은 동일 상품',
      { restrictionCode: 'SAME_NOTICE_DATE', label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' },
      '함께 신청할 수 없는 공고가 있어요',
    ],
  ])('%s', (_, overrides, expected) => {
    expect(getNoticeBarText(createNotice(overrides))).toBe(expected);
  });

  test('C 예비·당첨 지위 제한은 진행 단계로 문장을 가른다', () => {
    const notice = createNotice({
      restrictionCode: 'RESERVE_HOLD',
      label: 'CURRENT_RESTRICTION',
      wording: 'RESTRICTED',
      releaseEvent: 'STATUS_END',
      releaseDate: null,
    });
    expect(getNoticeBarText(notice, 'RESERVE')).toBe('지금은 다른 공고에 신청할 수 없어요');
    expect(getNoticeBarText(notice, 'SELECTED')).toBe('현재 다른 공고에 신청할 수 없어요');
  });

  test('상태 확인은 카드에 두지 않는다', () => {
    expect(
      getNoticeBar(createNotice({ label: 'STATUS_CHECK', wording: 'STATUS_UNKNOWN' })),
    ).toBeNull();
  });

  test('모르는 제한 코드는 줄을 숨긴다', () => {
    expect(getNoticeBar(createNotice({ restrictionCode: 'NEW_CODE' }))).toBeNull();
  });
});

describe('중복신청 안내 시트(-795)', () => {
  const types = { sameTypeNames: ['청년 매입임대', '든든전세주택'] };

  test('A 서류 제출 전: 서류 제출 후 막히고 발표 후 다시 신청할 수 있다', () => {
    const content = getNoticeSheetContent(createNotice(types));
    expect(content.title).toBe('서류 제출 전에 확인해 주세요');
    expect(content.body).toBeNull();
    expect(content.steps).toEqual([
      {
        kind: 'BLOCKED',
        heading: '서류 제출 후',
        text: '청년 매입임대 · 든든전세주택에 신청할 수 없어요',
      },
      { kind: 'REOPEN', heading: '12월 14일 당첨자 발표 후', text: '다시 신청할 수 있어요' },
    ]);
  });

  test('날짜가 없으면 기준만 쓴다', () => {
    const content = getNoticeSheetContent(createNotice({ releaseDate: null }));
    expect(content.steps[1].heading).toBe('당첨자 발표 후');
  });

  test('서류 제출 마감 기준', () => {
    const content = getNoticeSheetContent(createNotice({ releaseEvent: 'DOC_SUBMIT_END' }));
    expect(content.steps[1].heading).toBe('12월 14일 서류 제출 마감 후');
  });

  test('A 가능성은 「신청하지 못할 수 있어요」', () => {
    const content = getNoticeSheetContent(createNotice({ ...types, wording: 'MAY_RESTRICT' }));
    expect(content.title).toBe('서류 제출 전에 확인해 주세요');
    expect(content.steps[0].text).toBe('청년 매입임대 · 든든전세주택에 신청하지 못할 수 있어요');
  });

  test('B 서류 제출 후: 지금 막혀 있다', () => {
    const content = getNoticeSheetContent(
      createNotice({ ...types, label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' }),
    );
    expect(content.title).toBe('일부 공고에는 잠시 신청할 수 없어요');
    expect(content.steps[0].heading).toBe('현재');
  });

  test('B 가능성', () => {
    const content = getNoticeSheetContent(
      createNotice({ ...types, label: 'CURRENT_RESTRICTION', wording: 'MAY_BE_RESTRICTED' }),
    );
    expect(content.title).toBe('다른 공고 신청을 확인해 주세요');
    expect(content.steps[0].text).toBe('청년 매입임대 · 든든전세주택에 신청하지 못할 수 있어요');
  });

  test('C 예비입주자와 당첨 상태', () => {
    const notice = createNotice({
      ...types,
      restrictionCode: 'RESERVE_HOLD',
      label: 'CURRENT_RESTRICTION',
      wording: 'RESTRICTED',
      releaseEvent: 'STATUS_END',
      releaseDate: null,
    });
    const reserve = getNoticeSheetContent(notice, 'RESERVE');
    expect(reserve.title).toBe('지금은 신청할 수 없는 공고가 있어요');
    expect(reserve.steps.map((step) => step.heading)).toEqual([
      '현재 예비입주자',
      '예비입주자 지위가 끝나면',
    ]);
    const selected = getNoticeSheetContent(notice, 'SELECTED');
    expect(selected.title).toBe('현재 다른 공고에 신청할 수 없어요');
    expect(selected.steps.map((step) => step.heading)).toEqual([
      '현재 당첨 상태',
      '계약하거나 현재 지위가 끝나면',
    ]);
  });

  test('D 공고일이 같은 동일 상품은 타임라인 없이 본문만', () => {
    const content = getNoticeSheetContent(
      createNotice({
        sameTypeNames: ['청년 매입임대'],
        restrictionCode: 'SAME_NOTICE_DATE',
        label: 'CURRENT_RESTRICTION',
        wording: 'RESTRICTED',
      }),
    );
    expect(content.title).toBe('함께 신청할 수 없는 공고가 있어요');
    expect(content.steps).toEqual([]);
    expect(content.body).toBe(
      '공고일이 같은 청년 매입임대 공고에는 동시에 신청할 수 없어요.\n이 신청이 진행되는 동안 적용돼요.',
    );
  });

  test('유형 이름이 없으면 「일부 다른 공고에」', () => {
    const content = getNoticeSheetContent(createNotice({ sameTypeNames: [] }));
    expect(content.steps[0].text).toBe('일부 다른 공고에 신청할 수 없어요');
  });

  test('지역 확인이 필요하면 안내를 덧붙인다', () => {
    expect(getNoticeSheetContent(createNotice({ regionCheckRequired: true })).regionNote).toBe(
      '지역에 따라 적용 범위가 달라요.',
    );
    expect(getNoticeSheetContent(createNotice()).regionNote).toBeNull();
  });

  test('풀리는 때를 정할 수 없으면 막히는 단계만 보인다', () => {
    const content = getNoticeSheetContent(createNotice({ releaseEvent: 'APPLICATION_RECORD_END' }));
    expect(content.steps.map((step) => step.kind)).toEqual(['BLOCKED']);
  });
});

describe('공고 상세 내 분석의 중복신청 줄과 시트(-846)', () => {
  test.each<[string, Partial<MultipleApplicationNotice>, string]>([
    ['서류를 내면 막힘', {}, '다른 공고에 서류를 내면 이 공고에 신청할 수 없어요'],
    [
      '서류를 내면 막힐 수 있음',
      { wording: 'MAY_RESTRICT' },
      '다른 공고에 서류를 내면 이 공고 신청이 막힐 수 있어요',
    ],
    [
      '지금 막힘',
      { label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' },
      '지금은 이 공고에 신청할 수 없어요',
    ],
    [
      '지금 막힐 수 있음',
      { label: 'CURRENT_RESTRICTION', wording: 'MAY_BE_RESTRICTED' },
      '지금은 이 공고 신청이 막힐 수 있어요',
    ],
    [
      '공고일이 같은 동일 상품',
      { restrictionCode: 'SAME_NOTICE_DATE', label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' },
      '함께 신청할 수 없는 공고가 있어요',
    ],
  ])('%s', (_, overrides, expected) => {
    expect(getNoticePlaceBarText(createNotice(overrides))).toBe(expected);
  });

  test.each<[string, Partial<MultipleApplicationNotice>, string]>([
    [
      '이 공고에도 기록이 있음',
      { wording: 'ALREADY_APPLIED_MAY_NOT_COUNT' },
      '이 공고 신청이 인정되지 않을 수 있어요',
    ],
    [
      '상대 기록 단계 모름',
      { wording: 'STATUS_UNKNOWN' },
      '다른 공고 진행 단계에 따라 신청이 막힐 수 있어요',
    ],
    ['해제 날짜 지남', { wording: 'RESULT_CHECK' }, '다른 공고 결과에 따라 신청이 막힐 수 있어요'],
    ['지역 범위', { wording: 'MAY_BE_RESTRICTED' }, '지금은 이 공고 신청이 막힐 수 있어요'],
  ])('상태 확인도 줄로 보인다(-852): %s', (_, overrides, expected) => {
    const statusCheck = createNotice({ label: 'STATUS_CHECK', ...overrides });
    expect(getNoticePlaceBarText(statusCheck)).toBe(expected);
    // 신청 관리 카드는 그대로 숨긴다
    expect(getNoticeBarText(statusCheck)).toBeNull();
  });

  test('확실하지 않은 상태 확인 시트는 타임라인 없이 공고 상세 문장을 본문으로 쓴다', () => {
    const content = getNoticeSheetContent(
      createNotice({
        label: 'STATUS_CHECK',
        wording: 'ALREADY_APPLIED_MAY_NOT_COUNT',
        sourceNoticeName: '공주 국민임대',
      }),
      undefined,
      'notice',
    );
    expect(content.title).toBe('이 공고 신청을 확인해 주세요');
    expect(content.steps).toEqual([]);
    expect(content.body).toBe(
      '공주 국민임대에 서류를 먼저 냈다면 이 신청은 인정되지 않을 수 있어요.',
    );
  });

  test('지역 범위 상태 확인 시트는 타임라인과 지역 안내를 보인다', () => {
    const content = getNoticeSheetContent(
      createNotice({
        label: 'STATUS_CHECK',
        wording: 'MAY_BE_RESTRICTED',
        regionCheckRequired: true,
      }),
      undefined,
      'notice',
    );
    expect(content.steps.map((step) => step.kind)).toEqual(['BLOCKED', 'REOPEN']);
    expect(content.regionNote).toBe('지역에 따라 적용 범위가 달라요.');
  });

  test('같은 문장은 첫 줄 하나만 남긴다', () => {
    const restricted = { label: 'CURRENT_RESTRICTION', wording: 'RESTRICTED' } as const;
    const bars = listNoticePlaceBars([
      createNotice({
        ...restricted,
        applicationId: 'A',
        sourceNoticeName: '경기 청년 매입임대 2차',
      }),
      createNotice({ ...restricted, applicationId: 'B', sourceNoticeName: '인천 청년 매입임대' }),
      createNotice({ applicationId: 'C' }),
    ]);
    expect(bars.map((bar) => [bar.applicationId, bar.message])).toEqual([
      ['A', '지금은 이 공고에 신청할 수 없어요'],
      ['C', '다른 공고에 서류를 내면 이 공고에 신청할 수 없어요'],
    ]);
  });
  test('시트는 조항이 있는 공고 이름과 「이 공고에」로 쓴다', () => {
    const content = getNoticeSheetContent(createNotice(), undefined, 'notice');
    expect(content.title).toBe('서류 제출 전에 확인해 주세요');
    expect(content.steps).toEqual([
      {
        kind: 'BLOCKED',
        heading: '제주 청년 매입임대에 서류 제출 후',
        text: '이 공고에 신청할 수 없어요',
      },
      { kind: 'REOPEN', heading: '12월 14일 당첨자 발표 후', text: '다시 신청할 수 있어요' },
    ]);
  });

  test('지금 막혀 있으면 제목이 이 공고 기준이다', () => {
    const content = getNoticeSheetContent(
      createNotice({ label: 'CURRENT_RESTRICTION', wording: 'MAY_BE_RESTRICTED' }),
      undefined,
      'notice',
    );
    expect(content.title).toBe('이 공고 신청을 확인해 주세요');
    expect(content.steps[0]).toEqual({
      kind: 'BLOCKED',
      heading: '제주 청년 매입임대 신청 진행 중',
      text: '이 공고에 신청하지 못할 수 있어요',
    });
  });

  test('카드 시트 문장은 그대로다', () => {
    expect(getNoticeSheetContent(createNotice()).steps[0].heading).toBe('서류 제출 후');
  });
});
