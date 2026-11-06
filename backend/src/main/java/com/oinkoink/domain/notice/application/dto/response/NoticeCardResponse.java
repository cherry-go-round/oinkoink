package com.oinkoink.domain.notice.application.dto.response;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.application.dto.response.NoticePageResponse.RegionSummary;

/**
 * 신청 기록 화면(07-3 B8·B9)의 공고 카드. 제목·기관·지역은 A11 목록 카드와 같은 계산이다.
 *
 * @param title 현재 공고 버전 제목. 「[정정공고]」 접두어를 뗀다
 * @param agency 공급기관 코드
 * @param region 지역 요약. 지역을 확인하지 못했으면 null
 * @param noticeDate 공고일. 원문에서 못 찾으면 null(수집일로 채우지 않음)
 */
public record NoticeCardResponse(
    String noticeId,
    String title,
    String agency,
    @Nullable RegionSummary region,
    @Nullable LocalDate noticeDate) {
}
