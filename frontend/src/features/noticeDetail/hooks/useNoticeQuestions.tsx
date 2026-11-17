import { AdditionalQuestionEntryCard } from '@/features/additionalQuestions/components/AdditionalQuestionEntryCard';
import { AdditionalQuestionSheet } from '@/features/additionalQuestions/components/AdditionalQuestionSheet';
import { MockQuestionGroupSwitcher } from '@/features/additionalQuestions/components/MockQuestionGroupSwitcher';
import { filterTrackQuestions } from '@/features/additionalQuestions/flow';
import { useAdditionalQuestions } from '@/features/additionalQuestions/hooks/useAdditionalQuestions';
import { useQuestionSheet } from '@/features/additionalQuestions/hooks/useQuestionSheet';

import type { MockAssessmentScenarioKey } from '../mocks';
import type { LinkAction } from '../types';

/**
 * 공고 상세의 추가 질문. 입구 카드는 보고 있는 신청 구분의 질문만 보여 주고,
 * 버튼은 그 질문을 순서대로 이어 묻는다. 답을 저장하면 시트 훅이 판정을 다시 받게 한다.
 * entryCard는 「내 분석」에, mockGroupSwitcher는 mock 칩 아래에, sheet는 화면 맨 아래에 그린다.
 *
 * @param isJudged 판정이 끝났는지(JUDGED). 끝나야 남은 질문을 부른다
 * @param trackId 지금 보는 신청 구분. 없으면 입구 카드 질문도 없다
 * @param onMessage 시트의 안내 문구(토스트)
 */
export function useNoticeQuestions(
  noticeId: string,
  isJudged: boolean,
  scenario: MockAssessmentScenarioKey,
  trackId: string | null,
  onMessage: (message: string) => void,
) {
  const questionSheet = useQuestionSheet(noticeId, onMessage);
  const remainingQuestions = useAdditionalQuestions(noticeId, isJudged, scenario);
  const trackQuestions = trackId ? filterTrackQuestions(remainingQuestions, trackId) : [];

  // 줄의 [입력하기]는 그 줄의 질문만 연다.
  function openLinkActionQuestions(linkAction: LinkAction | null) {
    if (linkAction?.type === 'INPUT') {
      questionSheet.openQuestionIds(linkAction.questionIds);
    }
  }

  const entryCard = (
    <AdditionalQuestionEntryCard
      questions={trackQuestions}
      onStartPress={() => questionSheet.openQuestions(trackQuestions)}
    />
  );
  const mockGroupSwitcher =
    scenario === 'allQuestions' ? (
      <MockQuestionGroupSwitcher onGroupPress={questionSheet.openQuestions} />
    ) : null;
  const sheet = <AdditionalQuestionSheet sheet={questionSheet} />;

  return { entryCard, mockGroupSwitcher, sheet, openLinkActionQuestions };
}
