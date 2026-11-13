package com.oinkoink.domain.notice.schedule.presentation.api;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

import com.oinkoink.domain.notice.schedule.application.dto.response.NoticeScheduleResponse;
import com.oinkoink.global.response.ApiResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 홈 공고 일정(A21)의 HTTP 계약과 문서. 실행은 {@code HomeScheduleController}가 담당한다. */
@Tag(name = "홈")
public interface HomeScheduleApi {

    @GetMapping("/api/me/home/schedules")
    @Operation(summary = "홈 공고 일정(A21)",
        description = "양 끝 포함 최대 31일. region은 5자리 코드 반복, 생략하면 전국. 내 신청은 지역 무관.")
    ApiResponse<NoticeScheduleResponse> findSchedules(
        @Parameter(hidden = true) @AuthenticationPrincipal Long memberId,
        @RequestParam("from") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam("to") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(name = "region") @Nullable List<String> region,
        @Parameter(description = "true면 조회 범위와 겹치는 기간의 시작·끝 점을 범위 밖이어도 원문 날짜로 낸다. "
            + "한 달 달력(일정 탭)용. 기본 false는 범위 안 점만 낸다")
        @RequestParam(name = "includeOverlapping", defaultValue = "false") boolean includeOverlapping);
}
