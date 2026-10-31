package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 판정 조회의 실행. HTTP 계약과 문서는 {@link NoticeJudgmentApi}에서 관리한다.
 */
@RestController
public class NoticeJudgmentController implements NoticeJudgmentApi {

    private final NoticeJudgmentService noticeJudgmentService;

    public NoticeJudgmentController(NoticeJudgmentService noticeJudgmentService) {
        this.noticeJudgmentService = noticeJudgmentService;
    }

    @Override
    public ApiResponse<NoticeJudgmentResponse> getNoticeJudgment(String userId, String noticeVersionId) {
        return ApiResponse.success(noticeJudgmentService.getNoticeJudgment(userId, noticeVersionId));
    }
}
