package com.oinkoink.domain.member.infrastructure.persistence;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.member.domain.profile.AnswerState;
import com.oinkoink.domain.member.domain.profile.ChildListChange;
import com.oinkoink.domain.member.domain.profile.ChildProfile;
import com.oinkoink.domain.member.domain.profile.HouseholdPerson;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;
import com.oinkoink.domain.member.domain.profile.ProfileCatalog;
import com.oinkoink.domain.member.domain.profile.ProfileField;
import com.oinkoink.domain.member.domain.profile.ProfileSection;
import com.oinkoink.domain.member.domain.profile.ProfileValueType;

/**
 * 회원 프로필 표(ADR 0009)의 DB 접근. 칼럼이 100개가 넘어 엔티티 대신 {@link ProfileCatalog}의 키를 칼럼 이름으로 써서
 * 읽고 쓴다. SQL에 들어가는 칼럼 이름은 모두 카탈로그 파일에서 온 값이며 요청 값이 아니다.
 */
@Repository
public class MemberProfileRepository {

    /**
     * {@code member_household_person}에서 사람마다 받는 칸과 자료형. 자녀 전용 칸(입양 등)은 세대원 행에서,
     * 세대원 소득·자산·자동차·주택(-456)은 자녀 행에서 비어 있다(DB CHECK). 금액 칸은 입력일({@code _as_of})이 있다.
     * 카탈로그의 자녀·세대원 항목은 {@link ProfileCatalog}(본인 항목 명단)에 없어 여기서 정한다.
     */
    private static final Map<String, ProfileValueType> PERSON_COLUMNS = createPersonColumns();

    private final JdbcClient jdbcClient;

    private final ProfileCatalog catalog;

    public MemberProfileRepository(JdbcClient jdbcClient, ProfileCatalog catalog) {
        this.jdbcClient = jdbcClient;
        this.catalog = catalog;
    }

    /** 표 하나의 저장된 값. 행이 없으면(아직 묻지 않음) 빈 결과다 */
    public Optional<StoredSection> findSection(long memberId, ProfileSection section) {
        List<ProfileField> fields = catalog.findFields(section);
        return jdbcClient.sql("select * from housing." + section.getTableName() + " where member_id = :memberId")
            .param("memberId", memberId)
            .query((rs, rowNum) -> new StoredSection(
                readAnswers(rs, fields),
                readTexts(rs.getArray("notice_answered_keys"))))
            .optional();
    }

    /**
     * 표 하나의 값을 통째로 덮어쓴다. 행이 없으면 만든다. 출처 키({@code notice_answered_keys})는 건드리지 않는다.
     */
    public void saveSection(long memberId, ProfileSection section, Map<String, ProfileAnswer> answers) {
        String table = "housing." + section.getTableName();
        jdbcClient.sql("insert into " + table + " (member_id) values (:memberId) on conflict (member_id) do nothing")
            .param("memberId", memberId)
            .update();
        List<String> assignments = new ArrayList<>();
        Map<String, SqlValue> values = new LinkedHashMap<>();
        for (ProfileField field : catalog.findFields(section)) {
            ProfileAnswer answer = answers.get(field.key());
            if (answer == null) {
                continue;
            }
            writeAnswer(field, answer).forEach((column, value) -> {
                assignments.add(column + " = :" + column);
                values.put(column, value);
            });
        }
        if (assignments.isEmpty()) {
            return;
        }
        JdbcClient.StatementSpec statement = jdbcClient.sql("update " + table + " set " + String.join(", ", assignments)
            + " where member_id = :memberId").param("memberId", memberId);
        for (Map.Entry<String, SqlValue> entry : values.entrySet()) {
            statement = statement.param(entry.getKey(), entry.getValue().value(), entry.getValue().sqlType());
        }
        statement.update();
    }

