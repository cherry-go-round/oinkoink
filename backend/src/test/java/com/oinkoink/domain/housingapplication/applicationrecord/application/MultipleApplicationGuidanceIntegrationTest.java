package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.MultipleApplicationGuidanceService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.RestrictionMatchService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response.MultipleApplicationGuidanceResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;
import com.oinkoink.support.TestClocks;
import com.oinkoink.support.TestcontainersConfiguration;

import tools.jackson.databind.json.JsonMapper;

/** 티켓 376 시나리오: 실제 DB → 188 대조 → 카드 안내(B15)와 홈 카드(B1). 상태·제출은 186 쓰기 API 대신 픽스처로 넣는다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/notice/sample-notices.sql", "/housingapplication/application-fixture.sql"})
class MultipleApplicationGuidanceIntegrationTest {
    private static final long OWNER = 990001;
    private static final long OTHER_MEMBER = 990002;
    private static final long JEJU = 900001;
    private static final long JEJU_RECORD = 990101;
    private static final String JEJU_ID = "990101";
    private static final LocalDate ANNOUNCEMENT = LocalDate.of(2026, 12, 14);

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private RestrictionMatchQueryRepository reviewQuery;

    @Autowired
    private ApplicationRecordQueryRepository cards;

    @Autowired
    private LinkedNoticeService linkedNoticeService;

    @Autowired
    private RecordAssessmentService recordAssessmentService;

    @Autowired
    private ActiveApplicationService home;

    @Autowired
    private MultipleApplicationGuidanceService wiredNotices;

    @Autowired
    private JsonMapper mapper;

    @BeforeEach
    void setUp() {
        jdbc.update("""
            update housing.notice_version set payload_json=payload_json ||
                '{"product_key":"LH:YOUTH","schedule_pattern":"DOCS_FIRST","title":"제주 청년매입"}'
            where notice_version_id=900001
            """);
    }

    @Test
    @DisplayName("제주 카드는 제출 전 앞으로 영향, 제출 후 지금 신청 불가, 미선정이면 안내가 사라진다")
    void jejuCardLifecycle() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT);
        jdbc.update("delete from housing.document_submission_fact where housing_application_record_id=?", JEJU_RECORD);

        assertThat(jejuNotice().label()).isEqualTo(Label.FUTURE_IMPACT);
        assertThat(jejuNotice().wording()).isEqualTo(Wording.WILL_RESTRICT);
        assertThat(jejuNotice().releaseEvent()).isEqualTo(ReleaseEvent.ANNOUNCEMENT);
        assertThat(jejuNotice().releaseDate()).isEqualTo(ANNOUNCEMENT);
        assertThat(jejuNotice().sourceNoticeId()).isEqualTo("N-M08");

        jdbc.update("""
            insert into housing.document_submission_fact(housing_application_record_id,stage,submitted_on,recorded_at)
            values(?,'REVIEW',null,now())
            """, JEJU_RECORD);
        assertThat(jejuNotice().label()).isEqualTo(Label.CURRENT_RESTRICTION);
        assertThat(jejuNotice().wording()).isEqualTo(Wording.RESTRICTED);

        jdbc.update("""
            update housing.housing_application_record set is_completed=true, termination_reason='NOT_SELECTED'
            where housing_application_record_id=?
            """, JEJU_RECORD);
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("예비입주자는 발표일이 아니라 계약이나 지위 종료까지 제한한다")
    void reserveRecordHoldsUntilStatusEnd() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED", "RESERVE_HOLD"), List.of(), ANNOUNCEMENT);
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=?", JEJU_RECORD);

        assertThat(jejuNotice().restrictionCode()).isEqualTo("RESERVE_HOLD");
        assertThat(jejuNotice().label()).isEqualTo(Label.CURRENT_RESTRICTION);
        assertThat(jejuNotice().releaseEvent()).isEqualTo(ReleaseEvent.STATUS_END);
    }

    @Test
    @DisplayName("발표일 당일까지 제한을 유지하고 한국 날짜로 다음 날부터 결과 등록을 요청한다")
    void announcementPassedRequestsResultInKoreanDate() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT);

        var lastDay = service(at("2026-12-14T14:59:00Z")).findActiveNotices(OWNER).items();
        var nextDay = service(at("2026-12-14T15:01:00Z")).findActiveNotices(OWNER).items();

        assertThat(lastDay).singleElement()
            .satisfies(item -> assertThat(item.wording()).isEqualTo(Wording.RESTRICTED));
        assertThat(nextDay).singleElement().satisfies(item -> {
            assertThat(item.label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(item.wording()).isEqualTo(Wording.RESULT_CHECK);
        });
    }

    @Test
    @DisplayName("정정공고로 발표일이 바뀌면 카드의 해제 날짜도 새 버전 값이다")
    void correctedNoticeChangesReleaseDate() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT);
        assertThat(jejuNotice().releaseDate()).isEqualTo(ANNOUNCEMENT);

        newVersion(998810, 2, "NV-corrected");
        publish(998810, 0, "dx-corrected", List.of("DOC_SUBMITTED"), List.of(), LocalDate.of(2026, 12, 18));
        jdbc.update("update housing.notice set current_notice_version_id=998810 where notice_id=900001");

        assertThat(jejuNotice().restrictionId()).isEqualTo("dx-corrected");
        assertThat(jejuNotice().releaseDate()).isEqualTo(LocalDate.of(2026, 12, 18));
    }

    @Test
    @DisplayName("여러 기록을 한 번에 계산하고 회원은 자기 기록의 안내만 받는다")
    void memberSeesOnlyOwnRecords() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT);
        jdbc.update("update housing.housing_application_record set current_status='DOCUMENT_TARGET' "
            + "where housing_application_record_id=990201");
        var service = service(at("2026-12-01T00:00:00Z"));

        assertThat(service.findActiveNotices(OWNER).items()).extracting(Item::applicationId)
            .containsExactly(JEJU_ID);
        assertThat(service.findActiveNotices(OTHER_MEMBER).items()).extracting(Item::applicationId)
            .containsExactly("990201");
        assertThat(service.findNotices(OWNER, Set.of(JEJU_RECORD, 990201L))).containsOnlyKeys(JEJU_RECORD);
    }

    @Test
    @DisplayName("직접 입력·조항 없음·검증 실패 기록은 안내하지 않는다")
    void unsupportedRecordsHaveNoNotice() {
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();

        publish(JEJU, 2, "dx-failed", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT, "FAILED");

        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("동일 유형은 원문 목록의 표시명, 없으면 자기 상품명, 표시명 누락은 빈 목록이다")
    void sameTypeNames() {
        mapping("LH:YOUTH", "청년매입임대");
        mapping("LH:NEWLYWED", "신혼매입임대");
        publish(JEJU, 2, "dx-listed", List.of("DOC_SUBMITTED"), List.of("LH:YOUTH", "LH:NEWLYWED"), ANNOUNCEMENT);
        assertThat(jejuNotice().sameTypeNames()).containsExactly("청년매입임대", "신혼매입임대");

        publish(JEJU, 3, "dx-own", List.of("DOC_SUBMITTED"), List.of(), ANNOUNCEMENT);
        assertThat(jejuNotice().sameTypeNames()).containsExactly("청년매입임대");

        publish(JEJU, 4, "dx-unmapped", List.of("DOC_SUBMITTED"), List.of("LH:YOUTH", "LH:UNMAPPED"), ANNOUNCEMENT);
        assertThat(jejuNotice().sameTypeNames()).isEmpty();
    }

    @Test
    @DisplayName("홈 카드 B1에 실제 Bean으로 안내가 연결되고 다른 기록의 카드는 null이다")
    void homeCardIsConnectedToNotices() {
        publish(JEJU, 2, "dx-jeju", List.of("DOC_SUBMITTED"), List.of(), LocalDate.of(2099, 12, 14));

        var items = home.findApplications(OWNER).items();

        assertThat(items).filteredOn(item -> item.applicationId().equals(JEJU_ID)).singleElement()
            .satisfies(item -> {
                assertThat(item.multipleApplicationNotice()).isNotNull();
                assertThat(item.multipleApplicationNotice().restrictionId()).isEqualTo("dx-jeju");
            });
        assertThat(items).filteredOn(item -> !item.applicationId().equals(JEJU_ID))
            .isNotEmpty().allSatisfy(item -> assertThat(item.multipleApplicationNotice()).isNull());
        assertThat(wiredNotices.findActiveNotices(OWNER).totalCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("같은 법정 유형의 예비 두 건은 공고일이 빠른 카드에 안내하고 한쪽이 예비가 아니게 되면 꺼진다")
    void reservePairIsGuidedOnEarlierNoticeAndClearsWhenNoLongerReserve() {
        long sh = 990102;
        jdbc.update("update housing.notice set supply_type_mapping_id="
            + "(select supply_type_mapping_id from housing.notice where notice_id=900002) where notice_id=900001");
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id in (?,?)", JEJU_RECORD, sh);
        publish(JEJU, 2, "dx-jeju", List.of("RESERVE_REPLACED"), List.of(), ANNOUNCEMENT);

        var items = service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items();

        assertThat(items).singleElement().satisfies(item -> {
            assertThat(item.applicationId()).isEqualTo(Long.toString(sh));
            assertThat(item.restrictionCode()).isEqualTo("RESERVE_REPLACED");
            assertThat(item.label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(item.wording()).isEqualTo(Wording.RESERVE_MAY_BE_REPLACED);
            assertThat(item.sourceNoticeId()).isEqualTo("N-M08");
            assertThat(item.restrictionId()).isEqualTo("dx-jeju");
            assertThat(item.counterpartNoticeId()).isEqualTo("N-M08");
            assertThat(item.counterpartNoticeName()).isNotBlank();
        });
        assertThat(wiredNotices.findNotices(OWNER, Set.of(sh, JEJU_RECORD)).get(sh).wording())
            .isEqualTo(Wording.RESERVE_MAY_BE_REPLACED);
        assertThat(mapper.writeValueAsString(items.getFirst()))
            .doesNotContain("affectedNoticeId", "affectedNoticeName");
        assertThat(mapper.writeValueAsString(wiredNotices.findNotices(OWNER, Set.of(sh, JEJU_RECORD)).get(sh)))
            .doesNotContain("affectedNoticeId", "affectedNoticeName");

        jdbc.update("update housing.housing_application_record set current_status='SELECTED' "
            + "where housing_application_record_id=?", JEJU_RECORD);
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("종료 목록으로 옮긴 계약 완료 기록도 예비 카드에 입주 명부 제외를 안내하고 상태·사유가 바뀌면 꺼진다")
    void moveInClearIsGuidedFromClosedContractAndClearsWhenSignalDisappears() {
        long sh = 990102;
        jdbc.update("update housing.notice set supply_type_mapping_id="
            + "(select supply_type_mapping_id from housing.notice where notice_id=900002) where notice_id=900001");
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=?", JEJU_RECORD);
        jdbc.update("update housing.housing_application_record set current_status='CONTRACTED', is_completed=true "
            + "where housing_application_record_id=?", sh);
        publish(JEJU, 2, "dx-jeju", List.of("MOVE_IN_CLEAR"), List.of(), ANNOUNCEMENT);

        var items = service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items();

        assertThat(items).singleElement().satisfies(item -> {
            assertThat(item.applicationId()).isEqualTo(JEJU_ID);
            assertThat(item.restrictionCode()).isEqualTo("MOVE_IN_CLEAR");
            assertThat(item.label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(item.wording()).isEqualTo(Wording.MOVE_IN_WILL_CLEAR);
            assertThat(item.restrictionId()).isEqualTo("dx-jeju");
            assertThat(item.sourceNoticeId()).isEqualTo("N-M08");
            assertThat(item.counterpartNoticeId()).isEqualTo("N-SH428");
            assertThat(item.counterpartNoticeName()).isNotBlank();
            assertThat(item.counterpartStatus()).isEqualTo("CONTRACTED");
        });
        assertThat(wiredNotices.findNotices(OWNER, Set.of(JEJU_RECORD)).get(JEJU_RECORD).wording())
            .isEqualTo(Wording.MOVE_IN_WILL_CLEAR);

        jdbc.update("update housing.housing_application_record set termination_reason='WITHDRAWN' "
            + "where housing_application_record_id=?", sh);
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();

        jdbc.update("update housing.housing_application_record set termination_reason=null, "
            + "current_status='SUBMITTED' where housing_application_record_id=?", sh);
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("예비 카드가 종료되면 입주 명부 제외 안내도 꺼진다")
    void moveInClearClearsWhenReserveCardClosed() {
        jdbc.update("update housing.notice set supply_type_mapping_id="
            + "(select supply_type_mapping_id from housing.notice where notice_id=900002) where notice_id=900001");
        jdbc.update("update housing.housing_application_record set current_status='RESERVE' "
            + "where housing_application_record_id=?", JEJU_RECORD);
        jdbc.update("update housing.housing_application_record set current_status='SELECTED' "
            + "where housing_application_record_id=990102");
        publish(JEJU, 2, "dx-jeju", List.of("MOVE_IN_CLEAR"), List.of(), ANNOUNCEMENT);
        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).hasSize(1);

        jdbc.update("update housing.housing_application_record set is_completed=true, termination_reason='WITHDRAWN' "
            + "where housing_application_record_id=?", JEJU_RECORD);

        assertThat(service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items()).isEmpty();
    }

    @Test
    @DisplayName("대조에 실패해도 홈 카드는 유지되고 안내만 null이다")
    void homeCardsSurviveReviewFailure() {
        var failing = mock(MultipleApplicationGuidanceService.class);
        when(failing.findNotices(anyLong(), anySet())).thenThrow(new IllegalStateException("대조 실패"));
        var service = new ActiveApplicationService(cards, linkedNoticeService, recordAssessmentService, failing,
            TestClocks.DEFAULT);

        var items = service.findApplications(OWNER).items();

        assertThat(items).isNotEmpty().allSatisfy(item -> assertThat(item.multipleApplicationNotice()).isNull());
    }

    private Item jejuNotice() {
        var items = service(at("2026-12-01T00:00:00Z")).findActiveNotices(OWNER).items();
        return items.stream().filter(item -> item.applicationId().equals(JEJU_ID)).findFirst().orElseThrow();
    }

    private MultipleApplicationGuidanceService service(Clock clock) {
        return new MultipleApplicationGuidanceService(cards, new RestrictionMatchService(reviewQuery, clock));
    }

    private static Clock at(String instant) {
        return TestClocks.fixedAt(Instant.parse(instant));
    }

    private void mapping(String key, String name) {
        jdbc.update("""
            insert into housing.supply_type_mapping
                (supply_type_key,agency,legal_type,supply_type_name,display_type,supply_frame,judgment_enabled)
            values(?,'LH','PURCHASE_RENTAL',?,'PURCHASE_RENTAL','GENERAL',false)
            """, key, name);
    }

    private void newVersion(long id, int number, String sourceId) {
        jdbc.update("""
            insert into housing.notice_version overriding system value
            select copied.*
            from housing.notice_version v
            cross join lateral jsonb_populate_record(null::housing.notice_version,to_jsonb(v) ||
                jsonb_build_object('notice_version_id',cast(? as bigint),'version_no',cast(? as integer),
                    'source_notice_version_id',cast(? as text),'previous_version_id',900001,
                    'rule_revision',null)) copied
            where v.notice_version_id=900001
            """, id, number, sourceId);
        jdbc.update("""
            insert into housing.notice_document
                (notice_version_id,document_kind,file_format,source_url,processing_status,source_document_id)
            select ?,document_kind,file_format,source_url,processing_status,source_document_id
            from housing.notice_document where notice_version_id=900001 order by document_id limit 1
            """, id);
    }

    private void publish(long version, int revision, String id, List<String> codes, List<String> products,
        LocalDate announcement) {
        publish(version, revision, id, codes, products, announcement, "PASSED");
    }

    private void publish(long version, int revision, String id, List<String> codes, List<String> products,
        LocalDate announcement, String validation) {
        jdbc.update("""
            insert into housing.notice_revision
                (notice_version_id,rule_revision,processing_status,extracted_at,supporting_objects_json)
            values(?,?,'COMPLETE',now(),'{}')
            """, version, revision);
        restriction(version, revision, id, codes, products, validation);
        jdbc.update("""
            insert into housing.notice_schedule
                (notice_version_id,rule_revision,natural_key,event,date_status,date_value,payload_json,
                 source_schedule_item_id)
            values(?,?,'winner','WINNER_ANNOUNCE','FIXED',?,'{}','winner')
            """, version, revision, announcement);
        jdbc.queryForList("select housing.activate_notice_revision(?,?)", version, revision);
    }

    private void restriction(long version, int revision, String id, List<String> codes, List<String> products,
        String validation) {
        String payload = mapper.writeValueAsString(Map.of("validation_status", validation, "source_conflict", false));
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
}
