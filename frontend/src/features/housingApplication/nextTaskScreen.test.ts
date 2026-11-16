import {
  getMethodLine,
  getNowTaskChip,
  getNowTaskDueText,
  getTaskDueText,
  getUpcomingTaskDueText,
  getUpcomingTasks,
  isNextTaskOpenable,
  pickNowTask,
} from './nextTaskScreen';
import type { NextSchedule, NextTask } from './types';

const TODAY = '2026-10-23';

const deadline: NextSchedule = {
  event: 'DOC_SUBMIT',
  point: 'END',
  sourceLabel: '서류 제출',
  dateStatus: 'FIXED',
  date: '2026-10-30',
  time: '16:00',
};

function createTask(overrides: Partial<NextTask> = {}): NextTask {
  return {
    taskKey: 'NOTICE:doc-submit',
    source: 'NOTICE',
    actionKind: 'DOC_SUBMIT',
    title: '서류 제출',
    methodText: null,
    due: null,
    verified: true,
    documentStage: null,
    current: false,
    completed: null,
    taskId: null,
    memo: null,
    ...overrides,
  };
}

describe('할 일 화면을 여는 상태', () => {
  test('화면에서만 할 수 있는 일이 있는 셋만 연다(11/16 결정)', () => {
    expect(isNextTaskOpenable('DOCUMENT_TARGET')).toBe(true);
    expect(isNextTaskOpenable('SELECTED')).toBe(true);
    expect(isNextTaskOpenable('HOUSING_SELECTED')).toBe(true);
  });

  test('기다리기와 상태 모름·계약 완료는 넘어가지 않는다', () => {
    expect(isNextTaskOpenable('SUBMITTED')).toBe(false);
    expect(isNextTaskOpenable('RESERVE')).toBe(false);
    expect(isNextTaskOpenable('UNKNOWN')).toBe(false);
    expect(isNextTaskOpenable('CONTRACTED')).toBe(false);
  });
});

describe('강조 상자 칩', () => {
  test('마감까지 남은 날을 빨간 글자로 보인다', () => {
    expect(getNowTaskChip(deadline, TODAY)).toEqual({ label: '마감 D-7', tone: 'deadline' });
  });

  test('마감이 오늘이면 D-day다', () => {
    expect(getNowTaskChip(deadline, '2026-10-30')).toEqual({
      label: '마감 D-day',
      tone: 'deadline',
    });
  });

  test('마감이 지났으면 날짜만 회색으로 보인다', () => {
    expect(getNowTaskChip(deadline, '2026-11-02')).toEqual({
      label: '마감 10.30 (금)',
      tone: 'muted',
    });
  });

  test('날짜가 없으면 일정 미정·개별 안내다', () => {
    expect(getNowTaskChip({ ...deadline, dateStatus: 'TBD', date: null }, TODAY)).toEqual({
      label: '일정 미정',
      tone: 'muted',
    });
    expect(getNowTaskChip({ ...deadline, dateStatus: 'INDIVIDUAL_NOTICE' }, TODAY)).toEqual({
      label: '개별 안내',
      tone: 'muted',
    });
  });

  test('기한이 없으면 칩이 없다', () => {
    expect(getNowTaskChip(null, TODAY)).toBeNull();
  });
});

describe('강조 상자 기한 줄', () => {
  test('날짜와 시각만 쓰고 남은 날은 칩에 맡긴다', () => {
    expect(getNowTaskDueText(deadline)).toBe('10.30 (금) 16:00 마감');
  });

  test('시각이 없으면 날짜만 쓴다', () => {
    expect(getNowTaskDueText({ ...deadline, time: null })).toBe('10.30 (금) 마감');
  });

  test('마감이 아니면 일정 이름을 붙인다', () => {
    expect(getNowTaskDueText({ ...deadline, point: 'START', sourceLabel: '발표' })).toBe(
      '10.30 (금) 16:00 발표',
    );
  });

  test('날짜가 없으면 칩이 대신 보여 줘서 줄을 숨긴다', () => {
    expect(getNowTaskDueText({ ...deadline, dateStatus: 'INDIVIDUAL_NOTICE' })).toBeNull();
    expect(getNowTaskDueText({ ...deadline, dateStatus: 'TBD', date: null })).toBeNull();
    expect(getNowTaskDueText(null)).toBeNull();
  });
});

