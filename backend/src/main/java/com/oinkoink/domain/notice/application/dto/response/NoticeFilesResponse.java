package com.oinkoink.domain.notice.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고 첨부 목록(A10, -301, 명세 A10). 현재 공고 버전의 문서를 기관 첨부 순서대로 내린다.
 *
 * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾으면 null
 */
public record NoticeFilesResponse(String noticeId, @Nullable LocalDate noticeDate, List<FileItem> files) {

    /**
     * @param fileId 문서 id. A9에 넘긴다. A7·A8 {@code document.fileId}와 같다
     * @param categoryLabel 기관 분류 라벨 원문. 없으면 null
     * @param openAction PDF_VIEWER·DOWNLOAD·EXTERNAL_LINK
     * @param sourceUrl 기관 원문 주소
     * @param originalFile 뷰어용 파일의 원본(HWP→PDF 변환 등). 변환이 아직 없어 늘 null
     */
    public record FileItem(
        String fileId,
        String kind,
        String format,
        @Nullable String categoryLabel,
        String fileName,
        String openAction,
        String sourceUrl,
        @Nullable OriginalFile originalFile) {
    }

    public record OriginalFile(String fileId, String format, String openAction, String sourceUrl) {
    }
}
