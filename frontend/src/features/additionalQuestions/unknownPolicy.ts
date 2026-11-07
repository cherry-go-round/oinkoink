// 「잘 모르겠어요」를 두지 않는 추가 질문. 서버(카탈로그)가 모름을 허용해도 본인이 바로 아는 정보라 숨긴다(11/07).
// 서버가 받는 답을 줄이기만 하므로 저장이 실패하지 않는다. 공고 추가 질문 시트와 내 정보 수정이 같이 쓴다.

export const NO_UNKNOWN_QUESTION_CODES: readonly string[] = [
  'Q02-1', // 본인 근무지(소득근거지)
  'Q04-2', // 최종 졸업·중퇴 학교 유형
  'Q08-1', // 장애 정도(본인)
  'Q08-2', // 중증장애인(본인)
];

/** 이 질문에 「잘 모르겠어요」를 둘지 */
export function canAnswerUnknown(questionCode: string | undefined, allowUnknown: boolean): boolean {
  return allowUnknown && !NO_UNKNOWN_QUESTION_CODES.includes(questionCode ?? '');
}
