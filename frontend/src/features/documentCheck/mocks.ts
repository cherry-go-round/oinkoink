// 서류 체크 mock(B16·B20·B22). 신청 관리 mock의 기록 id를 쓴다.
// - mock-record-1(서류제출 대상): 심사 서류. 여러 사람 서류·마이데이터·확인 필요·다시 확인이 있다
// - mock-application-reserve(예비): 계약 서류. 신청 구분이 없어 공통 서류만 있다
// - 그 밖(직접 입력 등): 서류 정보 없음(10-2)
// B16으로 저장한 상태는 앱이 켜져 있는 동안 메모리에 남아 진행률이 바뀐다.

import type { ApiQuery } from '@/api/client';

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
  checkQuestion?: string;
  targets: MockTarget[];
}

interface MockSet {
  stage: DocumentStage;
  nextStage: DocumentStage | null;
  trackNeeded: boolean;
  documents: MockDocument[];
  notRequired: MockDocument[];
  deadline: DocumentProgressResponse['deadline'];
}

const SELF: MockTarget = { targetKey: 'SELF', label: '본인' };
const PARENT_1: MockTarget = { targetKey: 'PERSON:31', label: '부모 1' };
const PARENT_2: MockTarget = { targetKey: 'PERSON:32', label: '부모 2' };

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
        requirementId: 'DR-MOCK-APPLY-FORM',
        name: '입주자 신청서',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: '공고문 첨부 양식 · 본인 작성',
        targets: [{ ...SELF, state: 'PREPARED' }],
      },
      {
        requirementId: 'DR-MOCK-CONSENT',
        name: '개인정보 수집·이용 동의서',
        acquireTypes: ['NOTICE_FORM'],
        reasonText: '공고문 첨부 양식 · 세대원 각자 서명',
        targets: [{ ...SELF, state: 'PREPARED' }, PARENT_1, PARENT_2],
      },
      {
        requirementId: 'DR-MOCK-RESIDENT',
        name: '주민등록표등본',
        acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
        reasonText: '공고일 이후 발급 · 정부24',
        targets: [{ ...SELF, state: 'REPLACED_BY_MYMY' }],
      },
      {
        requirementId: 'DR-MOCK-FAMILY',
        name: '가족관계증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '상세 증명서 · 전자가족관계등록시스템',
        targets: [{ ...SELF, state: 'PREPARED', needsReconfirmation: true }],
      },
      {
        requirementId: 'DR-MOCK-INCOME',
        name: '소득금액증명',
        acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
        reasonText: '홈택스',
        targets: [
          PARENT_1,
          {
            ...PARENT_2,
            decision: 'CHECK_NEEDED',
            reason: 'INFO_MISSING',
            missingFields: ['is_resident_together'],
          },
        ],
      },
      {
        requirementId: 'DR-MOCK-SINGLE-PARENT',
        name: '한부모가족증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '한부모가족 우선공급 대상이면 내요.',
        decision: 'CHECK_NEEDED',
        checkQuestion: '한부모가족 지원 대상인가요?',
        targets: [{ ...SELF, decision: 'CHECK_NEEDED', reason: 'SELF_CHECK' }],
      },
    ],
    notRequired: [
      {
        requirementId: 'DR-MOCK-DISABLED',
        name: '장애인증명서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '장애인 우선공급 대상만 내요.',
        decision: 'NOT_REQUIRED',
        targets: [{ ...SELF, decision: 'NOT_REQUIRED' }],
      },
      {
        requirementId: 'DR-MOCK-VETERAN',
        name: '국가유공자 확인서',
        acquireTypes: ['EXTERNAL_ISSUE'],
        reasonText: '국가유공자 우선공급 대상만 내요.',
        decision: 'NOT_REQUIRED',
        targets: [{ ...SELF, decision: 'NOT_REQUIRED' }],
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
        reasonText: '계약 당일 지참',
        targets: [SELF],
      },
      {
        requirementId: 'DR-MOCK-RESIDENT-C',
        name: '주민등록표등본',
        acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
        reasonText: '계약일 기준 1개월 이내 발급',
        targets: [SELF],
      },
    ],
    notRequired: [],
  },
};

const savedStates = new Map<string, DocumentCheckState>();

function getStateKey(applicationId: string, requirementId: string, targetKey: string): string {
  return `${applicationId}|${requirementId}|${targetKey}`;
}

function toDocument(applicationId: string, stage: DocumentStage, mock: MockDocument) {
  const targets: DocumentTarget[] = mock.targets.map((item) => {
    const saved = savedStates.get(getStateKey(applicationId, mock.requirementId, item.targetKey));
    return {
      decision: 'REQUIRED',
      reason: null,
      missingFields: [],
      issuedOn: null,
      ...item,
      state: saved ?? item.state ?? 'UNPREPARED',
      needsReconfirmation: saved ? false : (item.needsReconfirmation ?? false),
    };
  });
  const document: ApplicationDocument = {
    requirementId: mock.requirementId,
    stage,
    name: mock.name,
    decision: mock.decision ?? 'REQUIRED',
    reasonText: mock.reasonText,
    checkQuestion: mock.checkQuestion ?? null,
    acquireTypes: mock.acquireTypes,
    myMyAvailable: mock.acquireTypes.includes('MYMY'),
    copies: null,
    disqualifyNotes: null,
    evidenceClauseIds: [],
    targets,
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
export function findMockApplicationDocuments(
  applicationId: string,
  query: ApiQuery,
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
      judged: false,
      trackNeeded: false,
      totalCount: 0,
      groups: [],
    };
  }
  const includeNotRequired = String(query.includeNotRequired) === 'true';
  const mocks = includeNotRequired ? [...set.documents, ...set.notRequired] : set.documents;
  const documents = mocks.map((mock) => toDocument(applicationId, set.stage, mock));
  return {
    applicationId,
    documentInfo: 'AVAILABLE',
    sourceUrl: 'https://apply.lh.or.kr',
    currentStage: set.stage,
    nextStage: set.nextStage,
    stage: set.stage,
    preview: false,
    judged: true,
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
  const targets = set.documents
    .map((mock) => toDocument(applicationId, set.stage, mock))
    .flatMap((document) => document.targets);
  return {
    applicationId,
    progress: 'READY',
    stage: set.stage,
    prepared: targets.filter((item) => item.state !== 'UNPREPARED' && !item.needsReconfirmation)
      .length,
    total: targets.length,
    deadline: set.deadline,
  };
}
