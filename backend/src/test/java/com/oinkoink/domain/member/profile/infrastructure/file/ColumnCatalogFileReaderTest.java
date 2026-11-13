package com.oinkoink.domain.member.profile.infrastructure.file;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;

import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;

/**
 * 카탈로그 파일(BE 복사본) → 프로필 항목 명단 변환(-446). 표별 개수·온보딩 단계·코드는 -281 명단과 같아야 한다.
 */
class ColumnCatalogFileReaderTest {

    private final ProfileCatalog catalog = ColumnCatalogFileReader.readProfileCatalog();

    @Test
    void readsOnlyProfileTableColumns() {
        assertThat(catalog.findFields()).hasSize(125);
        assertThat(catalog.findFields(ProfileSection.BASIC)).hasSize(29);
        // 배우자·같은 등본 묶음·직계존속 주택 11칸(-456)
        assertThat(catalog.findFields(ProfileSection.EXTRA)).hasSize(47);
        assertThat(catalog.findFields(ProfileSection.CHECKLIST)).hasSize(49);
        // 자녀(member_household_person)·계산 칼럼은 명단에 없다
        assertThat(catalog.findField("children[].child_birth_date")).isEmpty();
        assertThat(catalog.findField("household_size")).isEmpty();
        assertThat(catalog.findField("household_members[].monthly_income")).isEmpty();
        assertThat(catalog.findField("co_registered_parents_monthly_income")).isPresent();
    }

    @Test
    void onboardingStepsAndSkipFollowCatalog() {
        List<Integer> sizes = IntStream.rangeClosed(1, ProfileCatalog.ONBOARDING_STEPS)
            .map(step -> catalog.findOnboardingFields(step).size())
            .boxed()
            .toList();
        assertThat(sizes).containsExactly(8, 3, 5, 1, 2, 4, 2, 4);
        assertThat(catalog.findOnboardingFields(1).getFirst().key()).isEqualTo("birth_date");

        // NOT_ALLOWED만 넘어가기 불가. PER_FIELD(8-1-1)와 2절(넘어가기 칸 없음)은 넘어갈 수 있다
        assertThat(catalog.getField("birth_date").skippable()).isFalse();
        assertThat(catalog.getField("subscription_join_date").skippable()).isTrue();
        assertThat(catalog.getField("residence_start_date").skippable()).isTrue();
        assertThat(catalog.getField("residence_start_date").step()).isZero();
    }

    @Test
    void codesAmountsAndCountsFollowCatalog() {
        assertThat(catalog.getField("co_registered_relations").codes()).containsExactly(
            "SPOUSE", "CHILD", "PARENT", "GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD", "OTHER");
        assertThat(catalog.getField("welfare_qualifications").codes()).hasSize(7);
        assertThat(catalog.getField("registered_disabled_relations").codes()).hasSize(7);
        // 2절 선택지 초안(-447): 목록은 CODES, 코드 하나(ENUM)는 TEXT로 저장하면서 허용 코드를 같이 읽는다
        assertThat(catalog.getField("parents_recipient_status").codes())
            .containsExactly("RECIPIENT", "NEAR_POOR", "SINGLE_PARENT");
        ProfileField severity = catalog.getField("disability_severity");
        assertThat(severity.type()).isEqualTo(ProfileValueType.TEXT);
        assertThat(severity.codes()).containsExactly("SEVERE", "NOT_SEVERE");
        // 추가 질문 엑셀로 제안한 선택지도 허용 코드로 읽는다(-454). 자유 글자(STRING)는 검사하지 않는다
        assertThat(catalog.getField("vulnerable_housing_type").codes())
            .containsExactly("JJOKBANG", "GOSIWON", "BASEMENT", "VINYL_HOUSE", "OTHER");
        assertThat(catalog.getField("residence_sido").codes()).isEmpty();
        // 질문 형식에 맞춰 바꾼 타입(-454 D5)
        assertThat(catalog.getField("national_merit_mpva_rank").type()).isEqualTo(ProfileValueType.INTEGER);
        assertThat(catalog.getField("long_jeonse_minus_exception").type()).isEqualTo(ProfileValueType.BOOLEAN);

        assertThat(catalog.findFields().stream().filter(ProfileField::hasAsOf).map(ProfileField::key)).containsExactly(
            "spouse_monthly_income", "applicant_monthly_income", "applicant_total_assets", "applicant_car_value",
            // 배우자·같은 등본 묶음 금액(-456)
            "spouse_total_assets", "spouse_car_value",
            "co_registered_parents_monthly_income", "co_registered_parents_total_assets",
            "co_registered_parents_car_value",
            "co_registered_members_monthly_income", "co_registered_members_total_assets",
            "co_registered_members_car_value");
        assertThat(catalog.getField("co_registered_counts").type()).isEqualTo(ProfileValueType.COUNTS);
        assertThat(catalog.getCountColumns()).containsExactly(
            Map.entry("PARENT", "parent_count"),
            Map.entry("GRANDPARENT", "grandparent_count"),
            Map.entry("SPOUSE_PARENT_OR_GRANDPARENT", "spouse_parent_or_grandparent_count"),
            Map.entry("GRANDCHILD", "grandchild_count"));
    }

    @Test
    void reviewCandidatesUseProfileTableTypes() {
        assertThat(catalog.getField("rent_to_income_ratio").type()).isEqualTo(ProfileValueType.DECIMAL);
        assertThat(catalog.getField("dependent_siblings").type()).isEqualTo(ProfileValueType.INTEGER);
        assertThat(catalog.getField("household_income_recognized_amount").type()).isEqualTo(ProfileValueType.LONG);
        assertThat(catalog.getField("parents_family_status").type()).isEqualTo(ProfileValueType.TEXT);
        assertThat(catalog.getField("is_private_rental_lessee").section()).isEqualTo(ProfileSection.EXTRA);
    }

    @Test
    void rejectsFileThatBreaksListRules() {
        assertRejected(column("x", "{\"type\": \"FLOAT\"}", "\"column\": \"x\""), "모르는 타입");
        assertRejected(column("x", "{\"type\": \"BOOL\"}", "\"column\": \"y\""), "key와 다르다");
        assertRejected(column("x", "{\"type\": \"MAP\"}", "\"column\": \"x\""), "map_columns");
        assertRejected(column("x", "{\"type\": \"BOOL\"}", "\"column\": \"x\"") + ","
            + column("x", "{\"type\": \"BOOL\"}", "\"column\": \"x\""), "키가 겹칩니다");
        // SQL 칼럼 이름으로 그대로 쓰므로 소문자·숫자·밑줄만 받는다
        assertRejected(column("x;drop", "{\"type\": \"BOOL\"}", "\"column\": \"x;drop\""), "DB 칼럼 이름");
        assertRejected("{\"key\": ", "JSON 모양");
    }

    private static String column(String key, String value, String storageColumn) {
        return """
            {"key": "%s", "section": "2-1", "value": %s,
             "storage": {"table": "member_profile_extra", %s}}
            """.formatted(key, value, storageColumn);
    }

    private static void assertRejected(String columns, String message) {
        ByteArrayResource file = new ByteArrayResource(
            ("{\"columns\": [" + columns + "]}").getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> ColumnCatalogFileReader.readProfileCatalog(file))
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining(message);
    }
}
