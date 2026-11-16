import {
  canLeaveItemsStep,
  canLeaveManualInput,
  createInitialAnswers,
  findDuplicateRecords,
  getRecordStatusFields,
  getStepProgress,
  isFieldAnswered,
  isFieldEnabled,
  isItemsStepSkipped,
  listItemFields,
  isValidNoticeUrl,
  listPriorityOptions,
  listProgressOptions,
  listSupplyClasses,
  updateAnswer,
} from './flow';
import { getAnswerLabel, getPriorityOptionLabel } from './labels';
import { findMockApplicationForm, mockActiveRecords } from './mocks';

const jejuForm = findMockApplicationForm('mock-record-jeju');
const seoulForm = findMockApplicationForm('mock-record-seoul');
const gyeonggiForm = findMockApplicationForm('mock-record-gyeonggi');
const daeguForm = findMockApplicationForm('mock-record-daegu');

describe('② 첫 값', () => {
  it('추천이 있는 칸은 추천과 출처로 채우고, 선택지 하나뿐인 칸은 자동으로 채운다', () => {
    const answers = createInitialAnswers(jejuForm);

    expect(answers.applicantType).toEqual({
      answerState: 'ANSWERED',
      value: 'YOUTH',
      basis: 'ASSESSMENT',
    });
    expect(answers.supplyClass).toEqual({
      answerState: 'ANSWERED',
      value: 'GENERAL',
      basis: 'AUTO',
    });
  });

  it('선정순위는 추천하지 않고 비워 둔다', () => {
    expect(createInitialAnswers(jejuForm).priorityCategory).toEqual({
      answerState: 'NOT_PROVIDED',
    });
  });

  it('추천이 없으면 아무 칸도 채우지 않는다', () => {
    expect(createInitialAnswers(seoulForm)).toEqual({
      applicantType: { answerState: 'NOT_PROVIDED' },
      supplyClass: { answerState: 'NOT_PROVIDED' },
      priorityCategory: { answerState: 'NOT_PROVIDED' },
    });
  });
});

describe('칸 바꾸기', () => {
  const initial = createInitialAnswers(seoulForm);
  const youth = updateAnswer(seoulForm, initial, 'applicantType', {
    answerState: 'ANSWERED',
    value: 'YOUTH',
    basis: 'USER',
  });

  it('앞 칸을 고르면 그 조합의 뒤 칸 선택지만 남는다', () => {
    expect(listSupplyClasses(seoulForm, youth)).toEqual(['GENERAL', 'PRIORITY']);
  });

  it('앞 칸을 고른 뒤 선택지가 하나면 자동 선택한다', () => {
    const newlywed = updateAnswer(seoulForm, initial, 'applicantType', {
      answerState: 'ANSWERED',
      value: 'NEWLYWED',
      basis: 'USER',
    });

    expect(newlywed.supplyClass).toEqual({
      answerState: 'ANSWERED',
      value: 'GENERAL',
      basis: 'AUTO',
    });
  });

  it('앞 칸을 바꾸면 뒤 칸을 비운다', () => {
    const general = updateAnswer(seoulForm, youth, 'supplyClass', {
      answerState: 'ANSWERED',
      value: 'GENERAL',
      basis: 'USER',
    });
    const ranked = updateAnswer(seoulForm, general, 'priorityCategory', {
      answerState: 'ANSWERED',
      value: listPriorityOptions(seoulForm, general)[0].optionId,
      basis: 'USER',
    });
    const changed = updateAnswer(seoulForm, ranked, 'applicantType', { answerState: 'UNKNOWN' });

    expect(changed.supplyClass).toEqual({ answerState: 'NOT_PROVIDED' });
    expect(changed.priorityCategory).toEqual({ answerState: 'NOT_PROVIDED' });
  });
});

