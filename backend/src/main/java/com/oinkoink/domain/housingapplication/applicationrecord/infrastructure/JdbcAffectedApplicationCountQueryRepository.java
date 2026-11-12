package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.profile.application.AffectedApplicationCountQueryRepository;

/**
 * 저장 전 확인(CHG)의 영향 공고 수. 진행 중(미종료)으로 둔 LINKED 신청 기록이 있는 서로 다른 공고를 센다.
 * MANUAL은 공고가 없어 세지 않는다(member가 정한 계약을 housingapplication이 구현).
 */
@Repository
public class JdbcAffectedApplicationCountQueryRepository implements AffectedApplicationCountQueryRepository {

    private final JdbcClient jdbc;

    public JdbcAffectedApplicationCountQueryRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public int countActiveLinkedNotices(long memberId) {
        return jdbc.sql("""
                select count(distinct notice_id)::int from housing.housing_application_record
                where member_id = :memberId and registration_kind = 'LINKED' and not is_completed
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> rs.getInt(1))
            .single();
    }
}
