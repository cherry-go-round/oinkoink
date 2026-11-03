// 근거 목록을 가져오는 함수(A7·A8). 공통 호출 함수(`@/api/client`)를 거친다.
// 파일 열기(A9)는 공고 정보 탭과 같은 getFileAccess(features/announcementDetail/api)를 쓴다.
// mock 모드면 src/api/mocks의 응답이, 실 API 모드(EXPO_PUBLIC_USE_MOCK=false)면 서버 응답이 온다.

import { ApiError, requestApi } from '@/api/client';

import { NOTICE_EVIDENCE_SUBJECT_TYPES, type EvidenceList, type EvidenceSubject } from './types';

/**
 * 근거 대상의 근거 목록. 신청 구분·선정 방식·임대조건은 공고 근거(A8 `GET /notices/{noticeId}/evidences`),
 * 그 밖에는 내 판정 근거(A7 `GET /me/assessments/{assessmentId}/evidences`)를 부른다(명세 9·10장).
 */
export async function listEvidences(subject: EvidenceSubject): Promise<EvidenceList> {
  const query = { subjectType: subject.subjectType, subjectId: subject.subjectId ?? undefined };
  if (NOTICE_EVIDENCE_SUBJECT_TYPES.includes(subject.subjectType)) {
    if (!subject.noticeId) {
      throw new Error('공고 근거를 부를 공고 id가 없어요.');
    }
    return requestApi<EvidenceList>(
      'GET',
      `/notices/${encodeURIComponent(subject.noticeId)}/evidences`,
      { query },
    );
  }
  if (!subject.assessmentId) {
    throw new Error('판정 근거를 부를 판정 id가 없어요.');
  }
  // assessmentId는 "{판정 기록 ID}:{trackId}" 모양이라 인코딩한다(명세 4장).
  return requestApi<EvidenceList>(
    'GET',
    `/me/assessments/${encodeURIComponent(subject.assessmentId)}/evidences`,
    { query },
  );
}

/**
 * 근거 대상이 없거나(`404 SUBJECT_NOT_FOUND`) 잘못된(`400 INVALID_SUBJECT`) 오류인지.
 * 다시 불러도 같아서 다시 시도 대신 근거 없음으로 보여 준다.
 */
export function isEvidenceSubjectMissing(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'SUBJECT_NOT_FOUND' || error.code === 'INVALID_SUBJECT')
  );
}

/** 없는 파일(A9 `404 FILE_NOT_FOUND`)인지. 다시 불러도 같아서 다시 시도를 보여 주지 않는다. */
export function isFileNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'FILE_NOT_FOUND';
}
