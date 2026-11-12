package com.oinkoink.domain.member.profile.infrastructure;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.profile.application.ProfileQueryRepository;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdMember;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.history.FactRecord;

/**
 * {@link ProfileQueryRepository}의 구현. 프로필 표 3개(ADR 0009), 자녀·세대원 행(-455), 시점별 값(ADR 0020),
 * 회원 행의 프로필 상태 칼럼을 읽기만 한다. 표 이름은 {@link ProfileSection}에서 온 값이며 요청 값이 아니다.
 */
@Repository
public class JdbcProfileQueryRepository implements ProfileQueryRepository {

    private static final String MEMBER_COLUMNS = """
        person_id, relation, origin, ordinal, birth_date, birth_date_state, is_resident_together,
        is_resident_together_state
        """;

    private final JdbcClient jdbcClient;

    private final ProfileRowMapper rowMapper;

    JdbcProfileQueryRepository(JdbcClient jdbcClient, ProfileRowMapper rowMapper) {
        this.jdbcClient = jdbcClient;
        this.rowMapper = rowMapper;
    }

    @Override
    public Optional<StoredSection> findSection(long memberId, ProfileSection section) {
        return jdbcClient.sql("select * from housing." + section.getTableName() + " where member_id = :memberId")
            .param("memberId", memberId)
            .query((rs, rowNum) -> new StoredSection(
                rowMapper.readSectionAnswers(rs, section),
                rowMapper.readNoticeAnsweredKeys(rs)))
            .optional();
    }

    @Override
    public List<StoredChild> findChildren(long memberId) {
        return jdbcClient.sql("""
                select person_id, birth_date, is_resident_together, is_resident_together_state
                from housing.member_household_person
                where member_id = :memberId and person_type = 'CHILD'
                order by person_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new StoredChild(rs.getLong("person_id"), new ChildProfile(
                rs.getObject("birth_date", LocalDate.class),
                rs.getObject("is_resident_together", Boolean.class),
                AnswerState.valueOf(rs.getString("is_resident_together_state")))))
            .list();
    }

    @Override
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

    @Override
    public List<HouseholdPerson> findHouseholdPersons(long memberId) {
        return jdbcClient.sql("""
                select * from housing.member_household_person
                where member_id = :memberId
                order by person_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new HouseholdPerson(
                rs.getLong("person_id"),
                HouseholdPerson.Type.valueOf(rs.getString("person_type")),
                rs.getString("relation"),
                rowMapper.readPersonAnswers(rs)))
            .list();
    }

    @Override
    public Optional<ProfileStatus> findStatus(long memberId) {
        return jdbcClient.sql("""
                select profile_completed_at, profile_updated_at from housing.member where member_id = :memberId
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new ProfileStatus(
                rs.getObject("profile_completed_at", OffsetDateTime.class),
                rs.getObject("profile_updated_at", OffsetDateTime.class)))
            .optional();
    }

    @Override
    public Optional<ProfileHeader> findProfileHeader(long memberId) {
        return jdbcClient.sql("""
                select profile_completed_at, input_version, history_awareness
                from housing.member where member_id = :memberId
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> new ProfileHeader(
                rs.getObject("profile_completed_at", OffsetDateTime.class),
                rs.getLong("input_version"),
                rs.getString("history_awareness")))
            .optional();
    }

    @Override
    public Map<String, List<FactRecord>> findChangedHistory(long memberId) {
        Map<String, List<FactRecord>> history = new LinkedHashMap<>();
        jdbcClient.sql("""
                select field_key, effective_from, state, value::text as value
                from housing.member_profile_fact_history h
                where member_id = :memberId
                  and (select count(*) from housing.member_profile_fact_history o
                       where o.member_id = h.member_id and o.field_key = h.field_key) > 1
                order by field_key, effective_from
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> Map.entry(rs.getString("field_key"), rowMapper.readFactRecord(rs)))
            .list()
            .forEach(entry -> history.computeIfAbsent(entry.getKey(), ignored -> new ArrayList<>())
                .add(entry.getValue()));
        return history;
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
