package com.oinkoink.domain.notice.search.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.JdbcActiveApplicationNoticeQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.JdbcAffectedApplicationCountQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.JdbcApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.JdbcClosedApplicationQueryRepository;
import com.oinkoink.domain.notice.bookmark.infrastructure.NoticeBookmarkRepository;
import com.oinkoink.domain.notice.detail.infrastructure.JdbcNoticeQueryRepository;
import com.oinkoink.domain.notice.detail.infrastructure.JdbcNoticeTrackQueryRepository;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notification.deadline.application.DeadlineTargetQueryRepository.Target;
import com.oinkoink.domain.notification.deadline.infrastructure.JdbcDeadlineTargetQueryRepository;
import com.oinkoink.support.TestcontainersConfiguration;

/** 운영자가 숨긴 공고(-762)는 공고 조회와 회원 기록 조회에서 빠지고, 되돌리면 다시 보인다. */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class HiddenNoticeQueryTest {

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private JdbcNoticeListQueryRepository list;

    @Autowired
    private JdbcApplicationNoticeSearchQueryRepository search;

    @Autowired
    private JdbcNoticeQueryRepository detail;

    @Autowired
    private JdbcNoticeTrackQueryRepository track;

    @Autowired
    private NoticeBookmarkRepository bookmarks;

    @Autowired
    private JdbcApplicationRecordQueryRepository records;

    @Autowired
    private JdbcClosedApplicationQueryRepository closedRecords;

    @Autowired
    private JdbcActiveApplicationNoticeQueryRepository activeNotices;

    @Autowired
    private JdbcAffectedApplicationCountQueryRepository affectedCount;

    @Autowired
    private JdbcDeadlineTargetQueryRepository deadlineTargets;

    private long member;
    private long linkedRecord;
    private long closedRecord;
    private long manualRecord;

    @BeforeEach
    void setUp() {
        jdbc.sql("""
                insert into housing.notice(agency,original_source_notice_id,title,source_url,service_notice_id)
                values ('LH','source-hidden','숨길 공고','https://example.test/hidden','N-hidden')
                """).update();
        long version = jdbc.sql("""
                insert into housing.notice_version(notice_id,version_no,source_notice_id,notice_date,
                    notice_date_certainty,schema_version,source_notice_version_id,collect_status,post_status,
                    payload_json)
                select notice_id,1,'source-hidden','2026-10-01','CONFIRMED','1.5','NV-hidden-1','COMPLETE',
                    'ACTIVE','{"title":"숨길 공고"}' from housing.notice where service_notice_id='N-hidden'
                returning notice_version_id
                """).query(Long.class).single();
        jdbc.sql("""
                insert into housing.notice_revision(notice_version_id,rule_revision,processing_status,extracted_at,
                    supporting_objects_json) values (:id,0,'COMPLETE',now(),'{}')
                """).param("id", version).update();
        jdbc.sql("update housing.notice set current_notice_version_id=:id where service_notice_id='N-hidden'")
            .param("id", version).update();
        member = jdbc.sql("""
                insert into housing.member(kakao_subject,sensitive_consent_version,sensitive_consented_at)
                values ('hidden-notice-member','v1',now()) returning member_id
                """).query(Long.class).single();
        linkedRecord = insertLinkedRecord(version, false);
        closedRecord = insertLinkedRecord(version, true);
        manualRecord = jdbc.sql("""
                insert into housing.housing_application_record(member_id,registration_kind,manual_notice_name,
                    current_status) values (:member,'MANUAL','직접 입력','UNKNOWN')
                returning housing_application_record_id
                """).param("member", member).query(Long.class).single();
        jdbc.sql("""
                insert into housing.notice_bookmark(member_id,notice_id)
                select :member, notice_id from housing.notice where service_notice_id='N-hidden'
                """).param("member", member).update();
    }

    @Test
    void visibleNoticeAppearsEverywhere() {
        assertVisible(true);
    }

    @Test
    void hiddenNoticeAndItsRecordsDisappearButManualRecordStays() {
        hide();
        assertVisible(false);
        assertThat(records.findActiveSummaries(member)).extracting(summary -> summary.id())
            .containsExactly(manualRecord);
        assertThat(records.findRecord(member, manualRecord)).isPresent();
    }

    @Test
    void unhidingShowsEverythingAgain() {
        hide();
        jdbc.sql("update housing.notice set hidden_at=null, hidden_reason=null where service_notice_id='N-hidden'")
            .update();
        assertVisible(true);
    }

    private void hide() {
        jdbc.sql("""
                update housing.notice set hidden_at=now(), hidden_reason='잘못 적재'
                where service_notice_id='N-hidden'
                """).update();
    }

    private void assertVisible(boolean visible) {
        assertThat(list.findNotices(NoticeSearchServiceRequest.empty())
            .stream().anyMatch(notice -> notice.noticeId().equals("N-hidden"))).isEqualTo(visible);
        assertThat(list.findNotice("N-hidden").isPresent()).isEqualTo(visible);
        assertThat(list.findNoticesByIds(List.of("N-hidden"), NoticeSearchServiceRequest.empty()))
            .hasSize(visible ? 1 : 0);
        assertThat(search.findNotices("숨길", 0, 10).totalCount()).isEqualTo(visible ? 1 : 0);
        assertThat(detail.findCurrentVersion("N-hidden").isPresent()).isEqualTo(visible);
        assertThat(track.findCurrentVersion("N-hidden").isPresent()).isEqualTo(visible);

        assertThat(bookmarks.existsNotice("N-hidden")).isEqualTo(visible);
        assertThat(bookmarks.count(member)).isEqualTo(visible ? 1 : 0);
        assertThat(bookmarks.findNoticeIds(member)).hasSize(visible ? 1 : 0);

        assertThat(records.findRecord(member, linkedRecord).isPresent()).isEqualTo(visible);
        assertThat(records.findRecords(member, null, null)).hasSize(visible ? 3 : 1);
        assertThat(closedRecords.findClosedApplications(member)).hasSize(visible ? 1 : 0);
        assertThat(activeNotices.findNoticeIds(member)).hasSize(visible ? 1 : 0);
        assertThat(affectedCount.countActiveLinkedNotices(member)).isEqualTo(visible ? 1 : 0);
        assertThat(deadlineTargets.findTargets()).extracting(Target::applicationId)
            .doesNotContain(closedRecord, manualRecord);
        assertThat(deadlineTargets.findTargets().stream().anyMatch(t -> t.applicationId() == linkedRecord))
            .isEqualTo(visible);
    }

    private long insertLinkedRecord(long version, boolean completed) {
        return jdbc.sql("""
                insert into housing.housing_application_record(member_id,registration_kind,notice_id,
                    notice_version_id,current_status,is_completed,termination_reason)
                select :member,'LINKED',notice_id,:version,'UNKNOWN',:completed,
                    case when :completed then 'OTHER' end
                from housing.notice_version where notice_version_id=:version
                returning housing_application_record_id
                """).param("member", member).param("version", version).param("completed", completed)
            .query(Long.class).single();
    }
}
