package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.dto.DocumentCheckRequest;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/**
 * 서류 체크 저장의 HTTP 계약·입력 검증·문서. 회원은 JWT의 회원 id다. Controller는 이 계약의 실행만 구현한다.
 */
@Tag(name = "서류")
public interface DocumentCheckApi {

    /** 서류 체크 한 항목을 저장한다. 발급일 경고가 있어도 저장한다. 지금 서류 단계의 항목만 저장한다. */
    @PutMapping("/api/me/housing-applications/{applicationId}/document-checks")
    @Operation(
        summary = "서류 체크 저장(B16)",
        description = "지금 서류 단계(B20 currentStage)의 항목만 저장합니다. 지난 단계와 다음 단계는 "
            + "409 DOCUMENT_STAGE_NOT_CURRENT입니다.")
    ApiResponse<DocumentCheckResponse> saveCheck(
        @Parameter(hidden = true)
        @AuthenticationPrincipal Long memberId,
        @PathVariable("applicationId") String applicationId,
        @Valid
        @RequestBody
        DocumentCheckRequest request);
}
