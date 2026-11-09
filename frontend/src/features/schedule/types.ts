// 일정 탭 화면용 타입. A21 응답 모양은 홈 types의 `HomeScheduleResponse`를 같이 쓴다.

import type { DateKey } from '@/utils/date';

/** mine: 내 진행 중 신청 공고의 일정(파랑), interest: 관심 지역 공고의 접수 기간(회색). */
export type ScheduleKind = 'mine' | 'interest';

/**
 * 달력 일정 하나. A21의 시작·끝 두 점을 기간 하나로 묶었다.
 * 끝점 하나가 불러온 달 밖에 있으면 그쪽은 달의 첫날·마지막 날로 두고 `has…`를 false로 둔다.
 */
export interface ScheduleItem {
  id: string;
  kind: ScheduleKind;
  noticeId: string;
  noticeTitle: string;
  /** A21 `event` 코드. APPLY·DOC_SUBMIT 등 */
  event: string;
  /** '접수', '서류 제출', '당첨 발표' */
  eventName: string;
  start: DateKey;
  end: DateKey;
  startTime: string | null;
  endTime: string | null;
  /** 시작점을 받았는지. false면 시작이 불러온 달보다 앞이다 */
  hasStart: boolean;
  /** 끝점을 받았는지. false면 끝이 불러온 달보다 뒤다 */
  hasEnd: boolean;
  /** 하루짜리 일정(A21 `point: null`) */
  isSingleDay: boolean;
}

/** 한 주 줄에 그리는 막대 조각. 칸 번호는 0(일)~6(토). */
export interface WeekSegment {
  item: ScheduleItem;
  startColumn: number;
  endColumn: number;
  /** 겹치지 않게 나눈 줄(0부터) */
  lane: number;
  /** 왼쪽이 진짜 시작인지. false면 앞 주·앞 달에서 이어진다 */
  isStart: boolean;
  /** 오른쪽이 진짜 끝인지. false면 다음 주·다음 달로 이어진다 */
  isEnd: boolean;
}

export interface MonthSchedules {
  /** 서버 기준 오늘(asOf) */
  today: DateKey;
  items: ScheduleItem[];
}
