// 공고 상세 목 데이터. 공고 요약은 제주 청년매입 공고, 경로·판정은 Figma 확정 화면(`721:755`)의 예시를 옮겼다.
// 오늘을 2026-10-28로 둔다(공고 목록 목 데이터와 같은 날). 공고 요약의 `asOf`도 이날이다.
// 기본 시나리오(`ready`)의 A1~A4와 공고 요약·주택·일정(A14~A17) 응답은 mock 모드에서 src/api/mocks가 이 파일의 값을 그대로 돌려준다.

import { areMockQuestionsAnswered } from '@/features/additionalQuestions/mocks';
import { getTodayDateKey, shiftDate, type DateKey } from '@/utils/date';

import type {
  AssessmentResponse,
  AssessmentTrack,
  ConditionsResponse,
  DepositConversionDirection,
  DepositConversionResponse,
  DepositConversionState,
  DirectCheckResponse,
  EligibilityCondition,
  FileAccessResponse,
  LinkAction,
  NoticeComplexesResponse,
  NoticeFloorPlansResponse,
  NoticeFilesResponse,
  NoticeSummaryResponse,
  PointsItem,
  RankingResponse,
  RecruitUnit,
  RecruitUnitsResponse,
  RentConditionRow,
  RentConditionsResponse,
  ScheduleEvent,
  ScheduleResponse,
  SelectionMethodsResponse,
  SelectionMethodTrack,
  TrackResultDetail,
} from './types';

const LH_APPLY_URL = 'https://apply.lh.or.kr';

// 원문 뷰어 목 데이터(features/evidence/mocks.ts)의 제주 공고문 파일 id
const JEJU_NOTICE_FILE_ID = 'DOC-b40127b8ea0f0d07';

/**
 * 신청 관리 「신청 전」 카드의 접수 상태별 모습을 보려고 둔 mock 공고(-795).
 * 접수 전은 오늘부터 6일 뒤 시작, 마감은 지난주에 끝난 공고다.
 */
export const MOCK_SAVED_UPCOMING_NOTICE_ID = 'mock-saved-upcoming';
export const MOCK_SAVED_CLOSED_NOTICE_ID = 'mock-saved-closed';

function getMockSummaryOverride(
  noticeId: string,
): Pick<NoticeSummaryResponse, 'title' | 'receipt'> | null {
  const today = getTodayDateKey();
  if (noticeId === MOCK_SAVED_UPCOMING_NOTICE_ID) {
    return {
      title: '2026년 2차 행복주택',
      receipt: {
        status: 'UPCOMING',
        dateStatus: 'FIXED',
        start: { date: shiftDate(today, 6), time: '10:00' },
        end: { date: shiftDate(today, 10), time: '17:00' },
        rolling: false,
        rounds: [],
      },
    };
  }
  if (noticeId === MOCK_SAVED_CLOSED_NOTICE_ID) {
    return {
      title: '하남 감일 행복주택',
      receipt: {
        status: 'CLOSED',
        dateStatus: 'FIXED',
        start: { date: shiftDate(today, -12), time: '10:00' },
        end: { date: shiftDate(today, -8), time: '17:00' },
        rolling: false,
        rounds: [],
      },
    };
  }
  return null;
}

/** A14 공고 요약. 목록에 없는 id로 들어와도 화면을 볼 수 있게 제주 공고 내용을 쓴다. */
export function findMockSummary(noticeId: string): NoticeSummaryResponse {
  return {
    asOf: '2026-10-28T09:00:00+09:00',
    noticeId,
    noticeDate: '2026-10-02',
    title: '제주 청년 매입임대주택 입주자 모집 공고',
    agency: 'LH',
    displayType: 'PURCHASE',
    supplyTypeName: '매입임대',
    supplyFrame: 'UNIT',
    totalUnits: 23,
    receipt: {
      status: 'OPEN',
      dateStatus: 'FIXED',
      start: { date: '2026-10-27', time: '10:00' },
      end: { date: '2026-11-04', time: '17:00' },
      rolling: false,
      rounds: [],
    },
    canceled: false,
    corrected: false,
    applyUrl: LH_APPLY_URL,
    noticeFileId: JEJU_NOTICE_FILE_ID,
    bookmarked: false,
    ...getMockSummaryOverride(noticeId),
  };
}

const NO_BLOCKING: TrackResultDetail = {
  applyUnit: 'HOUSE',
  autoTransferTrackId: null,
  blockingConditions: [],
  linkAction: null,
};

const READY_TRACKS: AssessmentTrack[] = [
  {
    trackId: 'track-priority-youth',
    applicantType: 'YOUTH',
    supplyClass: 'PRIORITY',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    rank: { state: 'RANKED', value: 1 },
    allocation: { targetKind: 'HOUSE', targetCount: 12, units: 23 },
    eligibleUnitCount: 1,
    totalUnitCount: 1,
    isMyTrack: false,
    assessmentId: 'eval-priority-youth',
    // 우선공급에서 떨어지면 일반공급으로 함께 신청된다(공고문 '낙첨자 일반공급 전환').
    trackResult: { ...NO_BLOCKING, autoTransferTrackId: 'track-general-youth' },
  },
  {
    trackId: 'track-general-youth',
    applicantType: 'YOUTH',
    supplyClass: 'GENERAL',
    idStatus: 'MATCH',
    result: 'ELIGIBLE',
    // 3순위는 확정, 2순위는 부모 소득을 몰라 아직 모른다(A3 rankGroups).
    rank: { state: 'RANKED', value: 3 },
    allocation: { targetKind: 'HOUSE', targetCount: 11, units: 23 },
    eligibleUnitCount: 1,
    totalUnitCount: 1,
    isMyTrack: false,
    assessmentId: 'eval-general-youth',
    trackResult: NO_BLOCKING,
  },
  {
    trackId: 'track-other',
    applicantType: 'OTHER',
    supplyClass: 'OTHER',
    idStatus: 'NEED_NOTICE_CHECK',
    result: 'NEEDS_REVIEW',
    rank: { state: 'UNDETERMINED', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    assessmentId: 'eval-other',
    trackResult: { ...NO_BLOCKING, linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] } },
  },
  {
    trackId: 'track-priority-newlywed',
    applicantType: 'NEWLYWED',
    supplyClass: 'PRIORITY',
    idStatus: 'NEED_USER_INFO',
    result: 'NEEDS_INPUT',
    rank: { state: 'UNDETERMINED', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    assessmentId: 'eval-priority-newlywed',
    trackResult: {
      ...NO_BLOCKING,
      linkAction: { type: 'INPUT', questionIds: ['Q09-1'] },
    },
  },
  {
    trackId: 'track-priority-student',
    applicantType: 'STUDENT',
    supplyClass: 'PRIORITY',
    idStatus: 'NO_MATCH',
    result: 'INELIGIBLE',
    rank: { state: 'NONE', value: null },
    allocation: null,
    eligibleUnitCount: 0,
    totalUnitCount: 1,
    isMyTrack: false,
    assessmentId: 'eval-priority-student',
    trackResult: {
      ...NO_BLOCKING,
      blockingConditions: [
        {
          conditionId: 'R-student-status',
          itemCode: 'STUDENT',
          subjectLabel: '대학생 신청자',
          sourceLabel: '대학에 재학 중이거나 휴학 중인 사람',
          target: 'SELF',
          comparison: {
            field: 'study_work_status',
            aggregate: null,
            threshold: {
              op: 'in',
              value: ['UNIVERSITY', 'UNIVERSITY_LEAVE'],
              unit: null,
              ref: null,
            },
            userValue: 'EMPLOYED',
            baseDate: { kind: 'NOTICE_DATE', date: '2026-10-02' },
          },
        },
      ],
    },
  },
];

const READY_ANALYSIS: AssessmentResponse = {
  assessmentState: 'JUDGED',
  freshness: 'CURRENT',
  retryAfterSeconds: null,
  failureReason: null,
  defaultTrack: { trackId: 'track-priority-youth', source: 'FIRST_MATCH' },
  tracks: READY_TRACKS,
};

// 우선공급 청년 경로만 바꾼 판정 응답. 순위·가점 시나리오에 쓴다.
function withPriorityTrack(change: Partial<AssessmentTrack>): AssessmentResponse {
  return {
    ...READY_ANALYSIS,
    tracks: READY_TRACKS.map((track) =>
      track.trackId === 'track-priority-youth' ? { ...track, ...change } : track,
    ),
  };
}

