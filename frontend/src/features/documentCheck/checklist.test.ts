import {
  countProgress,
  getDocumentProgressSummary,
  getDocumentSubText,
  getGroupLabel,
  getTargetReasonText,
  replaceTargetStates,
  splitDocumentsByNeed,
  summarizeDocument,
} from './checklist';
import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentProgressResponse,
  DocumentTarget,
} from './types';

function target(overrides: Partial<DocumentTarget> = {}): DocumentTarget {
  return {
    targetKey: 'SELF',
    label: '본인',
    decision: 'REQUIRED',
    reason: null,
    missingFields: [],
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

  it('한 사람이라도 확인 필요면 여러 사람 서류는 펼친다', () => {
    const summary = summarizeDocument(
      document({ targets: [PARENTS[0], { ...PARENTS[1], decision: 'CHECK_NEEDED' }] }),
    );
    expect(summary.isSplit).toBe(true);
  });

  it('다시 확인이 필요한 사람은 준비한 것으로 세지 않는다', () => {
    const summary = summarizeDocument(
      document({ targets: [target({ state: 'PREPARED', needsReconfirmation: true })] }),
    );
    expect(summary).toMatchObject({ prepared: 0, isChecked: false, needsReconfirmation: true });
  });
});

describe('getDocumentSubText·getGroupLabel·getTargetReasonText', () => {
  it('여러 사람이면 대상 이름, 한 사람이면 필요 이유', () => {
    expect(getDocumentSubText(document({ targets: PARENTS }))).toBe('부모 1·부모 2');
    expect(getDocumentSubText(document())).toBe('공고에서 제출하도록 한 서류예요.');
  });

  it('묶음 이름을 만들고 모르는 코드는 「그 밖의 서류」', () => {
    expect(getGroupLabel('NOTICE_FORM')).toBe('공고문 양식');
    expect(getGroupLabel('EXTERNAL_ISSUE')).toBe('주민센터·정부24 발급');
    expect(getGroupLabel('NEW_CODE')).toBe('그 밖의 서류');
  });

  it('확인 필요 이유를 사람 줄 문장으로 바꾼다', () => {
    expect(getTargetReasonText(target({ decision: 'CHECK_NEEDED', reason: 'INFO_MISSING' }))).toBe(
      '정보가 없어 확인이 필요해요',
    );
    expect(getTargetReasonText(target({ decision: 'CHECK_NEEDED', reason: 'SELF_CHECK' }))).toBe(
      '직접 확인이 필요해요',
    );
    expect(getTargetReasonText(target())).toBeNull();
  });
});

describe('countProgress·splitDocumentsByNeed·replaceTargetStates', () => {
  const response: ApplicationDocumentsResponse = {
    applicationId: '1',
    documentInfo: 'AVAILABLE',
    sourceUrl: null,
    currentStage: 'REVIEW',
    nextStage: null,
    stage: 'REVIEW',
    preview: false,
    judged: true,
    trackNeeded: false,
    totalCount: 3,
    groups: [
      {
        acquireType: 'EXTERNAL_ISSUE',
        count: 3,
        documents: [
          document({ requirementId: 'DR-1', targets: PARENTS }),
          document({ requirementId: 'DR-2', targets: [target({ state: 'PREPARED' })] }),
          document({ requirementId: 'DR-3', decision: 'NOT_REQUIRED', targets: [target()] }),
        ],
      },
    ],
  };

  it('진행률은 필요 서류의 사람 수로 센다(불필요 서류는 빼고)', () => {
    expect(countProgress(response.groups)).toEqual({ prepared: 1, total: 3 });
  });

  it('불필요 서류를 따로 모은다', () => {
    const { neededGroups, notRequired } = splitDocumentsByNeed(response.groups);
    expect(neededGroups[0].documents.map((item) => item.requirementId)).toEqual(['DR-1', 'DR-2']);
    expect(notRequired.map((item) => item.requirementId)).toEqual(['DR-3']);
  });

  it('고른 사람의 상태만 바꾸고 다시 확인 표시를 지운다', () => {
    const next = replaceTargetStates(response, 'DR-1', ['PERSON:32'], 'PREPARED');
    const targets = next.groups[0].documents[0].targets;
    expect(targets.map((item) => item.state)).toEqual(['UNPREPARED', 'PREPARED']);
    expect(countProgress(next.groups)).toEqual({ prepared: 2, total: 3 });
  });
});

describe('목록·상세 서류 준비 n / m(B22)', () => {
  const ready: DocumentProgressResponse = {
    applicationId: '1',
    progress: 'READY',
    stage: 'REVIEW',
    prepared: 1,
    total: 3,
    deadline: null,
  };

  test('지금 단계 대상이 있으면 준비 수와 전체 수를 보인다', () => {
    expect(getDocumentProgressSummary(ready)).toEqual({ prepared: 1, total: 3 });
  });

  test('대상이 없거나 서류 정보가 없으면 숨긴다', () => {
    expect(
      getDocumentProgressSummary({ ...ready, progress: 'NO_TARGETS', prepared: 0, total: 0 }),
    ).toBeNull();
    expect(
      getDocumentProgressSummary({
        ...ready,
        progress: 'DOCUMENT_INFO_MISSING',
        prepared: 0,
        total: 0,
      }),
    ).toBeNull();
  });
});
