// 서류 체크(10) 화면 계산. 체크는 서류 × 사람(B20 targets) 단위라, 화면은 서류 한 줄로 요약하고
// 사람마다 다를 때만 펼친다(Figma 07 `PRE-02·03·05 서류 체크리스트·상세 · 확정`, 11/09).
// 필수 서류와 해당자 서류는 B20 `decision`(공고 추출의 서류 묶음)으로 나누고 판정과 무관하다(-638).

import type {
  ApplicationDocument,
  ApplicationDocumentsResponse,
  DocumentCheckState,
  DocumentGroup,
  DocumentTarget,
} from './types';

const ACQUIRE_TYPE_LABELS: Record<string, string> = {
  NOTICE_FORM: '공고문 양식',
  POST_FORM: '게시 양식',
  EXTERNAL_ISSUE: '주민센터·정부24 발급',
  MYMY: '마이데이터',
  ONLINE_SIGN: '온라인 동의',
  SELF: '본인 준비',
};

/** 출처별 묶음 이름. 모르는 코드면 「그 밖의 서류」. */
export function getGroupLabel(acquireType: string): string {
  return ACQUIRE_TYPE_LABELS[acquireType] ?? '그 밖의 서류';
}

export const DOCUMENT_STATE_LABELS: Record<DocumentCheckState, string> = {
  UNPREPARED: '준비 전',
  PREPARED: '준비 완료',
  REPLACED_BY_MYMY: '마이데이터로 대체',
};

/** 진행률에 드는 상태(준비 완료·마이데이터 대체). 다시 확인이 필요하면 준비 전으로 본다(B22). */
function isTargetPrepared(target: DocumentTarget): boolean {
  return target.state !== 'UNPREPARED' && !target.needsReconfirmation;
}

/**
 * 「제출했어요」 뒤 화면에 보일 묶음. 낸 뒤라 해당자 서류까지 모든 서류를 준비 완료로 채운다
 * (마이데이터 대체는 그대로). 화면 표시용이며 저장하지 않는다.
 */
export function fillSubmittedDocuments(groups: DocumentGroup[]): DocumentGroup[] {
  return groups.map((group) => ({
    ...group,
    documents: group.documents.map((document) => ({
      ...document,
      targets: document.targets.map((target) => ({
        ...target,
        state: target.state === 'UNPREPARED' ? 'PREPARED' : target.state,
        needsReconfirmation: false,
      })),
    })),
  }));
}

/** 서류 한 줄 요약. */
export interface DocumentSummary {
  prepared: number;
  total: number;
  /** 모든 사람의 상태가 같으면 그 상태, 다르면 null */
  commonState: DocumentCheckState | null;
  /** 체크 칸이 켜진 모양인지(모든 사람 준비) */
  isChecked: boolean;
  /** 사람별로 펼쳐 보여야 하는지 */
  isSplit: boolean;
  needsReconfirmation: boolean;
}

export function summarizeDocument(document: ApplicationDocument): DocumentSummary {
  const { targets } = document;
  const prepared = targets.filter(isTargetPrepared).length;
  const states = new Set(targets.map((target) => target.state));
  const commonState = states.size === 1 ? targets[0].state : null;
  return {
    prepared,
    total: targets.length,
    commonState,
    isChecked: targets.length > 0 && prepared === targets.length,
    isSplit: targets.length > 1 && commonState === null,
    needsReconfirmation: targets.some((target) => target.needsReconfirmation),
  };
}

/**
 * 서버가 원문 조건이 없을 때 채우는 일반 문장(명세 B20 `reasonText`). 어느 서류에나 같아 정보가 없어서
 * 서류 줄에서는 출처로 바꿔 쓴다(11/16, -840).
 */
const GENERIC_REASON_TEXTS: readonly string[] = [
  '공고에서 제출하도록 한 서류예요.',
  '해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.',
];

/** 서류를 구하는 곳. 마이데이터를 뺀 첫 방법이다(B20 묶음 규칙과 같다). */
function getSourceLabel(document: ApplicationDocument): string | null {
  const acquireType =
    document.acquireTypes.find((type) => type !== 'MYMY') ?? document.acquireTypes[0];
  return acquireType ? getGroupLabel(acquireType) : null;
}

/**
 * 서류 이름 아래 한 줄. 출처(「주민센터·정부24 발급」)를 쓰고, 공고 원문 조건이 있으면 그 조건을 쓴다.
 * 여러 사람이면 대상 이름(「부모 1·부모 2」)을 앞에 붙인다.
 */
export function getDocumentSubText(document: ApplicationDocument): string | null {
  const reason =
    document.reasonText && !GENERIC_REASON_TEXTS.includes(document.reasonText)
      ? document.reasonText
      : getSourceLabel(document);
  if (document.targets.length > 1) {
    return [document.targets.map((target) => target.label).join('·'), reason]
      .filter((part): part is string => !!part)
      .join(' · ');
  }
  return reason;
}

/**
 * 서류 탭 한 목록의 순서(11/16 결정). 출처 묶음 순서를 지키되, 마이데이터로 대체한 서류는 할 일이 없어 맨 아래로 보낸다.
 */
