package com.oinkoink.domain.notice.document.application.dto.response;

import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;

/**
 * 파일 열기 정보(A9, -301, 명세 A9).
 *
 * @param openAction PDF_VIEWER·DOWNLOAD·EXTERNAL_LINK(A10과 같은 규칙)
 * @param available 서명 주소로 열 수 있으면 true
 * @param url 서명 주소. 열 수 없으면 null
 * @param expiresAt 서명 주소 만료 시각(KST). 열 수 없으면 null
 * @param unavailableReason 열 수 없는 까닭. NOT_COLLECTED(파일을 받지 않음)·SIGNING_UNAVAILABLE(서명 설정 없음). 열 수
 *     있으면 null
 * @param sourceUrl 기관 원문 주소. 열 수 없으면 FE가 이 주소를 연다
 */
public record FileAccessResponse(
    String fileId,
    String openAction,
    boolean available,
    @Nullable String url,
    @Nullable OffsetDateTime expiresAt,
    @Nullable String unavailableReason,
    String sourceUrl) {
}
