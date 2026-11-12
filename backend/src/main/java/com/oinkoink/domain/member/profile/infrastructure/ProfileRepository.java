package com.oinkoink.domain.member.profile.infrastructure;

import java.sql.Types;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.HouseholdMember;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfilePerson;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;
import com.oinkoink.domain.member.profile.domain.history.FactHistory;
import com.oinkoink.domain.member.profile.domain.history.FactRecord;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;

/**
 * 프로필 애그리거트({@link Profile})를 읽고 저장한다(ADR 0028). 프로필 표 3개, 자녀·세대원 행, 시점별 값 표에 쓰는 SQL은
 * 이 클래스에만 있고, 쓰는 길은 {@link #save} 하나다. 화면·판정용 조회는 {@link JdbcProfileQueryRepository}가 따로 하고,
 * 행을 답으로 바꾸는 칼럼 대응만 {@link ProfileRowMapper}로 함께 쓴다.
 *
 * <p>칼럼이 100개가 넘어 {@link ProfileCatalog}의 키를 칼럼 이름으로 쓴다(ADR 0009). SQL에 들어가는 칼럼 이름은 모두
 * 카탈로그 파일과 고정 명단에서 온 값이며 요청 값이 아니다. 모든 쓰기는 회원 id를 조건에 넣어 남의 행을 건드리지 못한다.
 */
@Repository
public class ProfileRepository {

    private final JdbcClient jdbcClient;

    private final ProfileCatalog catalog;

    private final QuestionCatalog questionCatalog;

    private final ProfileRowMapper rowMapper;

    ProfileRepository(JdbcClient jdbcClient, ProfileCatalog catalog, QuestionCatalog questionCatalog,
        ProfileRowMapper rowMapper) {
        this.jdbcClient = jdbcClient;
        this.catalog = catalog;
        this.questionCatalog = questionCatalog;
        this.rowMapper = rowMapper;
    }