/** 개발 중 판정 상태를 바꿔 보는 시나리오. API를 연결하면 지운다. */
export const mockAssessmentScenarios = {
  ready: { label: '처음 방문', analysis: READY_ANALYSIS },
  allQuestions: { label: '추가 질문 전체', analysis: READY_ANALYSIS },
  myTrack: {
    label: '내 유형 지정됨',
    analysis: {
      ...READY_ANALYSIS,
      defaultTrack: { trackId: 'track-priority-youth', source: 'MY_TRACK' },
      tracks: READY_TRACKS.map((track) => ({
        ...track,
        isMyTrack: track.trackId === 'track-priority-youth',
      })),
    },
  },
  incomeOver: {
    // 해당 유형(MATCH)인데 소득이 기준을 넘어 신청 불가
    label: '소득 초과',
    analysis: {
      ...READY_ANALYSIS,
      tracks: READY_TRACKS.map((track) =>
        track.trackId === 'track-priority-youth'
          ? { ...track, result: 'INELIGIBLE', rank: { state: 'NONE', value: null } }
          : track,
      ),
    },
  },
  rankUndetermined: {
    label: '순위 미확정',
    analysis: withPriorityTrack({
      result: 'NEEDS_INPUT',
      rank: { state: 'UNDETERMINED', value: null },
    }),
  },
  rankUndeterminedCommon: {
    // 순위 조건은 다 정해졌는데 공통 조건 「세대 자산」을 몰라 순위가 미정(-847)
    label: '순위 미확정(공통 조건)',
    analysis: withPriorityTrack({
      result: 'NEEDS_INPUT',
      rank: { state: 'UNDETERMINED', value: null },
    }),
  },
  rankNone: {
    label: '순위 없음',
    analysis: withPriorityTrack({ result: 'INELIGIBLE', rank: { state: 'NONE', value: null } }),
  },
  lottery: {
    label: '추첨만',
    analysis: withPriorityTrack({ rank: { state: 'LOTTERY', value: null } }),
  },
  pointsOnly: {
    label: '순위 없이 가점',
    analysis: withPriorityTrack({ rank: { state: 'NO_RANK_STEP', value: null } }),
  },
  applyOrder: {
    label: '선착순',
    analysis: withPriorityTrack({ rank: { state: 'NO_RANK_STEP', value: null } }),
  },
  priorityOther: { label: '우선공급·기타 단계', analysis: READY_ANALYSIS },
  deduction: { label: '감점', analysis: READY_ANALYSIS },
  trackRemoved: {
    // 정정 공고에서 내가 고른 '우선공급 · 청년'이 빠졌다. 내 유형 지정이 풀려 기본 경로로 온다.
    label: '내 유형 없어짐',
    analysis: {
      ...READY_ANALYSIS,
      defaultTrack: { trackId: 'track-general-youth', source: 'FIRST_MATCH' },
      tracks: READY_TRACKS.filter((track) => track.trackId !== 'track-priority-youth'),
    },
  },
  analyzing: {
    label: '분석 중',
    analysis: {
      assessmentState: 'UPDATING',
      freshness: 'CURRENT',
      retryAfterSeconds: 3,
      failureReason: null,
      defaultTrack: null,
      tracks: [],
    },
  },
  correcting: {
    label: '정정 반영 중',
    analysis: { ...READY_ANALYSIS, assessmentState: 'UPDATING', freshness: 'PREVIOUS' },
  },
  failed: {
    label: '요청 실패',
    analysis: {
      ...READY_ANALYSIS,
      assessmentState: 'FAILED',
      freshness: 'PREVIOUS',
      failureReason: 'REQUEST_FAILED',
    },
  },
  analysisFailed: {
    label: '공고 분석 실패',
    analysis: {
      assessmentState: 'FAILED',
      freshness: 'CURRENT',
      retryAfterSeconds: null,
      failureReason: 'ANALYSIS_FAILED',
      defaultTrack: null,
      tracks: [],
    },
  },
  unsupported: {
    label: '미지원',
    analysis: {
      assessmentState: 'NOT_SUPPORTED',
      freshness: 'CURRENT',
      retryAfterSeconds: null,
      failureReason: null,
      defaultTrack: null,
      tracks: [],
    },
  },
  notEvaluated: {
    label: '프로필 없음',
    analysis: {
      assessmentState: 'NOT_EVALUATED',
      freshness: 'CURRENT',
      retryAfterSeconds: null,
      failureReason: null,
      defaultTrack: null,
      tracks: [],
    },
  },
} satisfies Record<string, { label: string; analysis: AssessmentResponse }>;

export type MockAssessmentScenarioKey = keyof typeof mockAssessmentScenarios;

/**
 * 정정으로 없어진 내 유형의 이름. A1에 이 칸이 없어 목 데이터로만 둔다.
 * TODO(백엔드 질문): 없어진 내 경로를 알려 주는 칸이 생기면 그 값으로 바꾼다.
 */
export const mockRemovedMyTrackNames: Partial<Record<MockAssessmentScenarioKey, string>> = {
  trackRemoved: '우선공급 · 청년',
};

// A3 조건별 판정 목 데이터. 조건 원문은 제주 청년매입 공고(2026.10.02)를 줄여 옮겼다.
const BASIS: ConditionsResponse['basis'] = {
  noticeDate: '2026-10-02',
  correctionApplied: false,
  baseDates: [{ kind: 'NOTICE_DATE', date: '2026-10-02' }],
  todayApplyBasis: false,
  profileUpdatedAt: '2026-10-21T14:30:00+09:00',
  latestNoticeDate: null,
};

const NOTICE_DATE_BASE = { kind: 'NOTICE_DATE', date: '2026-10-02' } as const;

function createCondition(
  condition: Pick<EligibilityCondition, 'conditionId' | 'itemCode' | 'sourceLabel' | 'result'> &
    Partial<EligibilityCondition>,
): EligibilityCondition {
  return {
    scope: { kind: 'COMMON', rank: null },
    subjectLabel: '신청자',
    target: 'SELF',
    reasonCode: null,
    comparison: null,
    parts: [],
    causeMembers: [],
    missingFields: [],
    tags: [],
    linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] },
    checkGuide: null,
    evidenceCount: 1,
    checked: null,
    ...condition,
  };
}

const AGE_MET = createCondition({
  conditionId: 'R-age',
  itemCode: 'AGE',
  sourceLabel: '공고일 기준 만 19세 이상 39세 이하',
  result: 'MET',
  comparison: {
    field: 'age',
    aggregate: null,
    threshold: { op: 'between', value: [19, 39], unit: 'years', ref: null },
    userValue: 29,
    baseDate: NOTICE_DATE_BASE,
  },
});

const HOUSING_MET = createCondition({
  conditionId: 'R-homeless',
  itemCode: 'HOUSING',
  sourceLabel: '무주택자',
  target: 'HOUSEHOLD',
  result: 'MET',
});

const INCOME_THRESHOLD = {
  op: '<=',
  value: 3482964,
  unit: 'KRW/month',
  ref: {
    lookupTableId: 'LT-M08-income100',
    axes: { householdSize: 1 },
    sourceLabel: '도시근로자 월평균소득 100%',
  },
} as const;

const INCOME_MET = createCondition({
  conditionId: 'R-income',
  itemCode: 'INCOME',
  sourceLabel: '해당 세대의 월평균소득이 전년도 도시근로자 가구원수별 월평균소득의 100% 이하',
  target: 'HOUSEHOLD',
  result: 'MET',
  comparison: {
    field: 'monthly_income',
    aggregate: 'sum',
    threshold: INCOME_THRESHOLD,
    userValue: 2800000,
    baseDate: NOTICE_DATE_BASE,
  },
  tags: ['INPUT_BASED'],
});

const ASSET_MET = createCondition({
  conditionId: 'R-asset',
  itemCode: 'ASSET',
  sourceLabel: '총자산 3억 4,500만 원 이하',
  target: 'HOUSEHOLD',
  result: 'MET',
  comparison: {
    field: 'total_asset',
    aggregate: 'sum',
    threshold: { op: '<=', value: 345000000, unit: 'KRW', ref: null },
    userValue: 15000000,
    baseDate: NOTICE_DATE_BASE,
  },
});

const PRIORITY_YOUTH_CONDITIONS: ConditionsResponse = {
  assessmentId: 'eval-priority-youth',
  basis: BASIS,
  rankGroups: [{ rank: 1, result: 'ELIGIBLE', isBest: true }],
  conditions: [
    createCondition({
      conditionId: 'R-contract-history',
      itemCode: 'CONTRACT_HISTORY',
      sourceLabel: '과거 공공임대주택에 입주한 사실이 없는 사람',
      result: 'NEEDS_REVIEW',
      checkGuide: { text: '공고문의 신청 자격 항목에서 확인할 수 있어요', url: null },
    }),
    createCondition({
      conditionId: 'R-ref-unresolved',
      itemCode: 'RESIDENCE',
      sourceLabel: '별표에서 정한 지역에 거주하는 사람',
      result: 'NEEDS_REVIEW',
      reasonCode: 'REF_UNRESOLVED',
    }),
    createCondition({
      conditionId: 'R-direct-foreigner',
      itemCode: 'FOREIGNER',
      subjectLabel: '외국인 신청 불가',
      sourceLabel: '대한민국 국적을 가진 사람',
      result: 'NEEDS_REVIEW',
      reasonCode: 'DIRECT_CHECK',
    }),
    // 항목 코드가 위 줄과 같아도 원문 대상으로 구분한다(-661)
    createCondition({
      conditionId: 'R-direct-spouse-foreigner',
      itemCode: 'FOREIGNER',
      subjectLabel: '배우자 미등록 외국인·재외국민 신청 불가',
      sourceLabel:
        '배우자가 국내에 거주하지 않는 재외국민이거나 외국인등록을 하지 않은 외국인이면 신청할 수 없습니다',
      result: 'NEEDS_REVIEW',
      reasonCode: 'DIRECT_CHECK',
    }),
    AGE_MET,
    HOUSING_MET,
    INCOME_MET,
    ASSET_MET,
    createCondition({
      conditionId: 'R-single-parent',
      itemCode: 'WELFARE_SINGLE_PARENT',
      sourceLabel: '한부모가족 지원 대상자는 소득 기준 완화',
      result: 'NOT_APPLICABLE',
      linkAction: null,
    }),
    // 2단계 순위 조건(-202에서 보여 준다)
    createCondition({
      conditionId: 'R-rank1-residence',
      scope: { kind: 'RANK', rank: 1 },
      itemCode: 'RESIDENCE',
      subjectLabel: '1순위 신청자',
      sourceLabel: '해당 지역에 거주하는 사람',
      result: 'MET',
      comparison: {
        field: 'residence_sido',
        aggregate: null,
        threshold: { op: '==', value: '제주특별자치도', unit: null, ref: null },
        userValue: '제주특별자치도',
        baseDate: NOTICE_DATE_BASE,
      },
    }),
    createCondition({
      conditionId: 'R-rank1-direct',
      scope: { kind: 'RANK', rank: 1 },
      itemCode: 'CONTRACT_HISTORY',
      subjectLabel: '공공임대 부정 입주자 신청 불가',
      sourceLabel: '부정한 방법으로 공공임대주택에 입주한 사실이 없는 사람',
      result: 'NEEDS_REVIEW',
      reasonCode: 'DIRECT_CHECK',
      // 근거가 없는 직접 확인 줄. 이름을 누르면 근거 시트 대신 공고 원문을 연다(-485)
      evidenceCount: 0,
    }),
  ],
  postApplyConditions: [
    {
      conditionId: 'R-keep-homeless',
      itemCode: 'HOUSING',
      sourceLabel: '계약할 때까지 무주택을 유지해야 합니다',
      evidenceCount: 1,
    },
    {
      conditionId: 'R-vacate-public',
      itemCode: 'CONTRACT_HISTORY',
      sourceLabel: '입주 전까지 기존 공공임대주택을 비워야 합니다',
      evidenceCount: 1,
    },
  ],
};

