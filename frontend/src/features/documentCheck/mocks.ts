// 서류 체크 mock(B16·B20·B21·B22). 신청 관리 mock의 기록 id를 쓴다.
// - mock-record-1(서류제출 대상): 심사 서류. 필수 서류(세대원 수만큼·마이데이터·다시 확인·부수·원문 근거)와
//   해당자 서류(누가 내는지 원문 조건)가 섞여 있다. 이름·조건은 실서버 평택송화 국민임대 추출을 줄인 것이다(-638)
// - mock-application-reserve(예비): 계약 서류. 신청 구분이 없어 공통 서류만 있다
// - 그 밖(직접 입력 등): 서류 정보 없음(10-2)
// 지금 단계는 신청 관리 mock의 상태·절차로 명세 B20 「서류 단계」 표에서 정한다(-212). 상태를 모르면 `stage`를 쓴다.
// 다른 단계 서류는 `otherStages`에 두고, `stage` 쿼리로 부르면 미리 보기(`preview: true`)로 내린다.
// B16으로 저장한 상태는 앱이 켜져 있는 동안 메모리에 남아 진행률이 바뀐다.

import { ApiError } from '@/api/apiError';

import { countProgress, OTHER_CONDITION_GROUP } from './checklist';
import type { HousingApplicationStatus, StatusFlow } from '@/utils/statusFlow';

import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentCheckRequest,
  DocumentCheckState,
  DocumentDetailResponse,
  DocumentGroup,
  DocumentProgressResponse,
  DocumentStage,
  DocumentTarget,
} from './types';

type MockTarget = Pick<DocumentTarget, 'targetKey' | 'label'> & Partial<DocumentTarget>;

interface MockDocument {
  requirementId: string;
  name: string;
  acquireTypes: string[];
  reasonText: string;
  decision?: ApplicationDocument['decision'];
  /** 해당자 서류의 대상 유형. BE 단어 규칙(-642)이 같은 문장에 내리는 값 */
  conditionGroup?: string;
  copies?: number;
  evidenceClauseIds?: string[];
  target?: MockTarget;
}

interface MockSet {
  /** 상태를 모를 때 쓰는 지금 단계. `documents`가 이 단계의 서류다 */
  stage: DocumentStage;
  /** 다른 단계의 서류(-212 미리 보기) */
  otherStages?: Partial<Record<DocumentStage, MockDocument[]>>;
  trackNeeded: boolean;
  /** 기록의 선정순위·신청자 유형에 맞는 묶음(B20 `myConditionGroups`) */
  myConditionGroups: string[];
  documents: MockDocument[];
  deadline: DocumentProgressResponse['deadline'];
}

const SELF: MockTarget = { targetKey: 'SELF', label: '본인' };
const HOUSEHOLD: MockTarget = { targetKey: 'HOUSEHOLD', label: '세대원 수만큼' };
const REQUIRED_REASON = '공고에서 제출하도록 한 서류예요.';

