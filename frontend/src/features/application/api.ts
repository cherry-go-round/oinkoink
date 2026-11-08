// 신청 관리 API(B2). 응답을 화면용 타입으로 바꾼다. mock 모드에서는 api/mocks가 같은 모양으로 답한다.

import { requestApi, requestApiWithoutData } from '@/api/client';
import { getApplicantTypeLabel, getSupplyClassLabel } from '@/features/announcementDetail/labels';
import { getAsOfDate } from '@/features/announcements/receipt';

import { getNextAction } from './nextAction';
import type {
  ApplicationListItem,
  ApplicationScope,
  HousingApplicationDetailResponse,
  HousingApplicationListItemResponse,
  HousingApplicationListResponse,
  NextTasksResponse,
  StatusChangeRequest,
} from './types';

/**
 * 카드 요약 줄. 예: '청년 · 일반공급 · 2순위'.
 * 등록할 때 고른 선정순위가 있으면 그 순위, 없으면 판정이 끝났을 때만 예상 순위를 붙인다.
 * 공고를 연결하지 않은 직접 입력 기록은 '직접 입력'.
 */
export function getSummary(item: HousingApplicationListItemResponse): string {
  if (item.noticeId === null) {
    return '직접 입력';
  }
  let rank: string | null = null;
  if (item.priorityCategory?.answerState === 'ANSWERED' && item.priorityCategory.rank) {
    rank = `${item.priorityCategory.rank}순위`;
  } else if (
    item.assessment?.assessmentState === 'JUDGED' &&
    item.assessment.rank?.state === 'RANKED' &&
    item.assessment.rank.value !== null
  ) {
    rank = `예상 ${item.assessment.rank.value}순위`;
  }
  return [
    item.applicantType ? getApplicantTypeLabel(item.applicantType) : null,
    item.supplyClass ? getSupplyClassLabel(item.supplyClass) : null,
    rank,
  ]
    .filter((part): part is string => part !== null && part !== undefined)
    .join(' · ');
}

/** B2 응답 → 카드. */
export function toApplicationList(response: HousingApplicationListResponse): ApplicationListItem[] {
  const today = getAsOfDate(response.asOf);
  return response.items.map((item) => ({
    id: item.applicationId,
    announcementId: item.noticeId,
    agency: item.agency,
    title: item.noticeTitle,
    isCorrected: item.corrected,
    statusFlow: item.statusFlow,
    status: item.status,
    isCompleted: item.completed,
    closedReason: item.terminationReason,
    summary: getSummary(item),
    nextAction: getNextAction(item, today),
    multipleApplicationNotice: item.completed ? null : (item.multipleApplicationNotice ?? null),
  }));
}

/**
 * B2 내 신청 목록. 진행 중·종료 탭이 값 하나씩 부른다.
 * 응답 그대로 캐시에 두고 화면에서 toApplicationList로 바꾼다(진행 단계 수정이 캐시의 status를 고친다).
 */
export function getHousingApplicationList(
  scope: ApplicationScope,
): Promise<HousingApplicationListResponse> {
  return requestApi<HousingApplicationListResponse>('GET', '/me/housing-applications', {
    query: { scope },
  });
}

function getApplicationPath(applicationId: string): string {
  return `/me/housing-applications/${encodeURIComponent(applicationId)}`;
}

/** B3 신청 상세. 공고 정보는 `noticeId`로 A14를 따로 부른다. */
export function getHousingApplicationDetail(
  applicationId: string,
): Promise<HousingApplicationDetailResponse> {
  return requestApi<HousingApplicationDetailResponse>('GET', getApplicationPath(applicationId));
}

/** B17 다음 할 일. B4·B5·B6 뒤에 다시 부르면 새 상태 기준이 나온다. */
export function getNextTasks(applicationId: string): Promise<NextTasksResponse> {
  return requestApi<NextTasksResponse>('GET', `${getApplicationPath(applicationId)}/next-tasks`);
}

/** B4 신청 상태 변경. 응답에 data가 없다. */
export function changeApplicationStatus(
  applicationId: string,
  body: StatusChangeRequest,
): Promise<void> {
  return requestApiWithoutData('PUT', `${getApplicationPath(applicationId)}/status`, { body });
}

/** B5 「제출했어요」. 5.2는 심사 단계(REVIEW)만 보낸다(명세 B5). */
export function recordReviewSubmission(applicationId: string): Promise<void> {
  return requestApiWithoutData('PUT', `${getApplicationPath(applicationId)}/submissions/REVIEW`);
}

/** B6 「제출 취소」. 앱 기록만 되돌린다. */
export function cancelReviewSubmission(applicationId: string): Promise<void> {
  return requestApiWithoutData('DELETE', `${getApplicationPath(applicationId)}/submissions/REVIEW`);
}

/** B7 앱 기록 삭제. 종료 기록만 지울 수 있다(진행 중이면 409). 기관에 낸 신청은 바뀌지 않는다. */
export function deleteHousingApplication(applicationId: string): Promise<void> {
  return requestApiWithoutData('DELETE', getApplicationPath(applicationId));
}
