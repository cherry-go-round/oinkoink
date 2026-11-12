package com.oinkoink.domain.housingapplication.applicationrecord.domain.answer;

/** 신청 기록 칸에 고른 값의 출처(B10). */
public enum AnswerBasis {
    /** 내 신청 구분(A6) 추천을 그대로 둠 */
    MY_TRACK,
    /** 판정 기록(A1) 추천을 그대로 둠 */
    ASSESSMENT,
    /** 선택지가 하나뿐 */
    AUTO,
    /** 회원이 고르거나 바꿈 */
    USER
}
