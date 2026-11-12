package com.oinkoink.domain.notice.detail.presentation;

import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RestController;

import com.oinkoink.domain.notice.detail.application.DepositConversionService;
import com.oinkoink.domain.notice.detail.application.JeonseEstimateService;
import com.oinkoink.domain.notice.detail.application.NoticeComplexService;
import com.oinkoink.domain.notice.detail.application.NoticeDetailService;
import com.oinkoink.domain.notice.detail.application.NoticeSelectionService;
import com.oinkoink.domain.notice.detail.application.dto.response.DepositConversionResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.JeonseEstimateResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeComplexesResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeStatusResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.SelectionMethodsResponse;
import com.oinkoink.domain.notice.detail.presentation.api.NoticeDetailApi;
import com.oinkoink.domain.notice.schedule.application.dto.response.ScheduleResponse;
import com.oinkoink.global.response.ApiResponse;

/**
 * 공고 상세 공고 정보(A14~A17)·단지 위치(A28)와 선정 방식(A5)의 실행. HTTP 계약과 문서는 {@link NoticeDetailApi}에서 관리한다.
 */
@RestController
public class NoticeDetailController implements NoticeDetailApi {

    private final NoticeDetailService noticeDetailService;
    private final NoticeSelectionService noticeSelectionService;
    private final DepositConversionService conversionService;
    private final JeonseEstimateService jeonseService;
    private final NoticeComplexService complexService;

    public NoticeDetailController(NoticeDetailService noticeDetailService,
        NoticeSelectionService noticeSelectionService,
        DepositConversionService conversionService, JeonseEstimateService jeonseService,
        NoticeComplexService complexService) {
        this.noticeDetailService = noticeDetailService;
        this.noticeSelectionService = noticeSelectionService;
        this.conversionService = conversionService;
        this.jeonseService = jeonseService;
        this.complexService = complexService;
    }

    @Override
    public ApiResponse<JeonseEstimateResponse> getJeonseEstimate(String noticeId, String trackId,
        String regionClass, int householdSize, long jeonseAmount) {
        return ApiResponse.success(jeonseService.getEstimate(noticeId, trackId, regionClass,
            householdSize, jeonseAmount));
    }

    @Override
    public ApiResponse<NoticeStatusResponse> getSummary(String noticeId, @Nullable Long memberId) {
        return ApiResponse.success(noticeDetailService.getStatus(noticeId, memberId));
    }

    @Override
    public ApiResponse<RecruitUnitsResponse> getRecruitUnits(String noticeId, @Nullable String trackId) {
        return ApiResponse.success(noticeDetailService.getRecruitUnits(noticeId, trackId));
    }

    @Override
    public ApiResponse<NoticeComplexesResponse> getComplexes(String noticeId) {
        return ApiResponse.success(complexService.getComplexes(noticeId));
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

    @Override
    public ApiResponse<SelectionMethodsResponse> getSelectionMethods(String noticeId) {
        return ApiResponse.success(noticeSelectionService.getSelectionMethods(noticeId));
    }

    @Override
    public ApiResponse<DepositConversionResponse> getConversion(
        String noticeId, String rentConditionId) {
        return ApiResponse.success(conversionService.getConversion(noticeId, rentConditionId));
    }
}