const MOCK_SETS: Record<string, MockSet> = {
  'mock-record-1': {
    stage: 'REVIEW',
    // Figma 10-3 예시(`1642:1480` 「계약 때 낼 서류」)
    otherStages: {
      CONTRACT: [
        {
          requirementId: 'DR-MOCK-LEASE',
          name: '임대차계약서',
          acquireTypes: ['SELF'],
          reasonText: '계약 당일 작성',
        },
        {
          requirementId: 'DR-MOCK-SEAL-C',
          name: '인감증명서',
          acquireTypes: ['EXTERNAL_ISSUE'],
          reasonText: '계약일 기준 3개월 이내 발급',
        },
      ],
    },
    trackNeeded: false,
    // 신혼부부 유형으로 「1순위 · 수급자」를 고른 기록
    myConditionGroups: ['수급자', '신혼부부·신생아'],
    deadline: {
      event: 'DOC_SUBMIT',
      point: 'END',
      sourceLabel: '서류 제출',
      dateStatus: 'FIXED',
      date: '2026-10-30',
      time: null,
    },
    documents: [
      {
        requirementId: 'DR-MOCK-CONSENT',
        name: '개인정보수집·이용 및 제3자 제공 동의서',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: REQUIRED_REASON,
        copies: 3,
        evidenceClauseIds: ['C-MOCK-DOC-02'],
        target: { ...HOUSEHOLD, state: 'PREPARED' },
      },
      {
        requirementId: 'DR-MOCK-FINANCE',
        name: '금융정보 등 (금융·신용·보험정보) 제공 동의서',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: REQUIRED_REASON,
        evidenceClauseIds: ['C-MOCK-DOC-01'],
        target: HOUSEHOLD,
      },
      {
        requirementId: 'DR-MOCK-ASSET',
        name: '자산 보유 사실확인서',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: REQUIRED_REASON,
      },
      {
        requirementId: 'DR-MOCK-RESIDENT',
        name: '주민등록표등본 (전부표기, 상세)',
        acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
        reasonText: '공고일 이후 발급분으로 주민등록번호 뒷자리를 포함하여 발급',
        target: { ...SELF, state: 'REPLACED_BY_MYMY' },
      },
      {
        requirementId: 'DR-MOCK-FAMILY',
        name: '가족관계증명서 (상세)',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '주민등록표등본에서 배우자 확인이 불가한 경우(세대분리, 미혼, 이혼, 사별 등)',
        decision: 'CONDITIONAL',
        conditionGroup: '배우자 관련',
      },
      {
        requirementId: 'DR-MOCK-PREGNANCY',
        name: '(임신중) 모집공고일로부터 1개월 이내 발급받은 임신진단서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '신생아 가구 해당 시 제출 (임신중인 경우)',
        decision: 'CONDITIONAL',
        conditionGroup: '신혼부부·신생아',
      },
      {
        requirementId: 'DR-MOCK-ADOPTION',
        name: '(입양) 입양관계증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '신생아 가구 해당 시 제출 (입양의 경우)',
        decision: 'CONDITIONAL',
        conditionGroup: '신혼부부·신생아',
      },
      {
        requirementId: 'DR-MOCK-FOREIGNER',
        name: '외국인등록사실 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '해당자만 제출: 배우자가 외국인인 경우',
        decision: 'CONDITIONAL',
        conditionGroup: '외국인',
      },
      {
        requirementId: 'DR-MOCK-BASIC-LIVELIHOOD',
        name: '국민기초생활수급자 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '생계ㆍ의료급여 수급자(세대원 포함)',
        decision: 'CONDITIONAL',
        conditionGroup: '수급자',
        target: { ...SELF, state: 'PREPARED', needsReconfirmation: true },
      },
      {
        requirementId: 'DR-MOCK-SINGLE-PARENT',
        name: '한부모가족 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '지원대상 한부모가족',
        decision: 'CONDITIONAL',
        conditionGroup: '한부모가족',
      },
      {
        requirementId: 'DR-MOCK-RANK',
        name: '청약순위확인서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '청약 배점을 인정받으려는 경우',
        decision: 'CONDITIONAL',
        conditionGroup: '가점',
      },
      {
        requirementId: 'DR-MOCK-POWER',
        name: '위임장',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: '기타 대리인이 대리 신청할 때. 인감증명방식은 인감증명서상의 도장',
        decision: 'CONDITIONAL',
        conditionGroup: '대리 신청',
      },
      {
        requirementId: 'DR-MOCK-AGENT-ID',
        name: '대리인의 신분증(주민등록증, 운전면허증, 여권만 인정)',
        acquireTypes: ['SELF'],
        reasonText: '기타 대리인이 대리 신청할 때 공통',
        decision: 'CONDITIONAL',
        conditionGroup: '대리 신청',
      },
      {
        requirementId: 'DR-MOCK-ETC',
        name: '기타서류',
        acquireTypes: ['SELF'],
        reasonText: '그 밖에 추가 증빙이 필요한 경우 해당 추가 서류를 제출',
        decision: 'CONDITIONAL',
      },
    ],
  },
  'mock-application-reserve': {
    stage: 'CONTRACT',
    trackNeeded: true,
    myConditionGroups: [],
    deadline: {
      event: 'CONTRACT',
      point: 'END',
      sourceLabel: '계약',
      dateStatus: 'FIXED',
      date: '2026-11-20',
      time: null,
    },
    documents: [
      {
        requirementId: 'DR-MOCK-SEAL',
        name: '인감증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '계약 체결 시 본인 발급분을 지참',
      },
      {
        requirementId: 'DR-MOCK-RESIDENT-C',
        name: '주민등록표등본',
        acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
        reasonText: '계약일 기준 1개월 이내 발급분',
      },
    ],
  },
};

