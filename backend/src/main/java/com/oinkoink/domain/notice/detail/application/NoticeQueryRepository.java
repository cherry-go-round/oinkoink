package com.oinkoink.domain.notice.detail.application;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.domain.DepositConversionRule;
import com.oinkoink.domain.notice.detail.domain.JeonseTable;
import com.oinkoink.domain.notice.schedule.domain.ScheduleAppliesIf;

/**
 * 공고 상세(A14~A17, -299)가 쓰는 ai 스키마 읽기 계약. 읽기만 한다.
 *
 * <p>공고 버전·규칙 차수를 받아 그 차수의 추출 행을 읽는다. 어느 버전을 쓸지는 호출하는 쪽이 정한다
 * ({@link #findCurrentVersion}·{@link #findVersion}). 판정 규칙(rule·selection_method·household_scope)은 읽지
 * 않는다. 판정은 Python이 한다. 판정용 최소 조회는 {@link NoticeTrackQueryRepository}(-355)다.
 *
 * <p>id 칸은 모두 추출 계약의 문자열 id다(내부 BIGINT가 아님).
 */
public interface NoticeQueryRepository {

    List<JeonseTable> findJeonseTables(long noticeVersionId, int ruleRevision);

    List<RentCondition> findJeonseRentConditions(long noticeVersionId, int ruleRevision, String region);

    Optional<String> findJeonseTrackKey(long noticeVersionId, int ruleRevision, String trackId);

    int countJeonseEvidence(long noticeVersionId, int ruleRevision, String rentConditionId, List<String> tableIds);

    /** 현재 차수의 전환 규칙 전체. */
    List<DepositConversionRule> findConversionRules(
        long noticeVersionId, int ruleRevision);


    /**
     * 공고의 현재 버전({@code notice.current_notice_version_id}, 비어 있으면 버전 번호가 가장 큰 버전).
     *
     * @param noticeId 추출 계약의 공고 id({@code notice.service_notice_id})
     */
    Optional<NoticeVersion> findCurrentVersion(String noticeId);

    /**
     * 특정 공고 버전(이전 버전 근거·정정 이력용).
     */
    Optional<NoticeVersion> findVersion(long noticeVersionId);

    /**
     * 「공고 원문 보기」로 열 현재 버전 공고문: {@code document_kind = NOTICE}이고 파일을 받은 문서 id.
     * 원래 PDF가 먼저이고, 없으면 보기용 PDF({@code payload_json.converted_s3_key}, -523)가 있는 HWP·HWPX다(-552).
     */
    Optional<String> findNoticeFileId(long noticeVersionId);

    List<RecruitUnit> findRecruitUnits(long noticeVersionId, int ruleRevision);

    /**
     * 차수의 모집단위 이름표({@code recruitment_unit.natural_key}, 「이름|시·군·구」). 재추출·정정 뒤에도 같은 단지를 다시 찾는
     * 키라 회원의 찜이 단지를 가리킬 때 쓴다(-534, ADR 0021). 추출 모집단위 id는 차수마다 다른 단지를 가리킬 수 있다.
     *
     * @return 추출 모집단위 id → 이름표. 같은 차수 안에서 이름표는 겹치지 않는다(추출이 같은 이름표를 합친다)
     */
    Map<String, String> findRecruitUnitKeys(long noticeVersionId, int ruleRevision);

    List<Allocation> findAllocations(long noticeVersionId, int ruleRevision);

    /**
     * 배정 행에 이은 주택형 키(-784 {@code house_type_complex_link}, -799). 한 배정 행이 여러 단지에 이어져 키가 서로 다르면
     * 그 행은 뺀다. LH 공고만 있고, 키가 없는 공고(SH·GH·매입)는 빈 목록이다.
     */
    List<AllocationHouseTypeKey> findAllocationHouseTypeKeys(long noticeVersionId, int ruleRevision);

    /**
     * 임대조건 행에 이은 주택형 키(-799). 공고 단위 행은 그 주택형이 있는 단지마다 이어져 있다.
     *
     * @return 추출 임대조건 id → (A28 단지 순번 {@code complex_order} → 키). 이은 키가 없는 행은 없다
     */
    Map<String, Map<Integer, String>> findRentHouseTypeKeys(long noticeVersionId, int ruleRevision);

    /**
     * 공고 기재 순서({@code source_order})대로.
     */
    List<ScheduleItem> findSchedule(long noticeVersionId, int ruleRevision);

    /**
     * 적재 순서(공고 표 순서)대로.
     */
    List<RentCondition> findRentConditions(long noticeVersionId, int ruleRevision);

    /**
     * 차수의 보조 객체({@code notice_revision.supporting_objects_json}) 중 화면에 쓰는 것.
     */
    SupportingObjects findSupportingObjects(long noticeVersionId, int ruleRevision);