const GENERAL_YOUTH_CONDITIONS: ConditionsResponse = {
  assessmentId: 'eval-general-youth',
  basis: BASIS,
  // 2순위는 부모 소득을 몰라 판정하지 못했고, 3순위로 신청할 수 있다.
  rankGroups: [
    { rank: 2, result: 'NEEDS_INPUT', isBest: false },
    { rank: 3, result: 'ELIGIBLE', isBest: true },
  ],
  conditions: [
    AGE_MET,
    HOUSING_MET,
    INCOME_MET,
    ASSET_MET,
    createCondition({
      conditionId: 'R-rank2-parent-income',
      scope: { kind: 'RANK', rank: 2 },
      itemCode: 'INCOME',
      subjectLabel: '2순위 신청자',
      sourceLabel: '본인과 부모의 월평균소득 합계가 100% 이하',
      target: 'PARENT',
      result: 'NEEDS_INPUT',
      missingFields: [{ field: 'monthly_income', relation: 'PARENT' }],
      linkAction: { type: 'INPUT', questionIds: ['Q22-1:parents-together'] },
    }),
  ],
  postApplyConditions: PRIORITY_YOUTH_CONDITIONS.postApplyConditions,
};

const INCOME_OVER_CONDITIONS: ConditionsResponse = {
  ...PRIORITY_YOUTH_CONDITIONS,
  rankGroups: [{ rank: 1, result: 'INELIGIBLE', isBest: true }],
  conditions: PRIORITY_YOUTH_CONDITIONS.conditions.map((condition) =>
    condition.conditionId === 'R-income'
      ? {
          ...condition,
          result: 'NOT_MET',
          comparison: condition.comparison && { ...condition.comparison, userValue: 5200000 },
        }
      : condition,
  ),
};

const MOVE_IN_NEEDS_INPUT = createCondition({
  conditionId: 'R-rank1-move-in',
  scope: { kind: 'RANK', rank: 1 },
  itemCode: 'RESIDENCE',
  subjectLabel: '1순위 신청자',
  sourceLabel: '공고일 현재 해당 지역에 계속 거주하는 사람',
  result: 'NEEDS_INPUT',
  missingFields: [{ field: 'residence_move_in_date', relation: null }],
  linkAction: { type: 'INPUT', questionIds: ['Q01-1'] },
});

const RANK_UNDETERMINED_CONDITIONS: ConditionsResponse = {
  ...PRIORITY_YOUTH_CONDITIONS,
  rankGroups: [{ rank: 1, result: 'NEEDS_INPUT', isBest: true }],
  conditions: [
    ...PRIORITY_YOUTH_CONDITIONS.conditions.filter(
      (condition) => condition.conditionId !== 'R-rank1-residence',
    ),
    MOVE_IN_NEEDS_INPUT,
  ],
};

// 공통 조건 「세대 자산」을 몰라 순위 묶음이 확인 필요가 된 경우. 순위 조건은 다 정해져 있다(-847).
const ASSET_NEEDS_INPUT = createCondition({
  conditionId: 'R-asset',
  itemCode: 'ASSET',
  sourceLabel: '총자산 3억 4,500만 원 이하',
  target: 'HOUSEHOLD',
  result: 'NEEDS_INPUT',
  missingFields: [{ field: 'household_total_assets', relation: null }],
  linkAction: { type: 'INPUT', questionIds: ['Q22-6', 'Q22-9'] },
});

const RANK_UNDETERMINED_COMMON_CONDITIONS: ConditionsResponse = {
  ...PRIORITY_YOUTH_CONDITIONS,
  rankGroups: [{ rank: 1, result: 'NEEDS_REVIEW', isBest: true }],
  conditions: PRIORITY_YOUTH_CONDITIONS.conditions.map((condition) =>
    condition.conditionId === 'R-asset' ? ASSET_NEEDS_INPUT : condition,
  ),
};

const RANK_NONE_CONDITIONS: ConditionsResponse = {
  ...PRIORITY_YOUTH_CONDITIONS,
  rankGroups: [{ rank: 1, result: 'INELIGIBLE', isBest: true }],
  conditions: PRIORITY_YOUTH_CONDITIONS.conditions.map((condition) =>
    condition.conditionId === 'R-rank1-residence'
      ? {
          ...condition,
          result: 'NOT_MET',
          comparison: condition.comparison && { ...condition.comparison, userValue: '서울특별시' },
        }
      : condition,
  ),
};

/** 판정 기록 id별 A3 응답. 해당 여부가 MATCH가 아닌 경로는 조건 목록을 쓰지 않아 비워 둔다. */
function findBaseMockConditions(
  assessmentId: string,
  scenario: MockAssessmentScenarioKey,
): ConditionsResponse {
  if (assessmentId === 'eval-priority-youth') {
    if (scenario === 'incomeOver') {
      return INCOME_OVER_CONDITIONS;
    }
    if (scenario === 'rankUndetermined') {
      return RANK_UNDETERMINED_CONDITIONS;
    }
    if (scenario === 'rankUndeterminedCommon') {
      return RANK_UNDETERMINED_COMMON_CONDITIONS;
    }
    return scenario === 'rankNone' ? RANK_NONE_CONDITIONS : PRIORITY_YOUTH_CONDITIONS;
  }
  if (assessmentId === 'eval-general-youth') {
    return GENERAL_YOUTH_CONDITIONS;
  }
  return { assessmentId, basis: BASIS, rankGroups: [], conditions: [], postApplyConditions: [] };
}

// A4 순위·가점 목 데이터. 가점 실데이터는 판정 엔진 가점(-275) 이후에 들어온다.
function createPointsItem(
  item: Pick<PointsItem, 'itemId' | 'title' | 'state' | 'points' | 'maxPoints'> &
    Partial<PointsItem>,
): PointsItem {
  return {
    itemCode: `POINTS_${item.itemId.toUpperCase()}`,
    reasonCode: null,
    missingFields: [],
    proofDocumentNames: [],
    linkAction: { type: 'VIEW_EVIDENCE', questionIds: [] },
    evidenceCount: 1,
    ...item,
  };
}

const RESIDENCE_PERIOD = createPointsItem({
  itemId: 'residence',
  title: '거주 기간',
  state: 'SCORED',
  points: 3,
  maxPoints: 3,
  proofDocumentNames: ['주민등록표 초본'],
  tiers: [
    { label: '제주 계속거주 1년 이상 3년 미만', points: 1 },
    { label: '제주 계속거주 3년 이상 5년 미만', points: 2 },
    { label: '제주 계속거주 5년 이상', points: 3 },
  ],
});
const HOUSEHOLD_INCOME = createPointsItem({
  itemId: 'income',
  title: '가구 소득',
  state: 'SCORED',
  points: 2,
  maxPoints: 3,
  proofDocumentNames: ['소득금액증명원'],
});
const SUBSCRIPTION_UNKNOWN = createPointsItem({
  itemId: 'subscription',
  title: '청약통장 납입 횟수',
  state: 'UNDETERMINED',
  points: null,
  maxPoints: 3,
  reasonCode: 'FIELD_MISSING',
  missingFields: [{ field: 'subscription_payment_count', relation: null }],
  proofDocumentNames: ['청약통장 순위(가입) 확인서'],
  linkAction: { type: 'INPUT', questionIds: ['Q23-2'] },
  tiers: [
    { label: '청약저축 납입 6회 이상 12회 미만', points: 1 },
    { label: '청약저축 납입 12회 이상 24회 미만', points: 2 },
    { label: '청약저축 납입 24회 이상', points: 3 },
  ],
});

const RESIDENCE_BASIS = [
  {
    conditionId: 'R-rank1-residence',
    itemCode: 'RESIDENCE',
    sourceLabel: '제주특별자치도에 거주하는 사람',
  },
];

const PRIORITY_RANKING: RankingResponse = {
  assessmentId: 'eval-priority-youth',
  rank: {
    state: 'RANKED',
    value: 1,
    basisConditions: RESIDENCE_BASIS,
    pendingHigherRanks: [],
    evidenceCount: 1,
  },
  points: {
    knownTotal: 5,
    maxTotal: 9,
    undeterminedCount: 1,
    items: [SUBSCRIPTION_UNKNOWN, RESIDENCE_PERIOD, HOUSEHOLD_INCOME],
  },
};

const GENERAL_RANKING: RankingResponse = {
  assessmentId: 'eval-general-youth',
  rank: {
    state: 'RANKED',
    value: 3,
    basisConditions: [
      { conditionId: 'R-rank3', itemCode: 'AGE', sourceLabel: '1·2순위에 해당하지 않는 청년' },
    ],
    pendingHigherRanks: [
      { rank: 2, missingFields: [{ field: 'monthly_income', relation: 'PARENT' }] },
    ],
    evidenceCount: 1,
  },
  points: {
    knownTotal: 7,
    maxTotal: 9,
    undeterminedCount: 0,
    items: [
      { ...SUBSCRIPTION_UNKNOWN, state: 'SCORED', points: 2, missingFields: [], linkAction: null },
      RESIDENCE_PERIOD,
      HOUSEHOLD_INCOME,
    ],
  },
};

