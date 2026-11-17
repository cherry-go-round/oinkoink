package com.oinkoink.domain.notice.detail.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.Allocation;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.AllocationHouseTypeKey;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ConversionTarget;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RecruitUnit;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentAttachment;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RentCondition;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.SupportingObjects;
import com.oinkoink.domain.notice.detail.application.RentApplicabilityPort.Applicability;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeBasicsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.NoticeStatusResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.Range;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.RecruitGroup;
import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.Unit;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Condition;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.House;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.LookupTable;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MaxConversion;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.MinConversion;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Row;
import com.oinkoink.domain.notice.detail.application.dto.response.RentConditionsResponse.Units;
import com.oinkoink.domain.notice.detail.application.exception.NoticeDetailNotFoundException;
import com.oinkoink.domain.notice.schedule.application.dto.response.ScheduleResponse;
import com.oinkoink.domain.notice.search.application.NoticeListService;
import com.oinkoink.domain.notice.search.application.NoticePageAssembler;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse.NoticeItem;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.DateTime;

/**
 * 공고 상세 공고 정보(A14 요약·A15 모집단위·A16 일정·A17 임대조건, -299). 항상 현재 공고 버전 기준이고, 판정이
 * 실패·미지원이어도 공고 데이터는 그대로 내린다. 화면 문장은 FE가 만든다(코드·값만).
 *
 * <p>공개한 규칙 차수가 아직 없으면(분석 전) 공고 칸만 있고 모집단위·일정·임대조건은 빈 목록이다.
 */
@Service
public class NoticeDetailService {

    private static final DateTimeFormatter HOUR_MINUTE = DateTimeFormatter.ofPattern("HH:mm");
    private static final String SEARCH = "SEARCH";
    private static final String UNIT = "UNIT";
    private static final String PRESENT = "PRESENT";
    private static final String EVERYONE = "ALL";

    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeListService noticeListService;
    private final RentApplicabilityPort rentApplicabilityPort;
    private final Clock clock;
    private final NoticeBookmarkRepository bookmarkRepository;

    public NoticeDetailService(NoticeQueryRepository noticeQueryRepository, NoticeListService noticeListService,
        RentApplicabilityPort rentApplicabilityPort, Clock clock, NoticeBookmarkRepository bookmarkRepository) {
        this.noticeQueryRepository = noticeQueryRepository;
        this.noticeListService = noticeListService;
        this.rentApplicabilityPort = rentApplicabilityPort;
        this.clock = clock;
        this.bookmarkRepository = bookmarkRepository;
    }

