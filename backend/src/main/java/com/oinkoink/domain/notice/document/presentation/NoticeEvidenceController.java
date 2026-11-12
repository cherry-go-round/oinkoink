package com.oinkoink.domain.notice.document.presentation;

import java.util.Objects;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.detail.application.dto.response.NoticeFloorPlansResponse;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceService;
import com.oinkoink.domain.notice.document.application.NoticeFileService;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.domain.notice.document.application.dto.response.FileAccessResponse;
import com.oinkoink.domain.notice.document.application.dto.response.NoticeFilesResponse;
import com.oinkoink.domain.notice.document.presentation.api.NoticeEvidenceApi;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고 첨부 목록(A10)·평면도(A30)·파일 열기(A9)·공고 근거(A8)의 실행. HTTP 계약과 문서는 {@link NoticeEvidenceApi}에서 관리한다.
 */
@RestController
public class NoticeEvidenceController implements NoticeEvidenceApi {

    private final NoticeFileService noticeFileService;
    private final NoticeEvidenceService noticeEvidenceService;

    public NoticeEvidenceController(NoticeFileService noticeFileService,
        NoticeEvidenceService noticeEvidenceService) {
        this.noticeFileService = noticeFileService;
        this.noticeEvidenceService = noticeEvidenceService;
    }

    @Override
    public ApiResponse<NoticeFilesResponse> getFiles(String noticeId) {
        return ApiResponse.success(noticeFileService.getFiles(noticeId));
    }

    @Override
    public ApiResponse<NoticeFloorPlansResponse> getFloorPlans(String noticeId) {
        return ApiResponse.success(noticeFileService.getFloorPlans(noticeId));
    }

    @Override
    public ApiResponse<FileAccessResponse> getFileAccess(String fileId) {
        return ApiResponse.success(noticeFileService.getFileAccess(fileId));
    }

    /**
     * 대상 종류가 없으면 빈 값으로 넘겨 {@code INVALID_SUBJECT}로 답한다(공통 필수 파라미터 오류 대신).
     */
    @Override
    public ApiResponse<EvidencesResponse> getNoticeEvidences(String noticeId, @Nullable String subjectType,
        @Nullable String subjectId) {
        return ApiResponse.success(noticeEvidenceService.getNoticeEvidences(noticeId,
            Objects.requireNonNullElse(subjectType, ""), subjectId));
    }
}
