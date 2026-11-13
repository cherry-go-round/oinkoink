package com.oinkoink.domain.member.member.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import com.oinkoink.domain.member.profile.application.ProfileQueryRepository;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.ProfileRepository;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 회원 프로필 표 마이그레이션(-281, ADR 0009)의 제약·트리거와 카탈로그 ↔ 칼럼 대응을 실제 DB로 확인한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class MemberProfileMigrationTest {

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private ProfileRepository profileRepository;

    @Autowired
    private ProfileQueryRepository profileQueryRepository;

    @Autowired
    private ProfileCatalog catalog;

    @Autowired
    private QuestionCatalog questionCatalog;

    @Autowired
    private TransactionTemplate transactionTemplate;

    private long memberId;

    @BeforeEach
    void createMember() {
        memberId = jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "profile-migration-" + UUID.randomUUID())
            .query(Long.class).single();
        jdbcClient.sql("insert into housing.member_profile_basic (member_id) values (:id)")
            .param("id", memberId).update();
    }

    @Test
    void everyCatalogKeyHasValueAndStateColumns() {
        List<String> missing = new ArrayList<>();
        for (ProfileField field : catalog.findFields()) {
            Set<String> columns = Set.copyOf(columnsOf(field.section()));
            List<String> expected = new ArrayList<>(List.of(field.stateColumn()));
            if (field.type() == ProfileValueType.COUNTS) {
                expected.addAll(catalog.getCountColumns().values());
            } else {
                expected.add(field.key());
            }
            if (field.hasAsOf()) {
                expected.add(field.asOfColumn());
            }
            expected.stream().filter(column -> !columns.contains(column)).forEach(missing::add);
        }
        assertThat(missing).as("카탈로그에 있는데 표에 없는 칼럼").isEmpty();
        assertThat(catalog.findFields(ProfileSection.BASIC)).hasSize(29);
        // 2-1·2-3 29 + 2-4 7 + 배우자·같은 등본 묶음·직계존속 주택 11(-456)
        assertThat(catalog.findFields(ProfileSection.EXTRA)).hasSize(47);
        assertThat(catalog.findFields(ProfileSection.CHECKLIST)).hasSize(49);
    }

    @Test
    void everyStateColumnBelongsToCatalogKey() {
        for (ProfileSection section : ProfileSection.values()) {
            Set<String> stateColumns = Set.copyOf(catalog.findFields(section).stream()
                .map(ProfileField::stateColumn).toList());
            assertThat(columnsOf(section).stream().filter(column -> column.endsWith("_state")).toList())
                .as("%s의 상태 칼럼은 모두 카탈로그 키다", section)
                .allMatch(stateColumns::contains);
        }
    }

    @Test
    void extraSectionRoundTripsThroughRepository() {
        Map<String, ProfileAnswer> answers = Map.of(
            "rent_to_income_ratio", ProfileAnswer.answered(new BigDecimal("0.3")),
            "parents_recipient_status", ProfileAnswer.answered(List.of("NEAR_POOR")),
            "household_real_estate_value", ProfileAnswer.unknown());

        Profile before = profileRepository.findByMemberId(memberId);
        Profile after = Profile.of(catalog, questionCatalog, answers, Set.of(), List.of());
        transactionTemplate.executeWithoutResult(_ ->
            profileRepository.save(memberId, before, after, LocalDate.of(2026, 11, 4)));

        Map<String, ProfileAnswer> stored = profileQueryRepository.findSection(memberId, ProfileSection.EXTRA)
            .orElseThrow().answers();
        assertThat(stored.get("rent_to_income_ratio")).isEqualTo(ProfileAnswer.answered(new BigDecimal("0.3")));
        assertThat(stored.get("parents_recipient_status")).isEqualTo(ProfileAnswer.answered(List.of("NEAR_POOR")));
        assertThat(stored.get("household_real_estate_value")).isEqualTo(ProfileAnswer.unknown());
        assertThat(stored.get("is_private_rental_lessee")).isEqualTo(ProfileAnswer.notAnswered());
    }

    @Test
    void valueMustMatchState() {
        assertRejected("update housing.member_profile_basic set birth_date_state = 'ANSWERED' where member_id = :id");
        assertRejected("update housing.member_profile_basic set birth_date = '1999-03-02', birth_date_state = 'UNKNOWN'"
            + " where member_id = :id");
        assertRejected("update housing.member_profile_basic set welfare_qualifications = '{MEDICAL}',"
            + " welfare_qualifications_state = 'NOT_APPLICABLE' where member_id = :id");
        assertRejected("update housing.member_profile_basic set welfare_qualifications = '{RICH}',"
            + " welfare_qualifications_state = 'ANSWERED' where member_id = :id");
        assertRejected("update housing.member_profile_basic set applicant_monthly_income = -1,"
            + " applicant_monthly_income_state = 'ANSWERED', applicant_monthly_income_as_of = '2026-11-04'"
            + " where member_id = :id");
        assertRejected("update housing.member_profile_basic set parent_count = 1,"
            + " co_registered_counts_state = 'ANSWERED' where member_id = :id");

        int updated = jdbcClient.sql("""
                update housing.member_profile_basic
                set welfare_qualifications = '{}', welfare_qualifications_state = 'NOT_APPLICABLE'
                where member_id = :id
                """).param("id", memberId).update();
        assertThat(updated).as("「해당 없음」 빈 배열 + NOT_APPLICABLE").isEqualTo(1);
    }

    private static final Set<String> PROPOSED_CODE_COLUMNS =
        Set.of("non_housing_residence_type", "vulnerable_housing_type");

    @Test
    void codeColumnsAcceptOnlyCatalogCodes() {
        // 추가 정보·체크리스트 코드 칼럼은 카탈로그 선택지와 같은 허용 값 CHECK가 있다(-447)
        List<ProfileField> codeFields = new ArrayList<>();
        for (ProfileSection section : List.of(ProfileSection.EXTRA, ProfileSection.CHECKLIST)) {
            jdbcClient.sql("insert into housing." + section.getTableName() + " (member_id) values (:id)")
                .param("id", memberId).update();
            catalog.findFields(section).stream().filter(field -> !field.codes().isEmpty()).forEach(codeFields::add);
        }
        // 추가 질문 엑셀로 선택지를 제안한 두 칼럼(-454)은 값 확정 전이라 DB 허용 값 CHECK가 없다
        codeFields.removeIf(field -> PROPOSED_CODE_COLUMNS.contains(field.key()));
        assertThat(codeFields).as("선택지를 확정한 코드 칼럼").hasSize(12);

        for (ProfileField field : codeFields) {
            assertRejected(setCodeSql(field), "NOT_A_CODE");
            for (String code : field.codes()) {
                // 테이블·칼럼은 저장소 카탈로그에서 읽고 값은 바인딩한다.
                //noinspection SqlSourceToSinkFlow
                assertThat(jdbcClient.sql(setCodeSql(field)).param("id", memberId).param("code", code).update())
                    .as(field.key() + "=" + code).isEqualTo(1);
            }
        }
    }

    @Test
    void personTypeRules() {
        assertRejected("insert into housing.member_household_person (member_id, person_type) values (:id, 'SPOUSE')");
        assertRejected("insert into housing.member_household_person (member_id, person_type) values (:id, 'MEMBER')");
        assertRejected("""
            insert into housing.member_household_person (member_id, person_type, relation, origin, is_adopted,
                is_adopted_state)
            values (:id, 'MEMBER', 'PARENT', 'MANUAL', true, 'ANSWERED')
            """);
    }

    @Test
    void personFinancialRules() {
        String insert = "insert into housing.member_household_person (member_id, person_type, relation, origin, ";
        // 자녀 행에는 소득·자산·자동차·주택을 두지 않는다(엔진이 태아 값을 채운다)
        assertRejected("insert into housing.member_household_person (member_id, person_type, owns_house, "
            + "owns_house_state) values (:id, 'CHILD', false, 'ANSWERED')");
        // 금액은 값-상태, 0 이상, 입력일이 맞아야 한다
        assertRejected(insert + "monthly_income, monthly_income_state) values (:id, 'MEMBER', 'PARENT', 'MANUAL', "
            + "1000, 'ANSWERED')");
        assertRejected(insert + "car_value, car_value_state, car_value_as_of) values (:id, 'MEMBER', 'PARENT', "
            + "'MANUAL', -1, 'ANSWERED', date '2026-11-05')");
        assertRejected(insert + "total_assets_state) values (:id, 'MEMBER', 'PARENT', 'MANUAL', 'ANSWERED')");
        int inserted = jdbcClient.sql(insert + """
                monthly_income, monthly_income_state, monthly_income_as_of, owns_house, owns_house_state)
                values (:id, 'MEMBER', 'PARENT', 'MANUAL', 2800000, 'ANSWERED', date '2026-11-05', false, 'ANSWERED')
                """).param("id", memberId).update();
        assertThat(inserted).as("따로 사는 부모 한 분의 소득·주택").isEqualTo(1);
    }

    @Test
    void householdOriginRules() {
        // 세대원 행은 출처가 있고(-455), 온보딩 출처만 관계 안 순서가 있다. 같은 관계·순서의 온보딩 행은 하나다
        String insert = "insert into housing.member_household_person "
            + "(member_id, person_type, relation, origin, ordinal) ";
        assertRejected(insert + "values (:id, 'MEMBER', 'PARENT', null, null)");
        assertRejected(insert + "values (:id, 'MEMBER', 'PARENT', 'ONBOARDING', null)");
        assertRejected(insert + "values (:id, 'MEMBER', 'PARENT', 'MANUAL', 1)");
        assertRejected(insert + "values (:id, 'CHILD', null, 'MANUAL', null)");
        jdbcClient.sql(insert + "values (:id, 'MEMBER', 'PARENT', 'ONBOARDING', 1)").param("id", memberId).update();
        assertRejected(insert + "values (:id, 'MEMBER', 'PARENT', 'ONBOARDING', 1)");
    }

    @Test
    void profileChangeTouchesMemberAndMemberDeleteCascades() {
        OffsetDateTime before = profileUpdatedAt();
        jdbcClient.sql("""
                insert into housing.member_household_person (member_id, person_type, birth_date, birth_date_state)
                values (:id, 'CHILD', '2020-03-12', 'ANSWERED')
                """).param("id", memberId).update();
        assertThat(profileUpdatedAt()).as("자녀 행 추가로 프로필 수정 시각 갱신").isAfter(before);

        OffsetDateTime afterChild = profileUpdatedAt();
        jdbcClient.sql("update housing.member set input_version = input_version + 1 where member_id = :id")
            .param("id", memberId).update();
        assertThat(profileUpdatedAt()).as("입력 버전만 바뀌면 그대로").isEqualTo(afterChild);

        jdbcClient.sql("delete from housing.member where member_id = :id").param("id", memberId).update();
        assertThat(jdbcClient.sql("""
                select (select count(*) from housing.member_profile_basic where member_id = :id)
                     + (select count(*) from housing.member_household_person where member_id = :id)
                """).param("id", memberId).query(Long.class).single()).isZero();
    }

    @Test
    void profileJsonIsDroppedAndCompletionStillTouchesMember() {
        assertThat(jdbcClient.sql("""
                select count(*) from information_schema.columns
                where table_schema = 'housing' and table_name = 'member' and column_name = 'profile_json'
                """).query(Long.class).single()).as("-402에서 지운 칼럼").isZero();

        OffsetDateTime before = profileUpdatedAt();
        jdbcClient.sql("update housing.member set profile_completed_at = clock_timestamp() where member_id = :id")
            .param("id", memberId).update();
        assertThat(profileUpdatedAt()).as("온보딩 완료 시각이 바뀌면 프로필 수정 시각 갱신").isAfter(before);
    }

    private List<String> columnsOf(ProfileSection section) {
        return jdbcClient.sql("""
                select column_name from information_schema.columns
                where table_schema = 'housing' and table_name = :table
                """).param("table", section.getTableName()).query(String.class).list();
    }

    // 값과 상태를 함께 바꾼다(값-상태 CHECK). 코드는 카탈로그 검사를 거친 대문자 SNAKE_CASE라 SQL에 바로 넣는다
    private static String setCodeSql(ProfileField field) {
        String value = field.type() == ProfileValueType.CODES ? "array[:code]::text[]" : ":code";
        return "update housing." + field.section().getTableName() + " set " + field.key() + " = " + value + ", "
            + field.stateColumn() + " = 'ANSWERED' where member_id = :id";
    }

    private OffsetDateTime profileUpdatedAt() {
        return jdbcClient.sql("select profile_updated_at from housing.member where member_id = :id")
            .param("id", memberId).query(OffsetDateTime.class).single();
    }

    private void assertRejected(String sql) {
        assertThatThrownBy(() -> jdbcClient.sql(sql).param("id", memberId).update())
            .as(sql).isInstanceOf(DataIntegrityViolationException.class);
    }

    private void assertRejected(String sql, String code) {
        assertThatThrownBy(() -> jdbcClient.sql(sql).param("id", memberId).param("code", code).update())
            .as(sql).isInstanceOf(DataIntegrityViolationException.class);
    }
}
