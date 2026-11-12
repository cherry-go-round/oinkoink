package com.oinkoink.domain.housingapplication.applicationrecord.domain.answer;

/** 신청 기록 칸 하나의 입력 상태(B10). 모름과 미입력을 구별하고, 어느 쪽도 값으로 채우지 않는다. */
public enum RecordAnswerState {
    ANSWERED,
    /** 「기억나지 않아요」를 골랐다 */
    UNKNOWN,
    /** 답하지 않았다. 칸을 보내지 않은 경우도 같다 */
    NOT_PROVIDED
}
