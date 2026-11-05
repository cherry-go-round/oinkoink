// 추가 질문 A22~A27. 공통 호출 함수를 거치므로 mock 모드면 mocks.ts가, 실 API 모드면 서버가 답한다.

import { requestApi } from '@/api/client';
import type { MockAnalysisScenarioKey } from '@/features/announcementDetail/mocks';

import { findMockCatalogQuestions } from './mocks';
import type {
  AdditionalQuestionsResponse,
  ChildAddRequest,
  ChildrenResponse,
  HouseholdMemberRequest,
  HouseholdMembersResponse,
  SaveAnswerRequest,
  SaveAnswerResponse,
} from './types';

function getQuestionsPath(noticeId: string): string {
  return `/me/notices/${encodeURIComponent(noticeId)}/additional-questions`;
}

/**
 * A22. `questionIds`를 주면 그 질문만 온다(줄의 `입력하기`).
 * 실제 API에는 시나리오 인자가 없다. 「추가 질문 전체」는 개발용 목 데이터다.
 */
export async function getAdditionalQuestions(
  noticeId: string,
  questionIds?: readonly string[],
  scenario: MockAnalysisScenarioKey = 'ready',
): Promise<AdditionalQuestionsResponse> {
  if (scenario === 'allQuestions' && !questionIds) {
    return findMockCatalogQuestions();
  }
  return requestApi<AdditionalQuestionsResponse>('GET', getQuestionsPath(noticeId), {
    query: { questionIds },
  });
}

/** A23. 질문 하나의 답을 저장한다. 재판정은 하지 않는다. */
export function saveAnswer(
  noticeId: string,
  questionId: string,
  body: SaveAnswerRequest,
): Promise<SaveAnswerResponse> {
  return requestApi<SaveAnswerResponse>(
    'PUT',
    `${getQuestionsPath(noticeId)}/${encodeURIComponent(questionId)}/answer`,
    { body },
  );
}

/** A24. 따로 사는 가족을 더한다. */
export function addHouseholdMember(body: HouseholdMemberRequest) {
  return requestApi<HouseholdMembersResponse>('POST', '/me/household-members', { body });
}

/** A25. */
export function updateHouseholdMember(memberId: string, body: HouseholdMemberRequest) {
  return requestApi<HouseholdMembersResponse>(
    'PUT',
    `/me/household-members/${encodeURIComponent(memberId)}`,
    { body },
  );
}

/** A26. `deletable`인 카드만 지운다. */
export function deleteHouseholdMember(memberId: string) {
  return requestApi<HouseholdMembersResponse>(
    'DELETE',
    `/me/household-members/${encodeURIComponent(memberId)}`,
  );
}

/** A27. 열린 질문의 답은 저장하지 않으므로 시트의 `저장하기`로 따로 저장한다. */
export function addChild(body: ChildAddRequest) {
  return requestApi<ChildrenResponse>('POST', '/me/children', { body });
}
