package com.oinkoink.domain.member.member.presentation.api;

import java.util.List;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;

import com.oinkoink.domain.member.member.application.dto.response.TermAgreementResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 로그인한 회원 본인 정보의 HTTP 계약·문서. Controller는 이 계약의 실행만 구현한다. 모든 경로에 Access 토큰이 필요하다.
 */
@Tag(name = "회원", description = "내 약관 동의 내역")
public interface MemberApi {

    @GetMapping("/api/members/me/term-agreements")
    @Operation(summary = "내 약관 동의 내역",
        description = "가입 때 동의한 약관 항목별 버전·동의 여부·결정 시각을 약관 순서대로 돌려준다(11-1 처리방침·동의 내역). "
            + "약관 본문은 담지 않는다. Access 토큰이 없거나 만료되었으면 401입니다.")
    ApiResponse<List<TermAgreementResponse>> getMyTermAgreements(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId);
}
