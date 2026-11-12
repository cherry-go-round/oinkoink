package com.oinkoink.domain.housingapplication.applicationrecord.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.DocumentListService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.api.DocumentListApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 서류 목록·발급 기준 조회의 실행. HTTP 계약과 문서는 {@link DocumentListApi}에서 관리한다.
 */
@RestController
public class DocumentListController implements DocumentListApi {
    private final DocumentListService service;

    public DocumentListController(DocumentListService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<DocumentListResponse> findDocuments(Long memberId, String applicationId,
        @Nullable DocumentStage stage) {
        return ApiResponse.success(service.findDocuments(memberId, applicationId, stage));
    }

    @Override
    public ApiResponse<DocumentDetailResponse> getDocument(Long memberId, String applicationId,
        String requirementId) {
        return ApiResponse.success(service.getDocument(memberId, applicationId, requirementId));
    }
}
