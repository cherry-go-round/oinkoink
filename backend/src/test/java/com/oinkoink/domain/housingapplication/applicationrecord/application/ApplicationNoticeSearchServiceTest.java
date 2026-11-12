package com.oinkoink.domain.housingapplication.applicationrecord.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ApplicationNoticeSearchResponse.Item;
import com.oinkoink.global.security.JwtProvider;
import com.oinkoink.support.TestcontainersConfiguration;

/** B8 신청 기록용 공고 검색(-406)을 실제 DB로 확인한다. 검색어 「검색육공육」은 이 테스트의 공고에만 있다. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class ApplicationNoticeSearchServiceTest {

    private static final String KEYWORD = "검색육공육";
    private static final String PATH = "/api/me/housing-applications/notice-search";

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private ApplicationNoticeSearchService service;

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JwtProvider jwtProvider;

    private long member;

    @BeforeEach
    void createNotices() {
        createNotice("N-406-A", "LH", KEYWORD + " 강남 공고", "2026-10-01", "ACTIVE");
        addRegion("N-406-A", "{\"sido\":\"서울\",\"sigungu\":\"강남구\"}");
        createNotice("N-406-B", "SH", KEYWORD + " 취소 공고", "2026-10-05", "CANCELLED");
        createNotice("N-406-C", "GH", KEYWORD + " 공고일 없음", null, "ACTIVE");
        createNotice("N-406-E", "LH", KEYWORD + " 오래 전 마감", "2020-01-01", "ACTIVE");
        createNotice("N-406-D", "LH", KEYWORD + " 옛 이름", "2026-09-01", "ACTIVE");
        addVersion("N-406-D", "[정정공고] 바뀐 이름", "2026-10-03");
        member = createMember("search-406");
        long other = createMember("search-406-other");
        addRecord(member, "N-406-A", "SUBMITTED", null);
        addRecord(member, "N-406-A", "SUBMITTED", "OTHER");
        addRecord(other, "N-406-B", "SUBMITTED", null);
        jdbc.sql("""
                insert into housing.housing_application_record(member_id,registration_kind,manual_notice_name,
                    current_status) values (:member,'MANUAL',:name,'SUBMITTED')
                """).param("member", member).param("name", KEYWORD + " 직접 입력").update();
    }

    @Test
    void includesClosedAndCanceledNoticesByNoticeDateWithUnknownLast() {
        var result = service.findNotices(member, "  " + KEYWORD + " ", 0, 20);

        assertThat(result.totalCount()).isEqualTo(5);
        assertThat(result.hasNext()).isFalse();
        assertThat(result.items()).extracting(Item::noticeId)
            .containsExactly("N-406-B", "N-406-D", "N-406-A", "N-406-E", "N-406-C");
        Item canceled = result.items().getFirst();
        assertThat(canceled.canceled()).isTrue();
        assertThat(canceled.recordedCount()).isZero();
        assertThat(result.items().getLast().noticeDate()).isNull();
    }

    @Test
    void oldVersionTitleMatchesAndCurrentTitleLosesCorrectionPrefix() {
        var result = service.findNotices(member, KEYWORD + " 옛", 0, 20);

        assertThat(result.items()).singleElement().satisfies(item -> {
            assertThat(item.noticeId()).isEqualTo("N-406-D");
            assertThat(item.title()).isEqualTo("바뀐 이름");
            assertThat(item.noticeDate()).hasToString("2026-10-03");
        });
    }

    @Test
    void countsOnlyOwnLinkedRecordsIncludingClosed() {
        var result = service.findNotices(member, KEYWORD + " 강남", 0, 20);

        assertThat(result.items()).singleElement().satisfies(item -> {
            assertThat(item.recordedCount()).isEqualTo(2);
            assertThat(item.region()).isNotNull();
            assertThat(item.region().first()).isNotNull();
            assertThat(item.region().first().district()).isEqualTo("강남구");
            assertThat(item.region().otherCount()).isZero();
        });
    }

    @Test
    void matchesAgencyNameAndRegionName() {
        assertThat(service.findNotices(member, "경기주택도시공사", 0, 20).items())
            .extracting(Item::noticeId).contains("N-406-C").doesNotContain("N-406-A");
        assertThat(service.findNotices(member, "서울주택도시공사", 0, 20).items())
            .extracting(Item::noticeId).contains("N-406-B");
        assertThat(service.findNotices(member, "강남구", 0, 20).items())
            .extracting(Item::noticeId).contains("N-406-A").doesNotContain("N-406-B");
    }

    @Test
    void pagesWithTotalCountAndTreatsWildcardsAsText() {
        var first = service.findNotices(member, KEYWORD, 0, 2);
        var last = service.findNotices(member, KEYWORD, 2, 2);

        assertThat(first.items()).extracting(Item::noticeId).containsExactly("N-406-B", "N-406-D");
        assertThat(first.hasNext()).isTrue();
        assertThat(first.totalCount()).isEqualTo(5);
        assertThat(last.items()).extracting(Item::noticeId).containsExactly("N-406-C");
        assertThat(last.hasNext()).isFalse();
        assertThat(service.findNotices(member, KEYWORD + "%", 0, 20).totalCount()).isZero();
        assertThat(service.findNotices(member, "없는공고육공육", 0, 20).items()).isEmpty();
    }

    @Test
    void actualJwtReturnsContractAndRejectsMissingTokenAndBlankKeyword() throws Exception {
        String token = "Bearer " + jwtProvider.issueAccessToken(member);
        mvc.perform(get(PATH).header("Authorization", token).param("q", KEYWORD + " 강남"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.totalCount").value(1))
            .andExpect(jsonPath("$.data.items[0].noticeId").value("N-406-A"))
            .andExpect(jsonPath("$.data.items[0].agency").value("LH"))
            .andExpect(jsonPath("$.data.items[0].region.nationwide").value(false))
            .andExpect(jsonPath("$.data.items[0].recordedCount").value(2));
        String otherToken = "Bearer " + jwtProvider.issueAccessToken(987654L);
        mvc.perform(get(PATH).header("Authorization", otherToken).param("q", KEYWORD + " 강남"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.items[0].recordedCount").value(0));
        mvc.perform(get(PATH).header("Authorization", token).param("q", " "))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(get(PATH).param("q", KEYWORD)).andExpect(status().isUnauthorized());
    }

    private void createNotice(String serviceId, String agency, String title, @Nullable String noticeDate,
        String postStatus) {
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                values (:agency,:id,:title,'https://example.test/406',:id)
                """).param("agency", agency).param("id", serviceId).param("title", title).update();
        long version = insertVersion(serviceId, 1, title, noticeDate, postStatus);
        jdbc.sql("""
                insert into housing.notice_revision(notice_version_id,rule_revision,processing_status,extracted_at,
                    supporting_objects_json) values (:id,0,'COMPLETE',now(),'{}')
                """).param("id", version).update();
    }

    private void addVersion(String serviceId, String title, String noticeDate) {
        insertVersion(serviceId, 2, title, noticeDate, "ACTIVE");
    }

    private long insertVersion(String serviceId, int versionNo, String title, @Nullable String noticeDate,
        String postStatus) {
        long version = jdbc.sql("""
                insert into housing.notice_version(notice_id,version_no,source_notice_id,notice_date,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,:no,:id,cast(:date as date),:certainty,'1.5',:id || '-' || :no,'COMPLETE',:post,
                    jsonb_build_object('title', cast(:title as text))
                from housing.notice where service_notice_id=:id
                returning notice_version_id
                """).param("no", versionNo).param("id", serviceId).param("date", noticeDate)
            .param("certainty", noticeDate == null ? "NEEDS_REVIEW" : "CONFIRMED").param("post", postStatus)
            .param("title", title).query(Long.class).single();
        jdbc.sql("update housing.notice set current_notice_version_id=:version where service_notice_id=:id")
            .param("version", version).param("id", serviceId).update();
        return version;
    }

    private void addRegion(String serviceId, String payload) {
        long version = jdbc.sql("""
                select current_notice_version_id from housing.notice where service_notice_id=:id
                """).param("id", serviceId).query(Long.class).single();
        jdbc.sql("""
                insert into housing.recruitment_unit(notice_version_id,rule_revision,natural_key,name,unit_kind,
                    criteria_group,payload_json,source_recruit_unit_id)
                values (:id,0,'unit','unit','COMPLEX','test',cast(:payload as jsonb),'unit')
                """).param("id", version).param("payload", payload).update();
        jdbc.sql("select housing.link_recruitment_unit_regions(:id,0)").param("id", version).query().singleRow();
        jdbc.sql("select housing.activate_notice_revision(:id,0)").param("id", version).query().singleRow();
    }

    private long createMember(String subject) {
        return jdbc.sql("""
                insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
                values (:subject,'v1',now()) returning member_id
                """).param("subject", subject).query(Long.class).single();
    }

    /**
     * @param terminationReason 있으면 종료 목록으로 옮긴 기록({@code is_completed})이다(-375)
     */
    private void addRecord(long memberId, String serviceId, String status, @Nullable String terminationReason) {
        jdbc.sql("""
                insert into housing.housing_application_record(member_id,registration_kind,notice_id,
                    notice_version_id,current_status,termination_reason,is_completed)
                select :member,'LINKED',notice_id,current_notice_version_id,:status,:reason,
                    cast(:reason as varchar) is not null
                from housing.notice where service_notice_id=:id
                """).param("member", memberId).param("status", status).param("reason", terminationReason)
            .param("id", serviceId).update();
    }
}
