// 주택 상세 주소(`/announcements/[id]/houses/[unitId]`)의 쿼리 값을 화면이 쓰는 값으로 읽는다.

import { getApplicantTypeLabel, isApplicantType } from './labels';
import type { ApplicantType } from './types';

/** 주소의 신청 유형 값을 문구로 읽는다. 예: 'YOUTH' → '청년'. 없거나 모르는 값이면 null. */
export function readApplicantTypeLabel(applicantType: string | undefined): string | null {
  return applicantType && isApplicantType(applicantType)
    ? getApplicantTypeLabel(applicantType)
    : null;
}

/** 주소의 신청 유형 값을 코드 그대로 읽는다(-790 월드컵 시설 칸). 없거나 모르는 값이면 null. */
export function readApplicantType(applicantType: string | undefined): ApplicantType | null {
  return applicantType && isApplicantType(applicantType) ? applicantType : null;
}