const savedStates = new Map<string, DocumentCheckState>();

function getStateKey(applicationId: string, requirementId: string, targetKey: string): string {
  return `${applicationId}|${requirementId}|${targetKey}`;
}

function toDocument(applicationId: string, stage: DocumentStage, mock: MockDocument) {
  const item = mock.target ?? SELF;
  const saved = savedStates.get(getStateKey(applicationId, mock.requirementId, item.targetKey));
  const target: DocumentTarget = {
    issuedOn: null,
    ...item,
    state: saved ?? item.state ?? 'UNPREPARED',
    needsReconfirmation: saved ? false : (item.needsReconfirmation ?? false),
  };
  const document: ApplicationDocument = {
    requirementId: mock.requirementId,
    stage,
    name: mock.name,
    decision: mock.decision ?? 'REQUIRED',
    conditionGroup:
      mock.decision === 'CONDITIONAL' ? (mock.conditionGroup ?? OTHER_CONDITION_GROUP) : null,
    reasonText: mock.reasonText,
    checkQuestion: null, // -415 이후 추출이 만들지 않아 실서버에서 항상 null이다
    acquireTypes: mock.acquireTypes,
    myMyAvailable: mock.acquireTypes.includes('MYMY'),
    copies: mock.copies ?? null,
    disqualifyNotes: null,
    evidenceClauseIds: mock.evidenceClauseIds ?? [],
    targets: [target],
  };
  return document;
}

function toGroups(documents: ApplicationDocument[]): DocumentGroup[] {
  const groups = new Map<string, ApplicationDocument[]>();
  for (const document of documents) {
    const type = document.acquireTypes.find((item) => item !== 'MYMY') ?? 'MYMY';
    groups.set(type, [...(groups.get(type) ?? []), document]);
  }
  return [...groups].map(([acquireType, items]) => ({
    acquireType,
    count: items.length,
    documents: items,
  }));
}

const STAGE_ORDER: DocumentStage[] = ['APPLY', 'REVIEW', 'CONTRACT', 'AFTER_HOUSING'];

/** 기록의 상태·절차(B3). 신청 관리 mock에서 mock 경로 표가 넘긴다. */
export interface MockApplicationState {
  status: HousingApplicationStatus;
  statusFlow: StatusFlow | null;
}

/** 명세 B20 「서류 단계」 표. 절차를 모르면 STANDARD로 본다. */
export function getMockDocumentStage({ status, statusFlow }: MockApplicationState): DocumentStage {
  const flow = statusFlow ?? 'STANDARD';
  switch (status) {
    case 'DOCUMENT_TARGET':
      return 'REVIEW';
    case 'SELECTED':
    case 'RESERVE':
      return flow === 'STANDARD_NO_DOC_TARGET' ? 'REVIEW' : 'CONTRACT';
    case 'HOUSING_SELECTED':
      return 'CONTRACT';
    case 'CONTRACTED':
      return 'AFTER_HOUSING';
    default:
      return 'APPLY';
  }
}

function getStageDocuments(set: MockSet, stage: DocumentStage): MockDocument[] {
  return stage === set.stage ? set.documents : (set.otherStages?.[stage] ?? []);
}

/** 지금 단계 뒤로 서류가 있는 첫 단계(B20 `nextStage`). */
function getNextStage(set: MockSet, currentStage: DocumentStage): DocumentStage | null {
  const later = STAGE_ORDER.slice(STAGE_ORDER.indexOf(currentStage) + 1);
  return later.find((stage) => getStageDocuments(set, stage).length > 0) ?? null;
}