    /**
     * 차수의 선정 방식(보조 객체 {@code selection_method}, 신청 구분당 1행). 추출 순서대로(A5 -357).
     */
    List<SelectionMethod> findSelectionMethods(long noticeVersionId, int ruleRevision);

    /**
     * 순위를 주는 규칙({@code effect.kind = ASSIGN_RANK})의 표시 칸. 조건식은 읽지 않는다(판정은 Python, A5 -357).
     * 공고 기재 순서({@code source_order})대로.
     */
    List<RankRule> findRankRules(long noticeVersionId, int ruleRevision);

    /**
     * 객체별 근거 조항 수({@code evidence_link}).
     *
     * @param ownerKind 추출 계약 객체 이름(예: {@code rent_condition})
     * @return 객체 id → 근거 수. 근거가 없는 객체는 빠진다
     */
    Map<String, Integer> countEvidence(long noticeVersionId, int ruleRevision, String ownerKind);

    /**
     * @param noticeId 공고 내부 id
     * @param serviceNoticeId 추출 계약의 공고 id
     * @param sourceUrl 기관 게시글 주소({@code notice.source_url})
     * @param noticeDate 원문에서 못 찾으면 null(수집일로 채우지 않음)
     * @param ruleRevision 공개한 규칙 차수. 아직 공개한 분석 결과가 없으면 null이고, 이때 추출 행은 읽지 않는다
     * @param processingStatus 지금 차수(없으면 가장 최근 차수)의 처리 상태 COMPLETE·PARTIALLY_UNRESOLVED·FAILED.
     *     처리 기록이 없으면 null
     * @param supplyFrame 공급 틀 COMPLEX·UNIT·SEARCH({@code supply_type_mapping.supply_frame}). 미매핑이면 null
     * @param revision AI가 정정 글로 표시한 버전({@code payload_json.is_revision}). 원공고를 못 찾은 정정 글은
     *     버전 번호가 1이어도 true다(S15P31A303-368)
     */
    record NoticeVersion(
        long noticeId,
        String serviceNoticeId,
        String sourceUrl,
        long noticeVersionId,
        String sourceNoticeVersionId,
        int versionNo,
        @Nullable LocalDate noticeDate,
        @Nullable Integer ruleRevision,
        String collectStatus,
        String postStatus,
        @Nullable String processingStatus,
        @Nullable String supplyFrame,
        boolean revision) {

        /** 정정 표시가 없는 버전(정정 여부는 버전 번호로만 정한다). */
        public NoticeVersion(long noticeId, String serviceNoticeId, String sourceUrl, long noticeVersionId,
            String sourceNoticeVersionId, int versionNo, @Nullable LocalDate noticeDate,
            @Nullable Integer ruleRevision, String collectStatus, String postStatus,
            @Nullable String processingStatus, @Nullable String supplyFrame) {
            this(noticeId, serviceNoticeId, sourceUrl, noticeVersionId, sourceNoticeVersionId, versionNo,
                noticeDate, ruleRevision, collectStatus, postStatus, processingStatus, supplyFrame, false);
        }

        /** 정정 공고인지. 이전 버전이 있거나 AI가 정정 글로 표시했다. */
        public boolean corrected() {
            return versionNo > 1 || revision;
        }
    }

    /**
     * 모집단위(단지·주택군·지역).
     *
     * @param houses 호별형 주택. 공고가 주택 목록을 싣지 않았으면 빈 목록
     * @param complexIndex AI가 적재 때 이은 기관 단지(-784 {@code recruitment_unit_complex_link})의 A28 목록 순번
     *     ({@code notice_complex.complex_order}, 0부터). 잇지 못했으면 null
     */
    record RecruitUnit(
        String recruitUnitId,
        String name,
        String unitKind,
        @Nullable String recruitGroupId,
        Address address,
        List<House> houses,
        @Nullable Integer complexIndex) {
    }

    /**
     * 모집단위 소재지. 지역 모집단위(물색형)는 모두 null일 수 있다.
     *
     * @param gu 자치구. 서울처럼 시·군·구와 같은 값이 올 수 있다
     */
    record Address(@Nullable String sido, @Nullable String sigungu, @Nullable String gu) {
    }

    /**
     * 호별형 주택({@code recruitment_unit.houses_json}).
     */
    record House(
        String houseId,
        String address,
        @Nullable String buildingName,
        @Nullable String dong,
        @Nullable String ho,
        @Nullable Double exclusiveAreaM2) {
    }

    /**
     * 공급 배정 한 행.
     *
     * @param recruitUnitId 공고 단위 배정(물색형 등)이면 null
     * @param houseType 주택형 원문. 임대조건 행의 주택형과 같은 문자열일 때만 이어 본다
     * @param allocationGroupId 여러 신청 구분이 같은 물량을 나눠 쓰면 같은 값. 그 묶음의 호수는 한 번만 센다
     */
    record Allocation(
        String trackId,
        @Nullable String recruitUnitId,
        String houseType,
        int units,
        @Nullable String allocationGroupId) {
    }

