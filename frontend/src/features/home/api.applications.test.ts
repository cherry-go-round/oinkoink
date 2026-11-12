import { toHomeApplications } from './api';
import type { HomeApplicationsResponse } from './types';

type Item = HomeApplicationsResponse['items'][number];

const base: Item = {
  applicationId: '1024',
  noticeId: 'notice-lh-jeju',
  agency: 'LH',
  noticeTitle: '제주 청년 매입임대',
  corrected: true,
  statusFlow: 'STANDARD',
  status: 'DOCUMENT_TARGET',
  applicantType: 'YOUTH',
  supplyClass: 'GENERAL',
  assessment: {
    assessmentState: 'JUDGED',
    failureReason: null,
    rank: { state: 'RANKED', value: 2 },
  },
  multipleApplicationNotice: null,
};

function convert(item: Item) {
  return toHomeApplications({ asOf: '2026-11-04T11:00:00+09:00', items: [item] }).items[0];
}

describe('B1 홈 신청 기록 카드 변환', () => {
  test('판정이 끝나고 순위가 있으면 요약 줄에 예상 순위를 붙인다', () => {
    expect(convert(base)).toMatchObject({
      id: '1024',
      statusFlow: 'STANDARD',
      summary: '청년 · 일반공급 · 예상 2순위',
      isCorrected: true,
    });
  });

  test.each<[string, Item['assessment']]>([
    ['rank 없음', { assessmentState: 'JUDGED', failureReason: null, rank: null }],
    ['갱신 중', { assessmentState: 'UPDATING', failureReason: null, rank: null }],
    ['판정 요청 실패', { assessmentState: 'FAILED', failureReason: 'REQUEST_FAILED', rank: null }],
    ['판정 없음', null],
  ])('%s이면 예상 순위 없이 요약 줄을 만든다', (_, assessment) => {
    expect(convert({ ...base, assessment }).summary).toBe('청년 · 일반공급');
  });

  test('직접 입력 기록은 statusFlow 없이 「직접 입력」으로 바꾼다', () => {
    const manual = convert({
      ...base,
      noticeId: null,
      agency: 'SH공사',
      statusFlow: null,
      applicantType: null,
      supplyClass: null,
      assessment: null,
    });
    expect(manual).toMatchObject({
      announcementId: null,
      agency: 'SH공사',
      statusFlow: null,
      summary: '직접 입력',
    });
  });

  test('진행 중 기록이 없으면 빈 목록', () => {
    expect(toHomeApplications({ asOf: '2026-11-04T11:00:00+09:00', items: [] }).items).toEqual([]);
  });
});

describe('B1 중복신청 안내', () => {
  const notice: NonNullable<Item['multipleApplicationNotice']> = {
    applicationId: '1024',
    restrictionId: 'DX-1',
    restrictionCode: 'DOC_SUBMITTED',
    label: 'CURRENT_RESTRICTION',
    wording: 'RESTRICTED',
    sourceNoticeId: 'notice-lh-jeju',
    sourceNoticeName: '제주 청년매입',
    releaseEvent: 'ANNOUNCEMENT',
    releaseDate: '2026-12-14',
    regionCheckRequired: false,
    sameTypeNames: ['청년 매입임대'],
  };

  test('문형 코드로 카드 문장을 만든다', () => {
    expect(
      convert({ ...base, multipleApplicationNotice: notice }).multipleApplicationNotice,
    ).toMatchObject({
      labelText: '다른 공고 신청 불가',
      message: '12.14 발표까지 같은 유형의 다른 공고에 신청할 수 없어요',
      scopeText: '같은 유형: 청년 매입임대',
    });
  });

  test('입주 대기명부 안내는 상대 공고 이름으로 문장을 만든다', () => {
    expect(
      convert({
        ...base,
        multipleApplicationNotice: {
          ...notice,
          restrictionCode: 'MOVE_IN_CLEAR',
          label: 'STATUS_CHECK',
          wording: 'MOVE_IN_WILL_CLEAR',
          releaseEvent: 'STATUS_END',
          releaseDate: null,
          sameTypeNames: [],
          counterpartNoticeId: 'N-SH428',
          counterpartNoticeName: '서울 행복주택',
          counterpartStatus: 'CONTRACTED',
        },
      }).multipleApplicationNotice,
    ).toMatchObject({
      labelText: '상태 확인',
      message: '서울 행복주택에 입주하면 이 공고의 대기명부에서 빠져요',
      action: 'CHECK',
    });
  });

  test('그릴 수 없는 안내(상대 공고 이름 없음)면 줄이 없다', () => {
    expect(
      convert({
        ...base,
        multipleApplicationNotice: {
          ...notice,
          restrictionCode: 'MOVE_IN_CLEAR',
          wording: 'MOVE_IN_WILL_CLEAR',
          counterpartNoticeName: null,
        },
      }).multipleApplicationNotice,
    ).toBeNull();
  });
});
