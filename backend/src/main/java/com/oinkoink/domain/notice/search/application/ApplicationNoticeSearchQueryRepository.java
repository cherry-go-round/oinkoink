package com.oinkoink.domain.notice.search.application;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;

/**
 * 신청 기록용 공고 검색 계약(B8 -406). A11과 달리 마감·취소 공고도 기간 제한 없이 읽는다. 읽기만 한다.
 *
 * <p>검색 대상은 모든 공고 버전 제목, 공급기관 코드·정식 이름, 현재 버전 모집단위의 지역명·별칭이다.
 * 제목·공고일·취소·지역은 A11({@link NoticeListQueryRepository})과 같은 식으로 현재 버전에서 읽는다.
 */
public interface ApplicationNoticeSearchQueryRepository {

    /**
     * 공고일 최신순(모르면 맨 뒤, 같으면 공고 내부 id 역순)으로 한 페이지를 읽는다.
     *
     * @param keyword 앞뒤 공백을 지운 검색어. {@code %}·{@code _}·{@code \}는 글자로 찾는다
     */
    SearchResult findNotices(String keyword, int page, int size);

    /**
     * @param totalCount 페이지와 무관한 전체 일치 공고 수
     */
    record SearchResult(List<Row> rows, long totalCount) {
    }

    /**
     * 검색된 공고 한 건. 현재 버전이 없으면 제목은 공고 제목이고 날짜·취소·지역은 비어 있다.
     *
     * @param noticeId 공고 내부 id. 신청 기록 수를 셀 때 쓴다
     * @param serviceNoticeId 추출 계약의 공고 id(응답 noticeId)
     * @param title 현재 버전 제목. 「[정정공고]」 접두어는 아직 떼지 않았다
     * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾았으면 null
     * @param canceled 현재 버전의 게시 상태가 취소이면 true
     * @param regions 현재 버전 모집단위의 지역. 모르면 빈 목록
     * @param nationwide 모집단위 중 하나라도 전국이면 true
     */
    record Row(
        long noticeId,
        String serviceNoticeId,
        String title,
        String agency,
        @Nullable LocalDate noticeDate,
        boolean canceled,
        List<Region> regions,
        boolean nationwide) {
    }
}
