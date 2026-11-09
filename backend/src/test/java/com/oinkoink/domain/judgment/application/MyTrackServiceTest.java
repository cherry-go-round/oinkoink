package com.oinkoink.domain.judgment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.application.dto.response.MyTrackResponse;
import com.oinkoink.domain.judgment.application.exception.MemberNotFoundException;
import com.oinkoink.domain.judgment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.application.exception.TrackNotAvailableException;
import com.oinkoink.domain.judgment.application.exception.TrackNotFoundException;
import com.oinkoink.domain.judgment.infrastructure.persistence.JudgmentTargetReader;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 내 신청 구분 지정(A6 -358)을 실제 DB로 본다. 공고 N-A355는 정정 버전 NV-A355-2가 현재 버전이고,
 * 대학생 우선은 이전 버전에만 있다(judgment/my-track-fixture.sql).
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
@Sql({"/judgment/assessment-fixture.sql", "/judgment/my-track-fixture.sql"})
class MyTrackServiceTest {

    private static final String NOTICE = "N-A355";
    private static final String YOUTH = "AT-M08-youth-general";
    private static final String YOUTH_PRIORITY = "AT-M08-youth-priority";
    private static final String STUDENT = "AT-M08-student-priority";

    @Autowired
    private MyTrackService service;

    @Autowired
    private JudgmentTargetReader targetReader;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void firstSaveCreatesResponseOnCurrentVersion() {
        long memberId = memberId("minsu");

        MyTrackResponse response = service.updateMyTrack(memberId, NOTICE, YOUTH);

        assertThat(response).isEqualTo(new MyTrackResponse(YOUTH, true));
        assertThat(targetReader.findMyTrackId(memberId, noticeId())).contains(YOUTH);
        assertThat(savedVersion(memberId)).isEqualTo("NV-A355-2");
    }

    @Test
    void reassignOverwritesTrackAndKeepsAnswers() {
        long memberId = memberId("minsu");
        // 이전 버전에서 대학생 우선을 고르고 공고 한정 답을 남긴 상태
        jdbcClient.sql("""
                insert into housing.notice_specific_response
                    (member_id, notice_id, notice_version_id, rule_revision, apply_track_id, answers_json)
                select :memberId, nv.notice_id, nv.notice_version_id, 0, c.apply_track_id, '{"Q-1": true}'::jsonb
                from housing.notice_version nv
                join housing.housing_application_category c on c.notice_version_id = nv.notice_version_id
                where nv.source_notice_version_id = 'NV-A355-1' and c.source_apply_track_id = :track
                """)
            .param("memberId", memberId)
            .param("track", STUDENT)
            .update();

        service.updateMyTrack(memberId, NOTICE, YOUTH);
        service.updateMyTrack(memberId, NOTICE, YOUTH_PRIORITY);

        assertThat(targetReader.findMyTrackId(memberId, noticeId())).contains(YOUTH_PRIORITY);
        assertThat(savedVersion(memberId)).isEqualTo("NV-A355-2");
        assertThat(jdbcClient.sql("""
                select count(*), max(answers_json::text)
                from housing.notice_specific_response
                where member_id = :memberId
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> rs.getInt(1) + " " + rs.getString(2))
            .single())
            .isEqualTo("1 {\"Q-1\": true}");
    }

    @Test
    void trackOnlyInPreviousVersionIsNotAvailable() {
        long memberId = memberId("minsu");

        assertThatThrownBy(() -> service.updateMyTrack(memberId, NOTICE, STUDENT))
            .isInstanceOf(TrackNotAvailableException.class);
        assertThat(targetReader.findMyTrackId(memberId, noticeId())).isEmpty();
    }

    @Test
    void unknownTrackOrNoticeOrMemberIsRejected() {
        long memberId = memberId("minsu");
        long missingMemberId = jdbcClient.sql("select coalesce(max(member_id), 0) + 1 from housing.member")
            .query(Long.class)
            .single();

        assertThatThrownBy(() -> service.updateMyTrack(memberId, NOTICE, "AT-NONE"))
            .isInstanceOf(TrackNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyTrack(memberId, "N-NONE", YOUTH))
            .isInstanceOf(NoticeNotFoundException.class);
        assertThatThrownBy(() -> service.updateMyTrack(missingMemberId, NOTICE, YOUTH))
            .isInstanceOf(MemberNotFoundException.class);
    }

    private long memberId(String kakaoSubject) {
        return jdbcClient.sql("select member_id from housing.member where kakao_subject = :subject")
            .param("subject", kakaoSubject)
            .query(Long.class)
            .single();
    }

    private long noticeId() {
        return jdbcClient.sql("select notice_id from housing.notice where service_notice_id = :noticeId")
            .param("noticeId", NOTICE)
            .query(Long.class)
            .single();
    }

    private String savedVersion(long memberId) {
        return jdbcClient.sql("""
                select nv.source_notice_version_id
                from housing.notice_specific_response r
                join housing.notice_version nv on nv.notice_version_id = r.notice_version_id
                where r.member_id = :memberId
                """)
            .param("memberId", memberId)
            .query(String.class)
            .single();
    }
}