describe('②의 「다음」과 건너뛰기', () => {
  it('고를 수 있는 칸이 비어 있으면 넘어갈 수 없다', () => {
    expect(canLeaveItemsStep(seoulForm, createInitialAnswers(seoulForm))).toBe(false);
    expect(isFieldEnabled(seoulForm, createInitialAnswers(seoulForm), 'supplyClass')).toBe(false);
  });

  it('「기억나지 않아요」는 모름, 고를 수 없어 남은 칸은 미입력으로 구분한다', () => {
    const unknownApplicant = updateAnswer(
      seoulForm,
      createInitialAnswers(seoulForm),
      'applicantType',
      { answerState: 'UNKNOWN' },
    );
    const answers = updateAnswer(seoulForm, unknownApplicant, 'supplyClass', {
      answerState: 'UNKNOWN',
    });

    expect(canLeaveItemsStep(seoulForm, answers)).toBe(true);
    expect(getAnswerLabel(seoulForm, answers, 'applicantType')).toBe('모름');
    expect(getAnswerLabel(seoulForm, answers, 'priorityCategory')).toBe('미입력');
  });

  it('세 칸 모두 숨기면 ②를 건너뛰고 단계가 하나 준다', () => {
    expect(isItemsStepSkipped(gyeonggiForm)).toBe(true);
    expect(isItemsStepSkipped(jejuForm)).toBe(false);
    expect(getStepProgress('status', false, true)).toEqual({ current: 2, total: 3 });
  });

  it('공고 고정 진입은 ①이 없어 1/3부터 시작한다', () => {
    expect(getStepProgress('items', true, false)).toEqual({ current: 1, total: 3 });
    expect(getStepProgress('confirm', false, false)).toEqual({ current: 4, total: 4 });
  });

  it('칸 하나씩 묻는 화면(-842): 자동으로 채운 칸은 묻지 않고, 앞 칸을 고르면 뒤 칸이 생긴다', () => {
    const seoulInitial = createInitialAnswers(seoulForm);
    expect(listItemFields(seoulForm, seoulInitial)).toEqual(['applicantType']);

    const youth = updateAnswer(seoulForm, seoulInitial, 'applicantType', {
      answerState: 'ANSWERED',
      value: 'YOUTH',
      basis: 'USER',
    });
    expect(listItemFields(seoulForm, youth)).toEqual(['applicantType', 'supplyClass']);

    const newlywed = updateAnswer(seoulForm, seoulInitial, 'applicantType', {
      answerState: 'ANSWERED',
      value: 'NEWLYWED',
      basis: 'USER',
    });
    expect(listItemFields(seoulForm, newlywed)).not.toContain('supplyClass');

    expect(listItemFields(jejuForm, createInitialAnswers(jejuForm))).not.toContain('supplyClass');
  });

  it('칸 하나 화면의 「다음」은 값이나 「기억나지 않아요」를 골라야 켜진다', () => {
    const initial = createInitialAnswers(seoulForm);
    expect(isFieldAnswered(initial, 'applicantType')).toBe(false);
    expect(
      isFieldAnswered(
        updateAnswer(seoulForm, initial, 'applicantType', { answerState: 'UNKNOWN' }),
        'applicantType',
      ),
    ).toBe(true);
  });

  it('신청 구분이 없는 공고는 값을 만들지 않는다', () => {
    expect(createInitialAnswers(daeguForm).applicantType).toEqual({ answerState: 'NOT_PROVIDED' });
  });
});

describe('표기', () => {
  it('같은 순위가 여럿일 때만 항목 이름을 붙인다', () => {
    const options = jejuForm.priorityCategoryOptions;
    const youthOptions = options.filter((option) => option.trackId === 'jeju-youth');

    expect(getPriorityOptionLabel(youthOptions[0], options)).toBe('1순위 · 수급자');
    expect(getPriorityOptionLabel(youthOptions[4], options)).toBe('3순위');
  });

  it('같은 순위의 원문 표기가 같으면 거주 지역 요약으로 나눈다(-672)', () => {
    const rule = {
      trackId: 'gongju',
      itemCode: null,
      sourceLabel: '선정방법 2순위',
      subjectLabel: null,
    };
    const options = [
      {
        ...rule,
        optionId: 'gongju:R-1',
        rank: 1,
        conditionId: 'R-1',
        regionLabel: '충청남도 공주시 거주',
      },
      {
        ...rule,
        optionId: 'gongju:R-2',
        rank: 2,
        conditionId: 'R-2',
        regionLabel: '대전광역시 유성구 거주',
      },
      {
        ...rule,
        optionId: 'gongju:R-3',
        rank: 2,
        conditionId: 'R-3',
        regionLabel: '천안시·아산시 외 4곳 거주',
      },
      { ...rule, optionId: 'gongju:R-4', rank: 2, conditionId: 'R-4', regionLabel: null },
    ];

    expect(options.map((option) => getPriorityOptionLabel(option, options))).toEqual([
      '1순위',
      '2순위 · 대전광역시 유성구 거주',
      '2순위 · 천안시·아산시 외 4곳 거주',
      '2순위 · 선정방법 2순위',
    ]);
  });

  it('원문 표기가 번호뿐이면 대상 이름으로 나눈다(-672)', () => {
    const rule = { trackId: 'ochi', rank: 1, regionLabel: null };
    const options = [
      {
        ...rule,
        optionId: 'ochi:R-1',
        conditionId: 'R-1',
        itemCode: 'WELFARE_BASIC',
        sourceLabel: '일반공급 1순위 가.',
        subjectLabel: '생계급여·의료급여 수급자',
      },
      {
        ...rule,
        optionId: 'ochi:R-2',
        conditionId: 'R-2',
        itemCode: 'OTHER_NATIONAL_MERIT',
        sourceLabel: '일반공급 1순위 나.',
        subjectLabel: '국가유공자 등 또는 그 유족',
      },
      {
        ...rule,
        optionId: 'ochi:R-3',
        conditionId: 'R-3',
        itemCode: 'INCOME',
        sourceLabel: '일반공급 1순위 차.',
        subjectLabel: null,
      },
    ];

    expect(options.map((option) => getPriorityOptionLabel(option, options))).toEqual([
      '1순위 · 수급자',
      '1순위 · 국가유공자 등 또는 그 유족',
      '1순위 · 일반공급 1순위 차.',
    ]);
  });
});