const RANKING_BY_SCENARIO: Partial<Record<MockAssessmentScenarioKey, RankingResponse>> = {
  rankUndetermined: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'UNDETERMINED',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 1,
    },
  },
  rankUndeterminedCommon: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'UNDETERMINED',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 1,
    },
  },
  rankNone: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'NONE',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 1,
    },
    points: null,
  },
  lottery: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'LOTTERY',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 1,
    },
    points: null,
  },
  pointsOnly: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'NO_RANK_STEP',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 0,
    },
    // 공고에 총점이 없는 경우
    points: { ...PRIORITY_RANKING.points!, maxTotal: null },
  },
  applyOrder: {
    ...PRIORITY_RANKING,
    rank: {
      state: 'NO_RANK_STEP',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 0,
    },
    points: null,
  },
  priorityOther: { ...PRIORITY_RANKING, points: null },
  deduction: {
    ...PRIORITY_RANKING,
    points: {
      knownTotal: 4,
      maxTotal: 9,
      undeterminedCount: 0,
      items: [
        RESIDENCE_PERIOD,
        { ...HOUSEHOLD_INCOME, state: 'NOT_MET', points: 0 },
        {
          ...SUBSCRIPTION_UNKNOWN,
          state: 'SCORED',
          points: 2,
          missingFields: [],
          linkAction: null,
        },
        createPointsItem({
          itemId: 'past_winner',
          title: '과거 당첨 이력',
          state: 'SCORED',
          points: -1,
          maxPoints: 0,
        }),
      ],
    },
  },
};

/** 판정 기록 id별 A4 응답. 우선공급 청년만 시나리오에 따라 바뀐다. */
function findBaseMockRanking(
  assessmentId: string,
  scenario: MockAssessmentScenarioKey,
): RankingResponse {
  if (assessmentId === 'eval-priority-youth') {
    return RANKING_BY_SCENARIO[scenario] ?? PRIORITY_RANKING;
  }
  if (assessmentId === 'eval-general-youth') {
    return GENERAL_RANKING;
  }
  return {
    assessmentId,
    rank: {
      state: 'UNDETERMINED',
      value: null,
      basisConditions: [],
      pendingHigherRanks: [],
      evidenceCount: 0,
    },
    points: null,
  };
}

// A5 선정 방식 목 데이터. 공고 원문 순서대로 단계 코드를 둔다.
function createSelectionTrack(
  trackId: string,
  change: Partial<SelectionMethodTrack> = {},
): SelectionMethodTrack {
  return {
    trackId,
    stepCodes: ['RANK', 'POINTS', 'LOTTERY'],
    rankLevels: [
      { rank: 1, labels: ['제주특별자치도에 거주하는 사람'] },
      { rank: 2, labels: ['본인과 부모의 월평균소득 합계가 100% 이하인 사람'] },
      { rank: 3, labels: ['1·2순위에 해당하지 않는 청년'] },
    ],
    tieBreakerSourceText: '동일 순위 내 경쟁 시 배점 합계 다득점자 순, 동점자는 추첨',
    priorityRatio: null,
    shortfallTransferTrackId: null,
    waitlistValidity: { value: 6, unit: 'MONTHS', startEvent: 'WINNER_ANNOUNCE' },
    evidenceCount: 1,
    ...change,
  };
}

const SELECTION_STEPS_BY_SCENARIO: Partial<
  Record<MockAssessmentScenarioKey, Partial<SelectionMethodTrack>>
> = {
  lottery: { stepCodes: ['ELIGIBILITY', 'LOTTERY'], rankLevels: [] },
  pointsOnly: { stepCodes: ['POINTS', 'LOTTERY'], rankLevels: [] },
  applyOrder: { stepCodes: ['ELIGIBILITY', 'APPLY_ORDER'], rankLevels: [], waitlistValidity: null },
  priorityOther: { stepCodes: ['PRIORITY', 'RANK', 'OTHER'], priorityRatio: 30 },
};

/** 공고 id별 A5 응답. 우선공급 청년 경로만 시나리오에 따라 단계가 바뀐다. */
export function findMockSelectionMethods(
  noticeId: string,
  scenario: MockAssessmentScenarioKey,
): SelectionMethodsResponse {
  return {
    noticeId,
    noticeDate: '2026-10-02',
    tracks: READY_TRACKS.map((track) =>
      createSelectionTrack(
        track.trackId,
        track.trackId === 'track-priority-youth' ? SELECTION_STEPS_BY_SCENARIO[scenario] : {},
      ),
    ),
  };
}

// 공고 정보 탭 첨부(A10·A9) 목 데이터. 제주 청년 매입임대 공고 기준. 열기 방식 세 가지와 원본 파일 줄을 모두 넣는다.
const JEJU_SOURCE_URL = 'https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do';

/** A10 첨부 목록. 목록에 없는 id로 들어와도 제주 공고 내용을 쓴다. */
export function findMockNoticeFiles(noticeId: string): NoticeFilesResponse {
  return {
    noticeId,
    noticeDate: '2026-10-02',
    files: [
      {
        fileId: JEJU_NOTICE_FILE_ID,
        kind: 'NOTICE',
        format: 'PDF',
        categoryLabel: '공고문(PDF)',
        fileName: '제주청년매입임대_입주자모집공고문.pdf',
        openAction: 'PDF_VIEWER',
        sourceUrl: JEJU_SOURCE_URL,
        originalFile: {
          fileId: 'DOC-mock-notice-hwp',
          format: 'HWP',
          openAction: 'EXTERNAL_LINK',
          sourceUrl: JEJU_SOURCE_URL,
        },
      },
      {
        fileId: 'DOC-mock-house-list',
        kind: 'HOUSE_LIST',
        format: 'XLSX',
        categoryLabel: '주택목록',
        fileName: '공급주택목록.xlsx',
        openAction: 'DOWNLOAD',
        sourceUrl: JEJU_SOURCE_URL,
        originalFile: null,
      },
      {
        fileId: 'DOC-mock-form',
        kind: 'FORM',
        format: 'HWP',
        categoryLabel: '제출서류 양식',
        fileName: '제출서류_양식.hwp',
        openAction: 'DOWNLOAD',
        sourceUrl: JEJU_SOURCE_URL,
        originalFile: null,
      },
      {
        fileId: 'DOC-mock-catalog',
        kind: 'OTHER',
        format: 'PDF',
        categoryLabel: '단지 카탈로그',
        fileName: '단지카탈로그.pdf',
        openAction: 'EXTERNAL_LINK',
        sourceUrl: JEJU_SOURCE_URL,
        originalFile: null,
      },
    ],
  };
}

// 서명할 수 없는 파일(양식)을 하나 두어 「앱에서 열 수 없는 파일」 흐름을 볼 수 있게 한다.
const UNSIGNABLE_FILE_ID = 'DOC-mock-form';

/** A9 파일 열기. 목 서명 주소 대신 기관 원문 주소를 돌려준다. */
export function findMockFileAccess(fileId: string): FileAccessResponse {
  const file = findMockNoticeFiles('').files.find((candidate) => candidate.fileId === fileId);
  const available = fileId !== UNSIGNABLE_FILE_ID;
  return {
    fileId,
    openAction: file?.openAction ?? 'DOWNLOAD',
    available,
    url: available ? JEJU_SOURCE_URL : null,
    expiresAt: available ? '2026-10-28T09:05:00+09:00' : null,
    unavailableReason: available ? null : 'SIGNING_UNAVAILABLE',
    sourceUrl: JEJU_SOURCE_URL,
  };
}

const MOCK_SCHEDULE_EVENTS: ScheduleEvent[] = [
  {
    event: 'APPLY',
    sourceLabel: '청약 접수',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date: '2026-10-27', time: '10:00' },
    end: { date: '2026-11-04', time: '17:00' },
    timeQualifier: null,
    sourceText: null,
    condition: null,
  },
  {
    event: 'DOC_TARGET_ANNOUNCE',
    sourceLabel: '서류제출 대상자 발표(17:00 이후)',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date: '2026-11-13', time: '17:00' },
    end: null,
    timeQualifier: 'AFTER',
    sourceText: null,
    condition: null,
  },
  {
    event: 'DOC_SUBMIT',
    sourceLabel: '서류 제출',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date: '2026-11-16' },
    end: { date: '2026-11-20' },
    timeQualifier: null,
    sourceText: null,
    condition: '대상자로 선정된 경우에만 제출',
  },
  {
    event: 'WINNER_ANNOUNCE',
    sourceLabel: '당첨자 및 예비입주자 발표',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date: '2027-01-15' },
    end: null,
    timeQualifier: null,
    sourceText: null,
    condition: null,
  },
  {
    event: 'CONTRACT',
    sourceLabel: '계약 체결(당첨자 개별 통보)',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'INDIVIDUAL_NOTICE',
    start: null,
    end: null,
    timeQualifier: null,
    sourceText: null,
    condition: null,
  },
  {
    event: 'MOVE_IN',
    sourceLabel: '입주',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'TBD',
    start: null,
    end: null,
    timeQualifier: null,
    sourceText: '추후 공지',
    condition: null,
  },
];

function createChannelApplyEvent(channel: 'ONLINE' | 'ONSITE', rank: number): ScheduleEvent {
  const date = `2026-11-${24 + rank}`;
  return {
    event: 'APPLY',
    sourceLabel: '신청접수',
    trackId: null,
    recruitGroup: null,
    dateStatus: 'FIXED',
    start: { date, time: channel === 'ONLINE' ? '06:00' : '10:00' },
    end: { date, time: '16:00' },
    timeQualifier: null,
    sourceText: null,
    condition: null,
    appliesIf: [
      { key: 'CHANNEL', values: [channel] },
      { key: 'RANK', values: [String(rank)] },
    ],
  };
}

/** 신청 방법(인터넷 06:00·현장 10:00) × 순위(1~3)로 접수일이 갈린 LH 국민임대 꼴(-617, LH 평택송화) */
const MOCK_CHANNEL_SCHEDULE_EVENTS: ScheduleEvent[] = [
  {
    ...MOCK_SCHEDULE_EVENTS[0],
    event: 'NOTICE',
    sourceLabel: '모집공고',
    start: { date: '2026-11-05' },
    end: null,
  },
  ...[1, 2, 3].flatMap((rank) => [
    createChannelApplyEvent('ONLINE', rank),
    createChannelApplyEvent('ONSITE', rank),
  ]),
  {
    ...MOCK_SCHEDULE_EVENTS[1],
    sourceLabel: '인터넷/모바일신청 서류제출 대상자 발표',
    start: { date: '2026-12-11', time: '16:00' },
    timeQualifier: null,
    appliesIf: [{ key: 'CHANNEL', values: ['ONLINE'] }],
  },
  ...MOCK_SCHEDULE_EVENTS.slice(3),
];

