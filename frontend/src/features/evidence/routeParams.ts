// 원문 뷰어 주소(`/documents/[documentId]`)의 쿼리와 근거 대상을 서로 바꾼다.
// 뷰어는 쿼리만으로 근거(A7·A8)와 파일(A9)을 다시 부른다. 그래서 웹 새로고침·직접 주소에서도 같게 열린다.

import type { ConditionResult, EvidenceItem, EvidenceSubject, EvidenceSubjectType } from './types';

/** 원문 뷰어 주소의 쿼리. 첨부를 그냥 열 때는 documentId만 있다. (expo-router 쿼리 타입에 맞추려고 type으로 둔다) */
export type DocumentRouteParams = {
  documentId: string;
  subjectType?: string;
  subjectId?: string;
  assessmentId?: string;
  noticeId?: string;
  evidenceId?: string;
  title?: string;
  result?: string;
};

const SUBJECT_TYPES: readonly EvidenceSubjectType[] = [
  'CONDITION',
  'POST_APPLY_CONDITION',
  'RANK',
  'POINTS_ITEM',
  'TRACK',
  'SELECTION_METHOD',
  'RENT_CONDITION',
  'CONVERSION_RULE',
  'DOCUMENT_REQUIREMENT',
  'DUPLICATE_RESTRICTION',
];

const CONDITION_RESULTS: readonly ConditionResult[] = [
  'MET',
  'NOT_MET',
  'NEEDS_INPUT',
  'NEEDS_REVIEW',
  'NOT_APPLICABLE',
];

/** 근거 시트에서 원문 보기를 누를 때 넘길 쿼리. 빈 값은 넣지 않는다. */
export function getDocumentRouteParams(
  subject: EvidenceSubject,
  item: EvidenceItem,
): DocumentRouteParams {
  return {
    documentId: item.document.fileId,
    subjectType: subject.subjectType,
    evidenceId: item.evidenceId,
    title: subject.title,
    ...(subject.subjectId ? { subjectId: subject.subjectId } : {}),
    ...(subject.assessmentId ? { assessmentId: subject.assessmentId } : {}),
    ...(subject.noticeId ? { noticeId: subject.noticeId } : {}),
    ...(subject.result ? { result: subject.result } : {}),
  };
}

/**
 * 관련 내용을 찾지 못해 공고문을 처음부터 열 때의 쿼리(-813). 근거 대상은 넘겨 아래 시트에 「찾지 못했어요」를 보이고,
 * 근거 id는 넣지 않는다.
 */
export function getSubjectDocumentRouteParams(
  subject: EvidenceSubject,
  documentId: string,
): DocumentRouteParams {
  return {
    documentId,
    subjectType: subject.subjectType,
    title: subject.title,
    ...(subject.subjectId ? { subjectId: subject.subjectId } : {}),
    ...(subject.assessmentId ? { assessmentId: subject.assessmentId } : {}),
    ...(subject.noticeId ? { noticeId: subject.noticeId } : {}),
    ...(subject.result ? { result: subject.result } : {}),
  };
}

/** 쿼리의 근거 대상. 근거 없이 첨부를 연 것이거나 값이 맞지 않으면 null. */
export function readEvidenceSubject(params: DocumentRouteParams): EvidenceSubject | null {
  const subjectType = SUBJECT_TYPES.find((type) => type === params.subjectType);
  if (!subjectType) {
    return null;
  }
  return {
    subjectType,
    subjectId: params.subjectId || null,
    assessmentId: params.assessmentId || null,
    noticeId: params.noticeId || null,
    title: params.title ?? '',
    result: CONDITION_RESULTS.find((result) => result === params.result) ?? null,
  };
}
