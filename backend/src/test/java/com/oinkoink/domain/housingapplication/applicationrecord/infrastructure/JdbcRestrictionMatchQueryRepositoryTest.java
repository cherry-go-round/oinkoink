package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.Set;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository.MatchRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Procedure;
import com.oinkoink.support.TestcontainersConfiguration;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class JdbcRestrictionMatchQueryRepositoryTest {
    @Autowired
    private RestrictionMatchQueryRepository query;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    @DisplayName("AI 적재 형식의 evidence_link에서 제한 외부 ID에 연결된 원문 조항을 읽는다")
    void readsAiEvidenceLinksInsteadOfPayload() {
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values(900001,2,'COMPLETE',now(),'{}')
            """);
        jdbc.update("""
            insert into housing.multiple_housing_applications_restriction
                (notice_version_id,rule_revision,natural_key,restriction_codes_json,
                 compare_basis,payload_json,source_duplicate_restriction_id)
            values(900001,2,'doc','["DOC_SUBMITTED"]','SAME_PRODUCT',
                '{"validation_status":"PASSED","source_conflict":false}','DR-real')
            """);
        String clause = jdbc.queryForObject("""
            select source_clause_id from housing.source_evidence
            where notice_version_id=900001 order by clause_id limit 1
            """, String.class);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            select 900001,2,'duplicate_restriction','DR-real',clause_id,'REFERENCE'
            from housing.source_evidence where notice_version_id=900001 order by clause_id limit 1
            """);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            select 900001,2,'duplicate_restriction','DR-other',clause_id,'REFERENCE'
            from housing.source_evidence where notice_version_id=900001 order by clause_id offset 1 limit 1
            """);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            select 900001,2,'rule','DR-real',clause_id,'REFERENCE'
            from housing.source_evidence where notice_version_id=900001 order by clause_id offset 1 limit 1
            """);
        jdbc.execute("select housing.activate_notice_revision(900001,2)");
        assertThat(query.findRecords(990001, Set.of(990101L))).singleElement()
            .satisfies(context -> assertThat(context.restrictions()).singleElement().satisfies(source -> {
                assertThat(source.restrictionId()).isEqualTo("DR-real");
                assertThat(source.rule().evidenceClauseIds()).containsExactly(clause);
            }));
    }

    @Test
    @DisplayName("본인의 요청한 유효 공고 연결 기록만 읽고 제출일 없는 제출 사실도 인정한다")
    void isolatesOwnerAndOmitsManualClosedDeletedAndUnrequestedRecords() {
        assertThat(query.findRecords(990001, Set.of(990101L, 990104L, 990105L, 990201L, 999999L)))
            .singleElement().satisfies(context -> {
                assertThat(context.applicationId()).isEqualTo(990101);
                assertThat(context.record().submitted()).isTrue();
                assertThat(context.record().noticeId()).isEqualTo("N-M08");
            });
        assertThat(query.findRecords(990001, Set.of())).isEmpty();
    }

    @Test
    @DisplayName("현재 공개 차수를 읽고 서류제출 대상 없는 흐름을 신청 시 서류로 추정하지 않는다")
    void usesPublishedRevisionAndNeverConfusesNoDocumentTargetWithDocumentsAtApply() {
        assertThat(query.findRecords(990001, Set.of(990102L))).singleElement().satisfies(context -> {
            assertThat(context.ruleRevision()).isEqualTo(1);
            assertThat(context.procedure()).isNotEqualTo(Procedure.DOCS_AT_APPLY);
        });
        assertThat(query.findProductKey("missing")).isEmpty();
    }

    @Test
    @DisplayName("예비 지위 교체 짝짓기에 쓰는 법정 유형·공고일·접수 시작일·발표일을 읽는다")
    void readsReserveReplacementFacts() {
        jdbc.update("""
            update housing.notice_version set notice_date='2026-03-01', notice_date_certainty='CONFIRMED'
            where notice_version_id=900001
            """);
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values(900001,2,'COMPLETE',now(),'{}')
            """);
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,end_date_value,
                 payload_json,source_schedule_item_id)
            values (900001,2,'apply','APPLY','FIXED','2026-03-10','2026-03-12','{}','S-apply')
            """);
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,payload_json,
                 source_schedule_item_id)
            values (900001,2,'winner','WINNER_ANNOUNCE','FIXED','2026-04-01','{}','S-winner')
            """);
        jdbc.execute("select housing.activate_notice_revision(900001,2)");

        assertThat(query.findRecords(990001, Set.of(990101L))).singleElement().satisfies(context -> {
            var facts = context.facts();
            assertThat(facts.legalType()).isEqualTo(jdbc.queryForObject("""
                select m.legal_type from housing.notice n
                join housing.supply_type_mapping m on m.supply_type_mapping_id=n.supply_type_mapping_id
                where n.service_notice_id='N-M08'
                """, String.class));
            assertThat(facts.noticeDate()).isEqualTo(LocalDate.of(2026, 3, 1));
            assertThat(facts.noticeDateConfirmed()).isTrue();
            assertThat(facts.applyStart()).isEqualTo(LocalDate.of(2026, 3, 10));
            assertThat(facts.winnerAnnounce()).isEqualTo(LocalDate.of(2026, 4, 1));
        });
    }

    @Test
    @DisplayName("입주 신호는 요청 ids와 무관하게 본인의 진행 중 당첨·계약 완료와 사유 없이 종료한 계약 완료만 읽는다")
    void readsOnlyOwnMoveInSignals() {
        assertThat(query.findMoveInSignals(990001)).isEmpty();

        jdbc.update("update housing.housing_application_record set current_status='SELECTED' "
            + "where housing_application_record_id=990101");
        assertThat(query.findMoveInSignals(990001)).singleElement().satisfies(context -> {
            assertThat(context.applicationId()).isEqualTo(990101);
            assertThat(context.record().status().name()).isEqualTo("SELECTED");
            assertThat(context.record().completed()).isFalse();
            assertThat(context.facts().legalType()).isNotNull();
        });

        jdbc.update("update housing.housing_application_record set current_status='CONTRACTED', "
            + "is_completed=true where housing_application_record_id=990102");
        assertThat(query.findMoveInSignals(990001)).extracting(MatchRecord::applicationId)
            .containsExactlyInAnyOrder(990101L, 990102L);
        assertThat(query.findMoveInSignals(990001)).filteredOn(context -> context.applicationId() == 990102)
            .singleElement().satisfies(context -> {
                assertThat(context.record().completed()).isTrue();
                assertThat(context.record().terminationReason()).isNull();
            });
        assertThat(query.findMoveInSignals(990002)).isEmpty();
    }

    @Test
    @DisplayName("종료 사유가 있는 기록과 종료 목록으로 옮긴 당첨 기록은 입주 신호로 읽지 않고 기존 조회는 바뀌지 않는다")
    void doesNotReadTerminatedOrClosedSelectedAsSignal() {
        jdbc.update("update housing.housing_application_record set current_status='CONTRACTED', "
            + "is_completed=true, termination_reason='WITHDRAWN' where housing_application_record_id=990105");
        jdbc.update("update housing.housing_application_record set current_status='SELECTED', "
            + "is_completed=true where housing_application_record_id=990102");

        assertThat(query.findMoveInSignals(990001)).isEmpty();
        assertThat(query.findRecords(990001, Set.of(990102L, 990105L))).isEmpty();
    }

    @Test
    @DisplayName("심사 제출 기록을 지우면 신청 단계 제출 기록이 남아도 심사 제출로 보지 않는다")
    void deletingReviewSubmissionDoesNotTreatApplySubmissionAsReviewFact() {
        jdbc.update("delete from housing.document_submission_fact "
            + "where housing_application_record_id=990101 and stage='REVIEW'");
        assertThat(query.findRecords(990001, Set.of(990101L))).singleElement()
            .satisfies(context -> assertThat(context.record().submitted()).isFalse());
    }

    @Test
    @DisplayName("현재 활성 차수의 제한·정정 발표일·상품 목록·원문 근거를 읽는다")
    void readsOnlyActiveRestrictionRevisionAndPreservesEvidenceAndCorrectedDates() {
        jdbc.execute("""
            insert into housing.notice_revision overriding system value
            select copied.*
            from housing.notice_revision r
            cross join lateral jsonb_populate_record(null::housing.notice_revision, to_jsonb(r)
                || '{"notice_revision_id": 998801, "rule_revision": 2, "published_at": null}'::jsonb) copied
            where r.notice_version_id=900001 and r.rule_revision=0
            """);
        jdbc.execute("""
            insert into housing.multiple_housing_applications_restriction
                (notice_version_id,rule_revision,natural_key,restriction_codes_json,
                 same_type_supply_keys_json,compare_basis,payload_json,source_duplicate_restriction_id)
            values (900001,2,'DOC_SUBMITTED|SAME_PRODUCT','["DOC_SUBMITTED"]','["target-product"]',
                'SAME_PRODUCT','{"validation_status":"PASSED","source_conflict":false}', 'DR-test')
            """);
        String clause = jdbc.queryForObject("""
            select source_clause_id from housing.source_evidence
            where notice_version_id=900001 order by clause_id limit 1
            """, String.class);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            select 900001,2,'duplicate_restriction','DR-test',clause_id,'REFERENCE'
            from housing.source_evidence where notice_version_id=900001 order by clause_id limit 1
            """);
        jdbc.execute("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,payload_json,
                 source_schedule_item_id)
            values (900001,2,'winner','WINNER_ANNOUNCE','FIXED','2026-12-18','{}','S-winner')
            """);
        jdbc.execute("select housing.activate_notice_revision(900001,2)");

        assertThat(query.findRecords(990001, Set.of(990101L))).singleElement().satisfies(context -> {
            assertThat(context.ruleRevision()).isEqualTo(2);
            assertThat(context.restrictions()).singleElement().satisfies(source -> {
                assertThat(source.restrictionId()).isEqualTo("DR-test");
                assertThat(source.rule().announcement()).isEqualTo(LocalDate.of(2026, 12, 18));
                assertThat(source.rule().productKeys()).containsExactly("target-product");
                assertThat(source.rule().evidenceClauseIds()).containsExactly(clause);
            });
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"DAYS,60,2027-02-12", "MONTHS,6,2027-06-14", "DAYS,90,2027-03-14"})
    @DisplayName("참조한 선정 방식의 예비 유지기간을 일수와 달력 월로 구분하여 계산한다")
    void waitlistPeriodUsesReferencedMethodAndCalendarUnit(String unit, int value, String expected) {
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values (900001,2,'COMPLETE',now(),jsonb_build_object('selection_method',jsonb_build_array(
                jsonb_build_object('selection_method_id','SM-test','waitlist_validity',
                    jsonb_build_object('value',cast(? as integer),'unit',cast(? as text),
                        'start_event','WINNER_ANNOUNCE')))))
            """, value, unit);
        jdbc.execute("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,payload_json,
                 source_schedule_item_id)
            values (900001,2,'winner','WINNER_ANNOUNCE','FIXED','2026-12-14','{}','S-winner')
            """);
        jdbc.execute("""
            insert into housing.multiple_housing_applications_restriction
                (notice_version_id,rule_revision,natural_key,restriction_codes_json,
                 compare_basis,payload_json,source_duplicate_restriction_id)
            values (900001,2,'RESERVE_HOLD|SAME_PRODUCT','["RESERVE_HOLD"]','SAME_PRODUCT',
                '{"validation_status":"PASSED","source_conflict":false,
                  "waitlist_selection_method_id":"SM-test"}', 'DR-hold')
            """);
        jdbc.execute("select housing.activate_notice_revision(900001,2)");
        assertThat(query.findRecords(990001, Set.of(990101L))).singleElement()
            .satisfies(context -> assertThat(context.restrictions()).singleElement()
                .satisfies(source -> assertThat(source.rule().waitlistEnd()).isEqualTo(LocalDate.parse(expected))));
    }
}
