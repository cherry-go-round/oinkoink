package com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.ManualApplicationServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * 직접 입력 신청 기록 등록(명세 B11).
 *
 * @param name 회원이 적은 공고명. 앞뒤 공백을 지워 저장한다
 * @param terminationReason 보내면 종료 목록 기록으로 저장한다
 * @param agency 자유 입력 공급기관. 비우면 null
 * @param url 공고 링크. http·https만
 */
public record ManualApplicationRequest(
    @NotBlank @Size(max = 200) String name,
    @NotNull ApplicationStatus status,
    @Nullable TerminationReason terminationReason,
    @Nullable @Size(max = 100) String agency,
    @Nullable @Size(max = 2048) String url) {

    public ManualApplicationServiceRequest toServiceRequest() {
        return new ManualApplicationServiceRequest(name, status, terminationReason, agency, url);
    }
}
