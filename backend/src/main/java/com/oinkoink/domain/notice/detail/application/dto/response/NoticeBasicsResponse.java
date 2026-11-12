package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.RegionSummary;

/**
 * 공고를 알아보는 기본 정보. 부른 시각에 따라 바뀌지 않는 칸만 담는다(접수 상태처럼 시각에 따라 바뀌는 정보는
 * {@link NoticeStatusResponse}). 신청 기록 입력 정보(B9)가 어느 공고를 기록하는지 보여 줄 때 쓴다. 제목·기관·지역은 A11 목록과
 * 같은 계산이다.
 *
 * @param title 현재 공고 버전 제목. 「[정정공고]」 접두어를 뗀다
 * @param agency 공급기관 코드
 * @param region 지역 요약. 지역을 확인하지 못했으면 null
 * @param noticeDate 공고일. 원문에서 못 찾으면 null(수집일로 채우지 않음)
 */
public record NoticeBasicsResponse(
    String noticeId,
    String title,
    String agency,
    @Nullable RegionSummary region,
    @Nullable LocalDate noticeDate) {
}
