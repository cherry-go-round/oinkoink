package com.oinkoink.domain.judgment.infrastructure.persistence;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * 공고별 응답({@code notice_specific_response}, 회원·공고당 한 행)의 내 신청 구분 칸을 쓴다(A6 -358).
 * 읽는 쪽은 {@link JudgmentTargetReader#findMyTrackId}다.
 */
@Repository
public class MyTrackWriter {

    private final JdbcClient jdbcClient;

    public MyTrackWriter(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /**
     * 행이 없으면 답 없이({@code answers_json = {}}) 만들고, 있으면 신청 구분과 그 기준 버전·차수만 덮어쓴다.
     * 공고 한정 답·신청 대상·배점 항목 칸은 그대로 둔다.
     */
    public void saveMyTrack(MyTrackSelection selection) {
        jdbcClient.sql("""
                insert into housing.notice_specific_response
                    (member_id, notice_id, notice_version_id, rule_revision, apply_track_id, answers_json)
                values (:memberId, :noticeId, :noticeVersionId, :ruleRevision, :applyTrackId, '{}'::jsonb)
                on conflict (member_id, notice_id) do update
                set notice_version_id = excluded.notice_version_id,
                    rule_revision = excluded.rule_revision,
                    apply_track_id = excluded.apply_track_id
                """)
            .param("memberId", selection.memberId())
            .param("noticeId", selection.noticeId())
            .param("noticeVersionId", selection.noticeVersionId())
            .param("ruleRevision", selection.ruleRevision())
            .param("applyTrackId", selection.applyTrackId())
            .update();
    }

    /**
     * 내부 id는 모두 DB 키다. 신청 구분은 DB가 공고 버전·규칙 차수·내부 id를 함께 참조하므로 셋을 같이 넘긴다.
     *
     * @param noticeVersionId 신청 구분을 고른 기준 공고 버전(지정할 때의 현재 버전)
     * @param ruleRevision 그 버전에서 신청 구분이 속한 규칙 차수
     * @param applyTrackId 신청 구분의 내부 id. 추출 계약의 신청 구분 id와 다르다
     */
    public record MyTrackSelection(
        long memberId,
        long noticeId,
        long noticeVersionId,
        int ruleRevision,
        long applyTrackId) {
    }
}