/** 신청 방법·순위로 접수일이 갈린 목 공고(-617). 나머지 목 공고는 일정이 모두 공고 공통이다 */
const MOCK_CHANNEL_SCHEDULE_NOTICE_ID = 'lh-wonjong-national-waitlist';

function createRankIncomeApplyEvent(date: DateKey, ranks: string[], income: string): ScheduleEvent {
  return {
    ...MOCK_SCHEDULE_EVENTS[0],
    sourceLabel: '신청접수',
    start: { date, time: '10:00' },
    end: { date, time: '16:00' },
    sourceText: null,
    appliesIf: [
      { key: 'RANK', values: ranks },
      { key: 'INCOME', values: [income] },
    ],
  };
}

/**
 * 소득 구간·순위로 접수일이 갈린 GH 장기전세 꼴(-836, GH 탑석센트럴자이 N-GH-845). 목 기준일 10/28이 2순위 날이다.
 * 전체 기간 「인터넷 청약접수」는 원문처럼 뒤쪽에 따로 온다.
 */
const MOCK_RANK_INCOME_SCHEDULE_EVENTS: ScheduleEvent[] = [
  {
    ...MOCK_SCHEDULE_EVENTS[0],
    event: 'NOTICE',
    sourceLabel: '입주자 모집공고일',
    start: { date: '2026-10-16' },
    end: null,
  },
  createRankIncomeApplyEvent('2026-10-27', ['1'], 'LE50'),
  createRankIncomeApplyEvent('2026-10-28', ['2'], 'LE50'),
  createRankIncomeApplyEvent('2026-10-29', ['3'], 'LE50'),
  createRankIncomeApplyEvent('2026-10-30', ['1', '2', '3'], '50TO70'),
  ...MOCK_SCHEDULE_EVENTS.slice(1),
  {
    ...MOCK_SCHEDULE_EVENTS[0],
    sourceLabel: '인터넷 청약접수',
    start: { date: '2026-10-27', time: '10:00' },
    end: { date: '2026-10-30', time: '16:00' },
    sourceText: null,
  },
];

/** 소득 구간·순위로 접수일이 갈린 목 공고(-836) */
const MOCK_RANK_INCOME_SCHEDULE_NOTICE_ID = 'gh-dasan-happy';

/** A16 공고 일정. 목 일정은 신청 구분과 상관없이 같은 목록이다. */
export function findMockSchedule(noticeId: string): ScheduleResponse {
  const events =
    noticeId === MOCK_CHANNEL_SCHEDULE_NOTICE_ID
      ? MOCK_CHANNEL_SCHEDULE_EVENTS
      : noticeId === MOCK_RANK_INCOME_SCHEDULE_NOTICE_ID
        ? MOCK_RANK_INCOME_SCHEDULE_EVENTS
        : MOCK_SCHEDULE_EVENTS;
  return { asOf: '2026-10-28T09:00:00+09:00', noticeId, events };
}

// 주택 탭·주택 상세(-198) 목 데이터(A15·A17 모양). Figma 확정 화면(`385:167`·`396:285`)의 경기 행복주택 단지형 예시를 옮겼다.
// 공고 요약(제주 매입임대)과 어긋나지만 Figma에 호별형 화면이 없어 개발용으로 감수한다(-198 계획서 열린 질문 1).
const MAN = 10_000;
const GGH_NOTICE_DATE = '2026-10-16';
// 대학생 경로에는 배정된 주택이 없다(Figma `391:450`).
const NO_UNIT_TRACK_ID = 'track-priority-student';

const NEW_SUPPLY = { id: 'rg-new', name: '신규 공급' };
const RESUPPLY = { id: 'rg-resupply', name: '재공급' };

const RECRUIT_UNITS: RecruitUnit[] = [
  {
    recruitUnitId: 'unit-guri-a1',
    recruitGroup: NEW_SUPPLY,
    unitKind: 'COMPLEX',
    name: '구리갈매역세권 A-1블록',
    regionLabel: '경기 구리시 갈매동',
    houseCount: 329,
    // 59B는 찜 mock이 404를 돌려준다(재추출 등으로 배정이 사라진 경우). 「찜할 수 없는 주택형」을 볼 수 있다
    houseTypes: ['46A', '51A', '55A', '59A', '59B'],
    areaRange: { min: 46, max: 55 },
    depositRange: { min: 2_160 * MAN, max: 2_160 * MAN },
    monthlyRentRange: { min: 24 * MAN, max: 24 * MAN },
    rentStatus: 'PRESENT',
    rentConditional: false,
    houseListPublic: null,
    supportLimitMax: null,
  },
  {
    recruitUnitId: 'unit-dasan',
    recruitGroup: NEW_SUPPLY,
    unitKind: 'COMPLEX',
    name: '다산역 행복주택',
    regionLabel: '경기 남양주시 다산동',
    houseCount: 120,
    houseTypes: ['26A', '36A', '44B'],
    areaRange: { min: 26, max: 44 },
    depositRange: { min: 3_120 * MAN, max: 4_280 * MAN },
    monthlyRentRange: { min: 12 * MAN, max: 16 * MAN },
    rentStatus: 'PRESENT',
    rentConditional: true,
    houseListPublic: null,
    supportLimitMax: null,
  },
  {
    recruitUnitId: 'unit-suwon',
    recruitGroup: RESUPPLY,
    unitKind: 'COMPLEX',
    name: '수원광교 행복주택',
    regionLabel: '경기 수원시 영통구',
    houseCount: 24,
    houseTypes: ['21A'],
    areaRange: { min: 21, max: 21 },
    depositRange: null,
    monthlyRentRange: null,
    rentStatus: 'UNVERIFIED',
    rentConditional: false,
    houseListPublic: null,
    supportLimitMax: null,
  },
];

/**
 * A15 모집단위. 신청 구분을 주면 그 구분에 배정된 단지만, 안 주면 전체를 돌려준다.
 * 신청 구분을 주면 재공급 「수원광교 행복주택」은 빠진다. 주택 탭 맨 아래 「… 유형으로는 신청할 수 없는 주택」 접는 줄을
 * 볼 수 있게 한 값이다(-766).
 */
export function findMockRecruitUnits(
  noticeId: string,
  trackId: string | null,
): RecruitUnitsResponse {
  const units =
    trackId === null
      ? RECRUIT_UNITS
      : trackId === NO_UNIT_TRACK_ID
        ? []
        : RECRUIT_UNITS.filter((unit) => unit.recruitUnitId !== 'unit-suwon');
  return {
    noticeId,
    supplyFrame: 'COMPLEX',
    trackId,
    totalUnitCount: 4,
    units,
  };
}

/**
 * A30 평면도(-628). 구리갈매 S1은 주택형 26A·36A 두 장(이미지 주소는 LH청약플러스 공개 이미지)이다.
 * 다산역은 26A 두 장(크게 보기의 넘기기·장 수를 볼 수 있게, -745)과 이미지를 받지 못한 36A 한 장(화면은 「평면도가 제공되지
 * 않아요」, -750)이다. 다산역 이미지는 구리갈매 S1 것을 빌려 써서 실제 다산역 평면도와 다르다.
 * 모집단위 목 「구리갈매역세권 A-1블록」은 주택형(46A~59B)이 평면도와 맞지 않아 평면도가 없다(-743).
 */
export function findMockFloorPlans(noticeId: string): NoticeFloorPlansResponse {
  return {
    noticeId,
    floorPlans: [
      {
        fileId: 'DOC-mock-plan-26a',
        houseType: '26A(청년)',
        complexName: '구리갈매(09,보금4) S1',
        fileName: '26A_평면도.jpg',
        sourceName: 'LH청약플러스',
        sourceUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg',
        imageUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg',
        expiresAt: null,
      },
      {
        fileId: 'DOC-mock-plan-36a',
        houseType: '36A',
        complexName: '구리갈매(09,보금4) S1',
        fileName: '36A_평면도.jpg',
        sourceName: 'LH청약플러스',
        sourceUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124845.jpg',
        imageUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124845.jpg',
        expiresAt: null,
      },
      {
        fileId: 'DOC-mock-dasan-26a-1',
        houseType: '26A',
        complexName: '다산역 행복주택',
        fileName: '26A_평면도.jpg',
        sourceName: 'LH청약플러스',
        sourceUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg',
        imageUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124842.jpg',
        expiresAt: null,
      },
      {
        fileId: 'DOC-mock-dasan-26a-2',
        houseType: '26A(청년)',
        complexName: '다산역 행복주택',
        fileName: '26A_평면도_청년.jpg',
        sourceName: 'LH청약플러스',
        sourceUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124845.jpg',
        imageUrl:
          'https://apply.lh.or.kr/upload/Files/upload_dec/2025/LSE/10/30/2025103064124845.jpg',
        expiresAt: null,
      },
      {
        fileId: 'DOC-URL-mock-plan',
        houseType: '36A',
        complexName: '다산역 행복주택',
        fileName: '평면도[36A 청년]',
        sourceName: 'GH주택청약센터',
        sourceUrl: 'https://apply-cdn.gh.or.kr/sb/sr/sr7150/selectAtchImage.do?atchFileSn=8936',
        imageUrl: null,
        expiresAt: null,
      },
    ],
  };
}

/**
 * A28 단지 위치. 구리갈매 S1(504 PoC)과 강동리엔파크 11단지의 실제 좌표와 카카오 주변 시설 10종(-520, 11/08에
 * 받은 값, 종류별 가까운 3곳까지)이다. 단지가 둘이라 지도 핀으로 단지를 바꾸는 것을 볼 수 있다.
 * 버스 정류장(반경 500m)은 구리갈매가 TAGO, 강동리엔파크가 서울시 API에서 받은 값이다(-522).
 * 모집단위 목(구리갈매역세권 A-1블록)은 구리갈매와만 이름이 맞아 주택 상세에는 그 단지만 보인다.
 * 다산역 행복주택은 주택 상세 위치 칸 확인용으로 더했다(-753).
 * 구리갈매에는 사진 묶음(-739)을 볼 수 있게 단지 사진을 넣었다.
 */
