import type { AnalysisResponse } from '../types';
import { getAnalysisRefetchInterval } from './useAnnouncementDetail';

const BASE: AnalysisResponse = {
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
      getAnalysisRefetchInterval({ ...BASE, assessmentState: 'UPDATING', retryAfterSeconds: 30 }),
    ).toBe(30_000);
  });

  it('UPDATING이어도 간격이 없으면 다시 부르지 않는다', () => {
    expect(getAnalysisRefetchInterval({ ...BASE, assessmentState: 'UPDATING' })).toBe(false);
  });

  it('판정이 끝났거나 아직 받지 않았으면 다시 부르지 않는다', () => {
    expect(getAnalysisRefetchInterval(BASE)).toBe(false);
    expect(getAnalysisRefetchInterval({ ...BASE, assessmentState: 'FAILED' })).toBe(false);
    expect(getAnalysisRefetchInterval(undefined)).toBe(false);
  });
});
