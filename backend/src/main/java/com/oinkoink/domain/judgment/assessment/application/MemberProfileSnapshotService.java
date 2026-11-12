package com.oinkoink.domain.judgment.assessment.application;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.assessment.application.ClosedApplicationQueryRepository.ClosedApplication;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.FactHistoryEntry;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService;
import com.oinkoink.domain.member.profile.application.MemberProfileQueryService.CompletedProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.history.FactRecord;

/**
 * 회원 저장 프로필(B1, member 모듈 {@link MemberProfileQueryService})을 판정 요청의 사람 스냅샷으로 바꾼다(-402).
 *
 * <ul>
 *     <li>응답 상태: ANSWERED → facts, UNKNOWN → unknownFields, NOT_APPLICABLE → notApplicableFields,
 *     NOT_ANSWERED·행 없음 → 키 없음. 키는 칼럼 이름 = 카탈로그 식별자다</li>
 *     <li>지역 칸({@code _sido}·{@code _sigungu})의 5자리 코드는 {@code housing.region.full_name}으로 바꾼다(-414 D6).
 *     엔진·추출 규칙은 이름(예: 「서울특별시 강남구」)으로 비교한다. 표에 없는 값은 그대로 보낸다</li>
 *     <li>자녀·세대원 행 → members. member_id는 행 id, relation은 자녀면 CHILD, 세대원이면 행의 관계 코드다.
 *     배우자는 행이 없고 본인 칸 {@code spouse_*}로 간다(엔진이 SPOUSE를 만든다)</li>
 *     <li>계산 항목은 저장하지 않아 보내지 않는다. 엔진이 재료로 계산한다(-416)</li>
 *     <li>값이 바뀐 적 있는 이력 대상 칸은 시점별 값을 fact_history로 함께 보낸다(-578, ADR 0020)</li>
 * </ul>
 */
@Service
public class MemberProfileSnapshotService {

    private static final Pattern REGION_CODE = Pattern.compile("^[0-9]{5}$");

    private static final String CHILD_RELATION = "CHILD";

    private final MemberProfileQueryService profileQuery;

    private final RegionNameQueryRepository regionNameQueryRepository;

    private final ClosedApplicationQueryRepository closedApplicationQueryRepository;

    public MemberProfileSnapshotService(MemberProfileQueryService profileQuery,
        RegionNameQueryRepository regionNameQueryRepository,
        ClosedApplicationQueryRepository closedApplicationQueryRepository) {
        this.profileQuery = profileQuery;
        this.regionNameQueryRepository = regionNameQueryRepository;
        this.closedApplicationQueryRepository = closedApplicationQueryRepository;
    }

    /**
     * 온보딩을 마친 회원의 사람 스냅샷. 회원이 없거나 온보딩을 마치지 않았으면 빈 결과다(판정 전, NOT_EVALUATED).
     */
    public Optional<ProfileSnapshot> findSnapshot(long memberId) {
        return profileQuery.findCompletedProfile(memberId).map(profile -> toSnapshot(memberId, profile));
    }

    private ProfileSnapshot toSnapshot(long memberId, CompletedProfile profile) {
        Map<String, String> names = findRegionNames(profile.answers(), profile.factHistory());
        SplitAnswers self = split(profile.answers(), names);
        List<Member> members = profile.persons().stream().map(MemberProfileSnapshotService::toMember).toList();
        return new ProfileSnapshot(
            Math.toIntExact(profile.inputVersion()),
            self.facts(),
            self.unknownFields(),
            self.notApplicableFields(),
            members,
            new History(toHistoryState(profile.historyAwareness()), findHistoryRecords(memberId)),
            toFactHistory(profile.factHistory(), names));
    }

    /** 시점별 값 → person.fact_history(-578). 값은 facts처럼 바꾼다(지역 코드 → 이름) */
    private static Map<String, List<FactHistoryEntry>> toFactHistory(Map<String, List<FactRecord>> history,
        Map<String, String> regionNames) {
        Map<String, List<FactHistoryEntry>> result = new LinkedHashMap<>();
        history.forEach((key, records) -> result.put(key, records.stream()
            .map(record -> new FactHistoryEntry(record.from(), record.state().name(),
                record.value() == null ? null : toFactValue(key, record.value(), regionNames)))
            .toList()));
        return result;
    }

