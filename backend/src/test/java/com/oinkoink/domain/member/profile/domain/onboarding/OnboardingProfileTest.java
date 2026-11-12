package com.oinkoink.domain.member.profile.domain.onboarding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.InvalidProfileAnswerException;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.infrastructure.file.ColumnCatalogFileReader;

/**
 * 온보딩 단계 저장의 검사와 후속 질문 상태 다시 계산(인계서 4.5, 온보딩 UX 최종안 분기).
 */
class OnboardingProfileTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 4);

    // 서버와 같은 명단(카탈로그 파일 BE 복사본)으로 검사한다
    private static final ProfileCatalog CATALOG = ColumnCatalogFileReader.readProfileCatalog();

    private final OnboardingProfile empty = OnboardingProfile.of(CATALOG, Map.of(), List.of());

    @Test
    void unmarriedHidesSpouseQuestions() {
        OnboardingProfile profile = empty.applyStep(3, answers("is_married_or_engaged", false), null, TODAY);

        assertThat(state(profile, "marriage_date")).isEqualTo(AnswerState.NOT_APPLICABLE);
        assertThat(state(profile, "is_engaged")).isEqualTo(AnswerState.NOT_APPLICABLE);
        assertThat(state(profile, "spouse_has_income")).isEqualTo(AnswerState.NOT_APPLICABLE);
        assertThat(state(profile, "spouse_monthly_income")).isEqualTo(AnswerState.NOT_APPLICABLE);
    }

    @Test
    void marriedAgainAsksFollowUpsAgain() {
        OnboardingProfile unmarried = empty.applyStep(3, answers("is_married_or_engaged", false), null, TODAY);

        OnboardingProfile married = unmarried.applyStep(3, answers("is_married_or_engaged", true), null, TODAY);

        assertThat(state(married, "is_engaged")).isEqualTo(AnswerState.NOT_ANSWERED);
        assertThat(state(married, "marriage_date")).isEqualTo(AnswerState.NOT_ANSWERED);
        assertThat(state(married, "spouse_has_income")).isEqualTo(AnswerState.NOT_ANSWERED);
        assertThat(state(married, "spouse_monthly_income")).isEqualTo(AnswerState.NOT_ANSWERED);
    }

    @Test
    void sameParentAnswerKeepsFollowUpValues() {
        OnboardingProfile married = empty.applyStep(3, answers(
            "is_married_or_engaged", true, "is_engaged", false, "marriage_date", LocalDate.of(2025, 5, 20),
            "spouse_has_income", true, "spouse_monthly_income", 2_000_000L), null, TODAY);

        OnboardingProfile again = married.applyStep(3, answers("is_married_or_engaged", true), null, TODAY);

        assertThat(again.getAnswers().get("marriage_date").value()).isEqualTo(LocalDate.of(2025, 5, 20));
        assertThat(again.getAnswers().get("spouse_monthly_income").value()).isEqualTo(2_000_000L);
        assertThat(again.hasSameAnswers(married)).as("같은 답을 다시 저장하면 바뀌지 않는다").isTrue();
    }

    @Test
    void engagedCoupleSkipsMarriageDate() {
        OnboardingProfile profile = empty.applyStep(3, answers(
            "is_married_or_engaged", true, "is_engaged", true, "spouse_has_income", false), null, TODAY);

        assertThat(state(profile, "marriage_date")).isEqualTo(AnswerState.NOT_APPLICABLE);
        assertThat(state(profile, "spouse_monthly_income")).isEqualTo(AnswerState.NOT_APPLICABLE);
    }

    @Test
    void skippingCoRegisteredSkipsDetails() {
        Map<String, ProfileAnswer> input = new LinkedHashMap<>(basicStep());
        input.put("has_co_registered_members", ProfileAnswer.unknown());

        OnboardingProfile profile = empty.applyStep(1, input, null, TODAY);

        assertThat(state(profile, "co_registered_relations")).isEqualTo(AnswerState.UNKNOWN);
        assertThat(state(profile, "co_registered_counts")).isEqualTo(AnswerState.UNKNOWN);
    }

    @Test
    void otherOnlyRelationSkipsCounts() {
        Map<String, ProfileAnswer> input = new LinkedHashMap<>(basicStep());
        input.put("has_co_registered_members", ProfileAnswer.answered(true));
        input.put("co_registered_relations", ProfileAnswer.answered(List.of("OTHER")));

        OnboardingProfile profile = empty.applyStep(1, input, null, TODAY);

        assertThat(state(profile, "co_registered_counts")).isEqualTo(AnswerState.NOT_APPLICABLE);
    }

    @Test
    void countsOfUnselectedRelationsBecomeZero() {
        Map<String, ProfileAnswer> input = new LinkedHashMap<>(basicStep());
        input.put("has_co_registered_members", ProfileAnswer.answered(true));
        input.put("co_registered_relations", ProfileAnswer.answered(List.of("PARENT", "SPOUSE")));
        input.put("co_registered_counts", ProfileAnswer.answered(Map.of("PARENT", 2)));

        OnboardingProfile profile = empty.applyStep(1, input, null, TODAY);

        assertThat(profile.getAnswers().get("co_registered_counts").value())
            .isEqualTo(Map.of("PARENT", 2, "GRANDPARENT", 0, "SPOUSE_PARENT_OR_GRANDPARENT", 0, "GRANDCHILD", 0));
        assertThat(profile.getAnswers().get("co_registered_relations").value())
            .as("카탈로그 순서로 정렬").isEqualTo(List.of("SPOUSE", "PARENT"));
    }

    @Test
    void countsOverFrontLimitAreRejected() {
        // 인원만큼 세대원 행을 만들므로(-455) FE와 같은 최대 인원을 BE도 막는다
        Map<String, ProfileAnswer> input = new LinkedHashMap<>(basicStep());
        input.put("has_co_registered_members", ProfileAnswer.answered(true));
        input.put("co_registered_relations", ProfileAnswer.answered(List.of("PARENT", "GRANDCHILD")));
        input.put("co_registered_counts", ProfileAnswer.answered(Map.of("PARENT", 2, "GRANDCHILD", 9)));
        assertThat(empty.applyStep(1, input, null, TODAY).getAnswers().get("co_registered_counts").isAnswered())
            .isTrue();

        input.put("co_registered_counts", ProfileAnswer.answered(Map.of("PARENT", 3, "GRANDCHILD", 1)));
        assertThatThrownBy(() -> empty.applyStep(1, input, null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);
    }

    @Test
    void selectedRelationNeedsCount() {
        Map<String, ProfileAnswer> input = new LinkedHashMap<>(basicStep());
        input.put("has_co_registered_members", ProfileAnswer.answered(true));
        input.put("co_registered_relations", ProfileAnswer.answered(List.of("PARENT")));
        input.put("co_registered_counts", ProfileAnswer.answered(Map.of()));

        assertThatThrownBy(() -> empty.applyStep(1, input, null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);
    }

    @Test
    void welfareNoneIsNotApplicableEmptyList() {
        OnboardingProfile profile = empty.applyStep(7, answers(
            "welfare_qualifications", List.of(), "registered_disabled_relations", List.of()), null, TODAY);

        assertThat(profile.getAnswers().get("welfare_qualifications"))
            .isEqualTo(new ProfileAnswer(AnswerState.NOT_APPLICABLE, List.of(), null));
        assertThat(profile.getAnswers().get("registered_disabled_relations"))
            .as("장애인 없음은 ANSWERED 빈 목록").isEqualTo(ProfileAnswer.answered(List.of()));
    }

    @Test
    void rejectsUnknownCodeAndNotSkippableUnknown() {
        assertThatThrownBy(() -> empty.applyStep(7, answers("welfare_qualifications", List.of("RICH")), null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);
        assertThatThrownBy(() -> empty.applyStep(2, Map.of("is_job_seeker", ProfileAnswer.unknown()), null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class)
            .extracting("code").isEqualTo(InvalidProfileAnswerException.NOT_SKIPPABLE);
    }

    @Test
    void singleCodeAnswerMustBeAllowedCode() {
        // 온보딩에는 코드 하나짜리 칼럼이 없어, 글자 칼럼 하나에 허용 코드를 준 명단으로 검사한다(-447)
        ProfileCatalog sidoCodes = new ProfileCatalog(CATALOG.findFields().stream()
            .map(field -> field.key().equals("residence_sido") ? withCodes(field, List.of("SEOUL")) : field)
            .toList(), CATALOG.getCountColumns());
        OnboardingProfile profile = OnboardingProfile.of(sidoCodes, Map.of(), List.of());
        Map<String, ProfileAnswer> busan = new LinkedHashMap<>(basicStep());
        busan.put("residence_sido", ProfileAnswer.answered("BUSAN"));
        Map<String, ProfileAnswer> seoul = new LinkedHashMap<>(basicStep());
        seoul.put("residence_sido", ProfileAnswer.answered("SEOUL"));

        assertThatThrownBy(() -> profile.applyStep(1, busan, null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);
        assertThat(profile.applyStep(1, seoul, null, TODAY).getAnswers().get("residence_sido").value())
            .isEqualTo("SEOUL");
        assertThat(empty.applyStep(1, busan, null, TODAY).getAnswers().get("residence_sido").value())
            .as("허용 코드가 없는 글자 칼럼은 그대로 받는다").isEqualTo("BUSAN");
    }

    @Test
    void rejectsKeyOfAnotherStepAndUnknownStep() {
        assertThatThrownBy(() -> empty.applyStep(2, answers("owns_house", true), null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);
        assertThatThrownBy(() -> empty.applyStep(9, Map.of(), null, TODAY))
            .isInstanceOf(OnboardingStepNotFoundException.class);
    }

    @Test
    void householdHouseAskedOnlyWithCoRegisteredOrMarried() {
        OnboardingProfile alone = empty
            .applyStep(1, basicStep(), null, TODAY)
            .applyStep(3, answers("is_married_or_engaged", false), null, TODAY);
        assertThat(state(alone, "household_member_owns_house")).isEqualTo(AnswerState.NOT_APPLICABLE);

        OnboardingProfile married = alone.applyStep(3, answers("is_married_or_engaged", true), null, TODAY);
        assertThat(state(married, "household_member_owns_house")).as("다시 묻는다").isEqualTo(AnswerState.NOT_ANSWERED);
    }

    @Test
    void skippedCoRegisteredAndUnmarriedSkipsHouseholdHouse() {
        Map<String, ProfileAnswer> stepOne = new LinkedHashMap<>(basicStep());
        stepOne.put("has_co_registered_members", ProfileAnswer.unknown());

        OnboardingProfile profile = empty
            .applyStep(1, stepOne, null, TODAY)
            .applyStep(3, answers("is_married_or_engaged", false), null, TODAY);

        assertThat(state(profile, "household_member_owns_house"))
            .as("화면에 나오지 않으므로 미답으로 남겨 완료를 막지 않는다").isEqualTo(AnswerState.UNKNOWN);
    }

    @Test
    void fetusHasNoResidentTogetherAndChildrenClearWhenNoChildren() {
        ChildProfile fetus = ChildProfile.of(LocalDate.of(2027, 2, 20), true, TODAY);
        assertThat(fetus.residentTogetherState()).isEqualTo(AnswerState.NOT_APPLICABLE);
        assertThat(fetus.residentTogether()).isNull();
        assertThatThrownBy(() -> ChildProfile.of(LocalDate.of(2020, 3, 12), null, TODAY))
            .isInstanceOf(InvalidProfileAnswerException.class);

        OnboardingProfile withChildren = empty.applyStep(4, answers("has_children", true), List.of(fetus), TODAY);
        OnboardingProfile noChildren = withChildren.applyStep(4, answers("has_children", false), null, TODAY);

        assertThat(withChildren.getChildren()).containsExactly(fetus);
        assertThat(noChildren.getChildren()).isEmpty();
    }

    @Test
    void amountDateChangesOnlyWithValue() {
        OnboardingProfile first = empty.applyStep(6, answers("applicant_monthly_income", 2_800_000L), null, TODAY);
        OnboardingProfile same = first.applyStep(6, answers("applicant_monthly_income", 2_800_000L), null,
            TODAY.plusDays(3));
        OnboardingProfile changed = first.applyStep(6, answers("applicant_monthly_income", 3_000_000L), null,
            TODAY.plusDays(3));

        assertThat(first.getAnswers().get("applicant_monthly_income").asOf()).isEqualTo(TODAY);
        assertThat(same.getAnswers().get("applicant_monthly_income").asOf()).isEqualTo(TODAY);
        assertThat(changed.getAnswers().get("applicant_monthly_income").asOf()).isEqualTo(TODAY.plusDays(3));
    }

    @Test
    void resumeStepIsFirstUnansweredStep() {
        assertThat(empty.findResumeStep()).isEqualTo(1);

        OnboardingProfile afterStepOne = empty.applyStep(1, basicStep(), null, TODAY);

        assertThat(afterStepOne.findResumeStep()).isEqualTo(2);
        assertThat(afterStepOne.isComplete()).isFalse();
    }

    // 1단계에서 함께 사는 사람이 없는 기본 답
    private static Map<String, ProfileAnswer> basicStep() {
        return answers("birth_date", LocalDate.of(1999, 3, 2), "residence_sido", "서울특별시",
            "residence_sigungu", "서울특별시 강남구", "residence_move_in_date", LocalDate.of(2023, 4, 1),
            "has_co_registered_members", false, "is_household_head", true);
    }

    private static Map<String, ProfileAnswer> answers(Object... keyValuePairs) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (int i = 0; i < keyValuePairs.length; i += 2) {
            answers.put((String) keyValuePairs[i], ProfileAnswer.answered(keyValuePairs[i + 1]));
        }
        return answers;
    }

    private static ProfileField withCodes(ProfileField field, List<String> codes) {
        return new ProfileField(
            field.key(), field.section(), field.type(), field.step(), field.skippable(), codes, field.hasAsOf());
    }

    private static AnswerState state(OnboardingProfile profile, String key) {
        return profile.getAnswers().get(key).state();
    }
}
