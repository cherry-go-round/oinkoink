package com.oinkoink.domain.housingapplication.applicationrecord.presentation.document;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentProgressService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentProgressResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.presentation.document.api.DocumentProgressApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 서류 준비 진행률 조회의 실행. HTTP 계약과 문서는 {@link DocumentProgressApi}에서 관리한다.
 */
@RestController
public class DocumentProgressController implements DocumentProgressApi {
    private final DocumentProgressService service;

    public DocumentProgressController(DocumentProgressService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<DocumentProgressResponse> getProgress(Long memberId, String applicationId) {
        return ApiResponse.success(service.getProgress(memberId, applicationId));
    }
}
