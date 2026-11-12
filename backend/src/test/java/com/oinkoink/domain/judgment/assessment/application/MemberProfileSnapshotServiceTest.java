package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.sql.Types;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.ProfileSnapshot;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 회원 저장 프로필(B1) → 판정 요청 사람 스냅샷(-402)을 실제 DB로 본다. 응답 상태 4종이 facts·모름·해당 없음·키 없음으로
 * 섞이지 않고 나뉘는지, 지역 코드가 이름으로 바뀌는지, 자녀·세대원 행이 members가 되는지 확인한다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class MemberProfileSnapshotServiceTest {

    @Autowired
    private MemberProfileSnapshotService reader;

    @Autowired
    private JdbcClient jdbcClient;

    @Test
    void storedAnswersAreSplitByAnswerState() {
        long memberId = createMember(true, "HAS_HISTORY");
        jdbcClient.sql("""
                insert into housing.member_profile_basic (
                    member_id,
                    birth_date, birth_date_state,
                    residence_sido, residence_sido_state,
                    residence_sigungu, residence_sigungu_state,
                    has_co_registered_members, has_co_registered_members_state,
                    parent_count, grandparent_count, spouse_parent_or_grandparent_count, grandchild_count,
                    co_registered_counts_state,
                    is_married_or_engaged, is_married_or_engaged_state,
                    marriage_date_state,
                    welfare_qualifications, welfare_qualifications_state,
                    subscription_payment_count_state)
                values (:id,
                    date '1999-05-14', 'ANSWERED',
                    '11000', 'ANSWERED',
                    '11680', 'ANSWERED',
                    true, 'ANSWERED',
                    1, 0, 0, 0,
                    'ANSWERED',
                    false, 'ANSWERED',
                    'NOT_APPLICABLE',
                    '{}', 'NOT_APPLICABLE',
                    'UNKNOWN')
                """).param("id", memberId).update();

        ProfileSnapshot snapshot = reader.findSnapshot(memberId).orElseThrow();

        assertThat(snapshot.profileVersion()).isEqualTo(3);
        assertThat(snapshot.facts())
            .containsEntry("birth_date", LocalDate.of(1999, 5, 14))
            .containsEntry("is_married_or_engaged", false)
            .containsEntry("co_registered_counts",
                Map.of("PARENT", 1, "GRANDPARENT", 0, "SPOUSE_PARENT_OR_GRANDPARENT", 0, "GRANDCHILD", 0))
            // 온보딩은 지역을 5자리 코드로 저장하고, 판정 요청에는 이름으로 보낸다(-414 D6)
            .containsEntry("residence_sido", "서울특별시")
            .containsEntry("residence_sigungu", "서울특별시 강남구")
            // 아직 묻지 않은 칸(NOT_ANSWERED)과 행이 없는 추가 정보 표의 칸은 키가 없다
            .doesNotContainKeys("applicant_monthly_income", "residence_start_date", "marriage_date",
                "subscription_payment_count", "welfare_qualifications");
        assertThat(snapshot.unknownFields()).containsExactly("subscription_payment_count");
        assertThat(snapshot.notApplicableFields()).containsExactlyInAnyOrder("marriage_date", "welfare_qualifications");
        assertThat(snapshot.history().state()).isEqualTo("HAS");
        assertThat(snapshot.history().records()).isEmpty();
        assertThat(snapshot.members()).isEmpty();
    }

    /** 종료 목록 기록만 history.records가 된다(-242). 진행 중 기록은 판정 입력이 아니다 */
    @Test
    void closedApplicationsBecomeHistoryRecords() {
        long memberId = createMember(true, "HAS_HISTORY");
        String insert = """
            insert into housing.housing_application_record
                (member_id, registration_kind, manual_notice_name, manual_metadata_json, current_status,
                 is_completed, termination_reason)
            values (:id, 'MANUAL', :name, '{"agency": null, "url": null}'::jsonb, :status, :completed, :reason)
            """;
        jdbcClient.sql(insert).param("id", memberId).param("name", "지난 공고").param("status", "CONTRACTED")
            .param("completed", true).param("reason", null, Types.VARCHAR).update();
        jdbcClient.sql(insert).param("id", memberId).param("name", "진행 중 공고").param("status", "SUBMITTED")
            .param("completed", false).param("reason", null, Types.VARCHAR).update();

        ProfileSnapshot snapshot = reader.findSnapshot(memberId).orElseThrow();

        assertThat(snapshot.history().state()).isEqualTo("HAS");
        assertThat(snapshot.history().records()).singleElement().satisfies(record -> assertThat(record)
            .containsEntry("source", "MANUAL")
            .containsEntry("status", "CONTRACTED")
            .containsEntry("termination_reason", null)
            .containsEntry("notice_id", null)
            .containsEntry("regions", List.of())
            .containsKeys("application_id", "product_key", "recorded_at"));
    }

    @Test
    void childAndMemberRowsBecomeMembers() {
        long memberId = createMember(true, "NOT_SET");
        long childId = insertPerson(memberId, "CHILD", null,
            "birth_date, birth_date_state, is_resident_together, is_resident_together_state",
            "date '2024-03-01', 'ANSWERED', true, 'ANSWERED'");
        // 온보딩 인원으로 만든 행은 같은 등본이 예(-455 23번), 따로 사는 가족 행은 입력값 그대로다(-460과 맞춤)
        long parentId = insertPerson(memberId, "MEMBER", "PARENT",
            "origin, ordinal, birth_date_state, is_resident_together, is_resident_together_state",
            "'ONBOARDING', 1, 'UNKNOWN', true, 'ANSWERED'");
        // 따로 사는 가족은 소득·자산·자동차·주택도 행 칸이다(-456)
        long manualId = insertPerson(memberId, "MEMBER", "GRANDPARENT",
            "origin, birth_date, birth_date_state, is_resident_together, is_resident_together_state, "
                + "monthly_income, monthly_income_state, monthly_income_as_of, total_assets_state, "
                + "car_value_state, owns_house, owns_house_state",
            "'MANUAL', date '1940-02-02', 'ANSWERED', false, 'ANSWERED', "
                + "1200000, 'ANSWERED', date '2026-11-05', 'UNKNOWN', 'NOT_APPLICABLE', false, 'ANSWERED'");

        ProfileSnapshot snapshot = reader.findSnapshot(memberId).orElseThrow();

        assertThat(snapshot.members()).extracting(Member::memberId, Member::relation).containsExactly(
            tuple(String.valueOf(childId), "CHILD"),
            tuple(String.valueOf(parentId), "PARENT"),
            tuple(String.valueOf(manualId), "GRANDPARENT"));
        Member manual = snapshot.members().get(2);
        assertThat(manual.facts()).containsOnly(
            Map.entry("birth_date", LocalDate.of(1940, 2, 2)),
            Map.entry("is_resident_together", false),
            Map.entry("monthly_income", 1200000L),
            Map.entry("owns_house", false));
        assertThat(manual.unknownFields()).containsExactly("total_assets");
        assertThat(manual.notApplicableFields()).containsExactly("car_value");
        Member child = snapshot.members().get(0);
        assertThat(child.facts()).containsOnly(
            Map.entry("birth_date", LocalDate.of(2024, 3, 1)),
            Map.entry("is_resident_together", true));
        Member parent = snapshot.members().get(1);
        assertThat(parent.facts()).containsOnly(Map.entry("is_resident_together", true));
        assertThat(parent.unknownFields()).containsExactly("birth_date");
        assertThat(parent.notApplicableFields()).isEmpty();
        // 프로필 표 행이 하나도 없으면 본인 칸은 모두 미입력이다
        assertThat(snapshot.facts()).isEmpty();
        assertThat(snapshot.history().state()).isEqualTo("NOT_SET");
    }

    @Test
    void memberBeforeOnboardingHasNoSnapshot() {
        long memberId = createMember(false, "NOT_SET");
        jdbcClient.sql("insert into housing.member_profile_basic (member_id, birth_date, birth_date_state) "
            + "values (:id, date '1999-05-14', 'ANSWERED')").param("id", memberId).update();

        assertThat(reader.findSnapshot(memberId)).isEqualTo(Optional.empty());
        assertThat(reader.findSnapshot(-1)).isEqualTo(Optional.empty());
    }

    private long createMember(boolean onboardingCompleted, String historyAwareness) {
        return jdbcClient.sql("""
                insert into housing.member (kakao_subject, input_version, sensitive_consent_version,
                    sensitive_consented_at, profile_completed_at, history_awareness)
                values ('snapshot-reader', 3, 'test-v1', clock_timestamp(),
                    case when :completed then clock_timestamp() end, :history)
                returning member_id
                """)
            .param("completed", onboardingCompleted)
            .param("history", historyAwareness)
            .query(Long.class)
            .single();
    }

    private long insertPerson(long memberId, String personType, String relation, String columns, String values) {
        return jdbcClient.sql("insert into housing.member_household_person (member_id, person_type, relation, "
                + columns + ") values (:id, :type, :relation, " + values + ") returning person_id")
            .param("id", memberId)
            .param("type", personType)
            .param("relation", relation, Types.VARCHAR)
            .query(Long.class)
            .single();
    }
}
