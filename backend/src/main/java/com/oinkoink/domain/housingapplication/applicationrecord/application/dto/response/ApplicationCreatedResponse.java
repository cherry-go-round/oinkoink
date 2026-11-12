package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse.ManualNotice;

/**
 * 신청 기록 등록 결과(B10·B11). FE는 {@code applicationId}로 신청 상세(B3)로 간다.
 *
 * @param source LINKED(B10) · MANUAL(B11)
 * @param trackId 저장한 신청 구분. 정할 수 없거나 직접 입력이면 null
 * @param answers 저장한 칸별 답. 직접 입력이면 null
 * @param manualNotice 직접 입력이면 있다
 * @param completed 종료 목록 기록인지. 종료 사유를 보냈을 때 true
 */
public record ApplicationCreatedResponse(
    String applicationId,
    String source,
    @Nullable String noticeId,
    @Nullable String trackId,
    @Nullable ApplicationAnswers answers,
    @Nullable ManualNotice manualNotice,
    String status,
    boolean completed,
    @Nullable String terminationReason,
    OffsetDateTime createdAt) {
}
