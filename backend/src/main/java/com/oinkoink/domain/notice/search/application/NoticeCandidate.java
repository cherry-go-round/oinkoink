package com.oinkoink.domain.notice.search.application;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.schedule.domain.ReceiptPeriod;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.Region;

/**
 * 한 공고의 현재 버전과 활성 분석 차수를 모은 목록 전용 조회 투영.
 *
 * <p>DB 조회 결과를 목록 필터·정렬·카드 조립에 전달한다. 내부 값의 묶음이며 외부 API 응답 구조를 정의하지 않는다.
 *
 * @param noticeId 외부에 공개하는 공고 식별자
 * @param versionId 외부에 공개하는 현재 버전 식별자. 현재 버전이 연결되지 않았으면 null
 */
public record NoticeCandidate(
    String noticeId,
    @Nullable String versionId,
    String title,
    String agency,
    SupplyClassification supply,
    Publication publication,
    RegionCoverage regionCoverage,
    Recruitment recruitment,
    Analysis analysis) {

    /**
     * 공급유형 매핑에서 함께 조회하는 분류·상품·구조 정보. 매핑되지 않은 값은 null이다.
     *
     * @param displayType 목록의 표시 유형. 법정 유형이 UNMAPPED이면 null
     * @param productKey 기관·법정 유형·상품을 구분하는 공급유형 키
     * @param supplyFrame 공급 구조. 매핑 값이 없으면 현재 버전의 추출 값을 사용한다
     */
    public record SupplyClassification(
        @Nullable String displayType,
        @Nullable String productKey,
        @Nullable String supplyTypeName,
        @Nullable String supplyFrame) {
    }

    /**
     * 공고 이력의 날짜와 현재 버전의 게시 상태.
     *
     * @param firstNoticeDate 최초 버전의 공고일. 정정 여부와 무관한 보조 정렬 기준이며 미확인이면 null
     * @param noticeDate 현재 버전의 공고일. 금액 기준일 표시에도 사용하며 미확인이면 null
     * @param corrected 현재 버전 번호가 1보다 크거나 AI가 정정 글로 표시했으면 true(S15P31A303-368)
     * @param canceled 현재 버전의 게시 상태가 취소이면 true
     */
    public record Publication(
        @Nullable LocalDate firstNoticeDate,
        @Nullable LocalDate noticeDate,
        boolean corrected,
        boolean canceled) {
    }

    /**
     * 현재 모집단위에서 집계한 지역 범위. 전국과 지역 미확인을 구별한다.
     *
     * @param regions 확인된 지역의 합집합
     * @param nationwide 명시적으로 전국인 모집단위가 하나라도 있으면 true
     * @param unknownRegion 지역을 확인하지 못한 모집단위·주택 또는 지역 연결 누락이 있으면 true.
     *     확인된 지역이나 전국 모집단위와 함께 존재할 수 있으므로 전체 공고의 지역 미확인을 뜻하지 않는다
     */
    public record RegionCoverage(
        List<Region> regions,
        boolean nationwide,
        boolean unknownRegion) {
    }

    /**
     * 현재 버전·활성 차수의 모집 방식·일정·대상·임대조건.
     *
     * @param firstCome 공고 제목에서 선착순 모집을 확인했으면 true
     * @param periods 접수 이벤트의 기간. 실제 모집 상태는 조회 시각을 기준으로 계산한다
     * @param applicants 신청 경로별 유형. 같은 유형의 경로가 여러 개일 수 있다
     * @param recruitmentGroups 원문에 명시된 모집 구분 이름
     * @param amounts 공고 기준의 표시용 금액. 개인별 자격·지원 한도를 계산한 값이 아니다
     * @param totalUnits 모집 그룹의 공급 호수 합. 없으면 공유 물량 중복을 뺀 배정 호수 합이며 미확인이면 null
     */
    public record Recruitment(
        boolean firstCome,
        List<ReceiptPeriod> periods,
        List<Applicant> applicants,
        List<String> recruitmentGroups,
        Amounts amounts,
        @Nullable Long totalUnits) {

        public Recruitment(boolean firstCome, List<ReceiptPeriod> periods, List<Applicant> applicants,
            List<String> recruitmentGroups, Amounts amounts) {
            this(firstCome, periods, applicants, recruitmentGroups, amounts, null);
        }
    }

    /**
     * 상품의 판정 지원 여부와 현재 활성 분석 차수의 처리 상태.
     *
     * @param judgmentEnabled 공급유형 매핑에서 판정을 지원하도록 개방했으면 true. 사용자 자격 판정 결과가 아니다
     * @param processingStatus 활성 차수의 처리 상태. 연결된 차수가 없으면 null
     */
    public record Analysis(
        boolean judgmentEnabled,
        @Nullable String processingStatus) {
    }

    /**
     * 신청 경로와 공고에 기재된 신청자 유형의 대응.
     *
     * @param applyTrackId 판정 요약과 연결하는 신청 경로 식별자
     * @param code 청년·신혼부부 등 신청자 유형 코드
     * @param label 해당 신청 경로의 원문 표시명
     */
    public record Applicant(
        String applyTrackId,
        String code,
        String label) {
    }
}
