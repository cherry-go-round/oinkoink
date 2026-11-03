import { useKeyedRequest } from '@/hooks/useKeyedRequest';

import { listEvidences } from '../api';
import type { EvidenceSubject } from '../types';

/** 근거 대상의 근거 목록(A7·A8). 대상이 바뀌면 다시 부르고, 대상이 없으면 부르지 않는다. */
export function useEvidences(subject: EvidenceSubject | null) {
  const requestKey = subject
    ? [
        subject.subjectType,
        subject.subjectId ?? '',
        subject.assessmentId ?? '',
        subject.noticeId ?? '',
      ].join('|')
    : null;
  return useKeyedRequest(requestKey, () => listEvidences(subject!));
}
