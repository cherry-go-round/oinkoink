package com.oinkoink.domain.notice.search.application;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;

/**
 * 공고 목록 읽기 계약(A11·A14·A20). 읽기만 한다. 결과는 필터·정렬·카드 조립 전의 {@link NoticeCandidate}다.
 */
public interface NoticeListQueryRepository {

    /**
     * 검색 조건에 맞는 공고. 지역·판정 결과 필터와 정렬은 서비스가 한다.
     */
    List<NoticeCandidate> findNotices(NoticeSearchServiceRequest query);

    /** A20 집계에 필요한 게시 상태, 지역과 접수 기간을 읽는다. */
    List<NoticeCountCandidate> findHomeCountCandidates();

    record NoticeCountCandidate(@Nullable LocalDate noticeDate, boolean canceled,
        List<String> regionCodes, boolean nationwide, List<ReceiptPeriod> periods) { }

    /**
     * 공고 하나를 목록 카드와 같은 집계로 읽는다(A14 공고 요약, -299). 접수·호수 값이 목록과 어긋나지 않게 같은 SQL을 쓴다.
     */
    Optional<NoticeCandidate> findNotice(String noticeId);

    /** 지정한 공고들 중 검색 조건에 맞는 카드 자료. 지역·접수 상태는 서비스가 대조한다. */
    List<NoticeCandidate> findNoticesByIds(List<String> noticeIds, NoticeSearchServiceRequest query);

    /**
     * 공통 지역 사전 전체. 지역 코드 순서대로.
     */
    List<NoticeRegionOption> findRegions();

    /**
     * 목록 입력은 지역 이름이다. 정식명·별칭을 코드로 바꾸며 옛 광역명은 해당 옛 시·군·구만 선택한다.
     */
    List<String> findRegionCodes(List<String> names);
}
