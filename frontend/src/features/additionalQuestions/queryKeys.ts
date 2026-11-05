// 추가 질문 서버 데이터의 react-query 키.

import type { MockAnalysisScenarioKey } from '@/features/announcementDetail/mocks';

export const additionalQuestionKeys = {
  all: ['additionalQuestions'] as const,
  /** A22 공고의 남은 질문(입구 카드) */
  list: (noticeId: string, scenario: MockAnalysisScenarioKey) =>
    ['additionalQuestions', 'list', noticeId, scenario] as const,
};
