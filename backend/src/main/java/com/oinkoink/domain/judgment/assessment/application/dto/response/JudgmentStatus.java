package com.oinkoink.domain.judgment.assessment.application.dto.response;

/**
 * 화면이 분기하는 판정 상태(-176, -249). {@link #JUDGED}만 판정 결과 칸을 채운다.
 */
public enum JudgmentStatus {

    /** 판정 결과가 있다 */
    JUDGED,

    /** 프로필이 없다. 프로필 등록을 안내한다 */
    NOT_EVALUATED,

    /** 공개된 규칙이 없다(판정 API NOT_READY). "분석 중" */
    UPDATING,

    /** 판정 미지원 공고. "분석 미지원 · 원문 보기" */
    NOT_SUPPORTED,

    /** 판정 API가 계산에 실패했거나 응답을 받지 못했다. 판정 자리만 "다시 시도" */
    FAILED

}
