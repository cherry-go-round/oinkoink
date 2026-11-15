import {
  getNowTaskChip,
  getNowTaskDueText,
  getNowTaskNote,
  getTaskStepText,
  getUpcomingTaskDueText,
  getUpcomingTasks,
  isNextTaskOpenable,
  showsTaskSteps,
  showsUpcomingList,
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

describe('상자 안 할 일 줄', () => {
  test('당첨·물색형은 상자가 할 일을 담고 타임라인을 두지 않는다', () => {
    expect(showsTaskSteps('SELECT_HOUSE_AND_CONTRACT')).toBe(true);
    expect(showsTaskSteps('SEARCH_HOUSE')).toBe(true);
    expect(showsUpcomingList('SELECT_HOUSE_AND_CONTRACT')).toBe(false);
    expect(showsUpcomingList('SEARCH_HOUSE')).toBe(false);
  });

  test('서류 제출은 한 줄만 쓰고 타임라인을 둔다', () => {
    expect(showsTaskSteps('SUBMIT_DOCUMENTS')).toBe(false);
    expect(showsUpcomingList('SUBMIT_DOCUMENTS')).toBe(true);
  });

  test('기한과 방법을 가운뎃점으로 잇는다', () => {
    const task = createTask({
      verified: true,
      methodText: 'LH청약플러스에서 선택',
      due: { dateStatus: 'FIXED', point: 'END', date: '2026-12-20', time: null },
    });
    expect(getTaskStepText(task)).toBe('12.20 (일) 마감 · LH청약플러스에서 선택');
  });

  test('검증하지 못한 행동은 공고 원문에서 확인이다', () => {
    expect(getTaskStepText(createTask({ verified: false, methodText: '방문' }))).toBe(
      '공고 원문에서 확인',
    );
  });

  test('기한도 방법도 없으면 줄이 없다', () => {
    expect(getTaskStepText(createTask({ verified: true }))).toBeNull();
  });

  test('당첨은 계약 완료로 바꾸라고 안내한다', () => {
    expect(getNowTaskNote('SELECT_HOUSE_AND_CONTRACT')).toBe(
      '계약하면 진행 단계를 「계약 완료」로 바꿔 주세요.',
    );
    expect(getNowTaskNote('SUBMIT_DOCUMENTS')).toBeNull();
  });
});

describe('이후 할 일', () => {
  test('지금 할 일은 빼고 나머지만 보인다', () => {
    const tasks = [
      createTask({ taskKey: 'a', current: true }),
      createTask({ taskKey: 'b' }),
      createTask({ taskKey: 'c' }),
    ];
    expect(getUpcomingTasks(tasks).map((task) => task.taskKey)).toEqual(['b', 'c']);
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
