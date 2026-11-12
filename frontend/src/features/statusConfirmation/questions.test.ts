import { listConfirmationQuestions, type ConfirmationQuestion } from './questions';
import type { StatusConfirmationItem, StatusConfirmationOption } from './types';

function option(
  answer: string,
  save: StatusConfirmationOption['save'],
  overrides: Partial<StatusConfirmationOption> = {},
): StatusConfirmationOption {
  return { answer, save, status: null, terminationReason: null, stage: null, ...overrides };
}

function createItem(overrides: Partial<StatusConfirmationItem> = {}): StatusConfirmationItem {
  return {
    confirmationKey: 'DOCUMENT_TARGET:DOC_SUBMIT',
    applicationId: '1',
    noticeId: 'N-1',
    title: '제주 청년 매입임대',
    status: 'DOCUMENT_TARGET',
    statusFlow: 'STANDARD',
    schedule: {
      event: 'DOC_SUBMIT',
      sourceLabel: '서류 제출',
      point: 'END',
      date: '2026-11-05',
      time: null,
    },
    options: [
      option('SUBMITTED_DOCUMENTS', 'SUBMISSION', { stage: 'REVIEW' }),
      option('NOT_SUBMITTED', 'STATUS_SHEET'),
      option('NOT_YET', 'NONE'),
    ],
    ...overrides,
  };
}

/** 확인 건 하나로 만든 질문. 묻지 않는 건이면 null */
function toQuestion(item: StatusConfirmationItem): ConfirmationQuestion | null {
  return listConfirmationQuestions([item])[0] ?? null;
}

describe('확인 건 → 질문', () => {
  it('서류 제출 마감 건은 질문·지난 일정·답 버튼과 「아직 몰라요」를 만든다', () => {
    const question = toQuestion(createItem());
    expect(question).toMatchObject({
      title: '서류를 냈나요?',
      scheduleText: '서류 제출 마감 · 11.05 (목)',
    });
    expect(question?.answers.map((answer) => answer.label)).toEqual([
      '제출했어요',
      '내지 못했어요',
    ]);
    expect(question?.laterAnswer?.label).toBe('아직 몰라요');
  });

  it('서류제출 대상자 발표의 미선정은 「대상이 아니에요」, 계약의 아직은 「아직이에요」다', () => {
    const announce = toQuestion(
      createItem({
        schedule: {
          event: 'DOC_TARGET_ANNOUNCE',
          sourceLabel: '서류제출 대상자 발표',
          point: null,
          date: '2026-10-19',
          time: '16:00',
        },
        options: [
          option('DOCUMENT_TARGET', 'STATUS', { status: 'DOCUMENT_TARGET' }),
          option('NOT_SELECTED', 'STATUS', { status: 'CLOSED', terminationReason: 'NOT_SELECTED' }),
          option('NOT_YET', 'NONE'),
        ],
      }),
    );
    expect(announce?.title).toBe('서류제출 대상이 됐나요?');
    expect(announce?.scheduleText).toBe('서류제출 대상자 발표 · 10.19 (월) 16:00');
    expect(announce?.answers.map((answer) => answer.label)).toEqual([
      '대상이 됐어요',
      '대상이 아니에요',
    ]);

    const contract = toQuestion(
      createItem({
        schedule: {
          event: 'CONTRACT',
          sourceLabel: '계약',
          point: 'END',
          date: '2026-11-07',
          time: null,
        },
        options: [
          option('CONTRACTED', 'STATUS', { status: 'CONTRACTED' }),
          option('NOT_YET', 'NONE'),
          option('CHANGE_STATUS', 'STATUS_SHEET'),
        ],
      }),
    );
    expect(contract?.answers.map((answer) => answer.label)).toEqual([
      '계약했어요',
      '다른 상태로 바꿀게요',
    ]);
    expect(contract?.laterAnswer?.label).toBe('아직이에요');
    // 계약 기간의 끝 날짜에는 「마감」을 붙이지 않는다
    expect(contract?.scheduleText).toBe('계약 · 11.07 (토)');
  });

  it('모르는 답 코드·저장 방법은 버튼에서 뺀다', () => {
    const question = toQuestion(
      createItem({
        options: [
          option('SUBMITTED_DOCUMENTS', 'SUBMISSION'),
          option('SOMETHING_NEW', 'STATUS'),
          option('NOT_SUBMITTED', 'UNKNOWN_SAVE' as StatusConfirmationOption['save']),
        ],
      }),
    );
    expect(question?.answers.map((answer) => answer.label)).toEqual(['제출했어요']);
    expect(question?.laterAnswer).toBeNull();
  });

  it('모르는 일정이거나 저장하는 답이 없으면 묻지 않는다', () => {
    const unknownEvent = createItem({
      schedule: {
        event: 'MOVE_IN',
        sourceLabel: '입주',
        point: null,
        date: '2026-11-01',
        time: null,
      },
    });
    const onlyLater = createItem({ options: [option('NOT_YET', 'NONE')] });
    expect(toQuestion(unknownEvent)).toBeNull();
    expect(toQuestion(onlyLater)).toBeNull();
    expect(listConfirmationQuestions([unknownEvent, createItem(), onlyLater])).toHaveLength(1);
  });
});
