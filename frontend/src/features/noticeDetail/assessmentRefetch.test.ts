import type { AssessmentResponse } from './types';
import { getAssessmentRefetchInterval } from './assessmentRefetch';

const BASE: AssessmentResponse = {
  assessmentState: 'JUDGED',
  freshness: 'CURRENT',
  retryAfterSeconds: null,
  failureReason: null,
  defaultTrack: null,
  tracks: [],
};

describe('getAnalysisRefetchInterval', () => {
  it('UPDATING이면 retryAfterSeconds 뒤에 다시 부른다', () => {
    expect(
      getAssessmentRefetchInterval({ ...BASE, assessmentState: 'UPDATING', retryAfterSeconds: 30 }),
    ).toBe(30_000);
  });

  it('UPDATING이어도 간격이 없으면 다시 부르지 않는다', () => {
    expect(getAssessmentRefetchInterval({ ...BASE, assessmentState: 'UPDATING' })).toBe(false);
  });

  it('판정이 끝났거나 아직 받지 않았으면 다시 부르지 않는다', () => {
    expect(getAssessmentRefetchInterval(BASE)).toBe(false);
    expect(getAssessmentRefetchInterval({ ...BASE, assessmentState: 'FAILED' })).toBe(false);
    expect(getAssessmentRefetchInterval(undefined)).toBe(false);
  });
});
