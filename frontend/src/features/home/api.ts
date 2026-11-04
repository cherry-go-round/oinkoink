// 홈 API(A20~A22). 컴포넌트마다 따로 부르고, 응답을 화면용 타입으로 바꾼다.
// mock 모드에서는 api/mocks가 같은 모양으로 답한다.

import { requestApi } from '@/api/client';
import { getApplicantTypeLabel, getSupplyClassLabel } from '@/features/announcementDetail/labels';
import type { ApplicantType, SupplyClass } from '@/features/announcementDetail/types';
import type { DateKey } from '@/utils/date';

import { getAsOfDate } from '@/features/announcements/receipt';
import type {
  AnnouncementSummary,
  HomeApplicationsResponse,
  HomeNextScheduleResponse,
  HomeScheduleResponse,
  MyApplication,
  NextSchedule,
  ScheduleEvent,
  SchedulePoint,
} from './types';

/** A20 「내게 맞는 공고」 두 칸. regionCodes가 비면 전국. */
export function getHomeNoticeCounts(regionCodes: string[]): Promise<AnnouncementSummary> {
  return requestApi<AnnouncementSummary>('GET', '/me/home/notice-counts', {
    query: { region: regionCodes },
  });
}

const EVENT_NAMES: Record<string, string> = {
  APPLY: '접수',
  DOC_SUBMIT: '서류 제출',
};

/** 일정 이름. 접수 기간은 '접수 시작'·'접수 마감' 두 점이 된다. 모르는 코드면 원문 표기를 쓴다. */
function getEventLabel(event: string, point: SchedulePoint, sourceLabel: string): string {
  const name = EVENT_NAMES[event] ?? sourceLabel;
  if (point === 'START') {
    return `${name} 시작`;
  }
  return point === 'END' ? `${name} 마감` : name;
}

export interface HomeSchedules {
  today: DateKey;
  events: ScheduleEvent[];
}

/** A21 주간 달력 일정. from·to는 포함, 최대 31일. regionCodes(5자리 지역 코드)가 비면 전국. */
export async function listHomeSchedules(
  from: DateKey,
  to: DateKey,
  regionCodes: string[],
): Promise<HomeSchedules> {
  const response = await requestApi<HomeScheduleResponse>('GET', '/me/home/schedules', {
    query: { from, to, region: regionCodes },
  });
  return {
    today: getAsOfDate(response.asOf),
    events: response.events.map((event) => ({
      id: event.eventId,
      date: event.date,
      label: getEventLabel(event.event, event.point, event.sourceLabel),
      announcementId: event.noticeId,
      announcementTitle: event.noticeTitle,
    })),
  };
}

/** 다음 일정이 없을 때 신청 상태로 만드는 안내(명세 A22 FE 표기). */
function getStatusMessage(item: HomeApplicationsResponse['items'][number]): string | null {
  if (item.statusFlow === 'HOUSING_SEARCH' && item.status === 'HOUSING_SELECTED') {
    return '주택을 찾고 계약을 준비해요';
  }
  if (item.statusFlow === 'WAITLIST' && item.status === 'AWAITING_OCCUPANCY') {
    return '계약 일정은 개별 안내예요';
  }
  return null;
}

function toNextSchedule(
  schedule: HomeNextScheduleResponse | null,
  item: HomeApplicationsResponse['items'][number],
): NextSchedule | null {
  if (schedule === null) {
    const message = getStatusMessage(item);
    return message ? { type: 'message', message } : null;
  }
  switch (schedule.dateStatus) {
    case 'TBD':
      return { type: 'message', message: '추후 공지' };
    case 'INDIVIDUAL_NOTICE':
      return { type: 'message', message: '개별 안내' };
    case 'FIXED':
      return schedule.date
        ? {
            type: 'dated',
            label: getEventLabel(schedule.event, schedule.point, schedule.sourceLabel),
            date: schedule.date,
          }
        : null;
  }
}

/** 카드 요약 줄. 예: '청년 · 일반공급 · 예상 2순위'. 판정이 끝나고 순위가 있을 때만 예상 순위를 붙인다. */
function getSummary(item: HomeApplicationsResponse['items'][number]): string {
  const rank =
    item.assessment?.assessmentState === 'JUDGED' &&
    item.assessment.rank.state === 'RANKED' &&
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
  today: DateKey;
  items: MyApplication[];
}

/** A22 진행 중 신청 기록 카드. */
export async function listHomeApplications(): Promise<HomeApplications> {
  const response = await requestApi<HomeApplicationsResponse>('GET', '/me/home/applications');
  return toHomeApplications(response);
}

/** A22 응답 → 카드. mock 시나리오도 같은 변환을 쓴다. */
export function toHomeApplications(response: HomeApplicationsResponse): HomeApplications {
  return {
    today: getAsOfDate(response.asOf),
    items: response.items.map((item) => ({
      id: item.applicationId,
      announcementId: item.noticeId,
      agency: item.agency,
      announcementTitle: item.noticeTitle,
      statusFlow: item.statusFlow,
      summary: getSummary(item),
      status: item.status,
      nextSchedule: toNextSchedule(item.nextSchedule, item),
      isCorrected: item.corrected,
      multipleApplicationNotice: item.multipleApplicationNotice,
    })),
  };
}
