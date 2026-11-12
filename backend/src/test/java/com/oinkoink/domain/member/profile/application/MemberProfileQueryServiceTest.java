package com.oinkoink.domain.member.profile.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.OffsetDateTime;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 판정 모듈이 읽는 회원 값(입력 버전·프로필 수정 시각)을 실제 회원 행으로 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class MemberProfileQueryServiceTest {

    private static final long MISSING_MEMBER = -1L;

    @Autowired
    private MemberProfileQueryService service;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void inputVersionIsReadFromMemberRow() {
        long memberId = createMember();
        jdbcClient.sql("update housing.member set input_version = 7 where member_id = :memberId")
            .param("memberId", memberId)
            .update();

        assertThat(service.findInputVersion(memberId)).contains(7L);
        assertThat(service.findInputVersion(MISSING_MEMBER)).isEmpty();
    }

    @Test
    void profileUpdatedAtIsReadFromMemberRow() {
        long memberId = createMember();
        OffsetDateTime stored = jdbcClient
            .sql("select profile_updated_at from housing.member where member_id = :memberId")
            .param("memberId", memberId)
            .query(OffsetDateTime.class)
            .single();

        assertThat(service.findProfileUpdatedAt(memberId)).hasValueSatisfying(
            found -> assertThat(found).isAtSameInstantAs(stored));
        assertThat(service.findProfileUpdatedAt(MISSING_MEMBER)).isEmpty();
    }

    private long createMember() {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "member-profile-query-" + UUID.randomUUID())
            .query(Long.class).single();
    }
}
