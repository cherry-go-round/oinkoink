// A1 판정 다시 부르기 간격. useAnnouncementDetail의 refetchInterval이 쓴다.

import type { AssessmentResponse } from './types';

/**
 * A1 판정을 다시 부를 간격(ms). 공고 쪽이 분석·정정 반영 중(`UPDATING`)이면 BE가 준 `retryAfterSeconds` 뒤에
 * 다시 부르고, 그 밖에는 멈춘다(-556). 표시는 -215 몫이다.
 */
export function getAssessmentRefetchInterval(
  analysis: AssessmentResponse | undefined,
): number | false {
  if (analysis?.assessmentState !== 'UPDATING' || !analysis.retryAfterSeconds) {
    return false;
  }
  return analysis.retryAfterSeconds * 1000;
}