    /**
     * A14 공고의 현재 상황. 접수 정보·제목·유형·호수·취소·정정은 A11 목록과 같은 계산(-353 목록 조회)을 쓴다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeStatusResponse getStatus(String noticeId) {
        return getStatus(noticeId, null);
    }

    public NoticeStatusResponse getStatus(String noticeId, @Nullable Long memberId) {
        NoticeVersion version = findCurrentVersion(noticeId);
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        NoticeItem item = noticeListService.findNoticeItem(noticeId, asOf.toLocalDateTime())
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        return new NoticeStatusResponse(
            asOf,
            noticeId,
            version.noticeDate(),
            item.title(),
            item.agency(),
            item.displayType(),
            item.supplyTypeName(),
            version.supplyFrame(),
            item.details().totalUnits(),
            NoticePageAssembler.receipt(item, asOf.toLocalDateTime()),
            item.badges().contains("CANCELED"),
            item.badges().contains("CORRECTED"),
            memberId != null && bookmarkRepository.findBookmarkedNoticeIds(memberId, List.of(noticeId))
                .contains(noticeId),
            version.sourceUrl(),
            noticeQueryRepository.findNoticeFileId(version.noticeVersionId()).orElse(null));
    }

    /**
     * 공고를 알아보는 기본 정보. 신청 기록 입력 정보(B9 -241)가 쓴다. 제목·기관·지역은 A11 목록과 같은 계산(-353 목록 조회)을 쓰고,
     * 지역 요약은 B8 공고 검색(-406)과 같은 {@link NoticePageAssembler#summarizeRegions}다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public NoticeBasicsResponse getNoticeBasics(String noticeId) {
        NoticeVersion version = findCurrentVersion(noticeId);
        NoticeItem item = noticeListService.findNoticeItem(noticeId, OffsetDateTime.now(clock).toLocalDateTime())
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
        return new NoticeBasicsResponse(
            noticeId,
            item.title(),
            item.agency(),
            NoticePageAssembler.summarizeRegions(item.regions(), item.badges().contains("NATIONWIDE")),
            version.noticeDate());
    }

    /**
     * A15. 신청 구분을 주면 그 신청 구분 배정이 있는 모집단위만 내린다. 공고 단위 배정(모집단위 없음)은 모든 모집단위의
     * 배정으로 본다(물색형).
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public RecruitUnitsResponse getRecruitUnits(String noticeId, @Nullable String trackId) {
        NoticeVersion version = findCurrentVersion(noticeId);
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return new RecruitUnitsResponse(noticeId, version.supplyFrame(), trackId, 0, List.of());
        }
        long versionId = version.noticeVersionId();
        List<RecruitUnit> units = noticeQueryRepository.findRecruitUnits(versionId, revision);
        List<Allocation> allocations = noticeQueryRepository.findAllocations(versionId, revision);
        List<RentCondition> rents = noticeQueryRepository.findRentConditions(versionId, revision);
        SupportingObjects objects = noticeQueryRepository.findSupportingObjects(versionId, revision);

        RecruitUnitContext context = new RecruitUnitContext(version.supplyFrame(), trackId, allocations, rents,
            recruitGroups(objects), SEARCH.equals(version.supplyFrame()) ? maxSupportLimit(objects) : null,
            noticeQueryRepository.findAllocationHouseTypeKeys(versionId, revision),
            noticeQueryRepository.findRentHouseTypeKeys(versionId, revision));
        List<Unit> result = units.stream()
            .filter(unit -> trackId == null || isOffered(allocations, trackId, unit.recruitUnitId()))
            .map(unit -> toUnit(unit, context))
            .toList();
        return new RecruitUnitsResponse(noticeId, version.supplyFrame(), trackId, units.size(), result);
    }

    /**
     * A16. 신청 구분을 주면 공고 공통 일정과 그 신청 구분 일정만 내린다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public ScheduleResponse getSchedule(String noticeId, @Nullable String trackId) {
        NoticeVersion version = findCurrentVersion(noticeId);
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return new ScheduleResponse(asOf, noticeId, List.of());
        }
        long versionId = version.noticeVersionId();
        Map<String, RecruitGroup> groups =
            recruitGroups(noticeQueryRepository.findSupportingObjects(versionId, revision));
        List<ScheduleResponse.Event> events = noticeQueryRepository.findSchedule(versionId, revision).stream()
            .filter(item -> trackId == null || item.trackId() == null || trackId.equals(item.trackId()))
            .map(item -> toEvent(item, groups))
            .toList();
        return new ScheduleResponse(asOf, noticeId, events);
    }

    /**
     * A17. 모집단위를 주면 그 모집단위 행과 공고 단위 행, 안 주면 공고의 모든 행을 내린다. 신청 구분을 주면 그 신청 구분
     * 행과, 신청 구분을 가리지 않는 행 중 그 신청 구분 배정이 같은 모집단위에 있는 행(공고 단위 행은 늘)만 남긴다.
     *
     * @throws NoticeDetailNotFoundException 없는 공고
     */
    public RentConditionsResponse getRentConditions(long memberId, String noticeId, @Nullable String recruitUnitId,
        @Nullable String trackId) {
        NoticeVersion version = findCurrentVersion(noticeId);
        Integer revision = version.ruleRevision();
        if (revision == null) {
            return new RentConditionsResponse(noticeId, version.noticeDate(), recruitUnitId, trackId,
                version.supplyFrame(), List.of(), List.of());
        }
        long versionId = version.noticeVersionId();
        List<Allocation> allocations = noticeQueryRepository.findAllocations(versionId, revision);
        SupportingObjects objects = noticeQueryRepository.findSupportingObjects(versionId, revision);
        Map<String, RecruitUnit> units = noticeQueryRepository.findRecruitUnits(versionId, revision).stream()
            .collect(Collectors.toMap(RecruitUnit::recruitUnitId, Function.identity()));
        RentRowContext context = new RentRowContext(
            version.sourceNoticeVersionId(),
            trackId,
            allocations,
            units,
            objects.conversionTargets(),
            rentApplicabilityPort.findApplicability(memberId, versionId, revision),
            noticeQueryRepository.countEvidence(versionId, revision, "rent_condition"),
            recruitUnitId == null || !units.containsKey(recruitUnitId) ? null : units.get(recruitUnitId).complexIndex(),
            noticeQueryRepository.findRentHouseTypeKeys(versionId, revision));

        List<Row> rows = noticeQueryRepository.findRentConditions(versionId, revision).stream()
            .filter(rent -> isInRecruitUnit(rent, recruitUnitId))
            .filter(rent -> trackId == null || isForTrack(rent, trackId, allocations))
            .map(rent -> toRow(rent, context))
            .sorted(Comparator.comparingInt(NoticeDetailService::appliesOrder))
            .toList();
        List<LookupTable> tables = !SEARCH.equals(version.supplyFrame()) ? List.of()
            : objects.lookupTables().stream()
                .map(table -> new LookupTable(table.tableKind(), table.sourceLabel(), table.axes(), table.cells(),
                    table.unit(), table.evidenceCount()))
                .toList();
        return new RentConditionsResponse(noticeId, version.noticeDate(), recruitUnitId, trackId,
            version.supplyFrame(), rows, tables);
    }

