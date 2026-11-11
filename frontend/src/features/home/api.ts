// 홈 API(A20·A21·B1). 컴포넌트마다 따로 부르고, 응답을 화면용 타입으로 바꾼다.
// mock 모드에서는 api/mocks가 같은 모양으로 답한다.

import { requestApi } from '@/api/client';
import { getApplicantTypeLabel, getSupplyClassLabel } from '@/features/announcementDetail/labels';
import type { ApplicantType, SupplyClass } from '@/features/announcementDetail/types';
import { getNoticeLine } from '@/features/multipleApplication/wording';
import { toScheduleItemsInRange } from '@/features/schedule/schedulePeriods';
import type { ScheduleItem } from '@/features/schedule/types';
import type { DateKey } from '@/utils/date';

import { getAsOfDate } from '@/features/announcements/receipt';
import type {
  AnnouncementSummary,
  HomeApplicationsResponse,
  HomeScheduleResponse,
  MyApplication,
} from './types';

/** A20 「내게 맞는 공고」 세 칸(접수 전·접수 중·접수 마감). regionCodes가 비면 전국. */
export function getHomeNoticeCounts(regionCodes: string[]): Promise<AnnouncementSummary> {
  return requestApi<AnnouncementSummary>('GET', '/me/home/notice-counts', {
    query: { region: regionCodes },
  });
}

export interface HomeSchedules {
  today: DateKey;
  items: ScheduleItem[];
}

/**
 * A21 주간 달력 일정. from·to는 포함, 최대 31일. regionCodes(5자리 지역 코드)가 비면 전국.
 * 관심 지역 공고는 접수 기간 내내 보이도록 범위를 걸친 기간의 시작·끝도 받아(`includeOverlapping`)
 * 일정 탭처럼 기간으로 묶는다. 내 신청 일정이 있는 공고는 관심 지역 일정을 빼 한 번만 보인다(-669).
 */
export async function listHomeSchedules(
  from: DateKey,
  to: DateKey,
  regionCodes: string[],
): Promise<HomeSchedules> {
  const response = await requestApi<HomeScheduleResponse>('GET', '/me/home/schedules', {
    query: { from, to, region: regionCodes, includeOverlapping: true },
  });
  const myNoticeIds = new Set(
    response.events.filter((event) => event.isMyApplication).map((event) => event.noticeId),
  );
  const events = response.events.filter(
    (event) => event.isMyApplication || !myNoticeIds.has(event.noticeId),
  );
  return {
    today: getAsOfDate(response.asOf),
    items: toScheduleItemsInRange(events, from, to),
  };
}

/**
 * 카드 요약 줄. 예: '청년 · 일반공급 · 예상 2순위'. 판정이 끝나고 순위가 있을 때만 예상 순위를 붙인다
 * (갱신·실패 중에는 이전 순위를 보이지 않는다). 공고를 연결하지 않은 직접 입력 기록은 '직접 입력'.
 */
function getSummary(item: HomeApplicationsResponse['items'][number]): string {
  if (item.noticeId === null) {
    return '직접 입력';
  }
  const rank =
    item.assessment?.assessmentState === 'JUDGED' &&
    item.assessment.rank?.state === 'RANKED' &&
    item.assessment.rank.value !== null
      ? `예상 ${item.assessment.rank.value}순위`
      : null;
  return [
    item.applicantType ? getApplicantTypeLabel(item.applicantType as ApplicantType) : null,
    item.supplyClass ? getSupplyClassLabel(item.supplyClass as SupplyClass) : null,
    rank,
  ]
    .filter((part): part is string => part !== null && part !== undefined)
    .join(' · ');
}

export interface HomeApplications {
  items: MyApplication[];
}

/** B1 진행 중 신청 기록 카드. */
export async function listHomeApplications(): Promise<HomeApplications> {
  const response = await requestApi<HomeApplicationsResponse>('GET', '/me/home/applications');
  return toHomeApplications(response);
}

/** B1 응답 → 카드. mock 시나리오도 같은 변환을 쓴다. */
export function toHomeApplications(response: HomeApplicationsResponse): HomeApplications {
  return {
    items: response.items.map((item) => ({
      id: item.applicationId,
      announcementId: item.noticeId,
      agency: item.agency,
      announcementTitle: item.noticeTitle,
      statusFlow: item.statusFlow,
      summary: getSummary(item),
      status: item.status,
      isCorrected: item.corrected,
      // 문장은 FE가 문형 코드로 만든다(ADR 0013). 그리지 못하는 안내면 줄을 숨긴다.
      multipleApplicationNotice: item.multipleApplicationNotice
        ? getNoticeLine(item.multipleApplicationNotice, 'card')
        : null,
    })),
  };
}
