import { getDueLine, getGuideCopy } from './nextTaskGuide';
import type { NextSchedule } from './types';

const TODAY = '2026-10-23';

const docSubmit: NextSchedule = {
  event: 'DOC_SUBMIT',
  point: 'END',
  sourceLabel: '서류 제출',
  dateStatus: 'FIXED',
  date: '2026-10-30',
  time: '16:00',
};

describe('다음 할 일 카드 제목', () => {
  test('서류 제출 뒤 결과 발표 대기는 제출 완료 제목이다', () => {
    expect(getGuideCopy('WAIT_RESULT_ANNOUNCE', true)?.heading).toBe(
      '서류 제출 완료 · 결과 발표 대기',
    );
    expect(getGuideCopy('WAIT_RESULT_ANNOUNCE', false)?.heading).toBe(
      '다음 할 일 · 결과 발표 기다리기',
    );
  });

  test('서류 제출·예비입주자·상태 모름 문구', () => {
    expect(getGuideCopy('SUBMIT_DOCUMENTS', false)?.heading).toBe('다음 할 일 · 서류 제출');
    expect(getGuideCopy('WAIT_RESERVE_TURN', false)?.description).toBe(
      '순번이 돌아오면 기관에서 연락해요. 예비 순번은 앱에서 받지 않아요.',
    );
    expect(getGuideCopy('REGISTER_STATUS', false)?.heading).toBe(
      '상태를 등록하면 맞는 할 일과 서류를 보여드려요',
    );
  });

  test('계약 완료·종료는 카드가 없다', () => {
    expect(getGuideCopy('CONTRACTED', false)).toBeNull();
    expect(getGuideCopy('CLOSED', false)).toBeNull();
  });
});

describe('기한 줄', () => {
  test.each<[string, NextSchedule, string]>([
    ['마감', docSubmit, '마감 10.30 (D-7)'],
    ['마감 당일', { ...docSubmit, date: TODAY }, '마감 10.23 (D-day)'],
    ['지난 마감', { ...docSubmit, date: '2026-10-20' }, '마감 10.20'],
    [
      '하루 일정',
      {
        ...docSubmit,
        event: 'WINNER_ANNOUNCE',
        point: null,
        sourceLabel: '결과 발표',
        date: '2026-12-14',
      },
      '결과 발표 예정 12.14',
    ],
    [
      '추후 공지',
      { ...docSubmit, sourceLabel: '계약', dateStatus: 'TBD', date: null },
      '계약 · 추후 공지',
    ],
    [
      '개별 안내',
      {
        ...docSubmit,
        sourceLabel: '서류제출 대상자 발표',
        dateStatus: 'INDIVIDUAL_NOTICE',
        date: null,
      },
      '서류제출 대상자 발표 · 개별 안내',
    ],
  ])('%s', (_, due, expected) => {
    expect(getDueLine(due, TODAY)).toBe(expected);
  });
});
