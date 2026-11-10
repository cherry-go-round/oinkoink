import { QueryClient, type QueryKey } from '@tanstack/react-query';

import { additionalQuestionKeys } from '@/features/additionalQuestions/queryKeys';
import { noticeDetailKeys } from '@/features/announcementDetail/queryKeys';
import { noticeKeys } from '@/features/announcements/queryKeys';
import { applicationKeys } from '@/features/application/queryKeys';
import { commuteKeys } from '@/features/commute/queryKeys';
import { homeKeys } from '@/features/home/queryKeys';

import { invalidateAssessmentQueries } from './invalidateAssessmentQueries';

const FILTERS = { regions: [], applicantTypes: [], supplyTypes: [], agencies: [] };

const ASSESSMENT_KEYS: QueryKey[] = [
  homeKeys.noticeCounts([]),
  homeKeys.applications(),
  noticeKeys.list('receiving', FILTERS),
  noticeDetailKeys.analysis('notice-1', 'ready'),
  noticeDetailKeys.conditions('assessment-1', 'ready'),
  noticeDetailKeys.ranking('assessment-1', 'ready'),
  additionalQuestionKeys.list('notice-1', 'ready'),
  applicationKeys.list('ACTIVE'),
  applicationKeys.detail('application-1'),
];

const UNRELATED_KEYS: QueryKey[] = [commuteKeys.places, ['profile', 'me']];

describe('invalidateAssessmentQueries', () => {
  it('판정을 쓰는 쿼리만 무효로 만든다', async () => {
    const queryClient = new QueryClient();
    for (const queryKey of [...ASSESSMENT_KEYS, ...UNRELATED_KEYS]) {
      queryClient.setQueryData(queryKey, { value: 1 });
    }

    await invalidateAssessmentQueries(queryClient);

    for (const queryKey of ASSESSMENT_KEYS) {
      expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
    }
    for (const queryKey of UNRELATED_KEYS) {
      expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(false);
    }
    queryClient.clear();
  });
});