    /**
     * 배정 행 하나의 주택형 키.
     *
     * @param recruitUnitId 공고 단위 배정이면 null
     * @param houseType 배정 주택형 원문({@link Allocation#houseType()})
     * @param houseTypeKey AI가 LH 공급 주택형에 맞춰 저장한 키(「16AS (주거약자)」 → {@code 16AS}). 비교는
     *     {@code HouseTypeKeyRule}
     */
    record AllocationHouseTypeKey(@Nullable String recruitUnitId, String houseType, String houseTypeKey) {
    }

    /**
     * 일정 한 행. 날짜·시각은 원문에 있을 때만 있다.
     *
     * @param trackId 신청 구분 일정이면 그 id, 공고 공통이면 null
     * @param dateStatus FIXED·TBD·INDIVIDUAL_NOTICE
     * @param sourceText 날짜 칸에 날짜 대신 적힌 원문(「2027. 2월 ~ 3월 예정」, 「개별 안내」). 없으면 null
     * @param appliesIf 이 일정이 해당하는 대상(신청 방법·순위 등, -617). 모두에게 같은 일정이면 빈 목록
     */
    record ScheduleItem(
        String scheduleItemId,
        String event,
        @Nullable String trackId,
        @Nullable String recruitGroupId,
        String dateStatus,
        @Nullable LocalDate startDate,
        @Nullable LocalTime startTime,
        @Nullable LocalDate endDate,
        @Nullable LocalTime endTime,
        String sourceLabel,
        @Nullable String sourceText,
        List<ScheduleAppliesIf> appliesIf) {

        /** 날짜 대신 적힌 원문이 없고 모두에게 같은 일정({@code sourceText}가 null, {@code appliesIf}가 빈 목록). */
        public ScheduleItem(
            String scheduleItemId,
            String event,
            @Nullable String trackId,
            @Nullable String recruitGroupId,
            String dateStatus,
            @Nullable LocalDate startDate,
            @Nullable LocalTime startTime,
            @Nullable LocalDate endDate,
            @Nullable LocalTime endTime,
            String sourceLabel) {
            this(
                scheduleItemId,
                event,
                trackId,
                recruitGroupId,
                dateStatus,
                startDate,
                startTime,
                endDate,
                endTime,
                sourceLabel,
                null,
                List.of());
        }
    }

    /**
     * 임대조건 한 행({@code rental_terms}, 추출 {@code rent_condition}).
     *
     * @param appliesIfKey 적용 대상 조건 키(예: {@code INCOME=NONE}). 전원 대상이면 {@code ALL}
     */
    record RentCondition(
        String rentConditionId,
        RentAttachment attachment,
        String appliesIfKey,
        RentAmounts amounts,
        LocalDate amountBasisDate,
        @Nullable String amountBasisNote) {
    }

    /**
     * 임대조건 행이 붙는 곳.
     *
     * @param attachKind HOUSE_TYPE·HOUSE·RECRUIT_UNIT·NOTICE
     * @param recruitUnitId NOTICE면 null
     * @param houseType 단지형 주택형 원문. 그 밖은 null일 수 있다
     * @param houseId 호별형 주택 id. 그 밖은 null
     * @param trackId 신청 구분별 금액일 때만. 아니면 null
     */
    record RentAttachment(
        String attachKind,
        @Nullable String recruitUnitId,
        @Nullable String houseType,
        @Nullable String houseId,
        @Nullable String trackId) {
    }

    /**
     * 임대조건 금액. 금액은 원 단위 정수이고 공고에 없으면 null이다(0으로 채우지 않음).
     *
     * @param valueStatus 값 상태 PRESENT·NOT_APPLICABLE·NOT_STATED·INDIVIDUAL_NOTICE·UNVERIFIED
     * @param maxConversionDeposit 공고 표의 「최대 전환 시」 보증금(증액 끝). -754 전 추출은 감액 끝이 섞여 있다
     * @param maxConversionRent 공고 표의 「최대 전환 시」 월임대료(증액 끝)
     * @param minConversionDeposit 감액 끝 보증금(-754 추출부터). 없으면 null
     * @param minConversionRent 감액 끝 월임대료(-754 추출부터). 없으면 null
     */
    record RentAmounts(
        String rentStructure,
        String valueStatus,
        @Nullable Double exclusiveAreaM2,
        @Nullable Long deposit,
        @Nullable Long monthlyRent,
        @Nullable DepositBreakdown depositBreakdown,
        @Nullable Long maxConversionDeposit,
        @Nullable Long maxConversionRent,
        @Nullable Long minConversionDeposit,
        @Nullable Long minConversionRent,
        @Nullable Long installmentInitial,
        @Nullable MarketRateRatio marketRateRatio,
        @Nullable LeaseTerm leaseTerm) {
    }

