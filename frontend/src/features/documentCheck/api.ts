// 서류 체크 API(B16·B20·B21·B22). mock 모드에서는 api/mocks가 mocks.ts로 답한다.

import { requestApi, requestApiWithoutData } from '@/api/client';

import type {
  ApplicationDocumentsResponse,
  DocumentCheckRequest,
  DocumentDetailResponse,
  DocumentProgressResponse,
  DocumentStage,
} from './types';

function getApplicationPath(applicationId: string): string {
  return `/me/housing-applications/${encodeURIComponent(applicationId)}`;
}

/**
 * B20 서류 목록. 필수 서류와 해당자 서류를 함께 내린다.
 * `stage`를 주면 그 단계 서류를 내린다. 다음 단계(`nextStage`)로 부르면 미리 보기다(10-3, -212).
 */
export function listApplicationDocuments(
  applicationId: string,
  stage?: DocumentStage,
): Promise<ApplicationDocumentsResponse> {
  return requestApi<ApplicationDocumentsResponse>(
    'GET',
    `${getApplicationPath(applicationId)}/documents`,
    stage ? { query: { stage } } : {},
  );
}

/** B16 사람 한 명의 체크 상태를 저장한다. */
export function saveDocumentCheck(
  applicationId: string,
  request: DocumentCheckRequest,
): Promise<void> {
  return requestApiWithoutData('PUT', `${getApplicationPath(applicationId)}/document-checks`, {
    body: request,
  });
}

/** B22 서류 준비 진행률·제출 마감. */
export function getDocumentProgress(applicationId: string): Promise<DocumentProgressResponse> {
  return requestApi<DocumentProgressResponse>(
    'GET',
    `${getApplicationPath(applicationId)}/document-progress`,
  );
}

/** B21 서류 하나의 발급 기준 상세(10-1a·10-1b). */
export function getDocumentDetail(
  applicationId: string,
  requirementId: string,
): Promise<DocumentDetailResponse> {
  return requestApi<DocumentDetailResponse>(
    'GET',
    `${getApplicationPath(applicationId)}/documents/${encodeURIComponent(requirementId)}`,
  );
}
