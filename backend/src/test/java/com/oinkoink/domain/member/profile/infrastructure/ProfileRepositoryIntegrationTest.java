package com.oinkoink.domain.member.profile.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.UnaryOperator;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.profile.application.ProfileSaveService;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.Profile;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfilePerson;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.support.TestcontainersConfiguration;

/**
 * 프로필 저장(-675, ADR 0028)을 실제 DB로 확인한다. 서비스처럼 {@link ProfileSaveService}로 저장해 입력 버전까지 본다.
 * 바뀐 것만 쓰는지는 DB 트리거가 갱신하는
 * {@code member.profile_updated_at}과 행 id로 본다.
 */
@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class ProfileRepositoryIntegrationTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 12);

    private static final String IS_ADOPTED = "children[].is_adopted";

    @Autowired
    private ProfileRepository profileRepository;

    @Autowired
    private ProfileSaveService profileSaveService;

    @Autowired
    private QuestionCatalog questionCatalog;

    @Autowired
    private JdbcClient jdbcClient;

    private long memberId;

    @BeforeEach
    void createMember() {
        memberId = jdbcClient.sql("""
                insert into housing.member (kakao_subject, sensitive_consent_version, sensitive_consented_at)
                values (:subject, '2026-11-01', clock_timestamp()) returning member_id
                """)
            .param("subject", "profile-repository-" + UUID.randomUUID())
            .query(Long.class).single();
    }

    @Test
    void savedProfileIsRestoredWithNewPersonRows() {
        long version = inputVersion();

        boolean changed = save(profile -> profile
            .applyOnboardingStep(1, coRegistered(Map.of("PARENT", 2)), null, TODAY)
            .applyOnboardingStep(4, Map.of("has_children", ProfileAnswer.answered(true)),
                List.of(ChildProfile.of(LocalDate.of(2020, 1, 1), true, TODAY)), TODAY));

        Profile restored = profileRepository.findByMemberId(memberId);
        assertThat(changed).isTrue();
        assertThat(inputVersion()).as("한 번의 저장은 입력 버전 +1 한 번").isEqualTo(version + 1);
        assertThat(restored.getAnswer("co_registered_counts").value()).isEqualTo(Map.of(
            "PARENT", 2, "GRANDPARENT", 0, "SPOUSE_PARENT_OR_GRANDPARENT", 0, "GRANDCHILD", 0));
        assertThat(restored.getPersons()).extracting(ProfilePerson::personId).doesNotContainNull();
        assertThat(restored.getPersons()).extracting(person -> person.isChild() ? "CHILD" : person.relation()
            + " " + person.slot()).containsExactly("PARENT 1", "PARENT 2", "CHILD");
    }

    @Test
    void remainingPersonsKeepTheirRows() {
        save(profile -> profile
            .applyOnboardingStep(1, coRegistered(Map.of("PARENT", 2)), null, TODAY)
            .applyOnboardingStep(4, Map.of("has_children", ProfileAnswer.answered(true)),
                List.of(ChildProfile.of(LocalDate.of(2020, 1, 1), true, TODAY),
                    ChildProfile.of(LocalDate.of(2022, 2, 2), true, TODAY)), TODAY));
        List<ProfilePerson> stored = profileRepository.findByMemberId(memberId).getPersons();

        save(profile -> profile
            .applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1)), null, TODAY)
            .applyOnboardingStep(4, Map.of("has_children", ProfileAnswer.answered(true)),
                List.of(ChildProfile.of(LocalDate.of(2020, 1, 1), false, TODAY)), TODAY));

        List<ProfilePerson> remaining = profileRepository.findByMemberId(memberId).getPersons();
        assertThat(remaining).extracting(ProfilePerson::personId).as("남은 세대원과 자녀는 행 id가 그대로")
            .containsExactly(stored.get(0).personId(), stored.get(2).personId());
        assertThat(remaining.get(1).getAnswer("is_resident_together")).isEqualTo(ProfileAnswer.answered(false));
    }

    @Test
    void sameContentWritesNothing() {
        save(profile -> profile.applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1)), null, TODAY));
        long version = inputVersion();
        OffsetDateTime updatedAt = profileUpdatedAt();

        boolean changed = save(profile ->
            profile.applyOnboardingStep(1, coRegistered(Map.of("PARENT", 1)), null, TODAY));

        assertThat(changed).isFalse();
        assertThat(inputVersion()).isEqualTo(version);
        assertThat(profileUpdatedAt()).as("내용이 같은 저장은 프로필 수정 시각을 바꾸지 않는다").isEqualTo(updatedAt);
    }

    @Test
    void sameQuestionAnswerAgainWritesNothing() {
        save(profile -> profile.addChild(LocalDate.of(2020, 1, 1), true, TODAY));
        Long childId = profileRepository.findByMemberId(memberId).getPersons().getFirst().personId();
        assertThat(childId).isNotNull();
        QuestionDefinition question = questionCatalog.findQuestionByFieldKey(IS_ADOPTED).orElseThrow();
        Map<String, ProfileAnswer> adopted = Map.of(IS_ADOPTED, ProfileAnswer.answered(true));

        boolean first = save(profile -> profile.answerQuestion(question, false, childId, adopted, TODAY));
        long version = inputVersion();
        OffsetDateTime updatedAt = profileUpdatedAt();
        boolean again = save(profile -> profile.answerQuestion(question, false, childId, adopted, TODAY));

        ProfilePerson child = profileRepository.findByMemberId(memberId).getPersons().getFirst();
        assertThat(first).isTrue();
        assertThat(child.getAnswer("is_adopted")).isEqualTo(ProfileAnswer.answered(true));
        assertThat(child.noticeAnsweredKeys()).containsExactly(IS_ADOPTED);
        assertThat(again).isFalse();
        assertThat(inputVersion()).isEqualTo(version);
        assertThat(profileUpdatedAt()).as("이미 답한 칸에 같은 답은 출처 키도 다시 쓰지 않는다").isEqualTo(updatedAt);
    }

    private boolean save(UnaryOperator<Profile> change) {
        Profile before = profileRepository.findByMemberId(memberId);
        return profileSaveService.save(memberId, before, change.apply(before), TODAY);
    }

    // 1단계 「함께 등록된 사람」 세 칸. 관계는 인원을 준 관계다
    private static Map<String, ProfileAnswer> coRegistered(Map<String, Integer> counts) {
        return Map.of(
            "has_co_registered_members", ProfileAnswer.answered(true),
            "co_registered_relations", ProfileAnswer.answered(List.copyOf(counts.keySet())),
            "co_registered_counts", ProfileAnswer.answered(counts));
    }

    private long inputVersion() {
        return jdbcClient.sql("select input_version from housing.member where member_id = :id")
            .param("id", memberId)
            .query(Long.class).single();
    }

    private OffsetDateTime profileUpdatedAt() {
        return jdbcClient.sql("select profile_updated_at from housing.member where member_id = :id")
            .param("id", memberId)
            .query(OffsetDateTime.class).single();
    }
}
