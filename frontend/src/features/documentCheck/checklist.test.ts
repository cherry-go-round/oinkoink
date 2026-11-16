import {
  countProgress,
  flattenDocuments,
  getCopiesLabel,
  getDocumentSubText,
  getGroupLabel,
  groupConditionalDocuments,
  OTHER_CONDITION_GROUP,
  replaceTargetStates,
  sortDocumentsForList,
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
    conditionGroup: null,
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
  it('일반 문장 대신 출처를 쓰고, 여러 사람이면 대상 이름을 앞에 붙인다(-840)', () => {
    expect(getDocumentSubText(document())).toBe('주민센터·정부24 발급');
    expect(getDocumentSubText(document({ targets: PARENTS }))).toBe(
      '부모 1·부모 2 · 주민센터·정부24 발급',
    );
  });

  it('공고 원문 조건이 있으면 그 조건을 쓴다', () => {
    expect(
      getDocumentSubText(document({ reasonText: '해당자만 제출: 배우자가 외국인인 경우' })),
    ).toBe('해당자만 제출: 배우자가 외국인인 경우');
  });

  it('마이데이터만 있으면 마이데이터라고 쓴다', () => {
    expect(getDocumentSubText(document({ acquireTypes: ['MYMY'] }))).toBe('마이데이터');
  });

  it('한 목록은 마이데이터로 대체한 서류를 맨 아래로 보낸다', () => {
    const replaced = document({
      requirementId: 'DR-M',
      targets: [target({ state: 'REPLACED_BY_MYMY' })],
    });
    const plain = document({ requirementId: 'DR-P' });
    expect(sortDocumentsForList([replaced, plain]).map((item) => item.requirementId)).toEqual([
      'DR-P',
      'DR-M',
    ]);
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
    myConditionGroups: [],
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

describe('groupConditionalDocuments', () => {
  const conditionalDocuments = [
    document({ requirementId: 'DR-1', decision: 'CONDITIONAL', conditionGroup: '대리 신청' }),
    document({ requirementId: 'DR-2', decision: 'CONDITIONAL', conditionGroup: '신혼부부·신생아' }),
    document({ requirementId: 'DR-3', decision: 'CONDITIONAL', conditionGroup: '수급자' }),
  ];

  it('내 묶음(myConditionGroups 순)을 맨 앞에 두고 표시한다', () => {
    const groups = groupConditionalDocuments(conditionalDocuments, ['수급자', '청년·대학생']);
    expect(groups.map((group) => [group.label, group.isMine])).toEqual([
      ['수급자', true],
      ['신혼부부·신생아', false],
      ['대리 신청', false],
    ]);
  });

  it('사람 유형 → 신청 방법 → 「그 밖의 경우」 순으로 묶고, 같은 순위 안은 처음 나온 순서다', () => {
    const groups = groupConditionalDocuments(
      [
        document({
          requirementId: 'DR-1',
          decision: 'CONDITIONAL',
          conditionGroup: OTHER_CONDITION_GROUP,
        }),
        document({ requirementId: 'DR-3', decision: 'CONDITIONAL', conditionGroup: '대리 신청' }),
        document({
          requirementId: 'DR-2',
          decision: 'CONDITIONAL',
          conditionGroup: '신혼부부·신생아',
        }),
        document({ requirementId: 'DR-6', decision: 'CONDITIONAL', conditionGroup: '차상위계층' }),
        document({
          requirementId: 'DR-4',
          decision: 'CONDITIONAL',
          conditionGroup: '신혼부부·신생아',
        }),
        document({ requirementId: 'DR-5', decision: 'CONDITIONAL', conditionGroup: null }),
      ],
      [],
    );
    expect(
      groups.map((group) => [group.label, group.documents.map((item) => item.requirementId)]),
    ).toEqual([
      ['신혼부부·신생아', ['DR-2', 'DR-4']],
      ['차상위계층', ['DR-6']],
      ['대리 신청', ['DR-3']],
      [OTHER_CONDITION_GROUP, ['DR-1', 'DR-5']],
    ]);
  });
});
