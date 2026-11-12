package com.oinkoink.domain.notice.document.application;

import java.time.OffsetDateTime;
import java.util.Optional;

/**
 * 저장된 공고 파일을 잠깐 열 수 있는 주소(A9, -301). 구현은 S3 서명 URL이다.
 */
public interface FileUrlSigner {

    /**
     * @param objectKey 저장소 객체 키({@code notice_document.s3_key})
     * @return 서명한 주소. 서명 설정(버킷·키)이 없어 만들 수 없으면 비어 있다
     */
    Optional<SignedUrl> sign(String objectKey);

    /**
     * @param expiresAt 이 시각이 지나면 주소가 더 열리지 않는다(KST)
     */
    record SignedUrl(String url, OffsetDateTime expiresAt) {
    }
}
