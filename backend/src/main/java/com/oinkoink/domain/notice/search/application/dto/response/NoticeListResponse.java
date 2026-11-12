package com.oinkoink.domain.notice.search.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.schedule.domain.ReceiptStatus;
import com.oinkoink.domain.notice.search.application.NoticeJudgmentPort.Judgment;

/**
 * 공고 탐색 목록의 내부 조립 자료. 공개 HTTP 계약은 {@link NoticePageResponse}다.
 *
 * @param page 0부터 시작하는 페이지 번호
 * @param unknownRegionCount 지역·결과 필터 적용 전, 나머지 조건에 맞는 지역 미확인 공고 수
 * @param judgmentAvailability 목록 판정 제공 상태(NOT_EVALUATED·AVAILABLE·PARTIAL·FAILED)
 * @param resultFilterEnabled 판정 결과 필터를 사용할 수 있는지 여부
 * @param judgmentMessage 판정 조회 실패·프로필 미등록 안내 문구. 안내가 없으면 null
 */
public record NoticeListResponse(
    List<NoticeItem> items,
    int page,
    int size,
    long totalElements,
    boolean hasNext,
    long unknownRegionCount,
    String judgmentAvailability,
    boolean resultFilterEnabled,
    @Nullable String judgmentMessage,
    FilterContext filterContext) {

    /** 목록에서 상세 화면으로 전달할 지역·신청자 유형 필터 선택값. */
    public record FilterContext(List<String> regions, List<String> applicantTypes) {
    }

    /**
     * 공고 하나를 현재 버전 기준으로 목록 계산 규칙에 맞춰 펼친 항목.
     *
     * @param noticeVersionId 현재 버전이 연결되지 않았으면 null
     * @param regionSummary "강남구 외 24곳" 등 지역 요약 문구
     * @param dDay 모집 상태에 따른 접수 시작일 또는 종료일까지 남은 일수. 일정 미확인이면 null
     * @param applicantTypes 공고 전체 신청 경로에서 유형별로 합친 칩
     * @param noticeDate 현재 버전의 공고일. 금액 기준일 표시에도 사용한다
     * @param amountBasisLabel 금액 표시의 기준 문구("공고일 기준")
     * @param judgment 사용자별 대표 판정과 신청 경로별 요약. 판정을 요청하지 않았으면 null
     * @param processingStatus 현재 활성 분석 차수의 처리 상태. 연결된 차수가 없으면 null
     */
    public record NoticeItem(
        String noticeId,
        @Nullable String noticeVersionId,
        String title,
        String agency,
        @Nullable String displayType,
        @Nullable String productKey,
        @Nullable String supplyTypeName,
        @Nullable String supplyFrame,
        String regionSummary,
        List<Region> regions,
        ReceiptStatus receipt,
        @Nullable Long dDay,
        List<String> badges,
        List<ApplicantChip> applicantTypes,
        List<String> recruitmentGroups,
        Amounts amounts,
        @Nullable LocalDate noticeDate,
        @Nullable String amountBasisLabel,
        @Nullable Judgment judgment,
        @Nullable String processingStatus,
        ListingDetails details) {
    }

    /** 공개 목록 계약에 전달할 원문 일정과 공급 호수. */
    public record ListingDetails(List<ReceiptPeriod> periods, @Nullable Long totalUnits) {
    }

    /** 공통 지역 사전의 5자리 코드와 지역명. 시·도 전체면 district는 null. */
    public record Region(String code, String province, @Nullable String district) {
    }

    /**
     * 신청자 유형 칩. 필터 선택과 사용자 해당 여부는 별개다.
     *
     * @param selected 요청의 신청자 유형 필터에 포함되었으면 true
     * @param matchesUser 같은 유형의 경로 중 하나라도 MATCH면 true, 모두 NO_MATCH면 false.
     *     정보 부족·판정 없음·식별 상태 누락이면 null. 지원 가능 여부를 뜻하지 않는다
     */
    public record ApplicantChip(
        String code,
        String label,
        boolean selected,
        @Nullable Boolean matchesUser) {
    }

    /**
     * 공고의 임대조건 금액 범위(원). 추출하지 못한 금액은 0 대신 null이다.
     *
     * @param maximumSupport 공고 기준표의 최대 지원 한도. 개인별 지원 한도는 계산하지 않는다
     */
    public record Amounts(
        @Nullable Long minimumDeposit,
        @Nullable Long maximumDeposit,
        @Nullable Long minimumMonthlyRent,
        @Nullable Long maximumMonthlyRent,
        List<AmountNote> notes,
        @Nullable Long maximumSupport) {

        public Amounts(@Nullable Long minimumDeposit, @Nullable Long maximumDeposit,
            @Nullable Long minimumMonthlyRent, @Nullable Long maximumMonthlyRent) {
            this(minimumDeposit, maximumDeposit, minimumMonthlyRent, maximumMonthlyRent, List.of(), null);
        }
    }

    /** 금액만으로 표현할 수 없는 임대조건 구조·값 상태·시세 기준·원문 메모. */
    public record AmountNote(
        @Nullable String rentStructure,
        @Nullable String valueStatus,
        @Nullable String marketRateLabel,
        @Nullable String basisNote) {
    }
}
