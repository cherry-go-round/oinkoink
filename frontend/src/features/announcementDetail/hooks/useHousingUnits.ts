import { listHousingUnits } from '../api';
import type { ApplicantType } from '../types';
import { useKeyedRequest } from './useKeyedRequest';

/** 주택 탭 목록. 보는 신청 유형이 바뀌면 다시 부른다. */
export function useHousingUnits(noticeId: string, applicantType: ApplicantType | null) {
  return useKeyedRequest(`${noticeId}|${applicantType ?? 'ALL'}`, () =>
    listHousingUnits(noticeId, applicantType),
  );
}
