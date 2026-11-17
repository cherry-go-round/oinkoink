import {
  applyMockAnswersToAssessment,
  findMockConditions,
  findMockRanking,
  mockAssessmentScenarios,
} from '@/features/noticeDetail/mocks';

import { getMemberSummary } from './labels';
import {
  addMockHouseholdMember,
  deleteMockHouseholdMember,
  saveMockAnswer,
  updateMockHouseholdMember,
} from './mocks';
import type { HouseholdMember, HouseholdMemberRequest, SaveAnswerRequest } from './types';

const ANSWERED: SaveAnswerRequest = {
  answers: [{ fieldKey: 'field', subjectId: 'SELF', answerState: 'ANSWERED', value: 1 }],
};
const UNKNOWN: SaveAnswerRequest = {
  answers: [{ fieldKey: 'field', subjectId: 'SELF', answerState: 'UNKNOWN', value: null }],
};

function findSubscriptionItem() {
  return findMockRanking('eval-priority-youth', 'ready').points?.items.find(
    (item) => item.itemId === 'subscription',
  );
}

describe('A23 남은 질문 mock', () => {
  it('입구 카드 질문을 저장하면 저장한 질문을 뺀 남은 질문을 준다', () => {
    const { savedQuestionId, remainingQuestionIds } = saveMockAnswer('Q09-1', ANSWERED);

    expect(remainingQuestionIds).not.toBeNull();
    expect(remainingQuestionIds).not.toContain(savedQuestionId);
  });

  it('개발용 전체 질문은 처음 목록을 이어 묻도록 null을 준다', () => {
    expect(saveMockAnswer('Q14-2', ANSWERED).remainingQuestionIds).toBeNull();
  });
});

describe('저장한 답의 판정 mock 반영', () => {
  it('모름으로 넘긴 줄은 입력하기가 남는다', () => {
    saveMockAnswer('Q23-2', UNKNOWN);

    expect(findSubscriptionItem()?.linkAction?.type).toBe('INPUT');
  });

  it('값을 저장한 가점 줄은 점수로 바뀌고 합계에 더해진다', () => {
    saveMockAnswer('Q23-2', ANSWERED);

    const { points } = findMockRanking('eval-priority-youth', 'ready');

    expect(findSubscriptionItem()).toMatchObject({ state: 'SCORED', points: 2, linkAction: null });
    expect(points).toMatchObject({ knownTotal: 7, undeterminedCount: 0 });
  });

  it('값을 저장한 조건 줄은 충족으로 바뀌고 순위가 정해진다', () => {
    saveMockAnswer('Q01-1', ANSWERED);

    const { conditions } = findMockConditions('eval-priority-youth', 'rankUndetermined');
    const { rank } = findMockRanking('eval-priority-youth', 'rankUndetermined');

    expect(conditions.find((item) => item.conditionId === 'R-rank1-move-in')).toMatchObject({
      result: 'MET',
      linkAction: null,
    });
    expect(rank).toMatchObject({ state: 'RANKED', value: 1 });
  });

  it('같이 사는 부모 소득을 답하면 더 높은 순위로 바뀐다', () => {
    expect(findMockRanking('eval-general-youth', 'ready').rank.value).toBe(3);

    saveMockAnswer('Q22-1:parents-together', ANSWERED);

    expect(findMockRanking('eval-general-youth', 'ready').rank).toMatchObject({
      value: 2,
      pendingHigherRanks: [],
    });
  });

  it('유형 확인 질문을 저장하면 신청 유형의 입력이 사라진다', () => {
    saveMockAnswer('Q09-1', ANSWERED);

    const { tracks } = applyMockAnswersToAssessment(mockAssessmentScenarios.ready.analysis);

    expect(tracks.find((track) => track.trackId === 'track-priority-newlywed')).toMatchObject({
      idStatus: 'MATCH',
      trackResult: { linkAction: null },
    });
  });
});

describe('세대원 카드 mock', () => {
  const body: HouseholdMemberRequest = {
    relation: 'PARENT',
    birthDate: { answerState: 'ANSWERED', value: '1960-01-01' },
    isResidentTogether: { answerState: 'ANSWERED', value: false },
  };

  it('카드는 관계 순서로 서고 따로 사는 가족은 온보딩 카드 뒤에 번호가 이어진다', () => {
    addMockHouseholdMember({ ...body, relation: 'GRANDPARENT' });
    const { members } = addMockHouseholdMember(body);

    expect(members.map((member) => member.label)).toEqual([
      '부모 1',
      '부모 2',
      '부모 3',
      '조부모 1',
    ]);
    expect(members[2].origin).toBe('MANUAL');
  });

  it('없는 카드는 404 MEMBER_NOT_FOUND다', () => {
    expect(() => updateMockHouseholdMember('없는-카드', body)).toThrow(
      expect.objectContaining({ status: 404, code: 'MEMBER_NOT_FOUND' }),
    );
  });

  it('온보딩 카드를 지우면 409 MEMBER_NOT_DELETABLE이다', () => {
    expect(() => deleteMockHouseholdMember('member-1')).toThrow(
      expect.objectContaining({ status: 409, code: 'MEMBER_NOT_DELETABLE' }),
    );
  });
});

describe('세대원 카드 요약', () => {
  const member: HouseholdMember = {
    memberId: '31',
    relation: 'PARENT',
    ordinal: 1,
    label: '부모 1',
    origin: 'MANUAL',
    relationLocked: false,
    deletable: true,
    isComplete: true,
    birthDate: { answerState: 'ANSWERED', value: '1960-01-01' },
    isResidentTogether: { answerState: 'ANSWERED', value: false },
  };

  it('답한 칸은 값을 보여 준다', () => {
    expect(getMemberSummary(member)).toBe('1960.01.01 · 다른 등본');
  });

  it('모름은 다른 등본이나 입력 필요로 보이지 않는다', () => {
    expect(
      getMemberSummary({
        ...member,
        birthDate: { answerState: 'UNKNOWN', value: null },
        isResidentTogether: { answerState: 'UNKNOWN', value: null },
      }),
    ).toBe('생년월일 모름 · 등본 모름');
  });

  it('아직 답하지 않은 칸이 있으면 입력 필요다', () => {
    expect(getMemberSummary({ ...member, isComplete: false })).toBe('정보 입력 필요');
  });
});