describe('상자의 할 일 하나(11/16 결정)', () => {
  const houseSelect = createTask({
    taskKey: 'house',
    actionKind: 'HOUSE_SELECT',
    title: '동호 선택',
    current: true,
    due: { dateStatus: 'FIXED', point: 'END', date: '2026-12-20', time: null },
  });
  const contract = createTask({
    taskKey: 'contract',
    actionKind: 'CONTRACT_NOTICE',
    title: '계약',
    current: true,
    due: { dateStatus: 'FIXED', point: 'START', date: '2027-01-10', time: null },
  });

  test('당첨은 기한이 안 지난 것 중 가장 앞(동호 선택)을 고른다', () => {
    expect(pickNowTask('SELECT_HOUSE_AND_CONTRACT', [houseSelect, contract], TODAY)).toBe(
      houseSelect,
    );
  });

  test('동호 선택 기한이 지나면 계약이 지금 할 일이 된다', () => {
    expect(pickNowTask('SELECT_HOUSE_AND_CONTRACT', [houseSelect, contract], '2026-12-21')).toBe(
      contract,
    );
  });

  test('물색형은 주택 물색을 고른다', () => {
    const search = createTask({ taskKey: 'search', actionKind: 'HOUSE_SEARCH', current: true });
    const rights = createTask({
      taskKey: 'rights',
      actionKind: 'RIGHTS_ANALYSIS_REQUEST',
      current: true,
    });
    expect(pickNowTask('SEARCH_HOUSE', [rights, search], TODAY)).toBe(search);
  });

  test('서류 제출처럼 안내 제목 한 줄인 상태는 고르지 않는다', () => {
    expect(pickNowTask('SUBMIT_DOCUMENTS', [createTask({ current: true })], TODAY)).toBeNull();
  });

  test('공고 행동 기한은 날짜와 시각만 쓴다', () => {
    expect(getTaskDueText(houseSelect.due)).toBe('12.20 (일) 마감');
    expect(getTaskDueText(null)).toBeNull();
  });

  test('방법은 마감 줄과 따로 한 줄로 쓴다', () => {
    expect(getMethodLine(createTask({ methodText: '청약플러스 온라인 제출' }))).toBe(
      '제출 방법 · 청약플러스 온라인 제출',
    );
    expect(getMethodLine({ ...houseSelect, methodText: 'LH청약플러스' })).toBe(
      '선택 방법 · LH청약플러스',
    );
    expect(getMethodLine(createTask())).toBeNull();
    expect(getMethodLine(undefined)).toBeNull();
  });
});

describe('이후 할 일', () => {
  test('지금 할 일은 빼고 나머지만 보인다', () => {
    const tasks = [
      createTask({ taskKey: 'a', current: true }),
      createTask({ taskKey: 'b', actionKind: 'HOUSE_SELECT' }),
      createTask({ taskKey: 'c', actionKind: 'CONTRACT_NOTICE' }),
    ];
    expect(
      getUpcomingTasks('SUBMIT_DOCUMENTS', tasks, null, TODAY).map((task) => task.taskKey),
    ).toEqual(['b', 'c']);
  });

  test('당첨은 상자에 고른 것 뒤의 지금 할 일을 먼저 두고, 지난 서류 제출은 뺀다', () => {
    const houseSelect = createTask({ taskKey: 'house', actionKind: 'HOUSE_SELECT', current: true });
    const contract = createTask({
      taskKey: 'contract',
      actionKind: 'CONTRACT_NOTICE',
      current: true,
    });
    const docSubmit = createTask({ taskKey: 'doc', actionKind: 'DOC_SUBMIT' });
    expect(
      getUpcomingTasks(
        'SELECT_HOUSE_AND_CONTRACT',
        [houseSelect, contract, docSubmit],
        houseSelect,
        TODAY,
      ).map((task) => task.taskKey),
    ).toEqual(['contract']);
  });

  test('끝났거나 기한이 지난 행동은 뺀다', () => {
    const tasks = [
      createTask({ taskKey: 'done', actionKind: 'OTHER', completed: true }),
      createTask({
        taskKey: 'past',
        actionKind: 'OTHER',
        due: { dateStatus: 'FIXED', point: 'END', date: '2026-10-01', time: null },
      }),
      createTask({ taskKey: 'later', actionKind: 'CONTRACT_NOTICE' }),
    ];
    expect(
      getUpcomingTasks('SUBMIT_DOCUMENTS', tasks, null, TODAY).map((task) => task.taskKey),
    ).toEqual(['later']);
  });

  test('검증한 날짜는 「11.14 (토) 예정」이다', () => {
    const task = createTask({
      due: { dateStatus: 'FIXED', point: 'START', date: '2026-11-14', time: null },
    });
    expect(getUpcomingTaskDueText(task)).toBe('11.14 (토) 예정');
  });

  test('날짜가 없으면 추후 공지, 개별 안내면 개별 안내다', () => {
    expect(getUpcomingTaskDueText(createTask())).toBe('추후 공지');
    expect(
      getUpcomingTaskDueText(
        createTask({
          due: { dateStatus: 'INDIVIDUAL_NOTICE', point: 'START', date: null, time: null },
        }),
      ),
    ).toBe('개별 안내');
  });

  test('검증하지 못한 행동은 null이라 공고 원문 보기를 그린다', () => {
    expect(getUpcomingTaskDueText(createTask({ verified: false }))).toBeNull();
  });
});
