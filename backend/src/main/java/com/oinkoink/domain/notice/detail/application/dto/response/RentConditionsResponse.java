package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.DepositBreakdown;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.LeaseTerm;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.LookupAxis;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.MarketRateRatio;

/**
 * 주택 상세 임대조건 표(A17, -299, 명세 A17). 현재 공고 버전 기준이다.
 *
 * @param noticeDate 현재 버전의 공고일. 모르면 null
 * @param recruitUnitId 요청한 모집단위. 주지 않았으면 null(공고 단위 행)
 * @param trackId 요청한 신청 구분. 주지 않았으면 null
 * @param rows 적용 대상이 나에게 맞는 행이 위(TRUE → 모름 → FALSE), 그 안은 공고 표 순서
 * @param lookupTables 물색형만 지원 한도·본인 부담·임대료 금리 표. 다른 공급 틀이면 빈 목록
 */
public record RentConditionsResponse(
    String noticeId,
    @Nullable LocalDate noticeDate,
    @Nullable String recruitUnitId,
    @Nullable String trackId,
    @Nullable String supplyFrame,
    List<Row> rows,
    List<LookupTable> lookupTables) {

    /**
     * 임대조건 한 행. 금액은 원 단위 정수이고 공고에 없으면 null이다(0으로 채우지 않음).
     *
     * @param attachKind 붙는 곳 HOUSE_TYPE·HOUSE·RECRUIT_UNIT·NOTICE
     * @param houseTypeKey 저장된 주택형 키(-799). 공고 단위 행은 요청 모집단위가 이어진 단지의 키다. 키가 없으면 null
     * @param house 호별형 주택. 그 밖은 null
     * @param trackId 신청 구분별 금액일 때만
     * @param condition 적용 대상 조건. 전원 대상이면 null
     * @param valueStatus PRESENT·NOT_APPLICABLE·NOT_STATED·INDIVIDUAL_NOTICE·UNVERIFIED
     * @param maxConversion 공고 표의 「최대 전환 시」 금액(증액 끝). 없으면 null
     * @param minConversion 감액 끝 「최대 전환 시」 금액(-755, -754 추출부터). 없으면 null
     * @param units 모집호수. 주택형 배정과 이을 수 없으면 null
     * @param conversionAvailable 이 행에 맞는 보증금 전환 기준이 있고 값 상태가 PRESENT면 true(A18을 열 수 있음)
     */
    public record Row(
        String rentConditionId,
        String attachKind,
        @Nullable String houseType,
        @Nullable String houseTypeKey,
        @Nullable House house,
        @Nullable String trackId,
        @Nullable Condition condition,
        String rentStructure,
        String valueStatus,
        @Nullable Double exclusiveAreaM2,
        @Nullable Long deposit,
        @Nullable Long monthlyRent,
        @Nullable DepositBreakdown depositBreakdown,
        @Nullable MaxConversion maxConversion,
        @Nullable MinConversion minConversion,
        @Nullable Long installmentInitial,
        @Nullable MarketRateRatio marketRateRatio,
        @Nullable LeaseTerm leaseTerm,
        @Nullable Units units,
        LocalDate amountBasisDate,
        @Nullable String amountBasisNote,
        boolean conversionAvailable,
        int evidenceCount) {
    }

    public record House(
        String houseId,
        String address,
        @Nullable String buildingName,
        @Nullable String dong,
        @Nullable String ho) {
    }

    /**
     * @param key 추출 {@code applies_if_key}(예: {@code INCOME=NONE}). FE가 표기로 바꾼다
     * @param appliesToMe 내 판정 기록의 해당 여부 TRUE·FALSE·UNKNOWN. 현재 버전 판정 기록이 없으면 null
     * @param missingFields UNKNOWN일 때 모르는 칸
     */
    public record Condition(String key, @Nullable String appliesToMe, List<MissingField> missingFields) {
    }

    /**
     * 판정에서 모르는 칸 하나. 판정 결과의 모르는 칸(A3)과 같은 모양이다.
     *
     * @param relation 세대원 칸이면 그 세대원의 관계, 본인 칸이면 null
     */
    public record MissingField(String field, @Nullable String relation) {
    }

    public record MaxConversion(@Nullable Long deposit, @Nullable Long monthlyRent) {
    }

    public record MinConversion(@Nullable Long deposit, @Nullable Long monthlyRent) {
    }

    /**
     * @param track 요청 신청 구분의 공급 호수. 신청 구분을 주지 않았으면 null
     * @param total 이 주택형 전체(같은 배정 묶음은 한 번)
     */
    public record Units(@Nullable Integer track, int total) {
    }

    /**
     * @param tableKind SUPPORT_LIMIT·SELF_PAYMENT·LEASE_INTEREST_RATE
     * @param cells 셀 키는 축 값을 축 순서대로 {@code |}로 이은 것(추출 그대로)
     */
    public record LookupTable(
        String tableKind,
        String sourceLabel,
        List<LookupAxis> axes,
        Map<String, Object> cells,
        String unit,
        int evidenceCount) {
    }
}
