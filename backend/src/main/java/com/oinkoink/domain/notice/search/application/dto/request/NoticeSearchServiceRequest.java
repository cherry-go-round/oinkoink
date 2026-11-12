package com.oinkoink.domain.notice.search.application.dto.request;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 필터 축 안은 OR, 축 사이는 AND다. 빈 목록은 해당 축의 조건 없음이다.
 *
 * @param regions 공개 요청의 지역 이름. 조회 전에 공통 지역 코드로 정규화한다
 * @param statuses 내부 모집 상태. UPCOMING 요청은 BEFORE_RECEIPT·UNKNOWN을 함께 포함한다
 * @param includeClosed 마감 공고도 30일 범위에서 포함할지 여부
 * @param regionUnknown true면 선택 지역 대신 전체 지역 미확인 공고만 조회한다
 */
public record NoticeSearchServiceRequest(
    String keyword,
    List<String> agencies,
    List<String> displayTypes,
    List<String> productKeys,
    List<String> regions,
    List<String> statuses,
    List<String> applicantTypes,
    List<String> results,
    boolean includeClosed,
    int page,
    int size,
    boolean regionUnknown) {

    public NoticeSearchServiceRequest(String keyword, List<String> agencies, List<String> displayTypes,
        List<String> productKeys, List<String> regions, List<String> statuses, List<String> applicantTypes,
        List<String> results, boolean includeClosed, int page) {
        this(keyword, agencies, displayTypes, productKeys, regions, statuses, applicantTypes, results,
            includeClosed, page, 20, false);
    }

    public NoticeSearchServiceRequest withRegions(List<String> codes) {
        return new NoticeSearchServiceRequest(keyword, agencies, displayTypes, productKeys, codes, statuses,
            applicantTypes, results, includeClosed, page, size, regionUnknown);
    }

    public static NoticeSearchServiceRequest empty() {
        return new NoticeSearchServiceRequest("", List.of(), List.of(), List.of(), List.of(), List.of(),
            List.of(), List.of(), false, 0);
    }

    public static List<String> values(@Nullable List<String> values) {
        return values == null ? List.of() : List.copyOf(values);
    }
}
