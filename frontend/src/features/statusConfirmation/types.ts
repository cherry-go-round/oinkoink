// 07-5 지난 일정 결과 확인(B18·B19) 타입. 이름·코드는 명세 B18(`docs/api/notice-analysis-api.md`)을 따른다.

import type { SchedulePoint } from '@/features/home/types';
import type { HousingApplicationStatus, StatusFlow, TerminationReason } from '@/utils/statusFlow';

/** 답 코드. 버튼 문장은 FE가 만든다(questions.ts). */
export type StatusConfirmationAnswer =
  | 'DOCUMENT_TARGET'
  | 'SELECTED'
  | 'RESERVE'
  | 'HOUSING_SELECTED'
  | 'NOT_SELECTED'
  | 'SUBMITTED_DOCUMENTS'
  | 'NOT_SUBMITTED'
  | 'CONTRACTED'
  | 'CHANGE_STATUS'
  | 'NOT_YET';

/** 답 저장 방법. STATUS = B4, SUBMISSION = B5, STATUS_SHEET = 진행 단계 수정 열기, NONE = 저장 안 함. */
export type StatusConfirmationSave = 'STATUS' | 'SUBMISSION' | 'STATUS_SHEET' | 'NONE';

export interface StatusConfirmationOption {
  answer: string;
  save: StatusConfirmationSave;
  /** STATUS일 때 B4 본문의 상태. 종료면 `CLOSED` */
  status: HousingApplicationStatus | 'CLOSED' | null;
  terminationReason: TerminationReason | null;
  /** SUBMISSION일 때 B5 경로의 단계 */
  stage: string | null;
}

/** B18 확인 건 하나. 기록 하나에 최대 한 건이다. */
export interface StatusConfirmationItem {
  /** `상태:일정 종류`. B19에 그대로 보낸다 */
  confirmationKey: string;
  applicationId: string;
  noticeId: string;
  title: string;
  status: HousingApplicationStatus;
  statusFlow: StatusFlow | null;
  schedule: {
    event: string;
    sourceLabel: string;
    point: SchedulePoint;
    date: string;
    time: string | null;
  };
  options: StatusConfirmationOption[];
}

/** B18 응답. */
export interface StatusConfirmationsResponse {
  asOf: string;
  items: StatusConfirmationItem[];
}

/** B19 숨김. TODAY = 오늘 하루, PERMANENT = 이 건 계속. */
export type StatusConfirmationHide = 'TODAY' | 'PERMANENT';
