// 신청 관리 화면이 쓰는 타입. 이름·코드는 명세 B2(`docs/api/notice-analysis-api.md`)와 용어사전을 따른다.
// 아래쪽 `…Response` 타입이 API 응답 모양이고, api.ts가 화면용 타입(ApplicationListItem)으로 바꾼다.

import type { ApplicantType, SupplyClass } from '@/features/noticeDetail/types';
import type { HousingApplicationStatus, StatusFlow, TerminationReason } from '@/utils/statusFlow';

/** B2 `scope`. ACTIVE 진행 중, CLOSED 종료 목록에 옮긴 기록. */
export type ApplicationScope = 'ACTIVE' | 'CLOSED';

/** 신청 관리 화면 탭(-795). BEFORE 신청 전은 F6 신청할 주택이고, 나머지 둘은 B2 `scope`와 같다. */
export type ApplicationListTab = 'BEFORE' | ApplicationScope;

/** 종료 사유(B2 `terminationReason`). 진행 단계 수정의 두 사유에 「그 외 종료」가 더 있다. */
export type ClosedReason = TerminationReason | 'OTHER';

/** 일정 날짜 상태. 확정이 아니면 날짜가 없다. */
export type ScheduleDateStatus = 'FIXED' | 'TBD' | 'INDIVIDUAL_NOTICE';

/** 「주택 바로보기 ›」로 여는 주택(B2·B3 `house`, -535). 주택 이름은 없고 FE가 주택 상세(A15·A17)로 연다. */
export interface ApplicationHouse {
  recruitUnitId: string;
  houseType: string;
}

/** 진행 중 카드의 「다음 할 일」 상자. */
export interface ApplicationCardNextTask {
  title: string; // '서류 제출하기'
  /** '10.30 (금) 마감', '당첨자 발표 · 추후 공지', '기한 · 별도 안내'. 보일 기한이 없으면 null */
  dueText: string | null;
  /** 확정 날짜까지 남은 날. 0이면 오늘. 확정 날짜가 없거나 지났으면 null */
  daysLeft: number | null;
}

/** 목록 카드 하나. */
export interface ApplicationListItem {
  id: string;
  /** 직접 입력한 기록이면 null */
  noticeId: string | null;
  /** 공급기관 코드. 직접 입력이면 입력한 글자이거나 null */
  agency: string | null;
  title: string;
  isCorrected: boolean;
  statusFlow: StatusFlow | null;
  status: HousingApplicationStatus;
  isCompleted: boolean;
  closedReason: ClosedReason | null;
  /** '청년 · 일반공급 · 예상 2순위'. 유형을 모르면 빈 글자(줄을 그리지 않는다) */
  summary: string;
  /** 진행 중 기록만. 계약 완료·종료 기록은 null */
  nextTask: ApplicationCardNextTask | null;
  /** B2 `nextTaskGuide`(-837). 이 칸을 아직 싣지 않는 서버면 null이라 상태로 정한다 */
  nextTaskGuide: NextTaskGuideCode | null;
  /** 저장한 주택 없이 등록했거나 직접 입력이면 null → 「주택 바로보기 ›」를 숨긴다 */
  house: ApplicationHouse | null;
}

// ---- API 응답(B2) ----

export interface HousingApplicationListItemResponse {
  applicationId: string;
  noticeId: string | null; // 직접 입력이면 null
  agency: string | null;
  noticeTitle: string;
  corrected: boolean;
  statusFlow: StatusFlow | null;
  completed: boolean;
  status: HousingApplicationStatus;
  terminationReason: ClosedReason | null;
  statusRecordedAt: string;
  applicantType: ApplicantType | null;
  supplyClass: SupplyClass | null;
  priorityCategory: {
    answerState: 'ANSWERED' | 'UNKNOWN' | 'NOT_PROVIDED';
    rank?: number;
  } | null;
  assessment: {
    assessmentState: 'JUDGED' | 'NOT_EVALUATED' | 'UPDATING' | 'NOT_SUPPORTED' | 'FAILED';
    failureReason: 'ANALYSIS_FAILED' | 'REQUEST_FAILED' | null;
    rank: { state: string; value: number | null } | null;
  } | null;
  nextSchedule: {
    event: string; // DOC_SUBMIT 등
    point: 'START' | 'END' | null;
    sourceLabel: string; // '서류 제출'
    dateStatus: ScheduleDateStatus;
    date: string | null; // YYYY-MM-DD
    time: string | null; // HH:mm
  } | null;
  /** 등록할 때 옮겨 적은 저장한 주택(-535). 이 칸을 아직 싣지 않는 응답·mock은 없음으로 본다 */
  house?: ApplicationHouse | null;
  /**
   * 카드 「다음 할 일」의 안내 코드(-837). 같은 기록의 B17 `guide`와 같은 값이다.
   * 배포 전 서버는 싣지 않으므로 없을 수 있다.
   */
  nextTaskGuide?: NextTaskGuideCode;
  // 중복신청 안내는 B15(-333), 서류 준비 수는 B22(-621)로 카드가 따로 받는다.
}

