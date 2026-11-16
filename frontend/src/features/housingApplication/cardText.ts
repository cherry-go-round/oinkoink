// 신청 관리 카드의 짧은 글자(-795).

import { STATUS_LABELS, type HousingApplicationStatus, type StatusFlow } from '@/utils/statusFlow';

import type { NextTaskGuideCode } from './types';

/** 주택 줄. B2 `house`에는 단지명이 없어 주택형만 보인다(-795 결정 2). 예: '주택형 26B' */
export function getHouseText(houseType: string): string {
  return `주택형 ${houseType}`;
}

/**
 * 화면에 보이는 지금 단계. 상태 모름(UNKNOWN)은 단계를 아직 안 알려 준 진행 중 기록이라 「신청 완료」로 보인다(11/15).
 * 진행 막대도 첫 칸까지 채운다(명세 B2). 진행 단계 메뉴의 「현재 상태 모름」 고르기는 그대로 둔다.
 */
export function getShownStatus(status: HousingApplicationStatus): HousingApplicationStatus {
  return status === 'UNKNOWN' ? 'SUBMITTED' : status;
}

/** 서류를 낸 뒤 화면에 보이는 단계 이름(11/16 결정, -840). 진행 단계 값은 서류제출 대상 그대로다. */
export const DOCUMENT_SUBMITTED_LABEL = '서류 제출 완료';

/**
 * 「제출했어요」를 남긴 서류제출 대상인지. 제출 기록은 B2에 없어서 안내 코드(B2 `nextTaskGuide`·B17 `guide`)가
 * 「결과 발표 기다리기」인 것으로 안다. 안내 코드를 싣지 않는 서버면 false다.
 */
export function isDocumentSubmittedShown(
  status: HousingApplicationStatus,
  guide: NextTaskGuideCode | null,
): boolean {
  return status === 'DOCUMENT_TARGET' && guide === 'WAIT_RESULT_ANNOUNCE';
}

/** 상태 배지·현재 상태 글자. 서류를 냈으면 「서류 제출 완료」, 상태 모름은 「신청 완료」(getShownStatus). */
export function getStatusBadgeLabel(
  status: HousingApplicationStatus,
  guide: NextTaskGuideCode | null,
): string {
  return isDocumentSubmittedShown(status, guide)
    ? DOCUMENT_SUBMITTED_LABEL
    : STATUS_LABELS[getShownStatus(status)];
}

/** 절차를 모르는 기록(직접 입력 등)의 막대. 입주대상자 선정은 물색형에만 있어 물색형, 그 밖에는 기본 절차로 그린다. */
export function getFallbackFlow(status: HousingApplicationStatus): StatusFlow {
  return status === 'HOUSING_SELECTED' ? 'HOUSING_SEARCH' : 'STANDARD';
}