/**
 * B20 mock. `state`가 있으면 그 상태로 지금 단계를 정한다.
 * `stage`를 주면 그 단계를 내리고, 지금 단계가 아니면 미리 보기다(체크하지 않는다).
 */
export function findMockApplicationDocuments(
  applicationId: string,
  state: MockApplicationState | null = null,
  requestedStage: DocumentStage | null = null,
): ApplicationDocumentsResponse {
  const set = MOCK_SETS[applicationId];
  if (!set) {
    return {
      applicationId,
      documentInfo: 'MISSING',
      sourceUrl: 'https://apply.lh.or.kr',
      currentStage: 'APPLY',
      nextStage: null,
      stage: 'APPLY',
      preview: false,
      trackNeeded: false,
      myConditionGroups: [],
      totalCount: 0,
      groups: [],
    };
  }
  const currentStage = state ? getMockDocumentStage(state) : set.stage;
  const stage = requestedStage ?? currentStage;
  const documents = getStageDocuments(set, stage).map((mock) =>
    toDocument(applicationId, stage, mock),
  );
  return {
    applicationId,
    documentInfo: 'AVAILABLE',
    sourceUrl: 'https://apply.lh.or.kr',
    currentStage,
    nextStage: getNextStage(set, currentStage),
    stage,
    preview: stage !== currentStage,
    trackNeeded: set.trackNeeded,
    myConditionGroups: set.myConditionGroups,
    totalCount: documents.length,
    groups: toGroups(documents),
  };
}

/** B16 mock. */
export function saveMockDocumentCheck(applicationId: string, request: DocumentCheckRequest) {
  savedStates.set(
    getStateKey(applicationId, request.requirementId, request.targetKey),
    request.state,
  );
  return { ...request, warnings: [] };
}

/** B22 mock. 진행률은 B20 mock과 같은 대상으로 센다. */
export function findMockDocumentProgress(
  applicationId: string,
  state: MockApplicationState | null = null,
): DocumentProgressResponse {
  const set = MOCK_SETS[applicationId];
  if (!set) {
    return {
      applicationId,
      progress: 'DOCUMENT_INFO_MISSING',
      stage: 'APPLY',
      prepared: 0,
      total: 0,
      conditionalCount: 0,
      deadline: null,
    };
  }
  const stage = state ? getMockDocumentStage(state) : set.stage;
  const documents = getStageDocuments(set, stage).map((mock) =>
    toDocument(applicationId, stage, mock),
  );
  const { prepared, total } = countProgress(documents);
  return {
    applicationId,
    progress: documents.length > 0 ? 'READY' : 'NO_TARGETS',
    stage,
    prepared,
    total,
    conditionalCount: documents.filter((document) => document.decision === 'CONDITIONAL').length,
    // mock 제출 마감은 기본 단계에만 있다
    deadline: stage === set.stage ? set.deadline : null,
  };
}

// ---- B21 서류 상세 ----

type MockDetail = Partial<
  Omit<DocumentDetailResponse, 'requirementId' | 'stage' | 'name' | 'acquireTypes'>
>;

const NOTICE_DATE_AFTER: DocumentDetailResponse['issueCriteria'] = {
  anchor: 'NOTICE_DATE',
  windowKind: 'AFTER',
  days: null,
  issuedFrom: '2026-10-02',
  text: '2026.10.02 이후 발급분',
  missing: false,
};

