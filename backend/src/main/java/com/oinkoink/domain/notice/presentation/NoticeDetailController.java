package com.oinkoink.domain.notice.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.application.NoticeDetailService;
import com.oinkoink.domain.notice.application.NoticeSummaryResponse;
import com.oinkoink.domain.notice.application.RecruitUnitsResponse;
import com.oinkoink.domain.notice.application.RentConditionsResponse;
import com.oinkoink.domain.notice.application.ScheduleResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고 상세 공고 정보(A14~A17)의 실행. HTTP 계약과 문서는 {@link NoticeDetailApi}에서 관리한다.
 */
@RestController
public class NoticeDetailController implements NoticeDetailApi {

    private final NoticeDetailService noticeDetailService;

    public NoticeDetailController(NoticeDetailService noticeDetailService) {
        this.noticeDetailService = noticeDetailService;
    }

    @Override
    public ApiResponse<NoticeSummaryResponse> getSummary(String noticeId) {
        return ApiResponse.success(noticeDetailService.getSummary(noticeId));
    }

    @Override
    public ApiResponse<RecruitUnitsResponse> getRecruitUnits(String noticeId, @Nullable String trackId) {
        return ApiResponse.success(noticeDetailService.getRecruitUnits(noticeId, trackId));
    }

    @Override
    public ApiResponse<ScheduleResponse> getSchedule(String noticeId, @Nullable String trackId) {
        return ApiResponse.success(noticeDetailService.getSchedule(noticeId, trackId));
    }

    @Override
    public ApiResponse<RentConditionsResponse> getRentConditions(Long memberId, String noticeId,
        @Nullable String recruitUnitId, @Nullable String trackId) {
        return ApiResponse.success(noticeDetailService.getRentConditions(memberId, noticeId, recruitUnitId, trackId));
    }
}
