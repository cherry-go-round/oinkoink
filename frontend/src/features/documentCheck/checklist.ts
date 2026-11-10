// 서류 체크(10) 화면 계산. 체크는 서류 × 사람(B20 targets) 단위라, 화면은 서류 한 줄로 요약하고
// 사람마다 다를 때만 펼친다(Figma 07 `PRE-02·03·05 서류 체크리스트·상세 · 확정`, 11/09).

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
export function isTargetPrepared(target: DocumentTarget): boolean {
  return target.state !== 'UNPREPARED' && !target.needsReconfirmation;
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
  /** 펼치지 않은 줄인데 확인 필요이고 아직 준비 전이라 칩을 「확인 필요」로 보이는지(Figma 「10 서류 체크 · 아래쪽」) */
  isCheckNeeded: boolean;
}

export function summarizeDocument(document: ApplicationDocument): DocumentSummary {
  const { targets } = document;
  const prepared = targets.filter(isTargetPrepared).length;
  const states = new Set(targets.map((target) => target.state));
  const commonState = states.size === 1 ? targets[0].state : null;
  const needsReconfirmation = targets.some((target) => target.needsReconfirmation);
  const hasCheckNeeded = targets.some((target) => target.decision === 'CHECK_NEEDED');
  const isSplit = targets.length > 1 && (commonState === null || hasCheckNeeded);
  return {
    prepared,
    total: targets.length,
    commonState,
    isChecked: targets.length > 0 && prepared === targets.length,
    isSplit,
    needsReconfirmation,
    isCheckNeeded:
      !isSplit && hasCheckNeeded && commonState === 'UNPREPARED' && !needsReconfirmation,
  };
}

/** 서류 이름 아래 한 줄. 여러 사람이면 대상 이름(「부모 1·부모 2」), 한 사람이면 필요 이유. */
export function getDocumentSubText(document: ApplicationDocument): string | null {
  if (document.targets.length > 1) {
    return document.targets.map((target) => target.label).join('·');
  }
  return document.reasonText;
}

/** 사람별 확인 필요 이유. 판정 전(`NOT_JUDGED`)이면 공고 조건으로 직접 정하도록 안내한다(11/10 결정). */
export function getTargetReasonText(target: DocumentTarget): string | null {
  if (target.decision !== 'CHECK_NEEDED') {
    return null;
  }
  switch (target.reason) {
    case 'INFO_MISSING':
      return '정보가 없어 확인이 필요해요';
    case 'POINTS_NOT_SELECTED':
      return '가점 항목을 고르지 않아 확인이 필요해요';
    case 'NOT_JUDGED':
      return '조건을 확인하고 제출 필요 여부를 확인해 주세요';
    default:
      return '직접 확인이 필요해요';
  }
}

/** 한 사람 서류의 확인 필요 이유(서류 줄 아래 한 줄). 여러 사람 서류는 사람별 줄에 이유를 보여서 null. */
export function getDocumentReasonText(document: ApplicationDocument): string | null {
  return document.targets.length === 1 ? getTargetReasonText(document.targets[0]) : null;
}

/** 이름 옆 부수. 2부 이상일 때만 「3부」, 1부·모름이면 null. */
export function getCopiesLabel(copies: number | null): string | null {
  return copies !== null && copies >= 2 ? `${copies}부` : null;
}

/** 묶음·전체 진행률. 대상은 B22와 같다(지금 단계, 필요·확인 필요). */
export function countProgress(groups: DocumentGroup[]): { prepared: number; total: number } {
  const targets = groups.flatMap((group) =>
    group.documents
      .filter((document) => document.decision !== 'NOT_REQUIRED')
      .flatMap((document) =>
        document.targets.filter((target) => target.decision !== 'NOT_REQUIRED'),
      ),
  );
  return { prepared: targets.filter(isTargetPrepared).length, total: targets.length };
}

/** 묶음을 필요(필요·확인 필요) 서류와 「내게 필요 없는 서류」로 나눈다. */
export function splitDocumentsByNeed(groups: DocumentGroup[]): {
  neededGroups: DocumentGroup[];
  notRequired: ApplicationDocument[];
} {
  const neededGroups = groups
    .map((group) => {
      const documents = group.documents.filter((document) => document.decision !== 'NOT_REQUIRED');
      return { ...group, documents, count: documents.length };
    })
    .filter((group) => group.documents.length > 0);
  const notRequired = groups.flatMap((group) =>
    group.documents.filter((document) => document.decision === 'NOT_REQUIRED'),
  );
  return { neededGroups, notRequired };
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
