import {
  applyMockAnswersToAnalysis,
  findMockConditions,
  findMockRanking,
  mockAnalysisScenarios,
} from '@/features/announcementDetail/mocks';

import { saveMockAnswer } from './mocks';
import type { SaveAnswerRequest } from './types';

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

    const { tracks } = applyMockAnswersToAnalysis(mockAnalysisScenarios.ready.analysis);

    expect(tracks.find((track) => track.trackId === 'track-priority-newlywed')).toMatchObject({
      idStatus: 'MATCH',
      trackResult: { linkAction: null },
    });
  });
});
