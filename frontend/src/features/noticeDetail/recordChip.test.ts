import type { ApplicationListItem } from '@/features/housingApplication/types';

import { getApplicationChipLook, getNoticeRecordChip, getRecordChipLook } from './recordChip';

function createApplication(overrides: Partial<ApplicationListItem>): ApplicationListItem {
  return {
    id: 'app-1',
    noticeId: 'notice-1',
    agency: 'LH',
    title: '공고',
    isCorrected: false,
    statusFlow: 'STANDARD',
    status: 'SUBMITTED',
    isCompleted: false,
    closedReason: null,
    summary: '',
    nextTask: null,
    nextTaskGuide: null,
    house: null,
    ...overrides,
  };
}

describe('공고 상세 신청 기록 칩(-803)', () => {
  test('이 공고 기록만 고르고, 다른 공고·직접 입력 기록은 뺀다', () => {
    const other = createApplication({ id: 'other', noticeId: 'notice-2' });
    const manual = createApplication({ id: 'manual', noticeId: null });

    expect(getNoticeRecordChip('notice-1', [other, manual], [])).toEqual({ kind: 'NONE' });
  });

  test('기록이 없으면 「+ 신청 기록」', () => {
    expect(getRecordChipLook({ kind: 'NONE' })).toEqual({
      label: '신청 기록',
      tone: 'info',
      icon: 'plus',
    });
  });

  test('진행 중 1건이면 신청 관리 카드 배지와 같은 단계 글자', () => {
    const active = createApplication({ status: 'DOCUMENT_TARGET' });
    const chip = getNoticeRecordChip('notice-1', [active], []);

    expect(chip).toEqual({ kind: 'ONE', application: active });
    expect(getRecordChipLook(chip)).toEqual({
      label: '서류 제출 대상',
      tone: 'info',
      icon: 'chevron-down',
    });
  });

  test('상태 모름은 「신청 완료」, 서류를 냈으면 「서류 제출 완료」', () => {
    expect(getApplicationChipLook(createApplication({ status: 'UNKNOWN' })).label).toBe(
      '신청 완료',
    );
    expect(
      getApplicationChipLook(
        createApplication({ status: 'DOCUMENT_TARGET', nextTaskGuide: 'WAIT_RESULT_ANNOUNCE' }),
      ).label,
    ).toBe('서류 제출 완료');
  });

  test('종료 1건이면 종료 배지와 같은 결과 글자·색', () => {
    const contracted = createApplication({
      status: 'CONTRACTED',
      isCompleted: true,
      closedReason: null,
    });
    const notSelected = createApplication({ isCompleted: true, closedReason: 'NOT_SELECTED' });

    expect(getRecordChipLook(getNoticeRecordChip('notice-1', [], [contracted]))).toEqual({
      label: '계약 완료',
      tone: 'success',
      icon: 'chevron-down',
    });
    expect(getRecordChipLook(getNoticeRecordChip('notice-1', [], [notSelected]))).toEqual({
      label: '미선정',
      tone: 'neutral',
      icon: 'chevron-down',
    });
  });

  test('2건 이상이면 진행 중 다음 종료 순서로 모으고 「신청 기록 N건」', () => {
    const active = createApplication({ id: 'active' });
    const closed = createApplication({
      id: 'closed',
      isCompleted: true,
      closedReason: 'WITHDRAWN',
    });
    const chip = getNoticeRecordChip('notice-1', [active], [closed]);

    expect(chip).toEqual({ kind: 'MANY', applications: [active, closed] });
    expect(getRecordChipLook(chip)).toEqual({
      label: '신청 기록 2건',
      tone: 'info',
      icon: 'chevron-down',
    });
  });
});
