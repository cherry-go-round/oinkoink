package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response;

/**
 * 공고 하나의 판정 상태(contract.py {@code NoticeStatus}). JUDGED일 때만 결과 칸이 있다.
 */
public enum NoticeStatus {
    JUDGED,
    NOT_SUPPORTED,
    NOT_READY,
    ERROR
}