    /**
     * 종료 목록 기록 → history.records(-242). 칸 이름은 다른 판정 요청 칸처럼 snake_case이고, 엔진 계약은 칸을 정하지
     * 않는다({@code list[dict]}). 지역은 프로필 지역 칸처럼 이름으로 보낸다
     */
    private List<Map<String, Object>> findHistoryRecords(long memberId) {
        return closedApplicationQueryRepository.findClosedApplications(memberId).stream()
            .map(MemberProfileSnapshotService::toHistoryRecord)
            .toList();
    }

    private static Map<String, Object> toHistoryRecord(ClosedApplication application) {
        Map<String, Object> record = new LinkedHashMap<>();
        record.put("application_id", application.applicationId());
        record.put("source", application.source());
        record.put("notice_id", application.noticeId());
        record.put("product_key", application.productKey());
        record.put("regions", application.regions());
        record.put("status", application.status());
        record.put("termination_reason", application.terminationReason());
        record.put("recorded_at", application.recordedAt().toString());
        return record;
    }

    private static Member toMember(HouseholdPerson person) {
        SplitAnswers answers = split(person.answers(), Map.of());
        String relation = person.type() == HouseholdPerson.Type.CHILD
            ? CHILD_RELATION
            // 세대원 행은 관계가 반드시 있다(DB CHECK ck_mhp__relation_by_type)
            : Objects.requireNonNullElse(person.relation(), "OTHER");
        return new Member(
            String.valueOf(person.personId()),
            relation,
            answers.facts(),
            List.copyOf(answers.unknownFields()),
            List.copyOf(answers.notApplicableFields()));
    }

    private static SplitAnswers split(Map<String, ProfileAnswer> answers, Map<String, String> regionNames) {
        Map<String, Object> facts = new LinkedHashMap<>();
        Set<String> unknownFields = new LinkedHashSet<>();
        Set<String> notApplicableFields = new LinkedHashSet<>();
        answers.forEach((key, answer) -> {
            switch (answer.state()) {
                case ANSWERED -> {
                    // ANSWERED면 값이 있다(DB 값-상태 CHECK). 없으면 미입력으로 본다
                    if (answer.value() != null) {
                        facts.put(key, toFactValue(key, answer.value(), regionNames));
                    }
                }
                case UNKNOWN -> unknownFields.add(key);
                case NOT_APPLICABLE -> notApplicableFields.add(key);
                case NOT_ANSWERED -> {
                    // 아직 묻지 않은 칸은 키를 보내지 않는다(미입력)
                }
            }
        });
        return new SplitAnswers(facts, unknownFields, notApplicableFields);
    }

    private static Object toFactValue(String key, Object value, Map<String, String> regionNames) {
        if (isRegionField(key) && value instanceof String code) {
            return regionNames.getOrDefault(code, code);
        }
        return value;
    }

    /** 지역 칸에 저장된 5자리 코드(지금 값·시점별 값)의 이름을 한 번에 읽는다 */
    private Map<String, String> findRegionNames(Map<String, ProfileAnswer> answers,
        Map<String, List<FactRecord>> history) {
        Stream<@Nullable Object> current = answers.entrySet().stream()
            .filter(entry -> isRegionField(entry.getKey()) && entry.getValue().isAnswered())
            .map(entry -> entry.getValue().value());
        Stream<@Nullable Object> past = history.entrySet().stream()
            .filter(entry -> isRegionField(entry.getKey()))
            .flatMap(entry -> entry.getValue().stream().map(FactRecord::value));
        List<String> codes = Stream.concat(current, past)
            .filter(value -> value instanceof String code && REGION_CODE.matcher(code).matches())
            .map(String.class::cast)
            .distinct()
            .toList();
        if (codes.isEmpty()) {
            return Map.of();
        }
        return regionNameQueryRepository.findFullNames(codes);
    }

    private static boolean isRegionField(String key) {
        return key.endsWith("_sido") || key.endsWith("_sigungu");
    }

    /** 회원 행의 이력 인지 값 → 판정 요청 history.state. 종료 목록 기록을 지워도 이 값은 바뀌지 않는다 */
    private static String toHistoryState(String historyAwareness) {
        return "HAS_HISTORY".equals(historyAwareness) ? "HAS" : historyAwareness;
    }

    /** 칸을 응답 상태별로 나눈 결과. 칸 하나는 세 곳 중 한 곳에만 있다 */
    private record SplitAnswers(Map<String, Object> facts, Set<String> unknownFields, Set<String> notApplicableFields) {
    }
}
