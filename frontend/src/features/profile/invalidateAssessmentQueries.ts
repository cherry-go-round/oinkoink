// 판정 입력(내 정보·추가 질문 답)이 바뀐 뒤 판정 결과를 쓰는 쿼리를 무효화한다(-556).
// BE는 저장 때 입력 버전만 올리고 다음 조회 때 다시 판정한다. 그래서 FE가 다시 부르기만 하면 된다.
// 보고 있는 화면은 바로 다시 부르고, 나머지는 다음에 열 때 부른다.

import type { QueryClient } from '@tanstack/react-query';

import { additionalQuestionKeys } from '@/features/additionalQuestions/queryKeys';
import { noticeDetailKeys } from '@/features/announcementDetail/queryKeys';
import { noticeKeys } from '@/features/announcements/queryKeys';
import { applicationKeys } from '@/features/application/queryKeys';
import { homeKeys } from '@/features/home/queryKeys';

/** 판정 결과를 쓰는 쿼리 키. 홈(A20 건수·B1 순위), 공고 목록(A11·A13), 공고 상세·내 분석(A1·A3·A4·A5), 남은 추가 질문(A22), 신청 관리(B2·B3 순위). */
export const ASSESSMENT_QUERY_KEYS = [
  homeKeys.all,
  noticeKeys.all,
  noticeDetailKeys.all,
  additionalQuestionKeys.all,
  applicationKeys.all,
] as const;

export function invalidateAssessmentQueries(queryClient: QueryClient): Promise<void> {
  return Promise.all(
    ASSESSMENT_QUERY_KEYS.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  ).then(() => undefined);
}
