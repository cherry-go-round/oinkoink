package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;

/**
 * 직접 입력 신청 기록 등록(명세 B11). HTTP 요청에서 형식 검증을 마친 값을 그대로 옮겨 받는다.
 *
 * @param name 회원이 적은 공고명. 앞뒤 공백을 지워 저장한다
 * @param terminationReason 보내면 종료 목록 기록으로 저장한다
 * @param agency 자유 입력 공급기관. 비우면 null
 * @param url 공고 링크. http·https만
 */
public record ManualApplicationServiceRequest(
    String name,
    ApplicationStatus status,
    @Nullable TerminationReason terminationReason,
    @Nullable String agency,
    @Nullable String url) {
}
