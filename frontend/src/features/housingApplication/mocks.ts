// B2 mock. Figma 07 신청 관리 목록(`983:1606`·`983:1731`) 예시를 옮겼다.
// 첫 진행 중 기록(mock-record-1)은 신청 기록 등록(applicationRecord)의 중복 확인이 쓰는 기록이라 id·공고를 바꾸지 않는다.

import { ApiError } from '@/api/apiError';

import type { HousingApplicationStatus } from '@/utils/statusFlow';

import type {
  ApplicationScope,
  HousingApplicationDetailResponse,
  HousingApplicationListItemResponse,
  HousingApplicationListResponse,
  NextSchedule,
  NextTask,
  NextTaskGuideCode,
  NextTasksResponse,
  StatusChangeRequest,
} from './types';

/** mock 기준 시각. 서류 제출 마감(10.30)이 D-7이 되도록 맞췄다. */
const MOCK_AS_OF = '2026-10-23T09:30:00+09:00';

const JUDGED_RANK_2 = {
  assessmentState: 'JUDGED',
  failureReason: null,
  rank: { state: 'RANKED', value: 2 },
} as const;

const ACTIVE_ITEMS: HousingApplicationListItemResponse[] = [
  {
    applicationId: 'mock-record-1',
    noticeId: 'mock-record-seoul',
    agency: 'LH',
    noticeTitle: '제주 청년 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'DOCUMENT_TARGET',
    terminationReason: null,
    statusRecordedAt: '2026-10-25T09:30:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: JUDGED_RANK_2,
    nextSchedule: {
      event: 'DOC_SUBMIT',
      point: 'END',
      sourceLabel: '서류 제출',
      dateStatus: 'FIXED',
      date: '2026-10-30',
      time: null,
    },
  },
  {
    applicationId: 'mock-application-housing-search',
    noticeId: 'mock-notice-youth-jeonse',
    agency: 'LH',
    noticeTitle: '청년 전세임대',
    corrected: false,
    statusFlow: 'HOUSING_SEARCH',
    completed: false,
    status: 'HOUSING_SELECTED',
    terminationReason: null,
    statusRecordedAt: '2026-10-18T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: null,
    priorityCategory: { answerState: 'ANSWERED', rank: 1 },
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-reserve',
    noticeId: 'mock-notice-happy-a',
    // 저장한 주택을 옮겨 적은 기록(-535). 「주택 바로보기 ›」가 보인다.
    house: { recruitUnitId: 'unit-guri-a1', houseType: '46A' },
    agency: 'LH',
    noticeTitle: '행복주택 A',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'RESERVE',
    terminationReason: null,
    statusRecordedAt: '2026-10-11T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: {
      event: 'CONTRACT',
      point: null,
      sourceLabel: '계약',
      dateStatus: 'TBD',
      date: null,
      time: null,
    },
  },
  {
    applicationId: 'mock-application-unknown',
    noticeId: 'mock-notice-gyeonggi-2',
    agency: 'LH',
    noticeTitle: '경기 청년 매입임대 2차',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status: 'UNKNOWN',
    terminationReason: null,
    statusRecordedAt: '2026-10-05T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: { answerState: 'UNKNOWN' },
    assessment: null,
    nextSchedule: {
      event: 'DOC_TARGET_ANNOUNCE',
      point: null,
      sourceLabel: '서류제출 대상자 발표',
      dateStatus: 'INDIVIDUAL_NOTICE',
      date: null,
      time: null,
    },
  },
  {
    applicationId: 'mock-application-manual',
    noticeId: null,
    agency: null,
    noticeTitle: '제주 청년 매입임대 2차',
    corrected: false,
    statusFlow: null,
    completed: false,
    status: 'SUBMITTED',
    terminationReason: null,
    statusRecordedAt: '2026-10-02T10:00:00+09:00',
    applicantType: null,
    supplyClass: null,
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
];

