// 서류 체크 mock(B16·B20·B22). 신청 관리 mock의 기록 id를 쓴다.
// - mock-record-1(서류제출 대상): 심사 서류. 필수 서류(세대원 수만큼·마이데이터·다시 확인·부수·원문 근거)와
//   해당자 서류(누가 내는지 원문 조건)가 섞여 있다. 이름·조건은 실서버 평택송화 국민임대 추출을 줄인 것이다(-638)
// - mock-application-reserve(예비): 계약 서류. 신청 구분이 없어 공통 서류만 있다
// - 그 밖(직접 입력 등): 서류 정보 없음(10-2)
// B16으로 저장한 상태는 앱이 켜져 있는 동안 메모리에 남아 진행률이 바뀐다.

import { countProgress } from './checklist';
import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentCheckRequest,
  DocumentCheckState,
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
  copies?: number;
  evidenceClauseIds?: string[];
  target?: MockTarget;
}

interface MockSet {
  stage: DocumentStage;
  nextStage: DocumentStage | null;
  trackNeeded: boolean;
  documents: MockDocument[];
  deadline: DocumentProgressResponse['deadline'];
}

const SELF: MockTarget = { targetKey: 'SELF', label: '본인' };
const HOUSEHOLD: MockTarget = { targetKey: 'HOUSEHOLD', label: '세대원 수만큼' };
const REQUIRED_REASON = '공고에서 제출하도록 한 서류예요.';

const MOCK_SETS: Record<string, MockSet> = {
  'mock-record-1': {
    stage: 'REVIEW',
    nextStage: 'CONTRACT',
    trackNeeded: false,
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
      },
      {
        requirementId: 'DR-MOCK-FOREIGNER',
        name: '외국인등록사실 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '해당자만 제출: 배우자가 외국인인 경우',
        decision: 'CONDITIONAL',
      },
      {
        requirementId: 'DR-MOCK-BASIC-LIVELIHOOD',
        name: '국민기초생활수급자 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '생계ㆍ의료급여 수급자(세대원 포함)',
        decision: 'CONDITIONAL',
        target: { ...SELF, state: 'PREPARED', needsReconfirmation: true },
      },
      {
        requirementId: 'DR-MOCK-SINGLE-PARENT',
        name: '한부모가족 증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '지원대상 한부모가족',
        decision: 'CONDITIONAL',
      },
      {
        requirementId: 'DR-MOCK-RANK',
        name: '청약순위확인서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '청약 배점을 인정받으려는 경우',
        decision: 'CONDITIONAL',
      },
      {
        requirementId: 'DR-MOCK-POWER',
        name: '위임장',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: '기타 대리인이 대리 신청할 때. 인감증명방식은 인감증명서상의 도장',
        decision: 'CONDITIONAL',
      },
      {
        requirementId: 'DR-MOCK-AGENT-ID',
        name: '대리인의 신분증(주민등록증, 운전면허증, 여권만 인정)',
        acquireTypes: ['SELF'],
        reasonText: '기타 대리인이 대리 신청할 때 공통',
        decision: 'CONDITIONAL',
      },
    ],
  },
  'mock-application-reserve': {
    stage: 'CONTRACT',
    nextStage: 'AFTER_HOUSING',
    trackNeeded: true,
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

/** B20 mock. */
export function findMockApplicationDocuments(applicationId: string): ApplicationDocumentsResponse {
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
      totalCount: 0,
      groups: [],
    };
  }
  const documents = set.documents.map((mock) => toDocument(applicationId, set.stage, mock));
  return {
    applicationId,
    documentInfo: 'AVAILABLE',
    sourceUrl: 'https://apply.lh.or.kr',
    currentStage: set.stage,
    nextStage: set.nextStage,
    stage: set.stage,
    preview: false,
    trackNeeded: set.trackNeeded,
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
export function findMockDocumentProgress(applicationId: string): DocumentProgressResponse {
  const set = MOCK_SETS[applicationId];
  if (!set) {
    return {
      applicationId,
      progress: 'DOCUMENT_INFO_MISSING',
      stage: 'APPLY',
      prepared: 0,
      total: 0,
      deadline: null,
    };
  }
  const { prepared, total } = countProgress(
    set.documents.map((mock) => toDocument(applicationId, set.stage, mock)),
  );
  return {
    applicationId,
    progress: total > 0 ? 'READY' : 'NO_TARGETS',
    stage: set.stage,
    prepared,
    total,
    deadline: set.deadline,
  };
}
