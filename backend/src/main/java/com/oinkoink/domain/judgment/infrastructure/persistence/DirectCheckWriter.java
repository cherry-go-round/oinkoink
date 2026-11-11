package com.oinkoink.domain.judgment.infrastructure.persistence;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 직접 확인 조건 「해당 없음」 체크 표({@code direct_check_confirmation}, -665)를 쓴다. 행이 있으면 체크다.
 * 읽는 쪽은 {@link JdbcDirectCheckQueryRepository}다. 두 메서드 모두 같은 요청을 다시 보내도 결과가 같다.
 */
@Repository
public class DirectCheckWriter {

    private final JdbcClient jdbcClient;

    public DirectCheckWriter(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 체크 행을 넣는다. 이미 있으면 그대로 두어 처음 체크한 시각을 지킨다.
     */
    public void saveCheck(CheckedRule rule) {
        jdbcClient.sql("""
                insert into housing.direct_check_confirmation (member_id, notice_version_id, source_rule_id)
                values (:memberId, :noticeVersionId, :ruleId)
                on conflict (member_id, notice_version_id, source_rule_id) do nothing
                """)
            .param("memberId", rule.memberId())
            .param("noticeVersionId", rule.noticeVersionId())
            .param("ruleId", rule.ruleId())
            .update();
    }

    /**
     * 체크 행을 지운다. 없으면 아무것도 하지 않는다.
     */
    public void deleteCheck(CheckedRule rule) {
        jdbcClient.sql("""
                delete from housing.direct_check_confirmation
                where member_id = :memberId and notice_version_id = :noticeVersionId and source_rule_id = :ruleId
                """)
            .param("memberId", rule.memberId())
            .param("noticeVersionId", rule.noticeVersionId())
            .param("ruleId", rule.ruleId())
            .update();
    }

    /**
     * 체크 행 하나를 가리키는 키. 회원과 공고 버전이 둘 다 DB 키(long)라 이름으로 묶어 넘긴다.
     *
     * @param noticeVersionId 체크한 줄을 보여 준 판정 기록의 공고 버전
     * @param ruleId 규칙의 원천 id(A3 {@code conditionId}, {@code assessment_rule.source_rule_id})
     */
    public record CheckedRule(long memberId, long noticeVersionId, String ruleId) {
    }
}
