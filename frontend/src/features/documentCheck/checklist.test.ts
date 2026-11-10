import {
  countProgress,
  flattenDocuments,
  getCopiesLabel,
  getDocumentSubText,
  getGroupLabel,
  replaceTargetStates,
  splitDocumentsByDecision,
  summarizeDocument,
} from './checklist';
import type { ApplicationDocument, ApplicationDocumentsResponse, DocumentTarget } from './types';

function target(overrides: Partial<DocumentTarget> = {}): DocumentTarget {
  return {
    targetKey: 'SELF',
    label: '본인',
    state: 'UNPREPARED',
    issuedOn: null,
    needsReconfirmation: false,
    ...overrides,
  };
}

function document(overrides: Partial<ApplicationDocument> = {}): ApplicationDocument {
  return {
    requirementId: 'DR-1',
    stage: 'REVIEW',
    name: '소득금액증명',
    decision: 'REQUIRED',
    reasonText: '공고에서 제출하도록 한 서류예요.',
    checkQuestion: null,
    acquireTypes: ['EXTERNAL_ISSUE', 'MYMY'],
    myMyAvailable: true,
    copies: null,
    disqualifyNotes: null,
    evidenceClauseIds: [],
    targets: [target()],
    ...overrides,
  };
}

const PARENTS = [
  target({ targetKey: 'PERSON:31', label: '부모 1' }),
  target({ targetKey: 'PERSON:32', label: '부모 2' }),
];

describe('summarizeDocument', () => {
  it('모든 사람이 같은 상태면 한 줄로 요약하고 펼치지 않는다', () => {
    const summary = summarizeDocument(
      document({ targets: PARENTS.map((item) => ({ ...item, state: 'REPLACED_BY_MYMY' })) }),
    );
    expect(summary).toMatchObject({
      prepared: 2,
      total: 2,
      commonState: 'REPLACED_BY_MYMY',
      isChecked: true,
      isSplit: false,
    });
  });

  it('사람마다 상태가 다르면 공통 상태가 없고 펼친다', () => {
    const summary = summarizeDocument(
      document({ targets: [{ ...PARENTS[0], state: 'PREPARED' }, PARENTS[1]] }),
    );
    expect(summary).toMatchObject({ prepared: 1, total: 2, commonState: null, isSplit: true });
  });

  it('다시 확인이 필요한 사람은 준비한 것으로 세지 않는다', () => {
    const summary = summarizeDocument(
      document({ targets: [target({ state: 'PREPARED', needsReconfirmation: true })] }),
    );
    expect(summary).toMatchObject({ prepared: 0, isChecked: false, needsReconfirmation: true });
  });
});

describe('getDocumentSubText·getGroupLabel·getCopiesLabel', () => {
  it('여러 사람이면 대상 이름, 한 사람이면 필요 이유', () => {
    expect(getDocumentSubText(document({ targets: PARENTS }))).toBe('부모 1·부모 2');
    expect(getDocumentSubText(document())).toBe('공고에서 제출하도록 한 서류예요.');
  });

  it('묶음 이름을 만들고 모르는 코드는 「그 밖의 서류」', () => {
    expect(getGroupLabel('NOTICE_FORM')).toBe('공고문 양식');
    expect(getGroupLabel('EXTERNAL_ISSUE')).toBe('주민센터·정부24 발급');
    expect(getGroupLabel('NEW_CODE')).toBe('그 밖의 서류');
  });

  it('부수는 2부 이상일 때만 붙인다', () => {
    expect(getCopiesLabel(3)).toBe('3부');
    expect(getCopiesLabel(1)).toBeNull();
    expect(getCopiesLabel(null)).toBeNull();
  });
});

describe('countProgress·splitDocumentsByDecision·replaceTargetStates', () => {
  const response: ApplicationDocumentsResponse = {
    applicationId: '1',
    documentInfo: 'AVAILABLE',
    sourceUrl: null,
    currentStage: 'REVIEW',
    nextStage: null,
    stage: 'REVIEW',
    preview: false,
    trackNeeded: false,
    totalCount: 4,
    groups: [
      {
        acquireType: 'NOTICE_FORM',
        count: 2,
        documents: [
          document({ requirementId: 'DR-1', acquireTypes: ['NOTICE_FORM'] }),
          document({
            requirementId: 'DR-2',
            acquireTypes: ['NOTICE_FORM'],
            decision: 'CONDITIONAL',
          }),
        ],
      },
      {
        acquireType: 'EXTERNAL_ISSUE',
        count: 2,
        documents: [
          document({ requirementId: 'DR-3', targets: [target({ state: 'PREPARED' })] }),
          document({ requirementId: 'DR-4', decision: 'CONDITIONAL' }),
        ],
      },
    ],
  };

  it('진행률은 필수 서류만 세고 해당자 서류는 체크한 것만 더한다', () => {
    expect(countProgress(flattenDocuments(response.groups))).toEqual({ prepared: 1, total: 2 });
    const checked = replaceTargetStates(response, 'DR-4', ['SELF'], 'PREPARED');
    expect(countProgress(flattenDocuments(checked.groups))).toEqual({ prepared: 2, total: 3 });
  });

  it('필수 서류는 출처별 묶음으로, 해당자 서류는 묶음 순서대로 한 목록으로 나눈다', () => {
    const { requiredGroups, conditionalDocuments } = splitDocumentsByDecision(response.groups);
    expect(
      requiredGroups.map((group) => [
        group.acquireType,
        group.count,
        group.documents[0].requirementId,
      ]),
    ).toEqual([
      ['NOTICE_FORM', 1, 'DR-1'],
      ['EXTERNAL_ISSUE', 1, 'DR-3'],
    ]);
    expect(conditionalDocuments.map((item) => item.requirementId)).toEqual(['DR-2', 'DR-4']);
  });

  it('고른 사람의 상태만 바꾸고 다시 확인 표시를 지운다', () => {
    const withPeople: ApplicationDocumentsResponse = {
      ...response,
      groups: [
        {
          acquireType: 'EXTERNAL_ISSUE',
          count: 1,
          documents: [document({ requirementId: 'DR-1', targets: PARENTS })],
        },
      ],
    };
    const next = replaceTargetStates(withPeople, 'DR-1', ['PERSON:32'], 'PREPARED');
    const targets = next.groups[0].documents[0].targets;
    expect(targets.map((item) => item.state)).toEqual(['UNPREPARED', 'PREPARED']);
  });
});