const CLOSED_ITEMS: HousingApplicationListItemResponse[] = [
  {
    applicationId: 'mock-application-contracted',
    noticeId: 'mock-notice-daegu',
    house: { recruitUnitId: 'unit-dasan', houseType: '26A' },
    agency: 'LH',
    noticeTitle: '대구 청년 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'CONTRACTED',
    terminationReason: null,
    statusRecordedAt: '2026-09-02T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-not-selected',
    noticeId: 'mock-notice-busan',
    agency: 'LH',
    noticeTitle: '부산 행복주택',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'SUBMITTED',
    terminationReason: 'NOT_SELECTED',
    statusRecordedAt: '2026-08-15T10:00:00+09:00',
    applicantType: 'STUDENT',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
  // 진행 중 기록(mock-record-1)과 같은 공고의 다른 유형 기록. 공고 상세 칩 「신청 기록 2건」을 보인다(-803).
  {
    applicationId: 'mock-application-same-notice',
    noticeId: 'mock-record-seoul',
    house: { recruitUnitId: 'unit-seoul-b', houseType: '44B' },
    agency: 'LH',
    noticeTitle: '제주 청년 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'SUBMITTED',
    terminationReason: 'NOT_SELECTED',
    statusRecordedAt: '2026-10-20T10:00:00+09:00',
    applicantType: 'NEWLYWED',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
  {
    applicationId: 'mock-application-withdrawn',
    noticeId: 'mock-notice-gwangju',
    agency: 'LH',
    noticeTitle: '광주 매입임대',
    corrected: false,
    statusFlow: 'STANDARD',
    completed: true,
    status: 'SUBMITTED',
    terminationReason: 'WITHDRAWN',
    statusRecordedAt: '2026-07-30T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  },
];

/**
 * 「중복신청 모음」 시나리오의 진행 중 기록(-333). 카드마다 다른 중복신청 문형이 붙는다(features/multipleApplication/mocks.ts).
 * 가짜 값: 공고·상태는 문형을 보여 주려고 지은 값이다.
 */
const DUPLICATE_SHOWCASE_RECORDS: [string, string, HousingApplicationStatus][] = [
  ['dup-will', '제주 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-may-will', '인천 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-restricted', '경기 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-doc-end', '서울 신혼·신생아 매입임대Ⅰ', 'DOCUMENT_TARGET'],
  ['dup-no-date', '부산 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-conflict', '인천 다자녀 매입임대', 'DOCUMENT_TARGET'],
  ['dup-region', '대구 든든전세', 'DOCUMENT_TARGET'],
  ['dup-reserve', '광주 기숙사형 청년주택', 'RESERVE'],
  ['dup-unknown', '경기 청년 매입임대 2차', 'UNKNOWN'],
  ['dup-result', '대전 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-status-end', '울산 청년 매입임대', 'RESERVE'],
  // 기록 간 대조 안내(-555)
  ['dup-same-date', '서울 청년 매입임대', 'DOCUMENT_TARGET'],
  ['dup-same-date-unknown', '세종 청년 매입임대', 'UNKNOWN'],
  ['dup-reserve-replaced', '김제 국민임대', 'RESERVE'],
  ['dup-one-of-two', '수원 행복주택', 'RESERVE'],
  ['dup-move-in', '광주 영구임대', 'RESERVE'],
  ['dup-move-in-may', '대전 국민임대', 'RESERVE'],
];

export const DUPLICATE_SHOWCASE_ITEMS: HousingApplicationListItemResponse[] =
  DUPLICATE_SHOWCASE_RECORDS.map(([id, title, status]) => ({
    applicationId: id,
    noticeId: `notice-${id}`,
    agency: 'LH',
    noticeTitle: title,
    corrected: false,
    statusFlow: 'STANDARD',
    completed: false,
    status,
    terminationReason: null,
    statusRecordedAt: '2026-10-20T10:00:00+09:00',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    priorityCategory: null,
    assessment: null,
    nextSchedule: null,
  }));

/** 개발용 시나리오. 화면의 개발용 칩으로 바꾼다. */
export const mockApplicationScenarios = {
  default: { label: '기록 있음' },
  empty: { label: '기록 없음' },
  error: { label: '불러오기 실패' },
  duplicateShowcase: { label: '중복신청 모음' },
} as const;

export type MockApplicationScenarioKey = keyof typeof mockApplicationScenarios;

let activeScenario: MockApplicationScenarioKey = 'default';

export function getMockApplicationScenario(): MockApplicationScenarioKey {
  return activeScenario;
}

/** 「중복신청 모음」은 기록 저장소를 따로 둔다. 상태를 바꾸면 그 저장소에 남고, 칩을 바꿔도 각자 유지된다. */
const isShowcase = (scenario: MockApplicationScenarioKey) => scenario === 'duplicateShowcase';

export function setMockApplicationScenario(scenario: MockApplicationScenarioKey): void {
  if (isShowcase(activeScenario)) {
    showcaseItems = mockItems;
  } else {
    defaultItems = mockItems;
  }
  activeScenario = scenario;
  mockItems = isShowcase(scenario) ? showcaseItems : defaultItems;
}

let defaultItems: HousingApplicationListItemResponse[] = [...ACTIVE_ITEMS, ...CLOSED_ITEMS];
let showcaseItems: HousingApplicationListItemResponse[] = [...DUPLICATE_SHOWCASE_ITEMS];

/** 진행 단계 수정이 고친 기록까지 담은 mock 저장소. 다시 불러와도 수정한 값이 남는다. */
let mockItems: HousingApplicationListItemResponse[] = defaultItems;

/** B2. scope가 없으면 전체(진행 중 + 종료). */
export function findMockHousingApplications(
  scope: ApplicationScope | null,
): HousingApplicationListResponse {
  if (activeScenario === 'error') {
    throw new ApiError(0, 'NETWORK_ERROR', '인터넷에 연결되지 않았어요.');
  }
  if (activeScenario === 'empty') {
    return { asOf: MOCK_AS_OF, items: [] };
  }
  let items = mockItems;
  if (scope === 'ACTIVE') {
    items = mockItems.filter((item) => !item.completed);
  } else if (scope === 'CLOSED') {
    items = mockItems.filter((item) => item.completed);
  }
  // 안내 코드(-837)는 B17과 같은 규칙으로 그때그때 만든다(「제출했어요」 기록이 바뀌면 같이 바뀐다).
  return {
    asOf: MOCK_AS_OF,
    items: items.map((item) => ({
      ...item,
      nextTaskGuide: getMockGuide(item, reviewSubmissions.has(item.applicationId)),
    })),
  };
}

/** 제출 기록(B5·B6). 기록 id → 기록한 시각. 5.2는 REVIEW 단계만 쓴다. */
const reviewSubmissions = new Map<string, string>();

function findMockItem(applicationId: string): HousingApplicationListItemResponse {
  const item = mockItems.find((candidate) => candidate.applicationId === applicationId);
  if (!item) {
    throw new ApiError(404, 'APPLICATION_NOT_FOUND', '신청 기록을 찾을 수 없어요.');
  }
  return item;
}

function replaceMockItem(updated: HousingApplicationListItemResponse, wasCompleted: boolean) {
  const others = mockItems.filter((item) => item.applicationId !== updated.applicationId);
  if (updated.completed && !wasCompleted) {
    // 종료로 바뀐 기록은 종료 목록 맨 앞에 온다.
    mockItems = [
      ...others.filter((item) => !item.completed),
      updated,
      ...others.filter((item) => item.completed),
    ];
    return;
  }
  mockItems = mockItems.map((item) =>
    item.applicationId === updated.applicationId ? updated : item,
  );
}

// ---- B17 다음 할 일 ----

/** mock 공고 일정. 상태 안내마다 기한으로 고를 일정(명세 B17 「`due` 규칙」을 줄였다). */
const MOCK_SCHEDULES: Partial<Record<NextTaskGuideCode, NextSchedule>> = {
  WAIT_DOC_TARGET_ANNOUNCE: {
    event: 'DOC_TARGET_ANNOUNCE',
    point: null,
    sourceLabel: '서류제출 대상자 발표',
    dateStatus: 'INDIVIDUAL_NOTICE',
    date: null,
    time: null,
  },
  SUBMIT_DOCUMENTS: {
    event: 'DOC_SUBMIT',
    point: 'END',
    sourceLabel: '서류 제출',
    dateStatus: 'FIXED',
    date: '2026-10-30',
    time: '16:00',
  },
  WAIT_RESULT_ANNOUNCE: {
    event: 'WINNER_ANNOUNCE',
    point: null,
    sourceLabel: '결과 발표',
    dateStatus: 'FIXED',
    date: '2026-12-14',
    time: null,
  },
  SELECT_HOUSE_AND_CONTRACT: {
    event: 'CONTRACT',
    point: null,
    sourceLabel: '계약',
    dateStatus: 'TBD',
    date: null,
    time: null,
  },
  WAIT_RESERVE_TURN: {
    event: 'CONTRACT',
    point: null,
    sourceLabel: '계약',
    dateStatus: 'TBD',
    date: null,
    time: null,
  },
};

/** 명세 B17 「상태별 안내」 표. */
function getMockGuide(
  item: HousingApplicationListItemResponse,
  submitted: boolean,
): NextTaskGuideCode {
  if (item.completed) {
    return 'CLOSED';
  }
  const guideByStatus: Record<HousingApplicationStatus, NextTaskGuideCode> = {
    SUBMITTED: item.statusFlow === 'STANDARD' ? 'WAIT_DOC_TARGET_ANNOUNCE' : 'WAIT_RESULT_ANNOUNCE',
    DOCUMENT_TARGET: submitted ? 'WAIT_RESULT_ANNOUNCE' : 'SUBMIT_DOCUMENTS',
    SELECTED: 'SELECT_HOUSE_AND_CONTRACT',
    RESERVE: 'WAIT_RESERVE_TURN',
    HOUSING_SELECTED: 'SEARCH_HOUSE',
    CONTRACTED: 'CONTRACTED',
    UNKNOWN: 'REGISTER_STATUS',
  };
  return guideByStatus[item.status];
}

function createNoticeTask(
  key: string,
  actionKind: string,
  title: string,
  current: boolean,
  overrides: Partial<NextTask> = {},
): NextTask {
  return {
    taskKey: `NOTICE:${key}`,
    source: 'NOTICE',
    actionKind,
    title,
    methodText: null,
    due: null,
    verified: false,
    documentStage: null,
    current,
    completed: null,
    taskId: null,
    memo: null,
    ...overrides,
  };
}

/** 공고 행동 목록. 지금 할 일이 앞에 온다(명세 B17 「`tasks[]` 규칙」). */
function getMockNoticeTasks(guide: NextTaskGuideCode, submitted: boolean): NextTask[] {
  const docSubmit = createNoticeTask(
    'doc-submit',
    'DOC_SUBMIT',
    '서류제출대상자 서류 제출',
    guide === 'SUBMIT_DOCUMENTS',
    {
      methodText: '청약플러스 온라인 제출',
      due: { dateStatus: 'FIXED', point: 'END', date: '2026-10-30', time: '16:00' },
      verified: true,
      documentStage: 'REVIEW',
      completed: submitted,
    },
  );
  const houseSelect = createNoticeTask('house-select', 'HOUSE_SELECT', '동호 선택', false);
  const contract = createNoticeTask('contract', 'CONTRACT_NOTICE', '계약', false);
  if (guide === 'SELECT_HOUSE_AND_CONTRACT' || guide === 'WAIT_RESERVE_TURN') {
    return [{ ...houseSelect, current: true }, { ...contract, current: true }, docSubmit];
  }
  if (guide === 'SEARCH_HOUSE') {
    return [
      createNoticeTask('house-search', 'HOUSE_SEARCH', '주택 물색', true),
      createNoticeTask('rights-analysis', 'RIGHTS_ANALYSIS_REQUEST', '권리분석 요청', true),
      { ...contract, current: true },
    ];
  }
  if (guide === 'CONTRACTED' || guide === 'CLOSED' || guide === 'REGISTER_STATUS') {
    return [];
  }
  return [docSubmit, houseSelect, contract];
}

/** 직접 추가 할 일. 첫 진행 중 기록에만 하나 둔다(-379 화면이 생기면 거기서 만든다). */
const MOCK_CUSTOM_TASKS: Record<string, NextTask[]> = {
  'mock-record-1': [
    {
      taskKey: 'CUSTOM:12',
      source: 'CUSTOM',
      actionKind: null,
      title: '주민센터 들르기',
      methodText: null,
      due: { dateStatus: 'FIXED', point: null, date: '2026-10-27', time: null },
      verified: true,
      documentStage: null,
      current: false,
      completed: false,
      taskId: '12',
      memo: '등본 2부',
    },
  ],
};

/** B17. */
export function findMockNextTasks(applicationId: string): NextTasksResponse {
  const item = findMockItem(applicationId);
  const submitted = reviewSubmissions.has(applicationId);
  const guide = getMockGuide(item, submitted);
  const noticeLinked = item.noticeId !== null;
  const noticeTasks = noticeLinked ? getMockNoticeTasks(guide, submitted) : [];
  const currentTasks = noticeTasks.filter((task) => task.current);
  const otherTasks = noticeTasks.filter((task) => !task.current);
  return {
    asOf: MOCK_AS_OF,
    applicationId,
    noticeLinked,
    status: item.status,
    statusFlow: item.statusFlow,
    guide,
    due: noticeLinked ? (MOCK_SCHEDULES[guide] ?? null) : null,
    trackNeeded: false,
    tasks: [...currentTasks, ...(MOCK_CUSTOM_TASKS[applicationId] ?? []), ...otherTasks],
  };
}

/**
 * mock 신청 기록이 연결한 공고의 이름·유형. A14 mock(공고 상세)은 공고마다 같은 값을 내려서,
 * 신청 상세 머리말이 목록과 같은 공고로 보이도록 이 값으로 덮는다.
 */
export function findMockLinkedNotice(
  noticeId: string,
): { title: string; supplyTypeName: string } | null {
  const item = mockItems.find((candidate) => candidate.noticeId === noticeId);
  if (!item) {
    return null;
  }
  const supplyTypeName =
    item.statusFlow === 'HOUSING_SEARCH'
      ? '전세임대'
      : item.noticeTitle.includes('행복')
        ? '행복주택'
        : '매입임대';
  return { title: `${item.noticeTitle} 입주자 모집`, supplyTypeName };
}

// ---- B3·B4·B5·B6 ----

/** B3. */
export function findMockHousingApplicationDetail(
  applicationId: string,
): HousingApplicationDetailResponse {
  if (activeScenario === 'error') {
    throw new ApiError(0, 'NETWORK_ERROR', '인터넷에 연결되지 않았어요.');
  }
  const item = findMockItem(applicationId);
  const recordedAt = reviewSubmissions.get(applicationId);
  return {
    applicationId: item.applicationId,
    noticeId: item.noticeId,
    manualNotice:
      item.noticeId === null ? { name: item.noticeTitle, agency: item.agency, url: null } : null,
    track:
      item.noticeId !== null && item.applicantType
        ? {
            trackId: 'track-youth',
            applicantType: item.applicantType,
            supplyClass: item.supplyClass,
          }
        : null,
    priorityCategory: item.priorityCategory,
    assessment: item.assessment,
    statusFlow: item.statusFlow,
    completed: item.completed,
    status: item.status,
    terminationReason: item.terminationReason,
    statusRecordedAt: item.statusRecordedAt,
    submissions: recordedAt ? [{ stage: 'REVIEW', submittedOn: null, recordedAt }] : [],
    house: item.house ?? null,
  };
}

/** B4. 계약 완료 종료는 지금 상태가 CONTRACTED일 때만 받는다(명세 B4 규칙). */
export function changeMockApplicationStatus(
  applicationId: string,
  request: StatusChangeRequest,
): null {
  const item = findMockItem(applicationId);
  let updated: HousingApplicationListItemResponse;
  if (request.status === 'CLOSED') {
    if (request.terminationReason === 'CONTRACT_COMPLETED' && item.status !== 'CONTRACTED') {
      throw new ApiError(400, 'STATUS_NOT_IN_FLOW', '이 공고 절차에 없는 상태예요.');
    }
    updated = {
      ...item,
      completed: true,
      terminationReason:
        request.terminationReason === 'CONTRACT_COMPLETED' ? null : request.terminationReason,
      nextSchedule: null,
    };
  } else {
    const status = request.status;
    const nextItem = { ...item, status, completed: false, terminationReason: null };
    const guide = getMockGuide(nextItem, reviewSubmissions.has(applicationId));
    updated = { ...nextItem, nextSchedule: item.noticeId ? (MOCK_SCHEDULES[guide] ?? null) : null };
  }
  replaceMockItem({ ...updated, statusRecordedAt: MOCK_AS_OF }, item.completed);
  return null;
}

/** B5. 종료 기록이면 409. */
export function recordMockSubmission(applicationId: string): null {
  const item = findMockItem(applicationId);
  if (item.completed) {
    throw new ApiError(409, 'APPLICATION_CLOSED', '종료한 기록이에요.');
  }
  if (!reviewSubmissions.has(applicationId)) {
    reviewSubmissions.set(applicationId, MOCK_AS_OF);
  }
  return null;
}

/** B6. 기록이 없어도 성공. */
export function cancelMockSubmission(applicationId: string): null {
  const item = findMockItem(applicationId);
  if (item.completed) {
    throw new ApiError(409, 'APPLICATION_CLOSED', '종료한 기록이에요.');
  }
  reviewSubmissions.delete(applicationId);
  return null;
}

/** 07-5 확인 건 mock(B18)이 쓰는 진행 중 기록 목록. 상태·「제출했어요」 기록을 함께 준다. */
export function listMockActiveApplicationStates() {
  return mockItems
    .filter((item) => !item.completed)
    .map((item) => ({
      applicationId: item.applicationId,
      noticeId: item.noticeId,
      noticeTitle: item.noticeTitle,
      status: item.status,
      statusFlow: item.statusFlow,
      hasReviewSubmission: reviewSubmissions.has(item.applicationId),
    }));
}

/** B7. 종료 기록만 지운다. 제출 기록도 함께 지운다(명세 B7 「ON DELETE CASCADE」). */
export function deleteMockHousingApplication(applicationId: string): null {
  const item = findMockItem(applicationId);
  if (!item.completed) {
    throw new ApiError(409, 'APPLICATION_NOT_CLOSED', '진행 중인 기록은 지울 수 없어요.');
  }
  mockItems = mockItems.filter((candidate) => candidate.applicationId !== applicationId);
  reviewSubmissions.delete(applicationId);
  return null;
}
