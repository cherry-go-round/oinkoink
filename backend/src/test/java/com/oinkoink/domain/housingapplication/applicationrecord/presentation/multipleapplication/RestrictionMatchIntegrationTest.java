package com.oinkoink.domain.housingapplication.applicationrecord.presentation.multipleapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository.MatchRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService.RestrictionMatch;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/** I01~I14: 실제 DB → 공개 application 서비스. 186 HTTP 쓰기 API를 구현하거나 호출하지 않는다. */
@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class RestrictionMatchIntegrationTest {
    private static final long VERSION = 900001;
    private static final Set<Long> IDS = Set.of(990101L);
    private static final String METHODS = """
        {"selection_method":[{"selection_method_id":"SM-main","waitlist_validity":
          {"value":60,"unit":"DAYS","start_event":"WINNER_ANNOUNCE"}}]}
        """;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private RestrictionMatchQueryRepository query;

    @Autowired
    private JsonMapper mapper;

    @Autowired
    private MockMvc mvc;

    private RestrictionMatchService service;

    @BeforeEach
    void setUp() {
        service = new RestrictionMatchService(query,
            TestClocks.fixedAt(Instant.parse("2026-12-01T00:00:00Z")));
        jdbc.update("""
            update housing.notice_version set payload_json=payload_json ||
                '{"product_key":"LH:YOUTH","schedule_pattern":"DOCS_FIRST","title":"제주 청년매입"}'
            where notice_version_id=900001
            """);
        jdbc.update("""
            update housing.notice_version set payload_json=payload_json || '{"product_key":"LH:YOUTH"}'
            where notice_version_id=900002
            """);
    }

    @Test
    @DisplayName("I01 실제 제출 사실 추가·취소·예비·종료 변경을 다음 조회에서 카드와 신규 공고에 반영한다")
    void submissionAndStatusLifecycle() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");
        assertBothLabels(Label.FUTURE_IMPACT);
        jdbc.update("""
            insert into housing.document_submission_fact(housing_application_record_id,stage,submitted_on,recorded_at)
            values(990101,'REVIEW',null,now())
            """);
        assertBothLabels(Label.CURRENT_RESTRICTION);
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");
        assertBothLabels(Label.FUTURE_IMPACT);
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=990101");
        assertBothLabels(Label.CURRENT_RESTRICTION);
        jdbc.update("""
            update housing.housing_application_record set is_completed=true, termination_reason='NOT_SELECTED'
            where housing_application_record_id=990101
            """);
        assertThat(service.findForRecords(990001, IDS)).isEmpty();
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"APPLY,false", "REVIEW,true", "CONTRACT,false", "AFTER_HOUSING,false"})
    @DisplayName("I02 제출일 없는 REVIEW만 실제 심사 제출이며 다른 단계의 제출은 대신 사용하지 않는다")
    void submissionStages(String stage, boolean submitted) {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");
        jdbc.update("""
            insert into housing.document_submission_fact(housing_application_record_id,stage,submitted_on,recorded_at)
            values(990101,?,null,now())
            """, stage);
        assertBothLabels(submitted ? Label.CURRENT_RESTRICTION : Label.FUTURE_IMPACT);
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"NOT_SELECTED", "WITHDRAWN", "OTHER"})
    @DisplayName("I03 모든 종료 사유는 마지막 진행 상태·제출 사실과 무관하게 안내를 제거한다")
    void allTerminationReasons(String reason) {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.update("update housing.housing_application_record set is_completed=true,termination_reason=? "
            + "where housing_application_record_id=990101", reason);
        assertThat(service.findForRecords(990001, IDS)).isEmpty();
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @Test
    @DisplayName("I04 실제 기록 삭제와 타 회원 조회는 공고·제출 사실이 존재해도 안내하지 않는다")
    void deletionAndOwnership() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        assertBothLabels(Label.CURRENT_RESTRICTION);
        assertThat(service.findForRecords(990002, IDS)).isEmpty();
        assertThat(service.findForNotice(990002, IDS, "N-SH428")).isEmpty();
        jdbc.update("delete from housing.housing_application_record where housing_application_record_id=990101");
        assertThat(service.findForRecords(990001, IDS)).isEmpty();
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"TBD", "INDIVIDUAL_NOTICE"})
    @DisplayName("I05 DB의 추후 공지·개별 안내는 먼 미래에도 날짜 경과로 바꾸지 않는다")
    void uncertainScheduleDates(String status) {
        publishStandard(status, null);
        var future = new RestrictionMatchService(query,
            TestClocks.fixedAt(Instant.parse("2030-01-01T00:00:00Z")));
        assertThat(future.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().label()).isEqualTo(Label.CURRENT_RESTRICTION);
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESTRICTED);
            assertThat(result.guidance().releaseDate()).isNull();
        });
    }

    @Test
    @DisplayName("I06 이전·현재·미공개 차수에 서로 다른 조항이 있어도 현재 공개 차수만 대조한다")
    void competingRevisions() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        revision(VERSION, 3, METHODS);
        restriction(VERSION, 3, "active", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        schedule(VERSION, 3, "winner-3", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 18), null);
        activate(VERSION, 3);
        revision(VERSION, 4, METHODS);
        restriction(VERSION, 4, "unpublished", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.ruleRevision()).isEqualTo(3);
            assertThat(result.restrictionId()).isEqualTo("active");
            assertThat(result.guidance().evidenceClauseIds()).containsExactly("active-clause");
            assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 18));
        });
    }

    @Test
    @DisplayName("I07 정정 버전으로 포인터가 바뀌면 과거 기록·더 큰 미공개 버전 대신 현재 원문·날짜를 사용한다")
    void correctionVersionSwitch() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement()
            .satisfies(result -> assertThat(result.guidance().releaseDate())
                .isEqualTo(LocalDate.of(2026, 12, 14)));
        newVersion(998810, 2, "NV-corrected");
        revision(998810, 0, METHODS);
        restriction(998810, 0, "corrected", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        schedule(998810, 0, "winner-corrected", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 18), null);
        activate(998810, 0);
        jdbc.update("update housing.notice set current_notice_version_id=998810 where notice_id=900001");
        newVersion(998811, 3, "NV-not-published");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.sourceVersionId()).isEqualTo("NV-corrected");
            assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 18));
            assertThat(result.guidance().evidenceClauseIds()).containsExactly("corrected-clause");
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"DOCS_AT_APPLY,CURRENT_RESTRICTION", "DOCS_FIRST,NONE", "WIN_FIRST,NONE", "UNKNOWN,NONE"})
    @DisplayName("I08 명시된 신청 시 서류 절차만 DB에서 식별해 신청 완료부터 안내한다")
    void explicitProcedure(String procedure, String expected) {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{schedule_pattern}',"
            + "to_jsonb(cast(? as text))) where notice_version_id=900001", procedure);
        jdbc.update("update housing.housing_application_record set current_status='SUBMITTED' "
            + "where housing_application_record_id=990101");
        if (expected.equals("NONE")) {
            assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
        } else {
            assertBothLabels(Label.valueOf(expected));
        }
    }

    @Test
    @DisplayName("I09 검증 실패·원문 충돌 조항이 섞여도 정상 안내와 원문 근거를 보존한다")
    void mixedRestrictions() {
        draftStandard("FIXED", LocalDate.of(2026, 12, 14));
        restriction(VERSION, 2, "invalid", "UNRESOLVED", false,
            List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        restriction(VERSION, 2, "conflict", "PASSED", true,
            List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        activate(VERSION, 2);
        var results = service.findForNotice(990001, IDS, "N-SH428");
        assertThat(results).extracting(RestrictionMatch::restrictionId)
            .containsExactlyInAnyOrder("current", "conflict");
        assertThat(results).allSatisfy(result -> {
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-M08");
            assertThat(result.guidance().evidenceClauseIds()).containsExactly(result.restrictionId() + "-clause");
            if (result.restrictionId().equals("conflict")) {
                assertThat(result.guidance().wording()).isEqualTo(Wording.MAY_BE_RESTRICTED);
            }
        });
    }

    @Test
    @DisplayName("I10 다건 기록에서 권한·직접 입력·종료 제외와 공고별 근거·제출 상태를 보존한다")
    void multipleRecords() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        revision(900002, 2, METHODS);
        restriction(900002, 2, "other-source", "PASSED", false,
            List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        schedule(900002, 2, "winner-other", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 20), null);
        activate(900002, 2);
        jdbc.update("update housing.housing_application_record set current_status='DOCUMENT_TARGET' "
            + "where housing_application_record_id=990102");
        var results = service.findForRecords(990001, Set.of(990101L, 990102L, 990104L, 990105L, 990201L));
        assertThat(results).hasSize(2);
        assertThat(results).filteredOn(result -> result.applicationId() == 990101).singleElement()
            .satisfies(result -> {
                assertThat(result.guidance().label()).isEqualTo(Label.CURRENT_RESTRICTION);
                assertThat(result.guidance().evidenceClauseIds()).containsExactly("current-clause");
                assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 14));
            });
        assertThat(results).filteredOn(result -> result.applicationId() == 990102).singleElement()
            .satisfies(result -> {
                assertThat(result.guidance().label()).isEqualTo(Label.FUTURE_IMPACT);
                assertThat(result.guidance().evidenceClauseIds()).containsExactly("other-source-clause");
                assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 20));
            });
    }

    @Test
    @DisplayName("I11 조회를 반복하거나 날짜가 지나도 신청·제출·회원 입력 버전·판정 기록을 저장하지 않는다")
    void noWritesDuringRead() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        var before = snapshot();
        service.findForRecords(990001, IDS);
        service.findForNotice(990001, IDS, "N-SH428");
        var future = new RestrictionMatchService(query,
            TestClocks.fixedAt(Instant.parse("2030-01-01T00:00:00Z")));
        assertThat(future.findForRecords(990001, IDS)).singleElement()
            .satisfies(result -> assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK));
        assertThat(snapshot()).isEqualTo(before);
    }

    @Test
    @DisplayName("I12 신청 구분 미선택이어도 공고 단위 제한은 안내하고 타 신청 구분의 날짜는 사용하지 않는다")
    void absentTrackAndForeignSchedules() {
        draftStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.execute("""
            insert into housing.housing_application_category overriding system value
            select copied.* from housing.housing_application_category c
            cross join lateral jsonb_populate_record(null::housing.housing_application_category,to_jsonb(c) ||
                '{"apply_track_id":998902,"rule_revision":2,"source_apply_track_id":"AT-foreign"}'::jsonb) copied
            where c.apply_track_id=900001
            """);
        schedule(VERSION, 2, "foreign-date", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2020, 1, 1), 998902L);
        activate(VERSION, 2);
        jdbc.update("update housing.housing_application_record set apply_track_id=null "
            + "where housing_application_record_id=990101");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement()
            .satisfies(result -> {
                assertThat(result.guidance().label()).isEqualTo(Label.CURRENT_RESTRICTION);
                assertThat(result.guidance().wording()).isEqualTo(Wording.RESTRICTED);
                assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 14));
            });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({
        "2026-12-14,60,DAYS,2027-02-12", "2026-12-14,90,DAYS,2027-03-14",
        "2026-12-14,2,WEEKS,2026-12-28", "2026-12-14,6,MONTHS,2027-06-14",
        "2027-01-31,1,MONTHS,2027-02-28", "2028-01-31,1,MONTHS,2028-02-29",
        "2028-02-29,1,YEARS,2029-02-28"
    })
    @DisplayName("I13 스키마의 모든 유지기간 단위와 월말·윤년을 계산하고 종료 당일·다음 날을 구분한다")
    void allPeriodUnits(String start, int value, String unit, String expected) {
        String methods = mapper.writeValueAsString(Map.of("selection_method", List.of(Map.of(
            "selection_method_id", "SM-main", "waitlist_validity",
            Map.of("value", value, "unit", unit, "start_event", "WINNER_ANNOUNCE")))));
        revision(VERSION, 2, methods);
        restriction(VERSION, 2, "hold", "PASSED", false, List.of("RESERVE_HOLD"), List.of(), "SM-main");
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.parse(start), null);
        activate(VERSION, 2);
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=990101");
        LocalDate end = LocalDate.parse(expected);
        assertThat(query.findRecords(990001, IDS)).singleElement().satisfies(context ->
            assertThat(context.restrictions()).singleElement().satisfies(source ->
                assertThat(source.rule().waitlistEnd()).isEqualTo(end)));
        for (int offset : List.of(-1, 0, 1)) {
            var datedService = new RestrictionMatchService(query, TestClocks.fixedAt(
                end.plusDays(offset).atStartOfDay(ZoneOffset.UTC).toInstant()));
            assertThat(datedService.findForRecords(990001, IDS)).singleElement().satisfies(result ->
                assertThat(result.guidance().label()).isEqualTo(offset > 0
                    ? Label.STATUS_CHECK : Label.CURRENT_RESTRICTION));
        }
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"NO_REFERENCE", "WRONG_REFERENCE", "NO_METHODS", "NO_PERIOD", "NO_START_EVENT",
        "MISSING_DATE", "TBD", "INDIVIDUAL_NOTICE", "CONFLICT"})
    @DisplayName("I14 유지기간 참조·기간·시작점·날짜 미확인 또는 충돌이면 만료일을 추측하지 않는다")
    void uncertainWaitlistPeriod(String scenario) {
        String support = switch (scenario) {
            case "NO_METHODS" -> "{}";
            case "NO_PERIOD" -> "{\"selection_method\":[{\"selection_method_id\":\"SM-main\"}]}";
            case "NO_START_EVENT" -> """
                {"selection_method":[{"selection_method_id":"SM-main","waitlist_validity":
                    {"value":60,"unit":"DAYS"}}]}
                """;
            default -> METHODS;
        };
        revision(VERSION, 2, support);
        restriction(VERSION, 2, "hold", "PASSED", scenario.equals("CONFLICT"), List.of("RESERVE_HOLD"),
            List.of(), scenario.equals("NO_REFERENCE") ? "" : scenario.equals("WRONG_REFERENCE") ? "wrong" : "SM-main");
        if (!scenario.equals("MISSING_DATE")) {
            String status = List.of("TBD", "INDIVIDUAL_NOTICE").contains(scenario) ? scenario : "FIXED";
            schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", status,
                status.equals("FIXED") ? LocalDate.of(2020, 1, 1) : null, null);
        }
        activate(VERSION, 2);
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=990101");
        assertThat(query.findRecords(990001, IDS)).singleElement().satisfies(context ->
            assertThat(context.restrictions()).singleElement().satisfies(source ->
                assertThat(source.rule().waitlistEnd()).isNull()));
        assertThat(service.findForRecords(990001, IDS)).singleElement().satisfies(result -> {
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
            assertThat(result.guidance().releaseDate()).isNull();
            assertThat(result.guidance().wording()).isEqualTo(scenario.equals("CONFLICT")
                ? Wording.MAY_BE_RESTRICTED : Wording.RESTRICTED);
        });
    }

    @Test
    @DisplayName("I15 새 공고에만 제한 조항이 있어도 기존 공고에 조항이 없으면 두 코드는 안내하지 않는다")
    void targetOnlyRestriction() {
        revision(VERSION, 2, METHODS);
        activate(VERSION, 2);
        revision(900002, 2, METHODS);
        restriction(900002, 2, "target-only", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        activate(900002, 2);
        assertThat(service.findForRecords(990001, IDS)).isEmpty();
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @Test
    @DisplayName("I18 B14 대상 공고에만 예비 교체 조항이 있어도 대상 공고를 근거로 실제 기록에 미래 영향 안내를 낸다")
    void noticeReserveReplacementUsesTargetEvidence() {
        configureReserveComparison();
        restriction(900002, 2, "target-reserve", "PASSED", true,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(990101L);
            assertThat(result.restrictionId()).isEqualTo("target-reserve");
            assertThat(result.guidance().restrictionCode()).isEqualTo("RESERVE_REPLACED");
            assertThat(result.guidance().label()).isEqualTo(Label.FUTURE_IMPACT);
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_MAY_BE_REPLACED);
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-SH428");
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-M08");
            assertThat(result.guidance().recordNoticeId()).isEqualTo("N-M08");
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-SH428");
            assertThat(result.guidance().evidenceClauseIds()).containsExactly("target-reserve-clause");
        });
    }

    @Test
    @DisplayName("I19 B14 기존 기록에만 예비 교체 조항이 있어도 기존 공고를 근거로 응답하고 상태가 예비가 아니면 제외한다")
    void noticeReserveReplacementUsesRecordEvidenceAndReserveStatus() {
        configureReserveComparison();
        restriction(VERSION, 2, "record-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        restriction(900002, 2, "target-other", "PASSED", false,
            List.of("DOC_SUBMITTED"), List.of(), "");
        activate(900002, 2);

        assertThat(query.findRecords(990001, IDS)).singleElement().satisfies(context -> {
            assertThat(context.record().status()).isEqualTo(ApplicationStatus.RESERVE);
            assertThat(context.facts().legalType()).isEqualTo("NATIONAL");
            assertThat(context.restrictions()).extracting(
                RestrictionMatchQueryRepository.SourceRestriction::restrictionId)
                .contains("record-reserve");
        });
        assertThat(query.findNotice("N-SH428")).isPresent().get().satisfies(context -> {
            assertThat(context.facts().legalType()).isEqualTo("NATIONAL");
            assertThat(context.facts().noticeDate()).isNotNull();
        });

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(990101L);
            assertThat(result.restrictionId()).isEqualTo("record-reserve");
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-M08");
            assertThat(result.guidance().counterpartNoticeId()).isEqualTo("N-SH428");
            assertThat(result.guidance().label()).isEqualTo(Label.FUTURE_IMPACT);
        });

        jdbc.update("update housing.housing_application_record set current_status='SELECTED' "
            + "where housing_application_record_id=990101");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @Test
    @DisplayName("B14 실제 조회 결과는 양쪽 조항 중 기존 기록 조항을 우선하고 날짜 미확정이면 한 줄이다")
    void noticeReserveUsesRecordEvidenceAndDeduplicatesUnknownDates() {
        configureReserveComparison();
        jdbc.update("update housing.notice_version set notice_date_certainty='NEEDS_REVIEW' "
            + "where notice_version_id=900001");
        restriction(VERSION, 2, "record-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        restriction(900002, 2, "target-reserve", "PASSED", true,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(990101L);
            assertThat(result.restrictionId()).isEqualTo("record-reserve");
            assertThat(result.guidance().sourceNoticeId()).isEqualTo("N-M08");
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_ONE_OF_TWO);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isNull();
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"RECORD", "TARGET"})
    @DisplayName("B14는 한쪽에 공개 차수가 없어도 반대편 현재 공개 조항으로 대조한다")
    void noticeReserveUsesOppositeEvidenceWhenRevisionMissing(String missing) {
        configureReserveComparison();
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        long owner = missing.equals("RECORD") ? 900002 : VERSION;
        long withoutRevision = missing.equals("RECORD") ? VERSION : 900002;
        restriction(owner, 2, "published-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        restriction(withoutRevision, 2, "draft-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(owner, 2);
        newVersion(998810, 2, "NV-without-published-revision", withoutRevision);
        revision(998810, 1, METHODS);
        schedule(998810, 1, "draft-apply", "APPLY", "FIXED", LocalDate.of(2025, 1, 1), null);
        jdbc.update("""
            insert into housing.recruitment_unit overriding system value
            select copied.* from housing.recruitment_unit u
            cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                '{"recruit_unit_id":998905,"notice_version_id":998810,"rule_revision":1,
                  "source_recruit_unit_id":"RU-draft"}'::jsonb) copied
            where u.notice_version_id=? and u.rule_revision=0 limit 1
            """, withoutRevision);
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998905,'50000','REGIONAL')");
        jdbc.update("update housing.notice set current_notice_version_id=998810 where notice_id=?", withoutRevision);

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.applicationId()).isEqualTo(990101);
            assertThat(result.restrictionId()).isEqualTo("published-reserve");
            assertThat(result.guidance().sourceNoticeId()).isEqualTo(missing.equals("RECORD") ? "N-SH428" : "N-M08");
            assertThat(result.guidance().evidenceClauseIds()).containsExactly("published-reserve-clause");
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_ONE_OF_TWO);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isNull();
            assertThat(missing.equals("RECORD") ? result.guidance().recordNoticeName()
                : result.guidance().counterpartNoticeName()).isEqualTo(missing.equals("RECORD")
                    ? "제주 청년매입" : "2026년 2차 행복주택 입주자 모집공고 (2026. 8. 28. 공고)");
        });
        assertThat(service.findForNotice(990002, IDS, "N-SH428")).isEmpty();
        if (missing.equals("RECORD")) {
            assertThat(service.findForRecords(990001, IDS)).isEmpty();
        }
    }

    @Test
    @DisplayName("B14 예비 전용 조회는 다른 상태와 타 회원 기록을 읽지 않는다")
    void reserveQueryExcludesNonReserveAndOtherMembers() {
        configureReserveComparison();
        activate(VERSION, 2);
        assertThat(query.findReserveRecordsForNotice(990001, Set.of(990101L, 990102L, 990201L)))
            .extracting(MatchRecord::applicationId).containsExactly(990101L);
        assertThat(query.findReserveRecordsForNotice(990002, Set.of(990101L))).isEmpty();
    }

    @Test
    @DisplayName("B14는 미공개 차수의 조항과 일정을 읽지 않는다")
    void noticeReserveIgnoresUnpublishedRevision() {
        configureReserveComparison();
        restriction(VERSION, 2, "unpublished-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(900002, 2);
        newVersion(998810, 2, "NV-with-draft", VERSION);
        revision(998810, 1, METHODS);
        restriction(998810, 1, "draft-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        schedule(998810, 1, "draft-apply", "APPLY", "FIXED", LocalDate.of(2025, 1, 1), null);
        jdbc.update("update housing.notice set current_notice_version_id=998810 where notice_id=900001");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"RECORD,APPLY", "TARGET,APPLY", "RECORD,WINNER_ANNOUNCE", "TARGET,WINNER_ANNOUNCE"})
    @DisplayName("B14 구분 미선택에서 공통과 구분별 일정이 다르면 영향 공고를 확정하지 않는다")
    void noticeReserveUnselectedTrackWithConflictingSchedule(String side, String event) {
        configureReserveComparison(event.equals("WINNER_ANNOUNCE"));
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        long version = side.equals("RECORD") ? VERSION : 900002;
        addTrack(version, 998902);
        schedule(version, 2, "different-track", event, "FIXED", LocalDate.of(2025, 1, 1), 998902L);
        jdbc.update("update housing.housing_application_record set apply_track_id=null "
            + "where housing_application_record_id=990101");
        restriction(VERSION, 2, "record-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_ONE_OF_TWO);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isNull();
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"RECORD,FIXED,2026-10-01", "TARGET,FIXED,2026-11-20", "RECORD,TBD,",
        "TARGET,TBD,"})
    @DisplayName("구분 미선택에서 일정이 모두 같으면 확정하고 미정 일정이 섞이면 확정하지 않는다")
    void noticeReserveUnselectedTrackWithSameOrUnknownSchedule(String side, String status, @Nullable String date) {
        configureReserveComparison();
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        long version = side.equals("RECORD") ? VERSION : 900002;
        addTrack(version, 998902);
        schedule(version, 2, "track-apply", "APPLY", status, date == null ? null : LocalDate.parse(date), 998902L);
        jdbc.update("update housing.housing_application_record set apply_track_id=null "
            + "where housing_application_record_id=990101");
        restriction(VERSION, 2, "record-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(status.equals("FIXED")
                ? Wording.RESERVE_FUTURE_MAY_BE_REPLACED : Wording.RESERVE_FUTURE_ONE_OF_TWO);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId())
                .isEqualTo(status.equals("FIXED") ? "N-M08" : null);
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"RECORD,APPLY", "TARGET,APPLY", "RECORD,WINNER_ANNOUNCE", "TARGET,WINNER_ANNOUNCE"})
    @DisplayName("공통 일정이 없고 일부 신청 구분의 일정이 없으면 날짜를 확정하지 않는다")
    void noticeReserveUnselectedTrackWithMissingSchedule(String side, String event) {
        configureReserveComparison(event.equals("WINNER_ANNOUNCE"));
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        long version = side.equals("RECORD") ? VERSION : 900002;
        jdbc.update("delete from housing.notice_schedule where notice_version_id=? and rule_revision=2 and event=?",
            version, event);
        addTrack(version, 998902);
        addTrack(version, 998903);
        LocalDate date = event.equals("APPLY")
            ? LocalDate.of(2026, side.equals("RECORD") ? 10 : 11, side.equals("RECORD") ? 1 : 20)
            : LocalDate.of(2026, side.equals("RECORD") ? 10 : 12, 20);
        schedule(version, 2, "one-track", event, "FIXED", date, 998902L);
        jdbc.update("update housing.housing_application_record set apply_track_id=null "
            + "where housing_application_record_id=990101");
        restriction(VERSION, 2, "record-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_ONE_OF_TWO);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isNull();
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"RECORD,APPLY", "TARGET,APPLY", "RECORD,WINNER_ANNOUNCE", "TARGET,WINNER_ANNOUNCE"})
    @DisplayName("공통 일정 없이 모든 신청 구분의 날짜가 같으면 날짜를 비교한다")
    void noticeReserveUnselectedTracksWithSameSchedules(String side, String event) {
        configureReserveComparison(event.equals("WINNER_ANNOUNCE"));
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        long version = side.equals("RECORD") ? VERSION : 900002;
        jdbc.update("delete from housing.notice_schedule where notice_version_id=? and rule_revision=2 and event=?",
            version, event);
        addTrack(version, 998902);
        addTrack(version, 998903);
        LocalDate date = event.equals("APPLY")
            ? LocalDate.of(2026, side.equals("RECORD") ? 10 : 11, side.equals("RECORD") ? 1 : 20)
            : LocalDate.of(2026, side.equals("RECORD") ? 10 : 12, 20);
        schedule(version, 2, "first-track", event, "FIXED", date, 998902L);
        schedule(version, 2, "second-track", event, "FIXED", date, 998903L);
        jdbc.update("update housing.housing_application_record set apply_track_id=null "
            + "where housing_application_record_id=990101");
        restriction(VERSION, 2, "record-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_MAY_BE_REPLACED);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-M08");
        });
    }

    @Test
    @DisplayName("B14 기록에 신청 구분이 선택되면 다른 구분 일정은 비교에 사용하지 않는다")
    void noticeReserveSelectedTrackExcludesOtherTrackSchedule() {
        configureReserveComparison();
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        jdbc.execute("""
            insert into housing.housing_application_category overriding system value
            select copied.* from housing.housing_application_category c
            cross join lateral jsonb_populate_record(null::housing.housing_application_category,to_jsonb(c) ||
                '{"apply_track_id":998902,"rule_revision":2,"natural_key":"selected-track"}'::jsonb) copied
            where c.apply_track_id=900001
            """);
        jdbc.update("delete from housing.notice_schedule where notice_version_id=900001 and rule_revision=2 "
            + "and event='APPLY' and apply_track_id is null");
        schedule(VERSION, 2, "selected-apply", "APPLY", "FIXED", LocalDate.of(2026, 10, 1), 998902L);
        addTrack(VERSION, 998904);
        schedule(VERSION, 2, "other-apply", "APPLY", "FIXED", LocalDate.of(2025, 1, 1), 998904L);
        restriction(VERSION, 2, "record-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESERVE_FUTURE_MAY_BE_REPLACED);
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-M08");
        });
    }

    @Test
    @DisplayName("B14 예비 대조는 이전 공개 차수와 이후 미공개 차수의 조항·일정을 쓰지 않는다")
    void noticeReserveUsesOnlyCurrentPublishedRevision() {
        configureReserveComparison();
        jdbc.update("update housing.notice_version set notice_date='2026-09-01' "
            + "where notice_version_id in (900001,900002)");
        restriction(VERSION, 2, "old-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        revision(VERSION, 3, METHODS);
        schedule(VERSION, 3, "current-apply", "APPLY", "FIXED", LocalDate.of(2026, 10, 1), null);
        activate(VERSION, 3);
        revision(VERSION, 4, METHODS);
        restriction(VERSION, 4, "draft-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        schedule(VERSION, 4, "draft-apply", "APPLY", "FIXED", LocalDate.of(2028, 1, 1), null);
        restriction(900002, 2, "target-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        activate(900002, 2);

        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.restrictionId()).isEqualTo("target-reserve");
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeId()).isEqualTo("N-M08");
        });
    }

    @Test
    @DisplayName("대상 공고의 공개 지역이 하나면 근거·영향 공고 이름에 기존 짧은 이름을 쓴다")
    void noticeReserveTargetUsesPublishedShortName() {
        configureReserveComparison();
        restriction(900002, 2, "target-reserve", "PASSED", false,
            List.of("RESERVE_REPLACED"), List.of(), "");
        jdbc.update("update housing.supply_type_mapping set supply_type_name='테스트국민임대' "
            + "where supply_type_mapping_id=24");
        jdbc.execute("""
            insert into housing.recruitment_unit overriding system value
            select copied.* from housing.recruitment_unit u
            cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                '{"recruit_unit_id":998903,"rule_revision":2,"source_recruit_unit_id":"RU-short"}'::jsonb) copied
            where u.notice_version_id=900002 and u.rule_revision=0 limit 1
            """);
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998903,'50000','REGIONAL')");
        activate(VERSION, 2);
        activate(900002, 2);
        String province = jdbc.queryForObject("select province_name from housing.region where region_code='50000'",
            String.class);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().sourceNoticeName()).isEqualTo(province + " 테스트국민임대");
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeName())
                .isEqualTo(province + " 테스트국민임대");
        });
    }

    @Test
    @DisplayName("대상 공고에 지역을 알 수 없는 모집단위가 섞이면 원문 제목을 쓴다")
    void noticeReserveTargetWithIncompleteRegionUsesOriginalTitle() {
        configureReserveComparison();
        restriction(900002, 2, "target-reserve", "PASSED", false, List.of("RESERVE_REPLACED"), List.of(), "");
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{title}',"
            + "to_jsonb('지역 미확인 대상 공고'::text)) where notice_version_id=900002");
        for (int id : List.of(998903, 998904)) {
            jdbc.update("""
                insert into housing.recruitment_unit overriding system value
                select copied.* from housing.recruitment_unit u
                cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                    jsonb_build_object('recruit_unit_id',cast(? as bigint),'rule_revision',2,
                        'source_recruit_unit_id',cast(? as text),'natural_key',cast(? as text))) copied
                where u.notice_version_id=900002 and u.rule_revision=0 limit 1
                """, id, "RU-" + id, "unit-" + id);
        }
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998903,'50000','REGIONAL')");
        activate(VERSION, 2);
        activate(900002, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().sourceNoticeName()).isEqualTo("지역 미확인 대상 공고");
            assertThat(result.guidance().futureReserveImpact()).isNotNull();
            assertThat(result.guidance().futureReserveImpact().affectedNoticeName()).isEqualTo("지역 미확인 대상 공고");
        });
    }

    @Test
    @DisplayName("공개 조항부터 B14 HTTP까지 영향 공고와 실제 기록·근거 공고를 전달한다")
    void noticeReserveReturnsActualHttpJson() throws Exception {
        configureReserveComparison();
        restriction(900002, 2, "target-reserve", "PASSED", true,
            List.of("RESERVE_REPLACED"), List.of(), "");
        activate(VERSION, 2);
        activate(900002, 2);
        SecurityContextHolder.getContext().setAuthentication(
            new UsernamePasswordAuthenticationToken(990001L, null, List.of()));
        try {
            mvc.perform(get("/api/me/notices/{noticeId}/multiple-application-notices", "N-SH428"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalCount").value(1))
                .andExpect(jsonPath("$.data.items[0].applicationId").value("990101"))
                .andExpect(jsonPath("$.data.items[0].wording").value("RESERVE_FUTURE_MAY_BE_REPLACED"))
                .andExpect(jsonPath("$.data.items[0].sourceNoticeId").value("N-SH428"))
                .andExpect(jsonPath("$.data.items[0].recordNoticeId").value("N-M08"))
                .andExpect(jsonPath("$.data.items[0].affectedNoticeId").value("N-SH428"))
                .andExpect(jsonPath("$.data.items[0].affectedNoticeName").isNotEmpty());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"NO_CURRENT_VERSION", "NO_PUBLISHED_REVISION", "FAILED_EXTRACTION"})
    @DisplayName("I16 공고 연결·공개 추출 결과가 없거나 추출 실패면 기존 조항을 재사용하지 않는다")
    void missingPublishedSource(String scenario) {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        if (scenario.equals("NO_CURRENT_VERSION")) {
            jdbc.update("update housing.notice set current_notice_version_id=null where notice_id=900001");
        } else {
            newVersion(998810, 2, "NV-no-publication");
            if (scenario.equals("FAILED_EXTRACTION")) {
                jdbc.execute("""
                    insert into housing.notice_revision
                        (notice_version_id,rule_revision,processing_status,processing_failure_detail,
                         extracted_at,supporting_objects_json)
                    values(998810,0,'FAILED','EXTRACT_FAILED',now(),'{}')
                    """);
            }
            jdbc.update("update housing.notice set current_notice_version_id=998810 where notice_id=900001");
        }
        assertThat(service.findForRecords(990001, IDS)).isEmpty();
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
    }

    @Test
    @DisplayName("I17 원문 상품 목록이 바뀌면 다음 조회에서 같은 상품이라도 목록 밖은 제외한다")
    void correctedProductScope() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        assertBothLabels(Label.CURRENT_RESTRICTION);
        revision(VERSION, 3, METHODS);
        restriction(VERSION, 3, "new-scope", "PASSED", false,
            List.of("DOC_SUBMITTED"), List.of("LH:NEWLYWED", "LH:JEONSE"), "SM-main");
        activate(VERSION, 3);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).isEmpty();
        assertThat(service.findForRecords(990001, IDS)).singleElement().satisfies(result ->
            assertThat(result.productKeys()).containsExactly("LH:NEWLYWED", "LH:JEONSE"));
    }

    @Test
    @DisplayName("서류제출 종료가 해제 사건이면 종료일을 사용하고 발표일은 사용하지 않는다")
    void documentSubmissionEndIsReleaseEvent() {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "deadline", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main",
            Map.of("release_events", List.of(Map.of("restriction_code", "DOC_SUBMITTED", "event", "DOC_SUBMIT_END"))));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 18), null);
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,end_date_value,
                 payload_json,source_schedule_item_id)
            values(900001,2,'submit','DOC_SUBMIT','FIXED','2026-12-08','2026-12-10','{}','submit')
            """);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.DOC_SUBMIT_END);
            assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 10));
        });
        var after = new RestrictionMatchService(query,
            TestClocks.fixedAt(Instant.parse("2026-12-11T00:00:00Z")));
        assertThat(after.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESULT_CHECK);
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.DOC_SUBMIT_END);
        });
    }

    @Test
    @DisplayName("해제 사건이 없으면 기존대로 발표일을 사용한다")
    void absentReleaseEventFallsBackToAnnouncement() {
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement()
            .satisfies(result -> {
                assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.ANNOUNCEMENT);
                assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 14));
            });
    }

    @Test
    @DisplayName("지역 범위가 있는 제한은 지역 비교 없이 가능성 문형으로 안내한다")
    void regionalScopeProducesQualifiedWarning() {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "regional", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main",
            Map.of("region_scope", "서울특별시"));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().wording()).isEqualTo(Wording.MAY_BE_RESTRICTED);
            assertThat(result.guidance().regionCheckRequired()).isTrue();
            assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK);
        });
    }

    @Test
    @DisplayName("지역과 하위 유형이 확인되면 원문 제목 대신 짧은 공고명을 문장에 사용한다")
    void shortNoticeName() {
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{title}',"
            + "to_jsonb('2026년 제주 지역 청년 매입임대주택 입주자 모집 공고'::text)) where notice_version_id=900001");
        jdbc.update("""
            update housing.supply_type_mapping set supply_type_name='청년매입'
            where supply_type_mapping_id=(select supply_type_mapping_id from housing.notice where notice_id=900001)
            """);
        revision(VERSION, 2, METHODS);
        jdbc.execute("""
            insert into housing.recruitment_unit overriding system value
            select copied.* from housing.recruitment_unit u
            cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                '{"recruit_unit_id":998903,"rule_revision":2,"source_recruit_unit_id":"RU-short"}'::jsonb) copied
            where u.notice_version_id=900001 and u.rule_revision=0 limit 1
            """);
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998903,'50000','REGIONAL')");
        restriction(VERSION, 2, "short", "PASSED", false, List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result ->
            assertThat(result.guidance().sourceNoticeName()).isEqualTo("제주 청년매입"));
    }

    @Test
    @DisplayName("지역 정보가 부족하면 원문 공고 제목을 그대로 사용한다")
    void missingRegionUsesOriginalTitle() {
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{title}',"
            + "to_jsonb('2026년 제주 지역 청년 매입임대주택 입주자 모집 공고'::text)) where notice_version_id=900001");
        publishStandard("FIXED", LocalDate.of(2026, 12, 14));
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement()
            .satisfies(result -> assertThat(result.guidance().sourceNoticeName())
                .isEqualTo("2026년 제주 지역 청년 매입임대주택 입주자 모집 공고"));
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"TBD", "INDIVIDUAL_NOTICE"})
    @DisplayName("서류제출 종료일 미정은 발표일로 대체하거나 경과한 것으로 판단하지 않는다")
    void unknownDocumentEndDoesNotUseAnnouncement(String status) {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "deadline-unknown", "PASSED", false, List.of("DOC_SUBMITTED"),
            List.of(), "SM-main", Map.of("release_events",
                List.of(Map.of("restriction_code", "DOC_SUBMITTED", "event", "DOC_SUBMIT_END"))));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2020, 1, 1), null);
        schedule(VERSION, 2, "submit", "DOC_SUBMIT", status, null, null);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().label()).isEqualTo(Label.CURRENT_RESTRICTION);
            assertThat(result.guidance().wording()).isEqualTo(Wording.RESTRICTED);
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.DOC_SUBMIT_END);
            assertThat(result.guidance().releaseDate()).isNull();
        });
    }

    @Test
    @DisplayName("다른 제한 코드의 해제 사건은 서류제출 제한의 발표일을 바꾸지 않는다")
    void otherRestrictionReleaseDoesNotChangeDocumentRelease() {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "other-release", "PASSED", false,
            List.of("DOC_SUBMITTED", "RESERVE_HOLD"), List.of(), "SM-main",
            Map.of("release_events", List.of(Map.of("restriction_code", "RESERVE_HOLD", "event", "DOC_SUBMIT_END"))));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        schedule(VERSION, 2, "submit", "DOC_SUBMIT", "FIXED", LocalDate.of(2026, 12, 10), null);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().releaseEvent()).isEqualTo(ReleaseEvent.ANNOUNCEMENT);
            assertThat(result.guidance().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 14));
        });
    }

    @Test
    @DisplayName("지역 범위가 있으면 제출 전에도 앞으로 영향 라벨과 가능성 문형을 사용한다")
    void regionalScopeQualifiesFutureImpact() {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "regional-future", "PASSED", false,
            List.of("DOC_SUBMITTED"), List.of(), "SM-main", Map.of("region_scope", "서울특별시"));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        activate(VERSION, 2);
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().label()).isEqualTo(Label.FUTURE_IMPACT);
            assertThat(result.guidance().wording()).isEqualTo(Wording.MAY_RESTRICT);
            assertThat(result.guidance().regionCheckRequired()).isTrue();
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @ValueSource(strings = {"RESERVE", "SELECTED"})
    @DisplayName("지역 범위가 있는 예비·당첨 안내도 현재 신청 불가 대신 상태 확인으로 표시한다")
    void regionalReserveRequiresReview(String status) {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "regional-hold", "PASSED", false,
            List.of("RESERVE_HOLD"), List.of(), "SM-main", Map.of("region_scope", "서울특별시"));
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        activate(VERSION, 2);
        jdbc.update("update housing.housing_application_record set current_status=? "
            + "where housing_application_record_id=990101", status);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result -> {
            assertThat(result.guidance().label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(result.guidance().wording()).isEqualTo(Wording.MAY_BE_RESTRICTED);
            assertThat(result.guidance().regionCheckRequired()).isTrue();
        });
    }

    @Test
    @DisplayName("모집단위 중 지역을 확인하지 못한 곳이 있으면 짧은 이름을 추정하지 않는다")
    void incompleteRegionUsesOriginalTitle() {
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{title}',"
            + "to_jsonb('2026년 제주 지역 청년 매입임대주택 입주자 모집 공고'::text)) where notice_version_id=900001");
        jdbc.update("""
            update housing.supply_type_mapping set supply_type_name='청년매입'
            where supply_type_mapping_id=(select supply_type_mapping_id from housing.notice where notice_id=900001)
            """);
        revision(VERSION, 2, METHODS);
        for (int id : List.of(998903, 998904)) {
            jdbc.update("""
                insert into housing.recruitment_unit overriding system value
                select copied.* from housing.recruitment_unit u
                cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                    jsonb_build_object('recruit_unit_id',cast(? as bigint),'rule_revision',2,
                        'source_recruit_unit_id',cast(? as text),'natural_key',cast(? as text))) copied
                where u.notice_version_id=900001 and u.rule_revision=0 limit 1
                """, id, "RU-" + id, "unit-" + id);
        }
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998903,'50000','REGIONAL')");
        restriction(VERSION, 2, "partial-region", "PASSED", false,
            List.of("DOC_SUBMITTED"), List.of(), "SM-main");
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 14), null);
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result ->
            assertThat(result.guidance().sourceNoticeName())
                .isEqualTo("2026년 제주 지역 청년 매입임대주택 입주자 모집 공고"));
    }

    @Test
    @DisplayName("하위 유형 정보가 없으면 원문 공고 제목을 사용한다")
    void missingSupplyTypeUsesOriginalTitle() {
        jdbc.update("update housing.notice set supply_type_mapping_id=null where notice_id=900001");
        jdbc.update("update housing.notice_version set payload_json=jsonb_set(payload_json,'{title}',"
            + "to_jsonb('하위 유형을 알 수 없는 원문 공고 제목'::text)) where notice_version_id=900001");
        draftStandard("FIXED", LocalDate.of(2026, 12, 14));
        jdbc.execute("""
            insert into housing.recruitment_unit overriding system value
            select copied.* from housing.recruitment_unit u
            cross join lateral jsonb_populate_record(null::housing.recruitment_unit,to_jsonb(u) ||
                '{"recruit_unit_id":998903,"rule_revision":2,"source_recruit_unit_id":"RU-short"}'::jsonb) copied
            where u.notice_version_id=900001 and u.rule_revision=0 limit 1
            """);
        jdbc.update("insert into housing.recruitment_unit_region(recruit_unit_id,region_code,region_scope) "
            + "values(998903,'50000','REGIONAL')");
        activate(VERSION, 2);
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement().satisfies(result ->
            assertThat(result.guidance().sourceNoticeName()).isEqualTo("하위 유형을 알 수 없는 원문 공고 제목"));
    }

    private void assertBothLabels(Label expected) {
        assertThat(service.findForRecords(990001, IDS)).singleElement()
            .satisfies(result -> assertThat(result.guidance().label()).isEqualTo(expected));
        assertThat(service.findForNotice(990001, IDS, "N-SH428")).singleElement()
            .satisfies(result -> assertThat(result.guidance().label()).isEqualTo(expected));
    }

    private void publishStandard(String status, @Nullable LocalDate date) {
        draftStandard(status, date);
        activate(VERSION, 2);
    }

    private void draftStandard(String status, @Nullable LocalDate date) {
        revision(VERSION, 2, METHODS);
        restriction(VERSION, 2, "current", "PASSED", false,
            List.of("DOC_SUBMITTED", "RESERVE_HOLD"), List.of(), "SM-main");
        schedule(VERSION, 2, "winner", "WINNER_ANNOUNCE", status, date, null);
        schedule(VERSION, 2, "submit-end", "DOC_SUBMIT", "FIXED", LocalDate.of(2026, 12, 10), null);
    }

    private void configureReserveComparison() {
        configureReserveComparison(false);
    }

    private void configureReserveComparison(boolean sameApplyDate) {
        jdbc.update("update housing.supply_type_mapping set legal_type='NATIONAL' "
            + "where supply_type_mapping_id in (10, 24)");
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=990101");
        revision(VERSION, 2, METHODS);
        schedule(VERSION, 2, "record-apply", "APPLY", "FIXED", LocalDate.of(2026, 10, 1), null);
        schedule(VERSION, 2, "record-winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 10, 20), null);
        revision(900002, 2, METHODS);
        schedule(900002, 2, "target-apply", "APPLY", "FIXED",
            sameApplyDate ? LocalDate.of(2026, 10, 1) : LocalDate.of(2026, 11, 20), null);
        schedule(900002, 2, "target-winner", "WINNER_ANNOUNCE", "FIXED", LocalDate.of(2026, 12, 20), null);
    }

    private void revision(long version, int revision, String supporting) {
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values(?,?,'COMPLETE',now(),cast(? as jsonb))
            """, version, revision, supporting);
    }

    private void restriction(long version, int revision, String id, String validation, boolean conflict,
        List<String> codes, List<String> products, String method) {
        restriction(version, revision, id, validation, conflict, codes, products, method, Map.of());
    }

    private void restriction(long version, int revision, String id, String validation, boolean conflict,
        List<String> codes, List<String> products, String method, Map<String, Object> options) {
        var fields = new java.util.HashMap<>(options);
        fields.put("validation_status", validation);
        fields.put("source_conflict", conflict);
        fields.put("waitlist_selection_method_id", method);
        String payload = mapper.writeValueAsString(fields);
        jdbc.update("""
            insert into housing.multiple_housing_applications_restriction
                (notice_version_id,rule_revision,natural_key,restriction_codes_json,same_type_supply_keys_json,
                 compare_basis,payload_json,source_duplicate_restriction_id)
            values(?,?,?,cast(? as jsonb),cast(? as jsonb),'SAME_PRODUCT',cast(? as jsonb),?)
            """, version, revision, id, mapper.writeValueAsString(codes), mapper.writeValueAsString(products),
            payload, id);
        Long clause = jdbc.queryForObject("""
            insert into housing.source_evidence
                (notice_version_id,document_id,rule_revision,locator_json,source_text,source_clause_id,
                 text_hash,clause_kind,payload_json)
            select ?,d.document_id,?,e.locator_json,e.source_text,?,e.text_hash,e.clause_kind,e.payload_json
            from housing.source_evidence e
            join housing.notice_document d on d.notice_version_id=?
            where e.notice_version_id=900001 order by e.clause_id,d.document_id limit 1
            returning clause_id
            """, Long.class, version, revision, id + "-clause", version);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            values(?,?,'duplicate_restriction',?,?,'REFERENCE')
            """, version, revision, id, clause);
    }

    private void schedule(long version, int revision, String id, String event, String status,
        @Nullable LocalDate date, @Nullable Long track) {
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,apply_track_id,
                 payload_json,source_schedule_item_id)
            values(?,?,?,?,?,?,?,'{}',?)
            """, version, revision, id, event, status, date, track, id);
    }

    private void activate(long version, int revision) {
        jdbc.queryForList("select housing.activate_notice_revision(?,?)", version, revision);
    }

    private void newVersion(long id, int number, String sourceId) {
        newVersion(id, number, sourceId, VERSION);
    }

    private void newVersion(long id, int number, String sourceId, long previous) {
        jdbc.update("""
            insert into housing.notice_version overriding system value
            select copied.* from housing.notice_version v
            cross join lateral jsonb_populate_record(null::housing.notice_version,to_jsonb(v) ||
                jsonb_build_object('notice_version_id',cast(? as bigint),'version_no',cast(? as integer),
                    'source_notice_version_id',cast(? as text),'previous_version_id',cast(? as bigint),
                    'rule_revision',null)) copied
            where v.notice_version_id=?
            """, id, number, sourceId, previous, previous);
        jdbc.update("""
            insert into housing.notice_document
                (notice_version_id,document_kind,file_format,source_url,processing_status,source_document_id)
            select ?,document_kind,file_format,source_url,processing_status,source_document_id
            from housing.notice_document where notice_version_id=? order by document_id limit 1
            """, id, previous);
    }

    private void addTrack(long version, long track) {
        jdbc.update("""
            insert into housing.housing_application_category overriding system value
            select copied.* from housing.housing_application_category c
            cross join lateral jsonb_populate_record(null::housing.housing_application_category,to_jsonb(c) ||
                jsonb_build_object('apply_track_id',cast(? as bigint),'rule_revision',2,
                    'source_apply_track_id',cast(? as text),'natural_key',cast(? as text))) copied
            where c.notice_version_id=? and c.rule_revision=0 limit 1
            """, track, "AT-" + track, "track-" + track, version);
    }

    private Map<String, Object> snapshot() {
        return Map.of(
            "applications", jdbc.queryForList("select to_jsonb(a)::text from housing.housing_application_record a "
                + "order by housing_application_record_id"),
            "submissions", jdbc.queryForList("select to_jsonb(f)::text from housing.document_submission_fact f "
                + "order by housing_application_record_id, stage"),
            "members", jdbc.queryForList("select to_jsonb(m)::text from housing.member m order by member_id"),
            "assessments", jdbc.queryForList("select to_jsonb(a)::text from housing.assessment_record a "
                + "order by assessment_record_id"));
    }
}
