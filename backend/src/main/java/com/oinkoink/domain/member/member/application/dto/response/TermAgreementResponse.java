package com.oinkoink.domain.member.member.application.dto.response;

import java.time.OffsetDateTime;

/**
 * 약관 동의 내역 한 건. 동의 내역 화면(11-1)에서 보여 준다. 약관 본문은 담지 않는다.
 *
 * @param termId 약관 id(가입 요청의 agreedTermIds와 같은 값)
 * @param title 약관 이름
 * @param required 필수 약관 여부
 * @param version 동의한 약관 버전(시행일)
 * @param agreed 동의 여부
 * @param decidedAt 동의 여부를 결정한 시각
 */
public record TermAgreementResponse(
    String termId,
    String title,
    boolean required,
    String version,
    boolean agreed,
    OffsetDateTime decidedAt) {
}
