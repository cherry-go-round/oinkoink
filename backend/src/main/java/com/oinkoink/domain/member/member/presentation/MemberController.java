package com.oinkoink.domain.member.member.presentation;

import java.util.List;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.member.member.application.TermAgreementService;
import com.oinkoink.domain.member.member.application.dto.response.TermAgreementResponse;
import com.oinkoink.domain.member.member.presentation.api.MemberApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 회원 본인 정보 API의 실행. HTTP 계약과 문서는 {@link MemberApi}에서 관리한다.
 */
@RestController
public class MemberController implements MemberApi {

    private final TermAgreementService termAgreementService;

    public MemberController(TermAgreementService termAgreementService) {
        this.termAgreementService = termAgreementService;
    }

    @Override
    public ApiResponse<List<TermAgreementResponse>> getMyTermAgreements(Long memberId) {
        return ApiResponse.success(termAgreementService.findTermAgreements(memberId));
    }
}
