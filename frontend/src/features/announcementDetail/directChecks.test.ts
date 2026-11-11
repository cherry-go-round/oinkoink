import { getDirectCheckProgress, replaceDirectCheck } from './directChecks';
import { getDirectCheckBadge } from './labels';
import { findMockConditions, saveMockDirectCheck } from './mocks';
import type { ConditionsResponse, EligibilityCondition } from './types';

function condition(overrides: Partial<EligibilityCondition> = {}): EligibilityCondition {
  return {
    conditionId: 'R-1',
    scope: { kind: 'COMMON', rank: null },
    itemCode: 'FOREIGNER',
    subjectLabel: '외국인 신청 불가',
    sourceLabel: '외국인은 신청할 수 없습니다',
    target: 'SELF',
    result: 'NEEDS_REVIEW',
    reasonCode: 'DIRECT_CHECK',
    comparison: null,
    parts: [],
    causeMembers: [],
    missingFields: [],
    tags: [],
    linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] },
    checkGuide: null,
    evidenceCount: 1,
    checked: false,
    ...overrides,
  };
}

function response(conditions: EligibilityCondition[]): ConditionsResponse {
  return {
    assessmentId: '7:AT-1',
    basis: {
      noticeDate: '2026-10-02',
      correctionApplied: false,
      baseDates: [],
      todayApplyBasis: false,
      profileUpdatedAt: null,
      latestNoticeDate: null,
    },
    rankGroups: [],
    conditions,
    postApplyConditions: [],
  } as ConditionsResponse;
}

describe('직접 확인 목록 확인 상태(-485)', () => {
  const met = condition({ conditionId: 'R-age', result: 'MET', reasonCode: null, checked: null });

  it.each<[boolean[], string, string]>([
    [[false, false, false], 'BEFORE', '확인 전 0/3'],
    [[true, false, false], 'IN_PROGRESS', '확인 중 1/3'],
    [[true, true, true], 'DONE', '확인 완료'],
  ])('체크 %j는 %s, 배지 「%s」', (checks, state, label) => {
    const conditions = checks.map((checked, index) =>
      condition({ conditionId: `R-${index}`, checked }),
    );

    const progress = getDirectCheckProgress([...conditions, met]);

    expect(progress.state).toBe(state);
    expect(progress.totalCount).toBe(3);
    expect(getDirectCheckBadge(progress).label).toBe(label);
  });

  it('배지 색은 확인 전 회색, 확인 중 파랑, 확인 완료 초록이다', () => {
    expect(getDirectCheckBadge({ state: 'BEFORE', checkedCount: 0, totalCount: 2 }).tone).toBe(
      'neutral',
    );
    expect(getDirectCheckBadge({ state: 'IN_PROGRESS', checkedCount: 1, totalCount: 2 }).tone).toBe(
      'info',
    );
    expect(getDirectCheckBadge({ state: 'DONE', checkedCount: 2, totalCount: 2 }).tone).toBe(
      'success',
    );
  });

  it('직접 확인이 아닌 줄과 체크 칸이 없는 줄은 체크로 세지 않는다', () => {
    const progress = getDirectCheckProgress([
      condition({ conditionId: 'R-1', checked: null }),
      condition({ conditionId: 'R-review', reasonCode: 'CLAUSE_UNCERTAIN', checked: true }),
    ]);

    expect(progress).toEqual({ state: 'BEFORE', checkedCount: 0, totalCount: 1 });
  });
});

describe('체크를 먼저 화면에 반영하기(-485)', () => {
  it('그 직접 확인 줄의 체크만 바꾸고 판정 결과는 그대로다', () => {
    const before = response([
      condition({ conditionId: 'R-1' }),
      condition({ conditionId: 'R-2' }),
      condition({ conditionId: 'R-age', result: 'MET', reasonCode: null, checked: null }),
    ]);

    const after = replaceDirectCheck(before, 'R-1', true);

    expect(after.conditions.map((item) => item.checked)).toEqual([true, false, null]);
    expect(after.conditions.map((item) => item.result)).toEqual(
      before.conditions.map((item) => item.result),
    );
    expect(before.conditions[0].checked).toBe(false);
  });

  it('직접 확인이 아닌 줄이나 없는 조건이면 바꾸지 않는다', () => {
    const before = response([
      condition({ conditionId: 'R-age', result: 'MET', reasonCode: null, checked: null }),
    ]);

    expect(replaceDirectCheck(before, 'R-age', true).conditions[0].checked).toBeNull();
    expect(replaceDirectCheck(before, 'R-none', true).conditions).toEqual(before.conditions);
  });
});

describe('직접 확인 체크 목업(A31·A32)', () => {
  it('체크한 규칙은 직접 확인 줄에만 true로 보이고, 풀면 false다', () => {
    const directCheckIds = findMockConditions('eval-priority-youth', 'ready')
      .conditions.filter((item) => item.reasonCode === 'DIRECT_CHECK')
      .map((item) => item.conditionId);
    const target = directCheckIds[0];

    expect(saveMockDirectCheck(target, true)).toEqual({ conditionId: target, checked: true });
    const checked = findMockConditions('eval-priority-youth', 'ready').conditions;
    saveMockDirectCheck(target, false);
    const unchecked = findMockConditions('eval-priority-youth', 'ready').conditions;

    expect(checked.find((item) => item.conditionId === target)?.checked).toBe(true);
    expect(unchecked.find((item) => item.conditionId === target)?.checked).toBe(false);
    expect(
      checked
        .filter((item) => item.reasonCode !== 'DIRECT_CHECK')
        .every((item) => item.checked === null),
    ).toBe(true);
  });
});