describe('③ 선택지', () => {
  it.each([
    ['STANDARD', ['SUBMITTED', 'DOCUMENT_TARGET', 'SELECTED', 'RESERVE', 'CONTRACTED']],
    ['STANDARD_NO_DOC_TARGET', ['SUBMITTED', 'SELECTED', 'RESERVE', 'CONTRACTED']],
    ['HOUSING_SEARCH', ['SUBMITTED', 'HOUSING_SELECTED', 'CONTRACTED']],
  ] as const)('%s는 명세 고정 표와 같다', (statusFlow, expected) => {
    expect(listProgressOptions(statusFlow).map((option) => option.status)).toEqual(expected);
  });

  it('절차를 모르면 상태 전부를 보인다', () => {
    expect(listProgressOptions(null).map((option) => option.status)).toEqual([
      'SUBMITTED',
      'DOCUMENT_TARGET',
      'SELECTED',
      'RESERVE',
      'HOUSING_SELECTED',
      'CONTRACTED',
    ]);
  });
});

describe('직접 입력', () => {
  const filled = {
    name: '제주 청년 매입임대 2차',
    agency: '',
    url: '',
    statusChoice: { kind: 'PROGRESS', status: 'SUBMITTED' },
  } as const;

  it('공고명과 현재 상태가 있으면 넘어갈 수 있다', () => {
    expect(canLeaveManualInput(filled)).toBe(true);
    expect(canLeaveManualInput({ ...filled, name: '  ' })).toBe(false);
    expect(canLeaveManualInput({ ...filled, statusChoice: null })).toBe(false);
  });

  it('공고 링크는 비우거나 http(s) 주소만 받는다', () => {
    expect(isValidNoticeUrl('')).toBe(true);
    expect(isValidNoticeUrl('https://apply.lh.or.kr/1')).toBe(true);
    expect(isValidNoticeUrl('apply.lh.or.kr')).toBe(false);
    expect(canLeaveManualInput({ ...filled, url: 'ftp://a.b' })).toBe(false);
  });
});

describe('재등록 확인', () => {
  const noticeId = 'mock-record-seoul';
  const records = mockActiveRecords.items;
  const youth = updateAnswer(seoulForm, createInitialAnswers(seoulForm), 'applicantType', {
    answerState: 'ANSWERED',
    value: 'YOUTH',
    basis: 'USER',
  });

  it('같은 공고·같은 신청 구분이면 찾는다', () => {
    const general = updateAnswer(seoulForm, youth, 'supplyClass', {
      answerState: 'ANSWERED',
      value: 'GENERAL',
      basis: 'USER',
    });

    expect(findDuplicateRecords(records, noticeId, general)).toHaveLength(1);
  });

  it('신청 구분이 다르거나 모르면 찾지 않는다', () => {
    const priority = updateAnswer(seoulForm, youth, 'supplyClass', {
      answerState: 'ANSWERED',
      value: 'PRIORITY',
      basis: 'USER',
    });
    const unknown = updateAnswer(seoulForm, youth, 'supplyClass', { answerState: 'UNKNOWN' });

    expect(findDuplicateRecords(records, noticeId, priority)).toEqual([]);
    expect(findDuplicateRecords(records, noticeId, unknown)).toEqual([]);
  });

  it('다른 공고면 찾지 않는다', () => {
    const general = updateAnswer(seoulForm, youth, 'supplyClass', {
      answerState: 'ANSWERED',
      value: 'GENERAL',
      basis: 'USER',
    });

    expect(findDuplicateRecords(records, 'mock-record-jeju', general)).toEqual([]);
  });
});

describe('등록 요청의 상태 칸', () => {
  it('진행 상태는 그대로 보내고 사유는 비운다', () => {
    expect(getRecordStatusFields({ kind: 'PROGRESS', status: 'DOCUMENT_TARGET' })).toEqual({
      status: 'DOCUMENT_TARGET',
      terminationReason: null,
    });
  });

  it('종료는 상태 모름과 사유로 보낸다', () => {
    expect(getRecordStatusFields({ kind: 'TERMINATED', reason: 'NOT_SELECTED' })).toEqual({
      status: 'UNKNOWN',
      terminationReason: 'NOT_SELECTED',
    });
  });
});
