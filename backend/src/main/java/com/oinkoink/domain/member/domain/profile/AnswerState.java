package com.oinkoink.domain.member.domain.profile;

/**
 * 프로필 항목의 응답 상태(컬럼 카탈로그 공통 규칙, DB 도메인 {@code housing.answer_state}).
 * {@link #UNKNOWN}과 {@link #NOT_ANSWERED}는 조건을 충족한 것으로 보지 않는다.
 */
public enum AnswerState {
    /** 답했다. 「아니요」는 false, 「소득 없음」은 0, 장애인 「없음」은 빈 목록이다 */
    ANSWERED,
    /** 앞 질문의 답 때문에 묻지 않았다. 7-1 복지 자격 「해당 없음」도 여기다 */
    NOT_APPLICABLE,
    /** 「잘 모르겠어요, 넘어갈게요」를 눌렀다. 이어지는 세부 질문도 UNKNOWN이 된다 */
    UNKNOWN,
    /** 아직 그 질문까지 가지 않았다 */
    NOT_ANSWERED
}
