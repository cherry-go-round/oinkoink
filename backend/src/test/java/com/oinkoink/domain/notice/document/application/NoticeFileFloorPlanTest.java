package com.oinkoink.domain.notice.document.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse.FloorPlanItem;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.document.application.FileUrlSigner.SignedUrl;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceQueryRepository.NoticeFloorPlan;

/**
 * 공고 평면도 목록(A30, -628): 받은 이미지는 서명 주소를 붙이고, 원문 주소 호스트로 출처 이름을 정한다.
 */
class NoticeFileFloorPlanTest {

    private static final OffsetDateTime EXPIRES_AT = OffsetDateTime.parse("2026-11-10T10:05:00+09:00");

    private final NoticeQueryRepository noticeQuery = mock(NoticeQueryRepository.class);
    private final NoticeEvidenceQueryRepository evidenceQuery = mock(NoticeEvidenceQueryRepository.class);
    private final NoticeFileService service = new NoticeFileService(noticeQuery, evidenceQuery,
        objectKey -> Optional.of(new SignedUrl("https://s3/" + objectKey, EXPIRES_AT)));

    @Test
    void signsDownloadedPlansAndLeavesMissingOnesWithSourceLinkOnly() {
        NoticeVersion version = new NoticeVersion(1L, "N-1", "https://apply.lh.or.kr", 7L, "NV-1", 1, null, 0,
            "COMPLETE", "ACTIVE", "COMPLETE", "COMPLEX");
        when(noticeQuery.findCurrentVersion("N-1")).thenReturn(Optional.of(version));
        when(evidenceQuery.findFloorPlans(7L)).thenReturn(List.of(
            new NoticeFloorPlan("DOC-a", "31A.jpg", "raw/a.jpg",
                "https://apply.lh.or.kr/upload/Files/upload_dec/a.jpg", "31A(청년)", "정선사북 행복주택", 0, "31A"),
            new NoticeFloorPlan("DOC-URL-b", "평면도[16A 대학/청년]", null,
                "https://apply-cdn.gh.or.kr/sb/sr/sr7150/selectAtchImage.do?atchFileSn=8935", "16A", null, null, null)));

        NoticeFloorPlansResponse response = service.getFloorPlans("N-1");

        assertThat(response.floorPlans()).containsExactly(
            new FloorPlanItem("DOC-a", "31A(청년)", "정선사북 행복주택", 0, "31A", "31A.jpg", "LH청약플러스",
                "https://apply.lh.or.kr/upload/Files/upload_dec/a.jpg", "https://s3/raw/a.jpg", EXPIRES_AT),
            new FloorPlanItem("DOC-URL-b", "16A", null, null, null, "평면도[16A 대학/청년]", "GH주택청약센터",
                "https://apply-cdn.gh.or.kr/sb/sr/sr7150/selectAtchImage.do?atchFileSn=8935", null, null));
    }

    @Test
    void unknownNoticeIsNotFound() {
        when(noticeQuery.findCurrentVersion("N-none")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getFloorPlans("N-none")).isInstanceOf(NoticeDetailNotFoundException.class);
    }

    @ParameterizedTest
    @CsvSource({
        "https://www.myhome.go.kr/jfile/preview.do?fileId=F&fileSeq=1, 마이홈포털",
        "https://www.i-sh.co.kr/houseinfo/upload/lease/17A.jpg, SH주택정보",
        "https://apply.gh.or.kr/x.jpg, GH주택청약센터",
        "https://example.org/a.jpg, example.org"
    })
    void namesSourceByHost(String sourceUrl, String sourceName) {
        assertThat(NoticeFileService.findSourceName(sourceUrl)).isEqualTo(sourceName);
    }
}