export function findMockComplexes(noticeId: string): NoticeComplexesResponse {
  return {
    noticeId,
    complexes: [
      {
        name: '구리갈매(09,보금4) S1',
        address: '경기도 구리시 갈매중앙로 25',
        latitude: 37.6263,
        longitude: 127.113,
        householdCount: 481,
        moveInMonth: '2018년 11월',
        // 화면 확인용 공개 샘플 사진. 실제 A28은 단지가 하나인 LH 공고에만 사진이 온다(-737)
        photo: {
          fileId: 'DOC-mock-complex-photo',
          label: '전경사진',
          url: 'https://picsum.photos/seed/oinkoink-guri/720/400',
          expiresAt: null,
        },
        nearby: {
          radiusM: 1000,
          categories: [
            {
              code: 'SW8',
              label: '지하철역',
              count: 1,
              places: [
                {
                  name: '갈매역 경춘선',
                  distanceM: 876,
                  latitude: 37.6341,
                  longitude: 127.1148,
                },
              ],
            },
            {
              code: 'BUS',
              label: '버스 정류장',
              radiusM: 500,
              count: 13,
              places: [
                {
                  name: '갈매순환삼거리.갈매6단지',
                  distanceM: 39,
                  latitude: 37.626,
                  longitude: 127.1133,
                },
                {
                  name: '갈매순환삼거리.푸르지오정문',
                  distanceM: 71,
                  latitude: 37.6257,
                  longitude: 127.1134,
                },
                {
                  name: '갈매더샵아파트.갈매6단지',
                  distanceM: 105,
                  latitude: 37.6255,
                  longitude: 127.1123,
                },
              ],
            },
            {
              code: 'MT1',
              label: '대형마트',
              count: 2,
              places: [
                {
                  name: 'GS더프레시 구리갈매점',
                  distanceM: 181,
                  latitude: 37.6271,
                  longitude: 127.1148,
                },
                {
                  name: '노브랜드 구리갈매점',
                  distanceM: 878,
                  latitude: 37.6331,
                  longitude: 127.118,
                },
              ],
            },
            {
              code: 'CS2',
              label: '편의점',
              count: 12,
              places: [
                {
                  name: 'CU 갈매씨엠파크점',
                  distanceM: 97,
                  latitude: 37.6258,
                  longitude: 127.1121,
                },
                {
                  name: 'GS25 갈매6단지점',
                  distanceM: 143,
                  latitude: 37.6273,
                  longitude: 127.1141,
                },
                {
                  name: 'GS25 갈매더샵점',
                  distanceM: 197,
                  latitude: 37.6249,
                  longitude: 127.1116,
                },
              ],
            },
            {
              code: 'CE7',
              label: '카페',
              count: 47,
              places: [
                {
                  name: '라비다커피',
                  distanceM: 82,
                  latitude: 37.6256,
                  longitude: 127.1127,
                },
                {
                  name: '메가MGC커피 갈매더샵점',
                  distanceM: 93,
                  latitude: 37.6256,
                  longitude: 127.1125,
                },
                {
                  name: '안드레아 커피컴퍼니',
                  distanceM: 137,
                  latitude: 37.6261,
                  longitude: 127.1115,
                },
              ],
            },
            {
              code: 'HP8',
              label: '병원',
              count: 26,
              places: [
                {
                  name: '서울이나랑치과의원',
                  distanceM: 83,
                  latitude: 37.6256,
                  longitude: 127.1127,
                },
                {
                  name: '갈매우리내과의원',
                  distanceM: 117,
                  latitude: 37.626,
                  longitude: 127.1117,
                },
                {
                  name: '보드미동물병원',
                  distanceM: 581,
                  latitude: 37.6308,
                  longitude: 127.1164,
                },
              ],
            },
            {
              code: 'PM9',
              label: '약국',
              count: 6,
              places: [
                {
                  name: '시티약국',
                  distanceM: 111,
                  latitude: 37.6259,
                  longitude: 127.1118,
                },
                {
                  name: '상쾌한약국',
                  distanceM: 620,
                  latitude: 37.6308,
                  longitude: 127.1172,
                },
                {
                  name: '갈매365약국',
                  distanceM: 731,
                  latitude: 37.632,
                  longitude: 127.1172,
                },
              ],
            },
            {
              code: 'BK9',
              label: '은행',
              count: 12,
              places: [
                {
                  name: '하나은행365 CU갈매씨엠파크점 ATM',
                  distanceM: 94,
                  latitude: 37.6258,
                  longitude: 127.1121,
                },
                {
                  name: '하나은행365 국군복지단 태릉체력센터',
                  distanceM: 572,
                  latitude: 37.6304,
                  longitude: 127.109,
                },
                {
                  name: '우리은행 ATM',
                  distanceM: 619,
                  latitude: 37.6313,
                  longitude: 127.1161,
                },
              ],
            },
            {
              code: 'PO3',
              label: '공공기관',
              count: 3,
              places: [
                {
                  name: '갈매동행정복지센터',
                  distanceM: 709,
                  latitude: 37.6314,
                  longitude: 127.1178,
                },
                {
                  name: '구리경찰서 갈매지구대',
                  distanceM: 754,
                  latitude: 37.6296,
                  longitude: 127.1204,
                },
                {
                  name: '갈매119안전센터',
                  distanceM: 760,
                  latitude: 37.6295,
                  longitude: 127.1206,
                },
              ],
            },
            {
              code: 'SC4',
              label: '학교',
              count: 5,
              places: [
                {
                  name: '갈매초등학교',
                  distanceM: 361,
                  latitude: 37.6284,
                  longitude: 127.1161,
                },
                {
                  name: '갈매고등학교',
                  distanceM: 418,
                  latitude: 37.6272,
                  longitude: 127.1176,
                },
                {
                  name: '갈매중학교',
                  distanceM: 805,
                  latitude: 37.6309,
                  longitude: 127.12,
                },
              ],
            },
            {
              code: 'PS3',
              label: '어린이집·유치원',
              count: 18,
              places: [
                {
                  name: '새봄어린이집',
                  distanceM: 4,
                  latitude: 37.6263,
                  longitude: 127.113,
                },
                {
                  name: '시립 갈매스위첸어린이집',
                  distanceM: 66,
                  latitude: 37.6269,
                  longitude: 127.1127,
                },
                {
                  name: '사랑나눔어린이집',
                  distanceM: 183,
                  latitude: 37.6247,
                  longitude: 127.1135,
                },
              ],
            },
          ],
        },
      },
      {
        name: '강동리엔파크 11단지',
        address: '서울특별시 강동구 고덕로98길 101',
        latitude: 37.5535,
        longitude: 127.1807,
        nearby: {
          radiusM: 1000,
          categories: [
            {
              code: 'SW8',
              label: '지하철역',
              count: 1,
              places: [
                {
                  name: '강일역 5호선',
                  distanceM: 617,
                  latitude: 37.5574,
                  longitude: 127.1757,
                },
              ],
            },
            {
              code: 'BUS',
              label: '버스 정류장',
              radiusM: 500,
              count: 8,
              places: [
                {
                  name: '강동리엔파크11단지',
                  distanceM: 77,
                  latitude: 37.5536,
                  longitude: 127.1798,
                },
                {
                  name: '미사강변동원로얄듀크.고덕어반브릿지.리엔11단지',
                  distanceM: 153,
                  latitude: 37.5547,
                  longitude: 127.1816,
                },
                {
                  name: '미사강변더샵센트럴포레.동원로얄듀크',
                  distanceM: 243,
                  latitude: 37.5533,
                  longitude: 127.1834,
                },
              ],
            },
            {
              code: 'MT1',
              label: '대형마트',
              count: 3,
              places: [
                {
                  name: '텃밭식자재마트 신미사점',
                  distanceM: 355,
                  latitude: 37.5531,
                  longitude: 127.1847,
                },
                {
                  name: 'GS더프레시 미사강변2점',
                  distanceM: 583,
                  latitude: 37.5576,
                  longitude: 127.1849,
                },
                {
                  name: '노브랜드 하남미사1점',
                  distanceM: 713,
                  latitude: 37.5568,
                  longitude: 127.1876,
                },
              ],
            },
            {
              code: 'CS2',
              label: '편의점',
              count: 30,
              places: [
                {
                  name: 'CU 리엔파크본점',
                  distanceM: 82,
                  latitude: 37.5542,
                  longitude: 127.1803,
                },
                {
                  name: 'GS25 고덕어반브릿지',
                  distanceM: 183,
                  latitude: 37.5552,
                  longitude: 127.1802,
                },
                {
                  name: '신구24 강동리엔파크점',
                  distanceM: 230,
                  latitude: 37.5516,
                  longitude: 127.1816,
                },
              ],
            },
            {
              code: 'CE7',
              label: '카페',
              count: 109,
              places: [
                {
                  name: '트리플에이커피 강동고덕점',
                  distanceM: 95,
                  latitude: 37.554,
                  longitude: 127.1798,
                },
                {
                  name: '더벤티 미사테스타타워점',
                  distanceM: 161,
                  latitude: 37.553,
                  longitude: 127.1824,
                },
                {
                  name: '서울형 키즈카페 강동구상일2동2호점',
                  distanceM: 197,
                  latitude: 37.5552,
                  longitude: 127.1798,
                },
              ],
            },
            {
              code: 'HP8',
              label: '병원',
              count: 53,
              places: [
                {
                  name: '미사센텀의원',
                  distanceM: 461,
                  latitude: 37.5507,
                  longitude: 127.1845,
                },
                {
                  name: '미사센텀샘치과의원',
                  distanceM: 470,
                  latitude: 37.5507,
                  longitude: 127.1846,
                },
                {
                  name: '이룸동물의료센터',
                  distanceM: 497,
                  latitude: 37.5543,
                  longitude: 127.1862,
                },
              ],
            },
            {
              code: 'PM9',
              label: '약국',
              count: 16,
              places: [
                {
                  name: '영동약국',
                  distanceM: 491,
                  latitude: 37.5502,
                  longitude: 127.1843,
                },
                {
                  name: '시온약국',
                  distanceM: 500,
                  latitude: 37.5544,
                  longitude: 127.1862,
                },
                {
                  name: '풍경채현담약국',
                  distanceM: 522,
                  latitude: 37.5573,
                  longitude: 127.1843,
                },
              ],
            },
            {
              code: 'BK9',
              label: '은행',
              count: 16,
              places: [
                {
                  name: '롯데ATM 세븐일레븐 미사동원(CD)',
                  distanceM: 299,
                  latitude: 37.5551,
                  longitude: 127.1834,
                },
                {
                  name: '우체국365코너',
                  distanceM: 422,
                  latitude: 37.5533,
                  longitude: 127.1854,
                },
                {
                  name: 'IBK기업은행 하남센텀',
                  distanceM: 461,
                  latitude: 37.5507,
                  longitude: 127.1845,
                },
              ],
            },
            {
              code: 'PO3',
              label: '공공기관',
              count: 4,
              places: [
                {
                  name: '상일2동주민센터',
                  distanceM: 199,
                  latitude: 37.5552,
                  longitude: 127.1797,
                },
                {
                  name: '강일119안전센터',
                  distanceM: 430,
                  latitude: 37.5573,
                  longitude: 127.1797,
                },
                {
                  name: '미사3동 행정복지센터',
                  distanceM: 750,
                  latitude: 37.5508,
                  longitude: 127.1884,
                },
              ],
            },
            {
              code: 'SC4',
              label: '학교',
              count: 7,
              places: [
                {
                  name: '강솔초 강현캠퍼스 (2029년 3월 예정)',
                  distanceM: 253,
                  latitude: 37.5552,
                  longitude: 127.1788,
                },
                {
                  name: '한홀초등학교',
                  distanceM: 536,
                  latitude: 37.5565,
                  longitude: 127.1855,
                },
                {
                  name: '강명중학교',
                  distanceM: 538,
                  latitude: 37.5555,
                  longitude: 127.1751,
                },
              ],
            },
            {
              code: 'PS3',
              label: '어린이집·유치원',
              count: 40,
              places: [
                {
                  name: '서울강현유치원',
                  distanceM: 40,
                  latitude: 37.5534,
                  longitude: 127.1803,
                },
                {
                  name: '구립해뜨는어린이집',
                  distanceM: 82,
                  latitude: 37.5543,
                  longitude: 127.1805,
                },
                {
                  name: '구립어반어린이집',
                  distanceM: 158,
                  latitude: 37.555,
                  longitude: 127.1805,
                },
              ],
            },
          ],
        },
      },
      // 화면 확인용(-753): 다산역 주택 상세에 위치·주변 시설 칸이 보이게 한다. 좌표·거리는 지도로 잡은 대략값이다.
      {
        name: '다산역 행복주택',
        address: '경기도 남양주시 다산동',
        latitude: 37.6236,
        longitude: 127.1532,
        nearby: {
          radiusM: 1000,
          categories: [
            {
              code: 'SW8',
              label: '지하철역',
              count: 1,
              places: [
                { name: '다산역 8호선', distanceM: 280, latitude: 37.6247, longitude: 127.1508 },
              ],
            },
            {
              code: 'BUS',
              label: '버스 정류장',
              radiusM: 500,
              count: 1,
              places: [{ name: '다산역', distanceM: 190, latitude: 37.6243, longitude: 127.1515 }],
            },
          ],
        },
      },
    ],
  };
}

