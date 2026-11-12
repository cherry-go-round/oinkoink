package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.RegionSummary;

/**
 * 신청 기록용 공고 검색 결과(B8 -406). 마감·취소 공고도 들어 있고 공고일 최신순이다.
 *
 * @param page 0부터 시작하는 페이지 번호
 * @param totalCount 페이지와 무관한 전체 일치 공고 수(화면 「검색 결과 n건」)
 */
public record ApplicationNoticeSearchResponse(
    int page,
    int size,
    boolean hasNext,
    long totalCount,
    List<Item> items) {

    /**
     * 공고당 한 장, 현재 공고 버전 기준.
     *
     * @param noticeId 추출 계약의 공고 id. B9·B10에 넘긴다
     * @param title 현재 버전 제목에서 「[정정공고]」 접두어를 뗀 것
     * @param agency 공급기관 코드
     * @param region A11 카드와 같은 지역 요약. 지역을 모르면 null
     * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾았으면 null(수집일로 채우지 않음)
     * @param canceled 취소공고. 기록은 막지 않는다
     * @param recordedCount 이 회원이 이 공고에 남긴 신청 기록 수. 종료 목록으로 옮긴(is_completed) 기록도 센다
     */
    public record Item(
        String noticeId,
        String title,
        String agency,
        @Nullable RegionSummary region,
        @Nullable LocalDate noticeDate,
        boolean canceled,
        int recordedCount) {
    }
}