    record DepositBreakdown(long downPayment, long balance) {
    }

    /**
     * @param sourceText 원문(예: 「시중 시세 40~50%」)
     */
    record MarketRateRatio(double min, double max, String sourceText) {
    }

    record LeaseTerm(
        @Nullable Integer initialYears,
        @Nullable Integer renewals,
        @Nullable Integer maxYears,
        @Nullable String note) {
    }

    /**
     * @param lookupTables 화면 표시용 기준표(지원 한도·본인 부담·임대료 금리)만. 판정용 소득·자산 기준표는 뺀다
     * @param conversionTargets 보증금 전환 기준이 적용되는 곳. 기준이 없는 공고면 빈 목록
     */
    record SupportingObjects(
        List<RecruitGroup> recruitGroups,
        List<LookupTable> lookupTables,
        List<ConversionTarget> conversionTargets) {
    }

    record RecruitGroup(String recruitGroupId, String name) {
    }

    /**
     * @param cells 셀 키는 축 값을 축 순서대로 {@code |}로 이은 것(추출 계약 그대로)
     * @param evidenceCount 근거 조항 수
     */
    record LookupTable(
        String lookupTableId,
        String tableKind,
        String sourceLabel,
        List<LookupAxis> axes,
        Map<String, Object> cells,
        String unit,
        int evidenceCount) {
    }

    record LookupAxis(String name, List<Object> values) {
    }

    /**
     * 전환 기준 {@code applies_to}.
     *
     * @param kind NOTICE·RECRUIT_UNIT·HOUSE_TYPE
     * @param ref kind에 따라 공고 버전 id·모집단위 id·주택형
     */
    record ConversionTarget(String kind, String ref) {
    }

    /**
     * 선정 방식 한 행(추출 {@code selection_method}).
     *
     * @param steps 선정 단계 코드. 추출 순서 그대로
     * @param tieBreaker 동점 처리 원문
     * @param priorityRatio 우선공급 비율(%)
     * @param shortfallTransferTrackId 미달 물량 전환 대상 신청 구분 id. 추출이 채우기 전에는 null
     * @param waitlistValidity 예비입주자 유지기간. 공고에 없으면 null
     * @param evidenceClauseIds 근거 조항 id(A5 근거 수, A8 근거)
     */
    record SelectionMethod(
        String trackId,
        List<String> steps,
        @Nullable String tieBreaker,
        @Nullable Double priorityRatio,
        @Nullable String shortfallTransferTrackId,
        @Nullable WaitlistValidity waitlistValidity,
        List<String> evidenceClauseIds) {
    }

    /**
     * 예비자 유지기간. 공고가 「별도 유효기간 없음·영구」라고 하면 {@code noLimit}이고 나머지는 null이다(-497).
     *
     * @param value 유지기간 값. {@code noLimit}이면 null
     * @param unit DAYS·WEEKS·MONTHS·YEARS. {@code noLimit}이면 null
     * @param startEvent 기간 시작 시점. 일정 이벤트 코드와 같다. {@code noLimit}이면 null
     * @param noLimit 유지기간이 따로 없음(영구)
     */
    record WaitlistValidity(@Nullable Integer value, @Nullable String unit, @Nullable String startEvent,
        boolean noLimit) {
    }

    /**
     * 순위를 주는 규칙의 표시 칸.
     *
     * @param trackId 규칙이 속한 신청 구분. 공고 공통 규칙이면 null
     * @param rank 주는 순위({@code effect.value})
     * @param conditionId 추출 계약의 규칙 id({@code source_rule_id}). 판정 응답·A3의 {@code conditionId}와 같다
     * @param itemCode 대상 항목 코드. 판정 엔진과 같은 규칙으로 정한다({@code topic_code}, 없으면 {@code natural_key}의
     *     마지막 조각)
     * @param sourceLabel 원문 표기
     * @param subjectLabel 규칙 대상 이름({@code subject_label}, 예: 「장애인(소득·자산 충족)」). 원문 표기가 번호뿐일 때
     *     쓴다. 없으면 null
     * @param residenceRegions 조건식의 거주지({@code residence_sido}·{@code residence_sigungu}) 지역 이름. 원문 순서이며
     *     거주지 조건이 없거나 {@code not} 안에만 있으면 빈 목록
     * @param residenceExcluded 거주지 조건이 {@code not} 안에 있는지(「그 밖의 지역」 규칙)
     */
    record RankRule(@Nullable String trackId, int rank, String conditionId, String itemCode, String sourceLabel,
        @Nullable String subjectLabel,
        List<String> residenceRegions, boolean residenceExcluded) {
    }
}