const LEASE_TERM: RentConditionRow['leaseTerm'] = {
  initialYears: 2,
  renewals: 2,
  maxYears: 6,
  note: '자녀가 있으면 최대 10년',
};

type MockRentRow = Partial<RentConditionRow> &
  Pick<RentConditionRow, 'rentConditionId' | 'houseType' | 'valueStatus'> & {
    trackUnits?: number | null;
    totalUnits?: number | null;
  };

function createRentRow(
  { trackUnits = null, totalUnits = null, ...row }: MockRentRow,
  trackId: string | null,
): RentConditionRow {
  const hasValue = row.valueStatus === 'PRESENT';
  return {
    attachKind: 'HOUSE_TYPE',
    house: null,
    trackId: null,
    condition: null,
    rentStructure: 'DEPOSIT_MONTHLY',
    exclusiveAreaM2: null,
    deposit: hasValue ? (row.deposit ?? null) : null,
    monthlyRent: hasValue ? (row.monthlyRent ?? null) : null,
    depositBreakdown: null,
    maxConversion: null,
    minConversion: null,
    installmentInitial: null,
    marketRateRatio: null,
    leaseTerm: LEASE_TERM,
    units:
      trackUnits === null && totalUnits === null
        ? null
        : { track: trackId ? trackUnits : null, total: totalUnits },
    amountBasisDate: GGH_NOTICE_DATE,
    amountBasisNote: null,
    conversionAvailable: false,
    evidenceCount: 1,
    ...row,
  };
}

// 값 상태 5종과 적용 대상 조건(내게 해당·해당 안 됨)이 모두 보이도록 나눠 담았다.
const RENT_ROWS: Record<string, MockRentRow[]> = {
  'unit-dasan': [
    {
      rentConditionId: 'rc-dasan-26a',
      houseType: '26A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 26,
      deposit: 3_120 * MAN,
      monthlyRent: 12 * MAN,
      trackUnits: 30,
      totalUnits: 40,
      maxConversion: { deposit: 4_680 * MAN, monthlyRent: 42_000 },
      minConversion: { deposit: 2_080 * MAN, monthlyRent: 150_333 },
      conversionAvailable: true,
      condition: { key: 'INCOME=NONE', appliesToMe: 'TRUE', missingFields: [] },
    },
    {
      rentConditionId: 'rc-dasan-36a',
      houseType: '36A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 36,
      deposit: 4_280 * MAN,
      monthlyRent: 16 * MAN,
      trackUnits: 36,
      totalUnits: 50,
      conversionAvailable: true,
    },
    {
      rentConditionId: 'rc-dasan-44b',
      houseType: '44B',
      valueStatus: 'NOT_STATED',
      exclusiveAreaM2: 44,
      trackUnits: 22,
      totalUnits: 30,
    },
    {
      rentConditionId: 'rc-dasan-26a-rank1',
      houseType: '26A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 26,
      deposit: 3_640 * MAN,
      monthlyRent: 14 * MAN,
      trackUnits: 30,
      totalUnits: 40,
      condition: { key: 'RANK=1', appliesToMe: 'FALSE', missingFields: [] },
    },
  ],
  'unit-guri-a1': [
    {
      rentConditionId: 'rc-guri-46a',
      houseType: '46A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 46,
      deposit: 2_160 * MAN,
      monthlyRent: 24 * MAN,
      trackUnits: 120,
      totalUnits: 180,
      conversionAvailable: true,
    },
    {
      rentConditionId: 'rc-guri-51a',
      houseType: '51A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 51,
      deposit: 2_480 * MAN,
      monthlyRent: 27 * MAN,
      totalUnits: 40,
    },
    {
      rentConditionId: 'rc-guri-55a',
      houseType: '55A',
      valueStatus: 'INDIVIDUAL_NOTICE',
      exclusiveAreaM2: 55,
      trackUnits: 99,
      totalUnits: 149,
      amountBasisNote: '계약 체결 시 별도 안내',
    },
    {
      rentConditionId: 'rc-guri-59a',
      houseType: '59A',
      valueStatus: 'PRESENT',
      exclusiveAreaM2: 59,
      deposit: 2_780 * MAN,
      monthlyRent: 30 * MAN,
      totalUnits: 20,
    },
    {
      rentConditionId: 'rc-guri-59b',
      houseType: '59B',
      valueStatus: 'NOT_APPLICABLE',
      exclusiveAreaM2: 59,
      totalUnits: 10,
      condition: { key: 'RANK=2,3', appliesToMe: 'UNKNOWN', missingFields: [] },
    },
  ],
  'unit-suwon': [
    {
      rentConditionId: 'rc-suwon-21a',
      houseType: '21A',
      valueStatus: 'UNVERIFIED',
      exclusiveAreaM2: 21,
      totalUnits: 24,
    },
  ],
};

/** A17 임대조건. 목록에 없는 단지 id면 다산역 내용을 쓴다. */
export function findMockRentConditions(
  noticeId: string,
  recruitUnitId: string | null,
  trackId: string | null,
): RentConditionsResponse {
  const rows = RENT_ROWS[recruitUnitId ?? ''] ?? RENT_ROWS['unit-dasan'];
  return {
    noticeId,
    noticeDate: GGH_NOTICE_DATE,
    recruitUnitId,
    trackId,
    supplyFrame: 'COMPLEX',
    rows: rows.map((row) => createRentRow(row, trackId)),
    lookupTables: [],
  };
}

const CONVERSION_STEP = 100 * MAN;

/** 목 전환 기준. 끝점(end)은 공고 표 「최대 전환 시」 보증금이다. 없는 행은 공고에 전환 규정이 없다(NO_RULE). */
interface MockConversionRule {
  increase?: { rate: number; end: number; restricted?: boolean };
  decrease?: { rate: number; end: number; restricted?: boolean };
  /** 규정은 있으나 이율·단위·한도 중 빠짐(RULE_INCOMPLETE) */
  isIncomplete?: boolean;
  /** 규칙은 있지만 확정하지 못한 방향(-755). 그 방향 단계는 빠지고 `incompleteDirections`로 알린다 */
  incomplete?: DepositConversionDirection['direction'][];
}

