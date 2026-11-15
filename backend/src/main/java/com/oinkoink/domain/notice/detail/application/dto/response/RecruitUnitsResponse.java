package com.oinkoink.domain.notice.detail.application.dto.response;

import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 주택 탭 모집단위 목록(A15, -299, 명세 A15).
 *
 * @param trackId 요청한 신청 구분. 주지 않았으면 null
 * @param totalUnitCount 공고 전체 모집단위 수(신청 구분으로 거르기 전)
 * @param units 요청한 신청 구분에 배정이 있는 모집단위. 신청 구분을 주지 않으면 전체
 */
public record RecruitUnitsResponse(
    String noticeId,
    @Nullable String supplyFrame,
    @Nullable String trackId,
    int totalUnitCount,
    List<Unit> units) {

    /**
     * @param recruitGroup 모집 구분. 공고가 모집 구분을 나누지 않았으면(하나뿐이면) null
     * @param regionLabel 시·도, 시·군·구, 구를 이은 소재지. 모르면 null
     * @param houseCount 공급 호수(같은 배정 묶음은 한 번). 배정이 없으면 null
     * @param houseTypes 공급 배정이 있는 주택형(배정 순서, 중복 없음). 찜(F2)이 받는 주택형과 같다(-560). 배정이 없으면 빈 목록
     * @param houseTypeKeys {@code houseTypes}의 주택형 → 저장된 주택형 키(-799). AI가 LH 공급 주택형에 맞춘 것만 있고, 키가
     *     없는 공고(SH·GH·매입)는 빈 맵이다. A17 {@code houseTypeKey}·A30 {@code houseTypeKey}와 비교한다
     * @param areaRange 임대조건 행의 전용면적 범위. 단지형·호별형만, 없으면 null
     * @param depositRange 값 상태 PRESENT인 행의 보증금 범위(원). 단지형·호별형만
     * @param monthlyRentRange 값 상태 PRESENT인 행의 월임대료 범위(원). 단지형·호별형만
     * @param rentStatus 행 값 상태의 대표값. PRESENT가 하나라도 있으면 PRESENT, 아니면 모두 같을 때 그 값,
     *     섞이면 UNVERIFIED. 임대조건 행이 없으면 null
     * @param rentConditional 같은 주택형에 적용 조건이 다른 행이 둘 이상이면 true
     * @param houseListPublic 호별형만. 공고가 주택 목록을 실었으면 true. 다른 형은 null
     * @param supportLimitMax 물색형만. 지원 한도표(원)의 최댓값. 다른 형은 null
     * @param complexIndex 이 모집단위에 이은 기관 단지의 A28 {@code complexes[]} 순번(0부터, -785). LH 공고에서 AI가 적재 때
     *     이은 경우만 있고, 잇지 못했거나 단지 목록이 없는 공고(SH·GH·매입)는 null
     */
    public record Unit(
        String recruitUnitId,
        @Nullable RecruitGroup recruitGroup,
        String unitKind,
        String name,
        @Nullable String regionLabel,
        @Nullable Integer houseCount,
        List<String> houseTypes,
        Map<String, String> houseTypeKeys,
        @Nullable Range<Double> areaRange,
        @Nullable Range<Long> depositRange,
        @Nullable Range<Long> monthlyRentRange,
        @Nullable String rentStatus,
        boolean rentConditional,
        @Nullable Boolean houseListPublic,
        @Nullable Long supportLimitMax,
        @Nullable Integer complexIndex) {
    }

    /**
     * 모집 구분(추출 {@code recruit_group}). A16과 같은 모양이다.
     */
    public record RecruitGroup(String id, String name) {
    }

    public record Range<T extends Comparable<T>>(T min, T max) {
    }
}
