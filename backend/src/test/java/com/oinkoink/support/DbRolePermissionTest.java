package com.oinkoink.support;

import static org.assertj.core.api.Assertions.*;

import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * DB 계정 권한 검사(S15P31A303-158): 마이그레이션이 만든 계정이 housing의 모든 테이블에 정해진 권한만 갖는지 확인한다.
 *
 * <p>권한 표는 V202610301100__create_db_roles.sql 머리 주석에 V202610301254__grant_ai_api_notice_select.sql(-276)의
 * ai_api SELECT를 더한 것이다. housing에 새 테이블이 생겼는데
 * 아래 분류에 없으면 실패해서, 새 테이블의 권한을 정하지 않은 채 머지되지 않게 한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class DbRolePermissionTest {

    private static final List<String> MEMBER_TABLES = List.of(
        "member", "notice_specific_response", "assessment_record", "housing_application_record",
        "preparation_item", "document_submission_fact", "confirmation_preference");

    private static final List<String> NOTICE_TABLES = List.of(
        "notice", "notice_version", "notice_revision", "notice_document", "source_evidence",
        "recruitment_unit", "housing_application_category", "supply_allocation", "assessment_rule",
        "document_requirement", "notice_schedule", "rental_terms", "procedure_guidance",
        "multiple_housing_applications_restriction", "evidence_link", "collect_attempt", "change_summary");

    // ai_worker가 상태·현재 차수를 바꾸는 공고 테이블
    private static final Set<String> AI_WORKER_UPDATABLE = Set.of(
        "notice", "notice_version", "notice_revision", "notice_document", "change_summary");

    private static final List<String> ROLES = List.of("backend", "ai_worker", "ai_api");

    private static final List<String> PRIVILEGES = List.of(
        "SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER");

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void everyHousingTableHasDecidedPrivileges() {
        List<String> tables = jdbcClient.sql("""
                select table_name from information_schema.tables
                where table_schema = 'housing' and table_type = 'BASE TABLE'
                """)
            .query(String.class).list();

        assertThat(tables).containsExactlyInAnyOrderElementsOf(expectedPrivileges().keySet());
    }

    @Test
    void rolesHaveExactlyExpectedTablePrivileges() {
        Map<String, Map<String, Set<String>>> expected = expectedPrivileges();
        expected.forEach((table, byRole) -> ROLES.forEach(role ->
            assertThat(actualPrivileges(role, "housing." + table))
                .as("%s on housing.%s", role, table)
                .isEqualTo(byRole.getOrDefault(role, Set.of()))));
    }

    @Test
    void backendReadsPreparationDetailView() {
        assertThat(actualPrivileges("backend", "housing.preparation_item_detail")).isEqualTo(Set.of("SELECT"));
        assertThat(actualPrivileges("ai_worker", "housing.preparation_item_detail")).isEmpty();
        assertThat(actualPrivileges("ai_api", "housing.preparation_item_detail")).isEmpty();
    }

    @Test
    void onlyAiWorkerActivatesNoticeRevision() {
        String function = "housing.activate_notice_revision(bigint, integer)";
        assertThat(hasFunctionPrivilege("ai_worker", function)).isTrue();
        assertThat(hasFunctionPrivilege("backend", function)).isFalse();
        assertThat(hasFunctionPrivilege("ai_api", function)).isFalse();
    }

    @Test
    void onlyAiWorkerReplacesUnknownUnitRegionsFromComplexes() {
        String function = "housing.link_unit_regions_from_complexes(bigint, integer)";
        assertThat(hasFunctionPrivilege("ai_worker", function)).isTrue();
        assertThat(hasFunctionPrivilege("backend", function)).isFalse();
        assertThat(hasFunctionPrivilege("ai_api", function)).isFalse();
    }

    @Test
    void appRolesCannotReachMigrationHistory() {
        ROLES.forEach(role -> assertThat(jdbcClient.sql("select has_schema_privilege(:role, 'public', 'USAGE')")
            .param("role", role).query(Boolean.class).single())
            .as(role).isFalse());
    }

    // 테이블별로 계정마다 가져야 하는 권한. 마이그레이션 머리 주석의 표를 그대로 옮겼다
    private static Map<String, Map<String, Set<String>>> expectedPrivileges() {
        Map<String, Map<String, Set<String>>> expected = new HashMap<>();
        MEMBER_TABLES.forEach(table -> expected.put(table, Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE"))));
        NOTICE_TABLES.forEach(table -> {
            Set<String> aiWorker = new HashSet<>(Set.of("SELECT", "INSERT"));
            if (AI_WORKER_UPDATABLE.contains(table)) {
                aiWorker.add("UPDATE");
            }
            expected.put(table, Map.of("backend", Set.of("SELECT"), "ai_worker", aiWorker,
                "ai_api", Set.of("SELECT")));
        });
        // Refresh 토큰(S15P31A303-166): backend만 CRUD, AI 계정은 없음
        expected.put("refresh_token", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("push_device", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("notification_preference", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("push_delivery", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("push_delivery_event", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("deadline_notification_run", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("deadline_notification_target", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        // 약관 동의 내역(S15P31A303-167): backend만 CRUD, AI 계정은 없음
        expected.put("member_term_agreement", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        // 회원 프로필 표(S15P31A303-281): backend만 CRUD, AI 계정은 없음
        List.of("member_profile_basic", "member_profile_extra", "member_profile_checklist", "member_household_person",
            "member_profile_fact_history")
            .forEach(table -> expected.put(table, Map.of(
                "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE"))));
        // 회원 장소(S15P31A303-508): backend만 CRUD, AI 계정은 없음(회사·학교 위치라 AI에 주지 않는다)
        expected.put("member_place", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("batch_job", Map.of(
            "backend", Set.of("SELECT"),
            "ai_api", Set.of("SELECT", "INSERT"),
            "ai_worker", Set.of("SELECT", "UPDATE")));
        expected.put("supply_type_mapping", Map.of(
            "backend", Set.of("SELECT"),
            "ai_worker", Set.of("SELECT"),
            "ai_api", Set.of("SELECT")));
        expected.put("region", Map.of("backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT")));
        expected.put("recruitment_unit_region", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT")));
        // 공고 단지 위치(S15P31A303-505): ai_worker가 쓰고 다시 구할 때 덮어씀, backend는 읽기만
        expected.put("notice_complex", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT", "UPDATE")));
        // 단지 주택형·기관 API 응답 원본(S15P31A303-783): notice_complex와 같다
        expected.put("notice_complex_house_type", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT", "UPDATE")));
        expected.put("notice_source_response", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT", "UPDATE")));
        // 모집단위·주택형 → 공고 단지 연결(S15P31A303-784): ai_worker가 적재 때 맞추고 다시 맞출 때 덮어씀, backend는 읽기만
        expected.put("recruitment_unit_complex_link", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT", "UPDATE")));
        expected.put("house_type_complex_link", Map.of(
            "backend", Set.of("SELECT"), "ai_worker", Set.of("SELECT", "INSERT", "UPDATE")));
        // 공고별 주택 찜·저장한 주택(S15P31A303-533): backend만 CRUD, AI 계정은 없음
        expected.put("notice_house_like", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        expected.put("notice_bookmark", Map.of("backend", Set.of("SELECT", "INSERT", "DELETE")));
        // 직접 확인 조건 「해당 없음」 체크(S15P31A303-665): backend만 CRUD, AI 계정은 없음
        expected.put("direct_check_confirmation", Map.of(
            "backend", Set.of("SELECT", "INSERT", "UPDATE", "DELETE")));
        return expected;
    }

    private Set<String> actualPrivileges(String role, String table) {
        Set<String> granted = new HashSet<>();
        for (String privilege : PRIVILEGES) {
            boolean has = jdbcClient.sql("select has_table_privilege(:role, :table, :privilege)")
                .param("role", role).param("table", table).param("privilege", privilege)
                .query(Boolean.class).single();
            if (has) {
                granted.add(privilege);
            }
        }
        return granted;
    }

    private boolean hasFunctionPrivilege(String role, String function) {
        return jdbcClient.sql("select has_function_privilege(:role, :function, 'EXECUTE')")
            .param("role", role).param("function", function)
            .query(Boolean.class).single();
    }

}