export function sortDocumentsForList(documents: ApplicationDocument[]): ApplicationDocument[] {
  const isReplaced = (document: ApplicationDocument) =>
    summarizeDocument(document).commonState === 'REPLACED_BY_MYMY';
  return [
    ...documents.filter((document) => !isReplaced(document)),
    ...documents.filter(isReplaced),
  ];
}

/** 이름 옆 부수. 2부 이상일 때만 「3부」, 1부·모름이면 null. */
export function getCopiesLabel(copies: number | null): string | null {
  return copies !== null && copies >= 2 ? `${copies}부` : null;
}

/**
 * 진행률. 대상은 B22와 같다: 필수 서류는 늘 세고, 해당자 서류는 준비 전이 아닐 때(체크했을 때)만 센다.
 * 해당하는지 모르는 서류까지 세면 끝낼 수 없는 숫자가 되기 때문이다.
 */
export function countProgress(documents: ApplicationDocument[]): {
  prepared: number;
  total: number;
} {
  const targets = documents.flatMap((document) =>
    document.targets.filter(
      (target) => document.decision === 'REQUIRED' || target.state !== 'UNPREPARED',
    ),
  );
  return { prepared: targets.filter(isTargetPrepared).length, total: targets.length };
}

/** 묶음의 서류를 펼친다. */
export function flattenDocuments(groups: DocumentGroup[]): ApplicationDocument[] {
  return groups.flatMap((group) => group.documents);
}

/** 필수 서류는 출처별 묶음 그대로, 해당자 서류는 한 목록(묶음 순서)으로 나눈다. */
export function splitDocumentsByDecision(groups: DocumentGroup[]): {
  requiredGroups: DocumentGroup[];
  conditionalDocuments: ApplicationDocument[];
} {
  const requiredGroups = groups
    .map((group) => {
      const documents = group.documents.filter((document) => document.decision === 'REQUIRED');
      return { ...group, documents, count: documents.length };
    })
    .filter((group) => group.documents.length > 0);
  const conditionalDocuments = flattenDocuments(groups).filter(
    (document) => document.decision === 'CONDITIONAL',
  );
  return { requiredGroups, conditionalDocuments };
}

/** 대상 유형을 정하지 못한 해당자 서류의 묶음 이름(B20과 같다). */
export const OTHER_CONDITION_GROUP = '그 밖의 경우';

/** 해당자 서류 한 묶음(-642). */
export interface ConditionGroup {
  label: string;
  documents: ApplicationDocument[];
  /** 이 기록의 선정순위·신청자 유형에 맞는 묶음(B20 `myConditionGroups`)인지 */
  isMine: boolean;
}

/**
 * 사람이 아니라 신청 방법에 따른 묶음(B20 `conditionGroup` 값). 대부분의 사용자와 상관없어 사람 유형 묶음 뒤에 둔다.
 * BE 단어 규칙(`DocumentListRule`)의 이름과 같아야 한다.
 */
const PROCEDURE_CONDITION_GROUPS = [
  '대리 신청',
  '현장 접수',
  '마이데이터 이용',
  '신분증 보완',
  '주소 변동',
];

/**
 * 묶음 순서: 내 묶음(`myGroups` 순) → 사람 유형(처음 나온 순) → 신청 방법 → 「그 밖의 경우」.
 * 내 묶음은 음수라 다른 묶음보다 앞이고, 그 안은 `myGroups`의 순서다.
 */
function getConditionGroupRank(label: string, myGroups: string[]): number {
  const mine = myGroups.indexOf(label);
  if (mine >= 0) {
    return mine - myGroups.length;
  }
  if (label === OTHER_CONDITION_GROUP) {
    return 2;
  }
  return PROCEDURE_CONDITION_GROUPS.includes(label) ? 1 : 0;
}

/**
 * 해당자 서류를 대상 유형별로 묶는다. 같은 순위 안은 처음 나온 순서다.
 *
 * @param myGroups 이 기록에 맞는 묶음 이름(B20 `myConditionGroups`). 맨 앞에 둔다
 */
export function groupConditionalDocuments(
  documents: ApplicationDocument[],
  myGroups: string[],
): ConditionGroup[] {
  const groups = new Map<string, ApplicationDocument[]>();
  for (const document of documents) {
    const label = document.conditionGroup ?? OTHER_CONDITION_GROUP;
    groups.set(label, [...(groups.get(label) ?? []), document]);
  }
  return [...groups]
    .map(([label, items]) => ({ label, documents: items, isMine: myGroups.includes(label) }))
    .sort(
      (a, b) => getConditionGroupRank(a.label, myGroups) - getConditionGroupRank(b.label, myGroups),
    );
}

/** 체크 저장을 화면에 먼저 반영한 목록. 고른 사람의 상태를 바꾸고 다시 확인 표시를 지운다. */
export function replaceTargetStates(
  response: ApplicationDocumentsResponse,
  requirementId: string,
  targetKeys: string[],
  state: DocumentCheckState,
): ApplicationDocumentsResponse {
  return {
    ...response,
    groups: response.groups.map((group) => ({
      ...group,
      documents: group.documents.map((document) =>
        document.requirementId !== requirementId
          ? document
          : {
              ...document,
              targets: document.targets.map((target) =>
                targetKeys.includes(target.targetKey)
                  ? { ...target, state, needsReconfirmation: false }
                  : target,
              ),
            },
      ),
    })),
  };
}