    private NoticeVersion findCurrentVersion(String noticeId) {
        return noticeQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeDetailNotFoundException(noticeId));
    }

    /**
     * 공고가 모집 구분을 나누지 않았으면(하나뿐이면) 화면에 보일 모집 구분이 없으므로 빈 맵이다.
     */
    private static Map<String, RecruitGroup> recruitGroups(SupportingObjects objects) {
        if (objects.recruitGroups().size() < 2) {
            return Map.of();
        }
        return objects.recruitGroups().stream().collect(Collectors.toMap(
            NoticeQueryRepository.RecruitGroup::recruitGroupId,
            group -> new RecruitGroup(group.recruitGroupId(), group.name()),
            (first, _) -> first));
    }

    private static @Nullable Long maxSupportLimit(SupportingObjects objects) {
        return objects.lookupTables().stream()
            .filter(table -> "SUPPORT_LIMIT".equals(table.tableKind()) && "KRW".equals(table.unit()))
            .flatMap(table -> table.cells().values().stream())
            .filter(Number.class::isInstance)
            .map(value -> ((Number)value).longValue())
            .max(Long::compare)
            .orElse(null);
    }

    // ---- A15

    /**
     * 모집단위 카드 조립에 같이 쓰는 값.
     *
     * @param trackId 요청 신청 구분. 주지 않았으면 null
     * @param supportLimitMax 물색형 지원 한도 최댓값. 다른 형은 null
     * @param allocationKeys 배정 행의 주택형 키(-799)
     * @param rentKeys 임대조건 id → (단지 순번 → 주택형 키)
     */
    private record RecruitUnitContext(
        @Nullable String supplyFrame,
        @Nullable String trackId,
        List<Allocation> allocations,
        List<RentCondition> rents,
        Map<String, RecruitGroup> groups,
        @Nullable Long supportLimitMax,
        List<AllocationHouseTypeKey> allocationKeys,
        Map<String, Map<Integer, String>> rentKeys) {
    }

    private static Unit toUnit(RecruitUnit unit, RecruitUnitContext context) {
        String trackId = context.trackId();
        List<Allocation> allocations = context.allocations().stream()
            .filter(allocation -> unit.recruitUnitId().equals(allocation.recruitUnitId()))
            .filter(allocation -> trackId == null || trackId.equals(allocation.trackId()))
            .toList();
        // 공고 단위 행(모집단위 없음)은 모든 모집단위에 적용된다
        List<RentCondition> rents = context.rents().stream()
            .filter(rent -> isInRecruitUnit(rent, unit.recruitUnitId()))
            .filter(rent -> trackId == null || rent.attachment().trackId() == null
                || trackId.equals(rent.attachment().trackId()))
            .toList();
        boolean showsAmounts = !SEARCH.equals(context.supplyFrame());
        List<RentCondition> present = rents.stream()
            .filter(rent -> PRESENT.equals(rent.amounts().valueStatus())).toList();
        String groupId = unit.recruitGroupId();
        boolean noticeHasNoAllocations = context.allocations().isEmpty();
        List<String> houseTypes = houseTypes(unit.recruitUnitId(), allocations, rents, noticeHasNoAllocations);
        return new Unit(
            unit.recruitUnitId(),
            groupId == null ? null : context.groups().get(groupId),
            unit.unitKind(),
            unit.name(),
            regionLabel(unit.address()),
            allocations.isEmpty() ? null : countUnits(allocations),
            houseTypes,
            noticeHasNoAllocations
                ? rentHouseTypeKeys(unit, houseTypes, rents, context.rentKeys())
                : allocationHouseTypeKeys(unit.recruitUnitId(), houseTypes, context.allocationKeys()),
            showsAmounts ? range(rents, rent -> rent.amounts().exclusiveAreaM2()) : null,
            showsAmounts ? range(present, rent -> rent.amounts().deposit()) : null,
            showsAmounts ? range(present, rent -> rent.amounts().monthlyRent()) : null,
            rentStatus(rents),
            isRentConditional(rents),
            UNIT.equals(context.supplyFrame()) ? !unit.houses().isEmpty() : null,
            context.supportLimitMax(),
            unit.complexIndex());
    }

    /**
     * 찜(F2)이 받는 그 모집단위의 주택형(중복 없음). 화면은 이 목록으로만 찜하므로 F2와 같은 기준이어야 한다.
     * 배정이 있으면 배정의 주택형(배정 순서)이다. 임대조건 행에 주택형이 없는 공고도 찜할 수 있다(-560).
     * 공고에 배정이 하나도 없으면 F2가 임대조건의 (모집단위, 주택형)을 주택으로 보므로 그 행의 주택형(행 순서)이다(-685·-736).
     * 공고 단위 행(모집단위 없음)은 찜할 주택이 아니라 뺀다.
     *
     * @param allocations 이 모집단위·신청 구분의 배정
     * @param rents 이 모집단위·신청 구분의 임대조건 행(공고 단위 행 포함)
     * @param noticeHasNoAllocations 공고 전체에 배정이 하나도 없으면 true
     */
    private static List<String> houseTypes(String recruitUnitId, List<Allocation> allocations,
        List<RentCondition> rents, boolean noticeHasNoAllocations) {
        if (!noticeHasNoAllocations) {
            return allocations.stream().map(Allocation::houseType).distinct().toList();
        }
        return rents.stream()
            .map(RentCondition::attachment)
            .filter(attachment -> recruitUnitId.equals(attachment.recruitUnitId()))
            .map(RentAttachment::houseType)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    }

    /**
     * 배정 주택형 → 그 배정에 이은 주택형 키. 같은 주택형의 배정(신청 구분별)끼리 키가 다르면 그 주택형은 뺀다.
     */
    private static Map<String, String> allocationHouseTypeKeys(String recruitUnitId, List<String> houseTypes,
        List<AllocationHouseTypeKey> allocationKeys) {
        Map<String, Set<String>> keys = new LinkedHashMap<>();
        allocationKeys.stream()
            .filter(key -> recruitUnitId.equals(key.recruitUnitId()) && houseTypes.contains(key.houseType()))
            .forEach(key -> keys.computeIfAbsent(key.houseType(), _ -> new HashSet<>()).add(key.houseTypeKey()));
        return onlySingleKeys(keys);
    }

    /**
     * 배정이 없는 공고는 임대조건 행 주택형을 찜하므로 그 행의 키다({@link #houseTypes}). 모집단위 단지의 키를 고른다.
     */
    private static Map<String, String> rentHouseTypeKeys(RecruitUnit unit, List<String> houseTypes,
        List<RentCondition> rents, Map<String, Map<Integer, String>> rentKeys) {
        Map<String, Set<String>> keys = new LinkedHashMap<>();
        for (RentCondition rent : rents) {
            String houseType = rent.attachment().houseType();
            String key = findRentKey(rentKeys.get(rent.rentConditionId()), unit.complexIndex());
            if (houseType != null && key != null && houseTypes.contains(houseType)
                && unit.recruitUnitId().equals(rent.attachment().recruitUnitId())) {
                keys.computeIfAbsent(houseType, _ -> new HashSet<>()).add(key);
            }
        }
        return onlySingleKeys(keys);
    }

    private static Map<String, String> onlySingleKeys(Map<String, Set<String>> keys) {
        Map<String, String> single = new LinkedHashMap<>();
        keys.forEach((houseType, found) -> {
            if (found.size() == 1) {
                single.put(houseType, found.iterator().next());
            }
        });
        return single;
    }

    /**
     * 임대조건 행의 주택형 키. 공고 단위 행은 그 주택형이 있는 단지마다 이어져 있어, 모집단위가 이어진 단지의 키를 쓴다. 단지를
     * 모르거나 그 단지에 이은 키가 없으면, 이은 키가 모두 같을 때만 그 키다.
     *
     * @param keys 단지 순번 → 키. 이은 키가 없으면 null
     * @param complexIndex 모집단위가 이어진 단지의 A28 순번. 모르면 null
     */
    private static @Nullable String findRentKey(@Nullable Map<Integer, String> keys, @Nullable Integer complexIndex) {
        if (keys == null || keys.isEmpty()) {
            return null;
        }
        if (complexIndex != null && keys.containsKey(complexIndex)) {
            return keys.get(complexIndex);
        }
        Set<String> distinct = new HashSet<>(keys.values());
        return distinct.size() == 1 ? distinct.iterator().next() : null;
    }

    /**
     * 그 신청 구분에 내놓은 모집단위인지. 공급 배정이 하나도 없는 공고(공고에 유형별 물량이 없거나 추출이 못 읽음)는
     * 신청 구분으로 거르지 않는다(-685). 배정이 하나라도 있으면 그 신청 구분 배정이 있는 모집단위만이다.
     */
    private static boolean isOffered(List<Allocation> allocations, String trackId, String recruitUnitId) {
        return allocations.isEmpty() || hasAllocation(allocations, trackId, recruitUnitId);
    }

    private static boolean hasAllocation(List<Allocation> allocations, String trackId, String recruitUnitId) {
        return allocations.stream().anyMatch(allocation -> trackId.equals(allocation.trackId())
            && (allocation.recruitUnitId() == null || recruitUnitId.equals(allocation.recruitUnitId())));
    }

    /**
     * 같은 배정 묶음({@code allocation_group_id})은 여러 신청 구분이 나눠 쓰는 같은 물량이라 한 번만 센다
     * (A11 목록의 호수 합과 같은 규칙).
     */
    private static int countUnits(List<Allocation> allocations) {
        int ungrouped = allocations.stream()
            .filter(allocation -> allocation.allocationGroupId() == null)
            .mapToInt(Allocation::units)
            .sum();
        int grouped = allocations.stream()
            .filter(allocation -> allocation.allocationGroupId() != null)
            .collect(Collectors.toMap(Allocation::allocationGroupId, Allocation::units, Math::max))
            .values().stream()
            .mapToInt(Integer::intValue)
            .sum();
        return ungrouped + grouped;
    }

    private static @Nullable String regionLabel(NoticeQueryRepository.Address address) {
        String label = Stream.of(address.sido(), address.sigungu(), address.gu())
            .filter(Objects::nonNull)
            .distinct()
            .collect(Collectors.joining(" "));
        return label.isEmpty() ? null : label;
    }

    private static <T extends Comparable<T>> @Nullable Range<T> range(List<RentCondition> rents,
        Function<RentCondition, @Nullable T> value) {
        List<T> present = new ArrayList<>();
        for (RentCondition rent : rents) {
            T found = value.apply(rent);
            if (found != null) {
                present.add(found);
            }
        }
        if (present.isEmpty()) {
            return null;
        }
        return new Range<>(present.stream().min(Comparator.naturalOrder()).orElseThrow(),
            present.stream().max(Comparator.naturalOrder()).orElseThrow());
    }

    /**
     * PRESENT가 하나라도 있으면 PRESENT, 없으면 모두 같을 때 그 값, 섞이면 UNVERIFIED. 행이 없으면 null.
     */
    private static @Nullable String rentStatus(List<RentCondition> rents) {
        List<String> statuses = rents.stream().map(rent -> rent.amounts().valueStatus()).distinct().toList();
        if (statuses.isEmpty()) {
            return null;
        }
        if (statuses.contains(PRESENT)) {
            return PRESENT;
        }
        return statuses.size() == 1 ? statuses.getFirst() : "UNVERIFIED";
    }

    private static boolean isRentConditional(List<RentCondition> rents) {
        return rents.stream()
            .collect(Collectors.groupingBy(rent -> String.valueOf(rent.attachment().houseType()),
                Collectors.mapping(RentCondition::appliesIfKey, Collectors.toSet())))
            .values().stream()
            .anyMatch(keys -> keys.size() > 1);
    }

    // ---- A16

    private static ScheduleResponse.Event toEvent(ScheduleItem item, Map<String, RecruitGroup> groups) {
        boolean fixed = "FIXED".equals(item.dateStatus());
        String groupId = item.recruitGroupId();
        return new ScheduleResponse.Event(
            item.event(),
            item.sourceLabel(),
            item.trackId(),
            groupId == null ? null : groups.get(groupId),
            item.dateStatus(),
            fixed ? dateTime(item.startDate(), item.startTime()) : null,
            fixed ? dateTime(item.endDate(), item.endTime()) : null,
            null,
            fixed ? null : item.sourceText(),
            null,
            item.appliesIf().stream()
                .map(condition -> new ScheduleResponse.AppliesIf(condition.key(), condition.values()))
                .toList());
    }

    private static @Nullable DateTime dateTime(@Nullable LocalDate date, @Nullable LocalTime time) {
        if (date == null) {
            return null;
        }
        return new DateTime(date, time == null ? null : time.format(HOUR_MINUTE));
    }

    // ---- A17

    /**
     * 임대조건 행 조립에 같이 쓰는 값.
     *
     * @param sourceNoticeVersionId 전환 기준이 공고 단위({@code applies_to.kind = NOTICE})일 때 비교할 공고 버전 id
     * @param trackId 요청 신청 구분. 주지 않았으면 null
     * @param units 모집단위 id → 모집단위(호별형 주택 찾기)
     * @param applicability 임대조건 id → 내 해당 여부. 현재 버전 판정 기록이 없으면 빈 맵
     * @param evidenceCounts 임대조건 id → 근거 수
     * @param requestedComplexIndex 요청 모집단위가 이어진 단지의 A28 순번. 모집단위를 주지 않았거나 잇지 못했으면 null
     * @param rentKeys 임대조건 id → (단지 순번 → 주택형 키, -799)
     */
    private record RentRowContext(
        String sourceNoticeVersionId,
        @Nullable String trackId,
        List<Allocation> allocations,
        Map<String, RecruitUnit> units,
        List<ConversionTarget> conversionTargets,
        Map<String, Applicability> applicability,
        Map<String, Integer> evidenceCounts,
        @Nullable Integer requestedComplexIndex,
        Map<String, Map<Integer, String>> rentKeys) {
    }

    private static boolean isInRecruitUnit(RentCondition rent, @Nullable String recruitUnitId) {
        String rowUnit = rent.attachment().recruitUnitId();
        return recruitUnitId == null || rowUnit == null || recruitUnitId.equals(rowUnit);
    }

    private static boolean isForTrack(RentCondition rent, String trackId, List<Allocation> allocations) {
        String rowTrack = rent.attachment().trackId();
        if (rowTrack != null) {
            return trackId.equals(rowTrack);
        }
        String rowUnit = rent.attachment().recruitUnitId();
        return rowUnit == null || isOffered(allocations, trackId, rowUnit);
    }

    private static Row toRow(RentCondition rent, RentRowContext context) {
        NoticeQueryRepository.RentAttachment attachment = rent.attachment();
        NoticeQueryRepository.RentAmounts amounts = rent.amounts();
        Long maxDeposit = amounts.maxConversionDeposit();
        Long maxRent = amounts.maxConversionRent();
        Long minDeposit = amounts.minConversionDeposit();
        Long minRent = amounts.minConversionRent();
        return new Row(
            rent.rentConditionId(),
            attachment.attachKind(),
            attachment.houseType(),
            findRentKey(context.rentKeys().get(rent.rentConditionId()), rowComplexIndex(attachment, context)),
            findHouse(attachment, context.units()),
            attachment.trackId(),
            condition(rent, context.applicability()),
            amounts.rentStructure(),
            amounts.valueStatus(),
            amounts.exclusiveAreaM2(),
            amounts.deposit(),
            amounts.monthlyRent(),
            amounts.depositBreakdown(),
            maxDeposit == null && maxRent == null ? null : new MaxConversion(maxDeposit, maxRent),
            minDeposit == null && minRent == null ? null : new MinConversion(minDeposit, minRent),
            amounts.installmentInitial(),
            amounts.marketRateRatio(),
            amounts.leaseTerm(),
            units(attachment, context),
            rent.amountBasisDate(),
            rent.amountBasisNote(),
            PRESENT.equals(amounts.valueStatus()) && hasConversionRule(attachment, context),
            context.evidenceCounts().getOrDefault(rent.rentConditionId(), 0));
    }

    /** 행의 모집단위가 이어진 단지. 공고 단위 행이면 요청 모집단위의 단지 */
    private static @Nullable Integer rowComplexIndex(NoticeQueryRepository.RentAttachment attachment,
        RentRowContext context) {
        String unitId = attachment.recruitUnitId();
        if (unitId == null) {
            return context.requestedComplexIndex();
        }
        RecruitUnit unit = context.units().get(unitId);
        return unit == null ? null : unit.complexIndex();
    }

    private static @Nullable House findHouse(NoticeQueryRepository.RentAttachment attachment,
        Map<String, RecruitUnit> units) {
        String houseId = attachment.houseId();
        String unitId = attachment.recruitUnitId();
        if (houseId == null || unitId == null || !units.containsKey(unitId)) {
            return null;
        }
        return units.get(unitId).houses().stream()
            .filter(house -> houseId.equals(house.houseId()))
            .map(house -> new House(house.houseId(), house.address(), house.buildingName(), house.dong(),
                house.ho()))
            .findFirst()
            .orElse(null);
    }

    /**
     * 전원 대상 행({@code applies_if_key = ALL})은 null. 판정 기록에 그 행이 없으면 해당 여부는 null(모름)이다.
     */
    private static @Nullable Condition condition(RentCondition rent, Map<String, Applicability> applicability) {
        if (EVERYONE.equals(rent.appliesIfKey())) {
            return null;
        }
        Applicability mine = applicability.get(rent.rentConditionId());
        return mine == null
            ? new Condition(rent.appliesIfKey(), null, List.of())
            : new Condition(rent.appliesIfKey(), mine.appliesToMe(), mine.missingFields());
    }

    /**
     * 같은 모집단위·같은 주택형 문자열의 배정만 잇는다. 주택형이 다르게 적혀 있으면 이을 수 없어 null이다.
     */
    private static @Nullable Units units(NoticeQueryRepository.RentAttachment attachment, RentRowContext context) {
        String houseType = attachment.houseType();
        String unitId = attachment.recruitUnitId();
        if (houseType == null || unitId == null) {
            return null;
        }
        List<Allocation> matched = context.allocations().stream()
            .filter(allocation -> unitId.equals(allocation.recruitUnitId())
                && houseType.equals(allocation.houseType()))
            .toList();
        if (matched.isEmpty()) {
            return null;
        }
        String trackId = context.trackId();
        Integer track = trackId == null ? null : countUnits(matched.stream()
            .filter(allocation -> trackId.equals(allocation.trackId())).toList());
        return new Units(track, countUnits(matched));
    }

    private static boolean hasConversionRule(NoticeQueryRepository.RentAttachment attachment, RentRowContext context) {
        return context.conversionTargets().stream().anyMatch(target -> switch (target.kind()) {
            case "NOTICE" -> target.ref().equals(context.sourceNoticeVersionId());
            case "RECRUIT_UNIT" -> target.ref().equals(attachment.recruitUnitId());
            case "HOUSE_TYPE" -> target.ref().equals(attachment.houseType());
            default -> false;
        });
    }

    /**
     * 나에게 맞는 행 → 모름(판정 없음·UNKNOWN) → 맞지 않는 행. 같은 순서 안에서는 공고 표 순서(정렬이 안정적).
     */
    private static int appliesOrder(Row row) {
        Condition condition = row.condition();
        String applies = condition == null ? null : condition.appliesToMe();
        if ("TRUE".equals(applies)) {
            return 0;
        }
        return "FALSE".equals(applies) ? 2 : 1;
    }
}
