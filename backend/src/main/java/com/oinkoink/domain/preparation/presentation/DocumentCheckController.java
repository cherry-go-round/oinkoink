package com.oinkoink.domain.preparation.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.preparation.application.DocumentCheckService;
import com.oinkoink.domain.preparation.application.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.preparation.presentation.api.DocumentCheckApi;
import com.oinkoink.domain.preparation.presentation.dto.DocumentCheckRequest;
import com.oinkoink.global.response.ApiResponse;

/**
 * 서류 체크 저장의 실행. HTTP 계약과 문서는 {@link DocumentCheckApi}에서 관리한다.
 */
@RestController
public class DocumentCheckController implements DocumentCheckApi {
    private final DocumentCheckService service;

    public DocumentCheckController(DocumentCheckService service) {
        this.service = service;
    }

    @Override
    public ApiResponse<DocumentCheckResponse> saveCheck(Long memberId, String applicationId,
        DocumentCheckRequest request) {
        return ApiResponse.success(service.saveCheck(memberId, applicationId, request.toServiceRequest()));
    }
}