// 다산 26A는 명세 A18 예시와 같다. 36A는 감액을 확정하지 못한 부분 결과(증액 막대만, -755).
// 구리 단지는 상태 4종(계산 가능·기준 미확인·조건 없음·기본 금액 없음)과 대상 제한을 보인다.
const CONVERSION_RULES: Record<string, MockConversionRule> = {
  'rc-dasan-26a': {
    increase: { rate: 0.06, end: 4_680 * MAN },
    decrease: { rate: 0.035, end: 2_080 * MAN },
  },
  'rc-dasan-36a': {
    increase: { rate: 0.06, end: 6_380 * MAN },
    incomplete: ['DEPOSIT_DECREASE'],
  },
  'rc-guri-46a': {
    increase: { rate: 0.06, end: 4_320 * MAN },
    decrease: { rate: 0.035, end: 1_440 * MAN, restricted: true },
  },
  'rc-guri-51a': { isIncomplete: true },
};

/** 기본 금액에서 단위씩 끝점까지의 보증금과 그때 월 임대료(원 미만 절사). 실제로는 BE가 계산한다. */
function createMockConversionSteps(
  base: { deposit: number; monthlyRent: number },
  rule: MockConversionRule,
): DepositConversionResponse['steps'] {
  const steps = [base];
  if (rule.increase) {
    const { rate, end } = rule.increase;
    for (let deposit = base.deposit + CONVERSION_STEP; ; deposit += CONVERSION_STEP) {
      const value = Math.min(deposit, end);
      const rent = Math.floor(base.monthlyRent - ((value - base.deposit) * rate) / 12);
      steps.push({ deposit: value, monthlyRent: rent });
      if (value >= end) break;
    }
  }
  if (rule.decrease) {
    const { rate, end } = rule.decrease;
    for (let deposit = base.deposit - CONVERSION_STEP; ; deposit -= CONVERSION_STEP) {
      const value = Math.max(deposit, end);
      const rent = Math.floor(base.monthlyRent + ((base.deposit - value) * rate) / 12);
      steps.push({ deposit: value, monthlyRent: rent });
      if (value <= end) break;
    }
  }
  return steps.sort((a, b) => a.deposit - b.deposit);
}

function createMockConversionDirection(
  rentConditionId: string,
  direction: DepositConversionDirection['direction'],
  { rate, end, restricted = false }: { rate: number; end: number; restricted?: boolean },
): DepositConversionDirection {
  return {
    conversionRuleId: `cr-${rentConditionId}-${direction === 'DEPOSIT_INCREASE' ? 'up' : 'down'}`,
    direction,
    annualRate: rate,
    stepAmount: CONVERSION_STEP,
    limit: { kind: 'TABLE', value: end },
    rentFloor: null,
    restricted,
    formulaText: null,
    rounding: 'FLOOR_WON',
    evidenceCount: 1,
  };
}

/** A18 보증금 전환. 상태 우선순위는 명세대로 기본 금액 없음 → 규정 없음 → 기준 미확인 → 계산 가능. */
export function findMockDepositConversion(rentConditionId: string): DepositConversionResponse {
  const mockRow = Object.values(RENT_ROWS)
    .flat()
    .find((row) => row.rentConditionId === rentConditionId);
  const rule = CONVERSION_RULES[rentConditionId];
  const base =
    mockRow?.valueStatus === 'PRESENT' &&
    mockRow.deposit !== undefined &&
    mockRow.deposit !== null &&
    mockRow.monthlyRent !== undefined &&
    mockRow.monthlyRent !== null
      ? { deposit: mockRow.deposit, monthlyRent: mockRow.monthlyRent }
      : null;
  const state: DepositConversionState = !base
    ? 'NO_BASE_AMOUNT'
    : !rule
      ? 'NO_RULE'
      : rule.isIncomplete
        ? 'RULE_INCOMPLETE'
        : 'AVAILABLE';
  const isAvailable = state === 'AVAILABLE' && base !== null && rule !== undefined;
  return {
    rentConditionId,
    houseType: mockRow?.houseType ?? null,
    noticeDate: GGH_NOTICE_DATE,
    state,
    base,
    directions: isAvailable
      ? [
          rule.increase
            ? createMockConversionDirection(rentConditionId, 'DEPOSIT_INCREASE', rule.increase)
            : null,
          rule.decrease
            ? createMockConversionDirection(rentConditionId, 'DEPOSIT_DECREASE', rule.decrease)
            : null,
        ].filter((direction): direction is DepositConversionDirection => direction !== null)
      : [],
    steps: isAvailable ? createMockConversionSteps(base, rule) : [],
    incompleteDirections: isAvailable ? (rule.incomplete ?? []) : [],
  };
}

// 추가 질문으로 값을 저장하면 재판정된 것처럼 보여 준다. 실제 재판정을 흉내 낸 값이고 API 연동(-323)에서 지운다.
const MOVE_IN_QUESTION_IDS = ['Q01-1'];
const PARENT_INCOME_QUESTION_IDS = ['Q22-1:parents-together'];
// 답한 뒤 가점 항목에 줄 점수
const MOCK_ANSWERED_POINTS = 2;

function isLinkAnswered(linkAction: LinkAction | null): boolean {
  return linkAction?.type === 'INPUT' && areMockQuestionsAnswered(linkAction.questionIds);
}

function applyMockAnswersToConditions(response: ConditionsResponse): ConditionsResponse {
  const answeredRanks = response.conditions.flatMap((condition) =>
    isLinkAnswered(condition.linkAction) && condition.scope.rank !== null
      ? [condition.scope.rank]
      : [],
  );
  const bestRank = answeredRanks.length > 0 ? Math.min(...answeredRanks) : null;
  return {
    ...response,
    rankGroups: response.rankGroups.map((group) =>
      bestRank === null
        ? group
        : {
            ...group,
            result: group.rank === bestRank ? 'ELIGIBLE' : group.result,
            isBest: group.rank === bestRank,
          },
    ),
    conditions: response.conditions.map((condition) =>
      isLinkAnswered(condition.linkAction)
        ? { ...condition, result: 'MET', missingFields: [], linkAction: null }
        : condition,
    ),
  };
}

function applyMockAnswersToRank(rank: RankingResponse['rank']): RankingResponse['rank'] {
  if (rank.state === 'UNDETERMINED' && areMockQuestionsAnswered(MOVE_IN_QUESTION_IDS)) {
    return { ...rank, state: 'RANKED', value: 1, basisConditions: RESIDENCE_BASIS };
  }
  const [higherRank] = rank.pendingHigherRanks;
  if (higherRank && areMockQuestionsAnswered(PARENT_INCOME_QUESTION_IDS)) {
    return { ...rank, value: higherRank.rank, pendingHigherRanks: [] };
  }
  return rank;
}

function applyMockAnswersToPoints(points: RankingResponse['points']): RankingResponse['points'] {
  if (!points) {
    return points;
  }
  const items = points.items.map((item): PointsItem => {
    if (item.state !== 'UNDETERMINED' || !isLinkAnswered(item.linkAction)) {
      return item;
    }
    return {
      ...item,
      state: 'SCORED',
      points: Math.min(MOCK_ANSWERED_POINTS, item.maxPoints),
      reasonCode: null,
      missingFields: [],
      linkAction: null,
    };
  });
  const addedPoints = items.reduce(
    (sum, item, index) => sum + (item === points.items[index] ? 0 : (item.points ?? 0)),
    0,
  );
  return {
    ...points,
    knownTotal: points.knownTotal + addedPoints,
    undeterminedCount: items.filter((item) => item.state === 'UNDETERMINED').length,
    items,
  };
}

function applyMockAnswersToTrack(track: AssessmentTrack): AssessmentTrack {
  if (isLinkAnswered(track.trackResult.linkAction)) {
    return {
      ...track,
      idStatus: 'MATCH',
      result: 'ELIGIBLE',
      trackResult: { ...track.trackResult, linkAction: null },
    };
  }
  if (
    track.rank?.state === 'UNDETERMINED' &&
    track.idStatus === 'MATCH' &&
    areMockQuestionsAnswered(MOVE_IN_QUESTION_IDS)
  ) {
    return { ...track, rank: { state: 'RANKED', value: 1 } };
  }
  if (
    track.trackId === 'track-general-youth' &&
    areMockQuestionsAnswered(PARENT_INCOME_QUESTION_IDS)
  ) {
    return { ...track, rank: { state: 'RANKED', value: 2 } };
  }
  return track;
}

/** A1 mock: 저장한 답을 신청 유형 결과에 반영한다. */
export function applyMockAnswersToAssessment(analysis: AssessmentResponse): AssessmentResponse {
  return { ...analysis, tracks: analysis.tracks.map(applyMockAnswersToTrack) };
}

export function findMockConditions(
  assessmentId: string,
  scenario: MockAssessmentScenarioKey,
): ConditionsResponse {
  return applyMockDirectChecks(
    applyMockAnswersToConditions(findBaseMockConditions(assessmentId, scenario)),
  );
}

// mock 모드에서 A31로 「해당 없음」 체크한 직접 확인 규칙 id. 서버처럼 경로와 상관없이 규칙으로 저장하고,
// 앱을 다시 켜면 비워진다.
const mockCheckedRuleIds = new Set<string>();

/** A31(`checked` true)·A32(false) mock. 같은 요청을 다시 보내도 결과가 같다 */
export function saveMockDirectCheck(conditionId: string, checked: boolean): DirectCheckResponse {
  if (checked) {
    mockCheckedRuleIds.add(conditionId);
  } else {
    mockCheckedRuleIds.delete(conditionId);
  }
  return { conditionId, checked };
}

// 직접 확인 줄(사유 DIRECT_CHECK)에만 체크 여부를 채운다. 그 밖의 줄은 서버처럼 null이다.
function applyMockDirectChecks(response: ConditionsResponse): ConditionsResponse {
  return {
    ...response,
    conditions: response.conditions.map((condition) =>
      condition.reasonCode === 'DIRECT_CHECK'
        ? { ...condition, checked: mockCheckedRuleIds.has(condition.conditionId) }
        : condition,
    ),
  };
}

export function findMockRanking(
  assessmentId: string,
  scenario: MockAssessmentScenarioKey,
): RankingResponse {
  const ranking = findBaseMockRanking(assessmentId, scenario);
  return {
    ...ranking,
    rank: applyMockAnswersToRank(ranking.rank),
    points: applyMockAnswersToPoints(ranking.points),
  };
}