    /**
     * 표 하나의 칸 몇 개만 바꾼다(추가 질문 답, -309). 행이 없으면 만든다. 출처 키는 더하고 뺀 뒤 중복 없이 둔다.
     *
     * @param answers 바꿀 칸만
     * @param addedSourceKeys 공고 화면에서 답한 칸
     * @param removedSourceKeys 값이 지워진 칸(NOT_ANSWERED로 되돌림)
     */
    public void updateAnswers(long memberId, ProfileSection section, Map<String, ProfileAnswer> answers,
        Collection<String> addedSourceKeys, Collection<String> removedSourceKeys) {
        String table = "housing." + section.getTableName();
        jdbcClient.sql("insert into " + table + " (member_id) values (:memberId) on conflict (member_id) do nothing")
            .param("memberId", memberId)
            .update();
        Map<String, SqlValue> values = new LinkedHashMap<>();
        answers.forEach((key, answer) -> values.putAll(writeAnswer(catalog.getField(key), answer)));
        updateRow(table, "member_id = :memberId", Map.of("memberId", memberId), values, addedSourceKeys,
            removedSourceKeys);
    }

    /**
     * 자녀·세대원 한 사람의 칸 몇 개만 바꾼다(-309). 남의 행이면 아무것도 바꾸지 않는다.
     *
     * @param answers 사람 칸 이름({@code monthly_income} 등) → 답
     * @param addedSourceKeys 공고 화면에서 답한 칸(카탈로그 식별자)
     * @param removedSourceKeys 값이 지워진 칸(카탈로그 식별자)
     */
    public void updatePersonAnswers(long memberId, long personId, Map<String, ProfileAnswer> answers,
        Collection<String> addedSourceKeys, Collection<String> removedSourceKeys) {
        Map<String, SqlValue> values = new LinkedHashMap<>();
        answers.forEach((name, answer) -> {
            ProfileValueType type = PERSON_COLUMNS.get(name);
            if (type == null) {
                throw new IllegalArgumentException("사람 행에 없는 칸: " + name);
            }
            values.put(name, new SqlValue(answer.value(), sqlType(type)));
            values.put(name + "_state", new SqlValue(answer.state().name(), Types.VARCHAR));
            if (type == ProfileValueType.LONG) {
                values.put(name + "_as_of", new SqlValue(answer.asOf(), Types.DATE));
            }
        });
        updateRow("housing.member_household_person", "member_id = :memberId and person_id = :personId",
            Map.of("memberId", memberId, "personId", personId), values, addedSourceKeys, removedSourceKeys);
    }

    // 칼럼 이름은 카탈로그·고정 명단에서 온 값이다(요청 값이 아니다)
    private void updateRow(String table, String where, Map<String, Object> keys, Map<String, SqlValue> values,
        Collection<String> addedSourceKeys, Collection<String> removedSourceKeys) {
        List<String> assignments = new ArrayList<>();
        values.keySet().forEach(column -> assignments.add(column + " = :" + column));
        assignments.add("""
            notice_answered_keys = array(
                select distinct key from unnest(notice_answered_keys || :addedKeys) as key
                where key <> all(:removedKeys) order by key)""");
        JdbcClient.StatementSpec statement = jdbcClient.sql("update " + table + " set "
                + String.join(", ", assignments) + " where " + where)
            .param("addedKeys", addedSourceKeys.toArray(String[]::new), Types.ARRAY)
            .param("removedKeys", removedSourceKeys.toArray(String[]::new), Types.ARRAY);
        for (Map.Entry<String, Object> key : keys.entrySet()) {
            statement = statement.param(key.getKey(), key.getValue());
        }
        for (Map.Entry<String, SqlValue> entry : values.entrySet()) {
            statement = statement.param(entry.getKey(), entry.getValue().value(), entry.getValue().sqlType());
        }
        statement.update();
    }

    /** 자녀 목록(CHILD 행), 등록 순서 */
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

    /**
     * 자녀 목록 변경을 반영한다(-455). 남는 자녀의 행은 지우지 않아 행 id와 자녀별 답(입양 등)이 그대로다.
     */
    public void updateChildren(long memberId, ChildListChange change) {
        change.toUpdate().forEach((personId, child) -> jdbcClient.sql("""
                update housing.member_household_person
                set is_resident_together = :residentTogether, is_resident_together_state = :residentTogetherState
                where member_id = :memberId and person_id = :personId and person_type = 'CHILD'
                """)
            .param("memberId", memberId)
            .param("personId", personId)
            .param("residentTogether", child.residentTogether(), Types.BOOLEAN)
            .param("residentTogetherState", child.residentTogetherState().name())
            .update());
        if (!change.toDelete().isEmpty()) {
            jdbcClient.sql("""
                    delete from housing.member_household_person
                    where member_id = :memberId and person_type = 'CHILD' and person_id in (:ids)
                    """)
                .param("memberId", memberId)
                .param("ids", change.toDelete())
                .update();
        }
        change.toAdd().forEach(child -> saveChild(memberId, child));
    }