/** B2 내 신청 목록 응답. */
export interface HousingApplicationListResponse {
  asOf: string; // D-day 기준 시각(KST)
  items: HousingApplicationListItemResponse[];
}

// ---- API 응답·요청(B3·B4·B17) ----

type Assessment = HousingApplicationListItemResponse['assessment'];
type PriorityCategory = HousingApplicationListItemResponse['priorityCategory'];
export type NextSchedule = NonNullable<HousingApplicationListItemResponse['nextSchedule']>;

/** 서류 단계(B3 `submissions[].stage`). 5.2에서 FE는 REVIEW만 쓴다(명세 B5). */
export type SubmissionStage = 'APPLY' | 'REVIEW' | 'CONTRACT' | 'AFTER_HOUSING';

/** B3 신청 상세. 공고 정보는 없고 `noticeId`로 A14를 부른다. */
export interface HousingApplicationDetailResponse {
  applicationId: string;
  noticeId: string | null;
  /** 직접 입력 기록의 공고명·공급기관·링크. 공고 연결 기록이면 null */
  manualNotice: { name: string; agency: string | null; url: string | null } | null;
  track: { trackId: string; applicantType: ApplicantType; supplyClass: SupplyClass | null } | null;
  priorityCategory: PriorityCategory;
  assessment: Assessment;
  statusFlow: StatusFlow | null;
  completed: boolean;
  status: HousingApplicationStatus;
  terminationReason: ClosedReason | null;
  statusRecordedAt: string;
  submissions: { stage: SubmissionStage; submittedOn: string | null; recordedAt: string }[];
  /** B2와 같다(-535). 상세의 「주택 바로보기 ›」 */
  house?: ApplicationHouse | null;
}

/** B4 요청. CLOSED일 때만 종료 사유를 보낸다. 계약 완료 종료는 `CONTRACT_COMPLETED`. */
export type StatusChangeRequest =
  | { status: HousingApplicationStatus }
  | { status: 'CLOSED'; terminationReason: ClosedReason | 'CONTRACT_COMPLETED' };

/** B17 상태 안내 코드. 문장은 FE가 만든다(nextTaskGuide.ts). */
export type NextTaskGuideCode =
  | 'WAIT_DOC_TARGET_ANNOUNCE'
  | 'WAIT_RESULT_ANNOUNCE'
  | 'SUBMIT_DOCUMENTS'
  | 'SELECT_HOUSE_AND_CONTRACT'
  | 'WAIT_RESERVE_TURN'
  | 'SEARCH_HOUSE'
  | 'CONTRACTED'
  | 'REGISTER_STATUS'
  | 'CLOSED';

export interface NextTask {
  taskKey: string;
  /** NOTICE 공고 안내, CUSTOM 직접 추가 */
  source: 'NOTICE' | 'CUSTOM';
  actionKind: string | null;
  title: string;
  methodText: string | null;
  due: Pick<NextSchedule, 'dateStatus' | 'point' | 'date' | 'time'> | null;
  /** false면 기한·방법 자리에 「공고 원문에서 확인」 */
  verified: boolean;
  documentStage: SubmissionStage | null;
  /** 지금 상태에서 할 공고 행동 */
  current: boolean;
  /** 서류 제출은 제출 기록, 직접 추가는 자기 완료 값. 그 밖의 공고 행동은 null */
  completed: boolean | null;
  taskId: string | null;
  memo: string | null;
}

/** B17 다음 할 일. */
export interface NextTasksResponse {
  asOf: string;
  applicationId: string;
  noticeLinked: boolean;
  status: HousingApplicationStatus;
  statusFlow: StatusFlow | null;
  guide: NextTaskGuideCode;
  due: NextSchedule | null;
  trackNeeded: boolean;
  tasks: NextTask[];
}
