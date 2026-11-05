package com.oinkoink.domain.member.infrastructure.persistence;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.domain.profile.AnswerState;
import com.oinkoink.domain.member.domain.profile.HouseholdMember;
import com.oinkoink.domain.member.domain.profile.OnboardingMemberSlots;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;

/**
 * 세대원 행({@code member_household_person} MEMBER)의 DB 접근(-455). 온보딩 인원으로 맞추는 행(ONBOARDING)과
 * 따로 사는 가족 행(MANUAL)을 읽고 쓴다. 모든 쓰기는 회원 id를 조건에 넣어 남의 행을 건드리지 못한다.
 */
@Repository
public class HouseholdMemberRepository {

    private static final String MEMBER_COLUMNS = """
        person_id, relation, origin, ordinal, birth_date, birth_date_state, is_resident_together,
        is_resident_together_state
        """;

    private final JdbcClient jdbcClient;

    public HouseholdMemberRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 온보딩 인원으로 만든 행의 관계·순서 */
    public List<OnboardingMemberSlots.Row> findOnboardingSlots(long memberId) {
        return jdbcClient.sql("""
                select person_id, relation, ordinal from housing.member_household_person
                where member_id = :memberId and origin = 'ONBOARDING'
                order by relation, ordinal
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new OnboardingMemberSlots.Row(
                rs.getLong("person_id"), rs.getString("relation"), rs.getInt("ordinal")))
            .list();
    }

    /** 온보딩 인원 칸마다 행을 만든다. 같은 등본은 ANSWERED 예(1-4가 「본인 등본에 함께 등록된 사람」), 생년월일은 미답이다 */
    public void saveOnboardingMembers(long memberId, List<OnboardingMemberSlots.Slot> slots) {
        for (OnboardingMemberSlots.Slot slot : slots) {
            jdbcClient.sql("""
                    insert into housing.member_household_person
                        (member_id, person_type, relation, origin, ordinal, is_resident_together,
                         is_resident_together_state)
                    values (:memberId, 'MEMBER', :relation, 'ONBOARDING', :slot, true, 'ANSWERED')
                    """)
                .param("memberId", memberId)
                .param("relation", slot.relation())
                .param("slot", slot.slot())
                .update();
        }
    }

    /** 회원의 세대원·자녀 행을 id로 지운다. 행 칸에 저장된 답도 함께 사라진다 */
    public void deleteHouseholdPersons(long memberId, List<Long> personIds) {
        if (personIds.isEmpty()) {
            return;
        }
        jdbcClient.sql("""
                delete from housing.member_household_person
                where member_id = :memberId and person_id in (:ids)
                """)
            .param("memberId", memberId)
            .param("ids", personIds)
            .update();
    }

    /** 회원의 세대원 전부(자녀 제외), 등록 순서 */
    public List<HouseholdMember> findHouseholdMembers(long memberId) {
        return jdbcClient.sql("select " + MEMBER_COLUMNS + """
                from housing.member_household_person
                where member_id = :memberId and person_type = 'MEMBER'
                order by person_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> readMember(rs))
            .list();
    }

    /** 회원의 세대원 한 명. 없거나 남의 행·자녀 행이면 빈 결과다 */
    public Optional<HouseholdMember> findHouseholdMember(long memberId, long personId) {
        return jdbcClient.sql("select " + MEMBER_COLUMNS + """
                from housing.member_household_person
                where member_id = :memberId and person_id = :personId and person_type = 'MEMBER'
                """)
            .param("memberId", memberId)
            .param("personId", personId)
            .query((rs, rowNum) -> readMember(rs))
            .optional();
    }

    /** 따로 사는 가족 행을 만들고 행 id를 돌려준다 */
    public long saveManualMember(long memberId, String relation, HouseholdMember.Fields fields) {
        return jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, relation, origin, birth_date, birth_date_state, is_resident_together,
                     is_resident_together_state)
                values (:memberId, 'MEMBER', :relation, 'MANUAL', :birthDate, :birthDateState, :residentTogether,
                        :residentTogetherState)
                returning person_id
                """)
            .param("memberId", memberId)
            .param("relation", relation)
            .param("birthDate", fields.birthDate().value(), Types.DATE)
            .param("birthDateState", fields.birthDate().state().name())
            .param("residentTogether", fields.residentTogether().value(), Types.BOOLEAN)
            .param("residentTogetherState", fields.residentTogether().state().name())
            .query(Long.class)
            .single();
    }

    /** 세대원 한 명의 관계와 두 칸을 바꾼다 */
    public void updateHouseholdMember(long memberId, long personId, String relation, HouseholdMember.Fields fields) {
        jdbcClient.sql("""
                update housing.member_household_person
                set relation = :relation, birth_date = :birthDate, birth_date_state = :birthDateState,
                    is_resident_together = :residentTogether, is_resident_together_state = :residentTogetherState
                where member_id = :memberId and person_id = :personId and person_type = 'MEMBER'
                """)
            .param("memberId", memberId)
            .param("personId", personId)
            .param("relation", relation)
            .param("birthDate", fields.birthDate().value(), Types.DATE)
            .param("birthDateState", fields.birthDate().state().name())
            .param("residentTogether", fields.residentTogether().value(), Types.BOOLEAN)
            .param("residentTogetherState", fields.residentTogether().state().name())
            .update();
    }

    private static HouseholdMember readMember(ResultSet rs) throws SQLException {
        return new HouseholdMember(
            rs.getLong("person_id"),
            rs.getString("relation"),
            HouseholdMember.Origin.valueOf(rs.getString("origin")),
            rs.getObject("ordinal", Integer.class),
            readAnswer(rs.getString("birth_date_state"), rs.getObject("birth_date", LocalDate.class)),
            readAnswer(rs.getString("is_resident_together_state"),
                rs.getObject("is_resident_together", Boolean.class)));
    }

    private static ProfileAnswer readAnswer(String state, @Nullable Object value) {
        return new ProfileAnswer(AnswerState.valueOf(state), value, null);
    }
}