    /** 자녀 한 명을 더하고 행 id를 돌려준다 */
    public long saveChild(long memberId, ChildProfile child) {
        return jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, birth_date, birth_date_state, is_resident_together,
                     is_resident_together_state)
                values (:memberId, 'CHILD', :birthDate, 'ANSWERED', :residentTogether, :residentTogetherState)
                returning person_id
                """)
            .param("memberId", memberId)
            .param("birthDate", child.birthDate(), Types.DATE)
            .param("residentTogether", child.residentTogether(), Types.BOOLEAN)
            .param("residentTogetherState", child.residentTogetherState().name())
            .query(Long.class)
            .single();
    }

    /** 온보딩 완료 시각·프로필 마지막 수정 시각. 회원이 없으면 빈 결과다 */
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

    /**
     * 자녀·세대원 행 전부(CHILD·MEMBER), 등록 순서. 사람마다 받는 칸({@link #PERSON_COLUMNS})의 값·상태를 담는다.
     */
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
                readPersonAnswers(rs)))
            .list();
    }

    /** 판정 요청에 쓰는 회원 행 칼럼. 회원이 없으면 빈 결과다 */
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

    /** 온보딩 완료 시각을 처음 한 번만 기록한다. 이미 완료했으면 바꾸지 않는다 */
    public void saveOnboardingCompleted(long memberId) {
        jdbcClient.sql("""
                update housing.member set profile_completed_at = clock_timestamp()
                where member_id = :memberId and profile_completed_at is null
                """)
            .param("memberId", memberId)
            .update();
    }

    private Map<String, ProfileAnswer> readAnswers(ResultSet rs, List<ProfileField> fields) throws SQLException {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (ProfileField field : fields) {
            AnswerState state = AnswerState.valueOf(rs.getString(field.stateColumn()));
            Object value = readValue(rs, field);
            LocalDate asOf = field.hasAsOf() ? rs.getObject(field.asOfColumn(), LocalDate.class) : null;
            answers.put(field.key(), new ProfileAnswer(state, value, asOf));
        }
        return answers;
    }

    private static Map<String, ProfileAnswer> readPersonAnswers(ResultSet rs) throws SQLException {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (Map.Entry<String, ProfileValueType> column : PERSON_COLUMNS.entrySet()) {
            String name = column.getKey();
            AnswerState state = AnswerState.valueOf(rs.getString(name + "_state"));
            Object value = switch (column.getValue()) {
                case DATE -> rs.getObject(name, LocalDate.class);
                case LONG -> rs.getObject(name, Long.class);
                default -> rs.getObject(name, Boolean.class);
            };
            LocalDate asOf = column.getValue() == ProfileValueType.LONG
                ? rs.getObject(name + "_as_of", LocalDate.class)
                : null;
            answers.put(name, new ProfileAnswer(state, value, asOf));
        }
        return Collections.unmodifiableMap(answers);
    }

    private @Nullable Object readValue(ResultSet rs, ProfileField field) throws SQLException {
        String column = field.key();
        return switch (field.type()) {
            case DATE -> rs.getObject(column, LocalDate.class);
            case BOOLEAN -> rs.getObject(column, Boolean.class);
            case LONG -> rs.getObject(column, Long.class);
            case INTEGER -> rs.getObject(column, Integer.class);
            case DECIMAL -> rs.getBigDecimal(column) == null ? null : rs.getBigDecimal(column).stripTrailingZeros();
            case TEXT -> rs.getString(column);
            case CODES -> rs.getArray(column) == null ? null : readTexts(rs.getArray(column));
            case COUNTS -> readCounts(rs);
        };
    }

    // 인원 4칸은 모두 있거나 모두 없다(DB CHECK)
    private @Nullable Map<String, Integer> readCounts(ResultSet rs) throws SQLException {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (Map.Entry<String, String> entry : catalog.getCountColumns().entrySet()) {
            Integer count = rs.getObject(entry.getValue(), Integer.class);
            if (count == null) {
                return null;
            }
            counts.put(entry.getKey(), count);
        }
        return Collections.unmodifiableMap(counts);
    }

    private static Map<String, ProfileValueType> createPersonColumns() {
        Map<String, ProfileValueType> columns = new LinkedHashMap<>();
        columns.put("birth_date", ProfileValueType.DATE);
        columns.put("is_resident_together", ProfileValueType.BOOLEAN);
        columns.put("is_adopted", ProfileValueType.BOOLEAN);
        columns.put("adoption_date", ProfileValueType.DATE);
        columns.put("is_from_previous_marriage", ProfileValueType.BOOLEAN);
        columns.put("is_legitimated_out_of_wedlock", ProfileValueType.BOOLEAN);
        // 따로 사는 가족의 소득·자산·자동차·주택(-456). 같은 등본 행은 본인 표 묶음 칸에 합쳐 받아 비어 있다
        columns.put("monthly_income", ProfileValueType.LONG);
        columns.put("total_assets", ProfileValueType.LONG);
        columns.put("car_value", ProfileValueType.LONG);
        columns.put("owns_house", ProfileValueType.BOOLEAN);
        return Collections.unmodifiableMap(columns);
    }

    private static List<String> readTexts(Array array) throws SQLException {
        return List.of((String[]) array.getArray());
    }

    private Map<String, SqlValue> writeAnswer(ProfileField field, ProfileAnswer answer) {
        Map<String, SqlValue> columns = new LinkedHashMap<>();
        Object value = answer.value();
        if (field.type() == ProfileValueType.COUNTS) {
            Map<?, ?> counts = value instanceof Map<?, ?> map ? map : Map.of();
            catalog.getCountColumns().forEach((relation, column) ->
                columns.put(column, new SqlValue(counts.get(relation), Types.INTEGER)));
        } else {
            columns.put(field.key(), new SqlValue(toSqlValue(field.type(), value), sqlType(field.type())));
        }
        columns.put(field.stateColumn(), new SqlValue(answer.state().name(), Types.VARCHAR));
        if (field.hasAsOf()) {
            columns.put(field.asOfColumn(), new SqlValue(answer.asOf(), Types.DATE));
        }
        return columns;
    }

    private static @Nullable Object toSqlValue(ProfileValueType type, @Nullable Object value) {
        if (type == ProfileValueType.CODES && value instanceof List<?> list) {
            return list.stream().map(String.class::cast).toArray(String[]::new);
        }
        return value;
    }

    private static int sqlType(ProfileValueType type) {
        return switch (type) {
            case DATE -> Types.DATE;
            case BOOLEAN -> Types.BOOLEAN;
            case LONG -> Types.BIGINT;
            case INTEGER, COUNTS -> Types.INTEGER;
            case DECIMAL -> Types.NUMERIC;
            case TEXT -> Types.VARCHAR;
            case CODES -> Types.ARRAY;
        };
    }

    /**
     * 표 하나의 저장 값.
     *
     * @param answers 카탈로그 키별 값·상태
     * @param noticeAnsweredKeys 공고 화면에서 답한 키(출처)
     */
    public record StoredSection(Map<String, ProfileAnswer> answers, List<String> noticeAnsweredKeys) {
    }

    /** 저장된 자녀 한 명과 행 id */
    public record StoredChild(long personId, ChildProfile child) {
    }

    /**
     * 회원 행의 프로필 상태 칼럼.
     *
     * @param completedAt 온보딩 완료 시각. 미완료면 null
     * @param updatedAt 프로필 마지막 수정 시각
     */
    public record ProfileStatus(@Nullable OffsetDateTime completedAt, @Nullable OffsetDateTime updatedAt) {
    }

    /**
     * 판정 요청에 쓰는 회원 행 칼럼.
     *
     * @param completedAt 온보딩 완료 시각. 미완료면 null
     * @param inputVersion 회원 입력 버전. 판정 요청의 프로필 버전이다
     * @param historyAwareness 과거 당첨·계약 이력 인지(NOT_SET·NONE·UNKNOWN·HAS_HISTORY)
     */
    public record ProfileHeader(@Nullable OffsetDateTime completedAt, long inputVersion, String historyAwareness) {
    }

    private record SqlValue(@Nullable Object value, int sqlType) {
    }
}
