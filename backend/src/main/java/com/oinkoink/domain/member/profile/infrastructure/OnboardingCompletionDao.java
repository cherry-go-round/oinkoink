package com.oinkoink.domain.member.profile.infrastructure;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 회원 행의 온보딩 완료 시각({@code member.profile_completed_at})을 쓴다. 프로필 표가 아니라 회원 표의 칸이고
 * 답·입력 버전과 무관해 프로필 저장소({@link ProfileRepository})의 저장 밖에 둔다(ADR 0028).
 */
@Repository
public class OnboardingCompletionDao {

    private final JdbcClient jdbcClient;

    public OnboardingCompletionDao(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 온보딩 완료 시각을 처음 한 번만 기록한다. 이미 완료했으면 바꾸지 않는다 */
    public void saveOnboardingCompleted(long memberId) {
        jdbcClient.sql("""
                update housing.member set profile_completed_at = clock_timestamp()
                where member_id = :memberId and profile_completed_at is null
                """)
            .param("memberId", memberId)
            .update();
    }
}
