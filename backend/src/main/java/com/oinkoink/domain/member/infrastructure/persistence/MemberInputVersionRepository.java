package com.oinkoink.domain.member.infrastructure.persistence;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 회원 입력 버전({@code member.input_version}) 증가. 판정 기록 재사용 키에 들어가므로 올라가면 다음 판정은 새로 계산된다.
 */
@Repository
public class MemberInputVersionRepository {

    private final JdbcClient jdbcClient;

    public MemberInputVersionRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 1 올린다. 회원 행이 없으면 아무것도 바꾸지 않는다 */
    public void incrementInputVersion(long memberId) {
        jdbcClient.sql("update housing.member set input_version = input_version + 1 where member_id = :memberId")
            .param("memberId", memberId)
            .update();
    }
}
