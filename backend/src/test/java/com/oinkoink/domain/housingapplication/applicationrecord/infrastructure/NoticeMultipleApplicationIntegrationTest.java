package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.NoticeMultipleApplicationService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.document.application.NoticeEvidenceService;
import com.oinkoink.domain.notice.document.application.dto.response.EvidencesResponse;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/** 티켓 377 시나리오: 실제 DB → 188 대조 → B14 응답. 제주 청년매입 기록으로 경기 청년매입 공고를 연다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class NoticeMultipleApplicationIntegrationTest {
    private static final long OWNER = 990001;
    private static final long OTHER_MEMBER = 990002;
    private static final long JEJU = 900001;
    private static final long THIRD = 900003;
    private static final String TARGET_NOTICE = "N-SH428";

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private RestrictionMatchQueryRepository reviewQuery;

    @Autowired
    private ApplicationRecordQueryRepository cards;

    @Autowired
    private NoticeQueryRepository notices;

    @Autowired
    private NoticeEvidenceService evidences;

    @Autowired
    private JsonMapper mapper;

    private NoticeMultipleApplicationService service;

    @BeforeEach
    void setUp() {
        var reviews = new RestrictionMatchService(reviewQuery,
            TestClocks.fixedAt(Instant.parse("2026-12-01T00:00:00Z")));
        service = new NoticeMultipleApplicationService(notices, cards, reviews);
        product(JEJU, """
            {"product_key":"LH:YOUTH","schedule_pattern":"DOCS_FIRST","title":"제주 청년매입"}
            """);
        product(900002, """
            {"product_key":"LH:YOUTH"}
            """);
        product(THIRD, """
            {"product_key":"LH:YOUTH","schedule_pattern":"DOCS_FIRST","title":"세 번째 청년매입"}
            """);
        // 픽스처의 990102는 보는 공고(N-SH428)의 진행 중 기록이다. 아직 신청하지 않은 공고를 보는 경우를 기본으로 두려고 종료한다.
        // 이미 신청한 공고는 appliedNoticeDoesNotSayCannotApply에서 다시 연다(-333).
        setTargetRecordCompleted(true);
    }

    @Test
    @DisplayName("서류제출 대상은 앞으로 영향, 제출하면 지금 신청 불가, 미선정이면 안내가 사라진다")
    void lifecycleOfJejuRecord() {
        publish(JEJU, "dx-jeju", false, List.of());
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");

        Item future = find(OWNER).items().getFirst();
        assertThat(future.label()).isEqualTo(Label.FUTURE_IMPACT);
        assertThat(future.wording()).isEqualTo(Wording.WILL_RESTRICT);
        assertThat(future.sourceNoticeName()).contains("제주 청년매입");
        assertThat(future.restrictionCode()).isEqualTo("DOC_SUBMITTED");
        assertThat(future.sourceNoticeId()).isEqualTo("N-M08");

        jdbc.update("""
            insert into housing.document_submission_fact(housing_application_record_id,stage,submitted_on,recorded_at)
            values(990101,'REVIEW',null,now())
            """);
        assertThat(find(OWNER).items()).singleElement()
            .satisfies(item -> assertThat(item.label()).isEqualTo(Label.CURRENT_RESTRICTION));

        jdbc.update("""
            update housing.housing_application_record set is_completed=true, termination_reason='NOT_SELECTED'
            where housing_application_record_id=990101
            """);
        assertThat(find(OWNER).totalCount()).isZero();
    }

    @Test
    @DisplayName("지금 신청 불가가 기록 ID가 더 작아도 앞으로 영향보다 먼저 오고 건수는 전체다")
    void currentRestrictionComesFirstWithTotalCount() {
        publish(JEJU, "dx-jeju", false, List.of());
        publish(THIRD, "dx-third", false, List.of());
        jdbc.update("""
            update housing.housing_application_record set current_status='DOCUMENT_TARGET'
            where housing_application_record_id=990103
            """);

        var response = find(OWNER);

        assertThat(response.totalCount()).isEqualTo(2);
        assertThat(response.items()).extracting(Item::applicationId).containsExactly("990101", "990103");
        assertThat(response.items()).extracting(Item::label)
            .containsExactly(Label.CURRENT_RESTRICTION, Label.FUTURE_IMPACT);
    }

    @Test
    @DisplayName("다른 상품 공고는 같은 상품 키나 동일 유형 목록에 없으면 비교하지 않는다")
    void otherProductIsExcluded() {
        publish(JEJU, "dx-jeju", false, List.of());
        product(900002, """
            {"product_key":"LH:NATIONAL"}
            """);

        assertThat(find(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("원문 동일 유형 목록에 있으면 상품 키가 달라도 안내한다")
    void listedSameTypeProductIsIncluded() {
        publish(JEJU, "dx-jeju", false, List.of("LH:NEWLYWED"));
        product(900002, """
            {"product_key":"LH:NEWLYWED"}
            """);

        assertThat(find(OWNER).items()).extracting(Item::restrictionId).containsExactly("dx-jeju");
    }

    @Test
    @DisplayName("원문 충돌은 신청할 수 없다고 단정하지 않는다")
    void sourceConflictIsNotDefinite() {
        publish(JEJU, "dx-jeju", true, List.of());

        assertThat(find(OWNER).items()).singleElement()
            .satisfies(item -> assertThat(item.wording()).isEqualTo(Wording.MAY_BE_RESTRICTED));
    }

    @Test
    @DisplayName("직접 입력 기록만 있으면 안내하지 않는다")
    void manualRecordIsExcluded() {
        publish(JEJU, "dx-jeju", false, List.of());
        jdbc.update("delete from housing.housing_application_record where housing_application_record_id=990201");
        jdbc.update("update housing.housing_application_record set member_id=? "
            + "where housing_application_record_id=990104", OTHER_MEMBER);

        assertThat(find(OTHER_MEMBER).items()).isEmpty();
    }

    @Test
    @DisplayName("회원은 자기 기록의 안내만 받는다")
    void memberSeesOnlyOwnRecords() {
        publish(JEJU, "dx-jeju", false, List.of());
        jdbc.update("update housing.housing_application_record set current_status='DOCUMENT_TARGET' "
            + "where housing_application_record_id=990201");

        assertThat(find(OWNER).items()).extracting(Item::applicationId).containsExactly("990101");
        assertThat(find(OTHER_MEMBER).items()).extracting(Item::applicationId).containsExactly("990201");
    }

    @Test
    @DisplayName("B14 값으로 A8을 열면 기존 공고의 제한 조항 근거가 나온다")
    void evidenceOpensFromResponseValues() {
        publish(JEJU, "dx-jeju", false, List.of());

        Item item = find(OWNER).items().getFirst();
        var evidence = evidences.getNoticeEvidences(item.sourceNoticeId(), "DUPLICATE_RESTRICTION",
            item.restrictionId());

        assertThat(evidence.items()).extracting(EvidencesResponse.Item::evidenceId)
            .containsExactly("dx-jeju-clause");
    }

    @Test
    @DisplayName("이 공고에 진행 중 기록이 있으면 앞으로 영향은 빼고 지금 제한은 상태 확인으로 바꾼다")
    void appliedNoticeDoesNotSayCannotApply() {
        publish(JEJU, "dx-jeju", false, List.of());
        setTargetRecordCompleted(false);

        assertThat(find(OWNER).items()).singleElement().satisfies(item -> {
            assertThat(item.restrictionId()).isEqualTo("dx-jeju");
            assertThat(item.label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(item.wording()).isEqualTo(Wording.ALREADY_APPLIED_MAY_NOT_COUNT);
            assertThat(item.sourceNoticeId()).isEqualTo("N-M08");
        });

        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=990101");
        assertThat(find(OWNER).items()).isEmpty();
    }

    private void setTargetRecordCompleted(boolean completed) {
        jdbc.update("""
            update housing.housing_application_record set is_completed=?, termination_reason=?
            where housing_application_record_id=990102
            """, completed, completed ? "NOT_SELECTED" : null);
    }

    private MultipleApplicationGuidanceResponse find(long memberId) {
        return service.findNotices(memberId, TARGET_NOTICE);
    }

    private void product(long version, String payload) {
        jdbc.update("update housing.notice_version set payload_json=payload_json || cast(? as jsonb) "
            + "where notice_version_id=?", payload, version);
    }

    private void publish(long version, String id, boolean conflict, List<String> products) {
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values(?,2,'COMPLETE',now(),'{}')
            """, version);
        restriction(version, id, conflict, products);
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,payload_json,
                 source_schedule_item_id)
            values(?,2,'winner','WINNER_ANNOUNCE','FIXED',?,'{}','winner')
            """, version, LocalDate.of(2026, 12, 14));
        jdbc.queryForList("select housing.activate_notice_revision(?,2)", version);
    }

    private void restriction(long version, String id, boolean conflict, List<String> products) {
        String payload = mapper.writeValueAsString(Map.of("validation_status", "PASSED", "source_conflict", conflict));
        jdbc.update("""
            insert into housing.multiple_housing_applications_restriction
                (notice_version_id,rule_revision,natural_key,restriction_codes_json,same_type_supply_keys_json,
                 compare_basis,payload_json,source_duplicate_restriction_id)
            values(?,2,?,'["DOC_SUBMITTED"]',cast(? as jsonb),'SAME_PRODUCT',cast(? as jsonb),?)
            """, version, id, mapper.writeValueAsString(products), payload, id);
        Long clause = jdbc.queryForObject("""
            insert into housing.source_evidence
                (notice_version_id,document_id,rule_revision,locator_json,source_text,source_clause_id,
                 text_hash,clause_kind,payload_json)
            select ?,d.document_id,2,e.locator_json,e.source_text,?,e.text_hash,e.clause_kind,e.payload_json
            from housing.source_evidence e
            join housing.notice_document d on d.notice_version_id=?
            where e.notice_version_id=900001 order by e.clause_id,d.document_id limit 1
            returning clause_id
            """, Long.class, version, id + "-clause", version);
        jdbc.update("""
            insert into housing.evidence_link
                (notice_version_id,rule_revision,owner_kind,source_owner_id,clause_id,role)
            values(?,2,'duplicate_restriction',?,?,'REFERENCE')
            """, version, id, clause);
    }
}