    /** 회원의 프로필. 본인 표 3개와 자녀·세대원 행을 모두 읽는다. 아직 저장한 것이 없으면 빈 프로필이다 */
    public Profile findByMemberId(long memberId) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        Set<String> noticeAnsweredKeys = new LinkedHashSet<>();
        for (ProfileSection section : ProfileSection.values()) {
            // 행이 없는 표(아직 묻지 않음)는 건너뛴다
            jdbcClient.sql("select * from housing." + section.getTableName() + " where member_id = :memberId")
                .param("memberId", memberId)
                .query((rs, rowNum) -> {
                    answers.putAll(rowMapper.readSectionAnswers(rs, section));
                    noticeAnsweredKeys.addAll(rowMapper.readNoticeAnsweredKeys(rs));
                    return section;
                })
                .optional();
        }
        return Profile.of(catalog, questionCatalog, answers, noticeAnsweredKeys, findPersons(memberId));
    }

    // 자녀·세대원 행 전부, 등록 순서. 세대원 출처·순서와 출처 키까지 읽는다
    private List<ProfilePerson> findPersons(long memberId) {
        return jdbcClient.sql("""
                select * from housing.member_household_person
                where member_id = :memberId
                order by person_id
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> {
                String origin = rs.getString("origin");
                return new ProfilePerson(
                    rs.getLong("person_id"),
                    HouseholdPerson.Type.valueOf(rs.getString("person_type")),
                    rs.getString("relation"),
                    origin == null ? null : HouseholdMember.Origin.valueOf(origin),
                    rs.getObject("ordinal", Integer.class),
                    rowMapper.readPersonAnswers(rs),
                    Set.copyOf(rowMapper.readNoticeAnsweredKeys(rs)));
            })
            .list();
    }

    // 이력 대상 칸별 가장 늦은 행. 행이 없는 칸은 키가 없다
    private Map<String, FactRecord> findLatestFactRecords(long memberId) {
        Map<String, FactRecord> latest = new LinkedHashMap<>();
        jdbcClient.sql("""
                select distinct on (field_key) field_key, effective_from, state, value::text as value
                from housing.member_profile_fact_history
                where member_id = :memberId
                order by field_key, effective_from desc
                """)
            .param("memberId", memberId)
            .query((rs, rowNum) -> Map.entry(rs.getString("field_key"), rowMapper.readFactRecord(rs)))
            .list()
            .forEach(entry -> latest.put(entry.getKey(), entry.getValue()));
        return latest;
    }

    /**
     * 저장 전 프로필과 견주어 바뀐 것만 쓴다. 호출자의 트랜잭션 안에서 실행된다.
     *
     * <ol>
     *     <li>본인 표: 바뀐 칸과 출처 키만. 자녀·세대원: 없어진 행을 지우고, 바뀐 칸만 고치고, 새 사람의 행을 만든다</li>
     *     <li>이력 대상 칸이 바뀌었으면 시점별 값을 남긴다({@link FactHistory}, ADR 0020)</li>
     * </ol>
     * 회원 입력 버전은 올리지 않는다. 회원 애그리거트의 값이라 부르는 쪽({@code ProfileSaveService})이 올린다.
     *
     * @param before {@link #findByMemberId}로 읽은 그대로의 프로필
     * @param after {@code before}에서 계산한 새 프로필
     * @param today 한국 날짜. 시점별 값의 적용 시작일이다
     * @return 답이나 사람 행의 값이 바뀌었으면 true. 출처 키만 바뀐 저장은 false다
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean save(long memberId, Profile before, Profile after, LocalDate today) {
        Map<String, ProfileAnswer> changedAnswers = after.findChangedAnswers(before);
        saveSections(memberId, before, after, changedAnswers);
        saveFactHistory(memberId, before, after, today);
        boolean personsChanged = savePersons(memberId, before, after);
        return !changedAnswers.isEmpty() || personsChanged;
    }

    private void saveSections(long memberId, Profile before, Profile after,
        Map<String, ProfileAnswer> changedAnswers) {
        Set<String> addedKeys = subtract(after.getNoticeAnsweredKeys(), before.getNoticeAnsweredKeys());
        Set<String> removedKeys = subtract(before.getNoticeAnsweredKeys(), after.getNoticeAnsweredKeys());
        for (ProfileSection section : ProfileSection.values()) {
            Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
            changedAnswers.forEach((key, answer) -> {
                if (sectionOf(key) == section) {
                    answers.put(key, answer);
                }
            });
            List<String> added = addedKeys.stream().filter(key -> sectionOf(key) == section).toList();
            List<String> removed = removedKeys.stream().filter(key -> sectionOf(key) == section).toList();
            if (!answers.isEmpty() || !added.isEmpty() || !removed.isEmpty()) {
                updateSection(memberId, section, answers, added, removed);
            }
        }
    }

    // 칸의 마지막 이력 행은 이력 대상 칸이 바뀐 저장에서만 읽는다
    private void saveFactHistory(long memberId, Profile before, Profile after, LocalDate today) {
        Map<String, ProfileAnswer> changes = FactHistory.findChanges(before.getAnswers(), after.getAnswers());
        if (changes.isEmpty()) {
            return;
        }
        FactHistory.decide(changes, findLatestFactRecords(memberId), today)
            .forEach((key, record) -> upsertFactRecord(memberId, key, record));
    }

    /** @return 사람 행의 값이 바뀌었는지. 출처 키만 바뀐 것은 세지 않는다 */
    private boolean savePersons(long memberId, Profile before, Profile after) {
        Map<Long, ProfilePerson> stored = new LinkedHashMap<>();
        before.getPersons().forEach(person -> stored.put(Objects.requireNonNull(person.personId()), person));
        List<ProfilePerson> added = new ArrayList<>();
        boolean changed = false;
        for (ProfilePerson person : after.getPersons()) {
            if (person.personId() == null) {
                added.add(person);
                continue;
            }
            ProfilePerson old = Objects.requireNonNull(stored.remove(person.personId()));
            changed |= updatePerson(memberId, old, person);
        }
        deletePersons(memberId, List.copyOf(stored.keySet()));
        added.forEach(person -> insertPerson(memberId, person));
        return changed || !stored.isEmpty() || !added.isEmpty();
    }

    private boolean updatePerson(long memberId, ProfilePerson before, ProfilePerson after) {
        long personId = Objects.requireNonNull(after.personId());
        boolean relationChanged = !Objects.equals(before.relation(), after.relation());
        Map<String, ProfileAnswer> changedAnswers = after.findChangedAnswers(before);
        Set<String> addedKeys = subtract(after.noticeAnsweredKeys(), before.noticeAnsweredKeys());
        Set<String> removedKeys = subtract(before.noticeAnsweredKeys(), after.noticeAnsweredKeys());
        if (relationChanged || !changedAnswers.isEmpty() || !addedKeys.isEmpty() || !removedKeys.isEmpty()) {
            Map<String, SqlValue> values = new LinkedHashMap<>();
            if (relationChanged) {
                values.put("relation", new SqlValue(after.relation(), Types.VARCHAR));
            }
            changedAnswers.forEach((name, answer) -> values.putAll(writePersonAnswer(name, answer)));
            updateRow("housing.member_household_person", "member_id = :memberId and person_id = :personId",
                Map.of("memberId", memberId, "personId", personId), values, addedKeys, removedKeys);
        }
        return relationChanged || !changedAnswers.isEmpty();
    }

    // 표 하나의 칸 몇 개만 바꾼다. 행이 없으면 만든다
    private void updateSection(long memberId, ProfileSection section, Map<String, ProfileAnswer> answers,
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

    // 받은 칼럼만 바꾸고, 출처 키는 더하고 뺀 뒤 중복 없이 둔다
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

    // 행 칸에 저장된 답도 함께 사라진다
    private void deletePersons(long memberId, List<Long> personIds) {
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

    // 새 사람은 종류마다 받는 칸이 정해져 있다
    private void insertPerson(long memberId, ProfilePerson person) {
        if (person.isChild()) {
            insertChild(memberId, person.toChild());
        } else if (person.isOnboardingMember()) {
            insertOnboardingMember(memberId, Objects.requireNonNull(person.relation()),
                Objects.requireNonNull(person.slot()));
        } else {
            insertManualMember(memberId, Objects.requireNonNull(person.relation()), person.toMemberFields());
        }
    }

    private void insertChild(long memberId, ChildProfile child) {
        jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, birth_date, birth_date_state, is_resident_together,
                     is_resident_together_state)
                values (:memberId, 'CHILD', :birthDate, 'ANSWERED', :residentTogether, :residentTogetherState)
                """)
            .param("memberId", memberId)
            .param("birthDate", child.birthDate(), Types.DATE)
            .param("residentTogether", child.residentTogether(), Types.BOOLEAN)
            .param("residentTogetherState", child.residentTogetherState().name())
            .update();
    }

    // 같은 등본은 ANSWERED 예(1-4가 「본인 등본에 함께 등록된 사람」), 생년월일은 미답이다
    private void insertOnboardingMember(long memberId, String relation, int slot) {
        jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, relation, origin, ordinal, is_resident_together,
                     is_resident_together_state)
                values (:memberId, 'MEMBER', :relation, 'ONBOARDING', :slot, true, 'ANSWERED')
                """)
            .param("memberId", memberId)
            .param("relation", relation)
            .param("slot", slot)
            .update();
    }

    private void insertManualMember(long memberId, String relation, HouseholdMember.Fields fields) {
        jdbcClient.sql("""
                insert into housing.member_household_person
                    (member_id, person_type, relation, origin, birth_date, birth_date_state, is_resident_together,
                     is_resident_together_state)
                values (:memberId, 'MEMBER', :relation, 'MANUAL', :birthDate, :birthDateState, :residentTogether,
                        :residentTogetherState)
                """)
            .param("memberId", memberId)
            .param("relation", relation)
            .param("birthDate", fields.birthDate().value(), Types.DATE)
            .param("birthDateState", fields.birthDate().state().name())
            .param("residentTogether", fields.residentTogether().value(), Types.BOOLEAN)
            .param("residentTogetherState", fields.residentTogether().state().name())
            .update();
    }

    // 칸의 행을 (칸, 적용 시작일)로 덮어쓰거나 더한다
    private void upsertFactRecord(long memberId, String key, FactRecord record) {
        jdbcClient.sql("""
                insert into housing.member_profile_fact_history (member_id, field_key, effective_from, state, value)
                values (:memberId, :fieldKey, :from, :state, cast(:value as jsonb))
                on conflict (member_id, field_key, effective_from) do update
                set state = excluded.state, value = excluded.value, updated_at = clock_timestamp()
                """)
            .param("memberId", memberId)
            .param("fieldKey", key)
            .param("from", record.from())
            .param("state", record.state().name())
            .param("value", rowMapper.writeFactValue(record.value()), Types.VARCHAR)
            .update();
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

    // 사람 칸은 값·상태 칼럼을 쓰고, 금액 칸은 입력일도 쓴다
    private static Map<String, SqlValue> writePersonAnswer(String name, ProfileAnswer answer) {
        ProfileValueType type = ProfileRowMapper.PERSON_COLUMNS.get(name);
        if (type == null) {
            throw new IllegalArgumentException("사람 행에 없는 칸: " + name);
        }
        Map<String, SqlValue> columns = new LinkedHashMap<>();
        columns.put(name, new SqlValue(answer.value(), sqlType(type)));
        columns.put(name + "_state", new SqlValue(answer.state().name(), Types.VARCHAR));
        if (type == ProfileValueType.LONG) {
            columns.put(name + "_as_of", new SqlValue(answer.asOf(), Types.DATE));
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

    private ProfileSection sectionOf(String key) {
        return catalog.getField(key).section();
    }

    private static Set<String> subtract(Set<String> keys, Set<String> excluded) {
        Set<String> rest = new LinkedHashSet<>(keys);
        rest.removeAll(excluded);
        return rest;
    }

    private record SqlValue(@Nullable Object value, int sqlType) {
    }
}
