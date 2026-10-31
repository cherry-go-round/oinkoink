package com.oinkoink.domain.judgment.presentation;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.judgment.application.NoticeJudgmentService;
import com.oinkoink.domain.judgment.application.dto.response.NoticeJudgmentResponse;
import com.oinkoink.global.response.ApiResponse;

import jakarta.validation.constraints.Pattern;

/**
 * 공고 판정 결과 조회 API(-176). 02 상단 경로 칩·내 자격 카드가 부른다.
 *
 * <p>판정 상태와 상관없이 200으로 응답하고, 화면은 {@code judgmentStatus}로 분기한다.
 * DB에 없는 공고 버전 id만 404다({@link com.oinkoink.domain.judgment.application.NoticeVersionNotFoundException}, -236).
 * 사용자는 인증이 생기기 전까지 임시로 {@code X-User-Id} 헤더로 받는다.
 */
@RestController
public class NoticeJudgmentController {

    // 공고 버전 id(예: NV-M08-1)와 사용자 id 모양. 사용자 id는 개발용 프로필 파일 이름이 되므로 경로 문자를 막는다
    private static final String ID_PATTERN = "^[A-Za-z0-9_-]{1,64}$";

    private final NoticeJudgmentService noticeJudgmentService;

    public NoticeJudgmentController(NoticeJudgmentService noticeJudgmentService) {
        this.noticeJudgmentService = noticeJudgmentService;
    }

    @GetMapping("/api/notices/{noticeVersionId}/judgment")
    public ApiResponse<NoticeJudgmentResponse> getNoticeJudgment(
        @RequestHeader("X-User-Id") @Pattern(regexp = ID_PATTERN) String userId,
        @PathVariable @Pattern(regexp = ID_PATTERN) String noticeVersionId) {
        return ApiResponse.success(noticeJudgmentService.getNoticeJudgment(userId, noticeVersionId));
    }

}