/** 서류마다 기준 종류를 하나씩 둔다(-211). 여기 없는 서류는 공고 값이 모두 비어 미기재로 보인다. */
const MOCK_DETAILS: Record<string, MockDetail> = {
  'DR-MOCK-FINANCE': {
    fillRules: '동의란에 모두 체크해요\n본인과 세대원 전원이 각자 서명해요',
    submitMethods: 'LH청약플러스 온라인 업로드',
    // 실서버(-630 과천 S12)처럼 게시글에 따로 붙은 HWPX 양식을 PDF로 바꾼 파일이라 pageFrom이 없다
    formFile: {
      fileId: 'DOC-mock-apply-form',
      kind: 'FORM',
      format: 'PDF',
      categoryLabel: '기타 첨부파일',
      fileName: '별첨1.(필수)개인정보수집이용및제3자제공동의서등.hwpx',
      openAction: 'PDF_VIEWER',
      sourceUrl: 'https://apply.lh.or.kr',
      pageFrom: null,
    },
  },
  // 양식이 공고문 PDF 안에만 있어 파일이 없다(Figma `1721:3759`)
  'DR-MOCK-CONSENT': {
    fillRules:
      '모든 동의란에 체크해요\n본인과 세대원 전원이 각자 서명해요\n부모 무주택 배점을 신청하면 부모도 서명해요',
    disqualifyNotes: '서명이 하나라도 빠지면 서류 미비로 처리돼요.',
  },
  'DR-MOCK-RESIDENT': {
    issuer: '주민센터·정부24',
    issueCriteria: NOTICE_DATE_AFTER,
    onlineIssue: '정부24 온라인 발급',
    submitMethods: 'LH청약플러스 온라인 업로드',
    issueNotes: '주민등록번호 뒷자리 포함',
  },
  // 신청일 기준: 날짜를 만들지 않는다(완료 기준 1)
  'DR-MOCK-FAMILY': {
    issuer: '주민센터·정부24',
    issueCriteria: {
      anchor: 'APPLY_DATE',
      windowKind: 'WITHIN_DAYS',
      days: 14,
      issuedFrom: null,
      text: '신청일 기준 14일 이내 발급분',
      missing: false,
    },
    submitMethods: 'LH청약플러스 온라인 업로드',
    issueNotes: '상세 증명서로 발급',
  },
  // 일반 안내(완료 기준 2)·실격 경고(완료 기준 3). Figma `1642:1766`
  'DR-MOCK-BASIC-LIVELIHOOD': {
    issuer: '주민센터·정부24',
    issueCriteria: NOTICE_DATE_AFTER,
    submitMethods: '청약플러스 온라인 업로드',
    disqualifyNotes: '공고일보다 먼저 발급한 서류는 인정되지 않아요.',
    generalGuides: { onlineIssue: '정부24에서 바로 발급 가능' },
  },
  // 공고에 기준일이 없다
  'DR-MOCK-SINGLE-PARENT': {
    issuer: '주민센터·정부24',
    issueCriteria: {
      anchor: null,
      windowKind: null,
      days: null,
      issuedFrom: null,
      text: '발급 기준일 공고 미기재 — 공급기관 확인 필요',
      missing: true,
    },
  },
};

/** B21 mock. B20 mock의 서류만 답한다. */
export function findMockDocumentDetail(
  applicationId: string,
  requirementId: string,
): DocumentDetailResponse {
  const set = MOCK_SETS[applicationId];
  // 미리 보기 서류도 상세를 연다(-212)
  const found = set
    ? STAGE_ORDER.map((stage) => ({
        stage,
        mock: getStageDocuments(set, stage).find(
          (document) => document.requirementId === requirementId,
        ),
      })).find((entry) => entry.mock !== undefined)
    : undefined;
  const mock = found?.mock;
  if (!set || !found || !mock) {
    throw new ApiError(404, 'DOCUMENT_REQUIREMENT_NOT_FOUND', '서류를 찾을 수 없어요.');
  }
  const detail = MOCK_DETAILS[requirementId] ?? {};
  return {
    requirementId,
    stage: found.stage,
    name: mock.name,
    acquireTypes: mock.acquireTypes,
    myMyAvailable: mock.acquireTypes.includes('MYMY'),
    sourceUrl: 'https://apply.lh.or.kr',
    issuer: null,
    issueCriteria: null,
    onlineIssue: null,
    fillRules: null,
    submitMethods: null,
    issueNotes: null,
    leadTimeNote: null,
    disqualifyNotes: null,
    evidenceClauseIds: mock.evidenceClauseIds ?? [],
    formFile: null,
    ...detail,
  };
}
