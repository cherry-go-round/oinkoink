package com.oinkoink.domain.judgment.additionalquestion.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolver.QuestionInstance;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.infrastructure.file.QuestionCatalogFileReader;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeRegion;

/**
 * 물을 칸 → 질문 인스턴스 규칙(-309 「질문 만들기 규칙」). 카탈로그는 실제 BE 복사본이다.
 */
class QuestionResolverTest {

    private static final QuestionCatalog CATALOG = QuestionCatalogFileReader.readQuestionCatalog();
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 5);
    private static final String TRACK = "AT-1";

    @Test
    void childQuestionCollectsChildrenAsSubjects() {
        HouseholdPerson first = child(31);
        HouseholdPerson second = child(32);
        QuestionResolver resolver = resolver(Map.of("has_children", ProfileAnswer.answered(true)),
            List.of(first, second), List.of(),
            response(List.of(memberAsk(1, "31", "is_adopted"), memberAsk(2, "32", "is_adopted")), List.of()));

        List<QuestionInstance> questions = resolver.listQuestions(false);

        assertThat(questions).extracting(QuestionInstance::questionId).containsExactly("Q19-1");
        assertThat(questions.getFirst().subjects()).extracting(QuestionResolver.Subject::subjectId)
            .containsExactly("31", "32");
        assertThat(questions.getFirst().subjects().getFirst().label()).isEqualTo("자녀 1");
    }

    @Test
    void columnGateWithoutAnswerIsAskedFirst() {
        QuestionResolver resolver = resolver(Map.of(), List.of(), List.of(),
            response(List.of(ask(1, "national_merit_category")), List.of()));

        assertThat(resolver.listQuestions(false)).extracting(QuestionInstance::questionId).containsExactly("Q12-1");
    }

    @Test
    void hiddenAnsweredAndUnknownFieldsAreLeftOut() {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        // 혼인 「아니요」면 배우자 질문(노출 조건 is_married_or_engaged = 예)은 나오지 않는다
        answers.put("is_married_or_engaged", ProfileAnswer.answered(false));
        answers.put("last_house_disposal_date", ProfileAnswer.answered(LocalDate.of(2020, 1, 1)));
        answers.put("residence_start_date", ProfileAnswer.unknown());
        Condition unknown = condition("R-9", List.of("residence_start_date"));
        QuestionResolver resolver = resolver(answers, List.of(), List.of(),
            response(List.of(ask(1, "spouse_total_assets"), ask(2, "last_house_disposal_date"),
                ask(3, "residence_start_date")), List.of(unknown)));

        assertThat(resolver.listQuestions(false)).isEmpty();
        assertThat(resolver.listQuestions(true)).as("모름 칸을 부르면(questionIds) 나온다")
            .extracting(QuestionInstance::questionId).containsExactly("Q01-1");
        assertThat(resolver.findQuestionIds(List.of("residence_start_date"))).containsExactly("Q01-1");
    }

    @Test
    void questionIdsFollowEngineOrderAndSkipFieldsWithoutQuestion() {
        QuestionResolver resolver = resolver(Map.of(), List.of(), List.of(),
            response(List.of(ask(1, "is_national_merit"), ask(2, "residence_start_date")), List.of()));

        assertThat(resolver.findQuestionIds(List.of("residence_start_date", "no_question", "is_national_merit")))
            .containsExactly("Q12-1", "Q01-1");
    }

    @Test
    void fieldsEngineDoesNotAskHaveNoQuestionIds() {
        // 빠진 칸이어도 엔진이 묻지 않으면(결과를 바꿀 수 없는 칸) A22가 주지 않으므로 연결하지 않는다(-481)
        QuestionResolver resolver = resolver(Map.of("is_married_or_engaged", ProfileAnswer.answered(true)), List.of(),
            List.of(), response(List.of(ask(1, "residence_start_date")), List.of()));

        assertThat(resolver.findQuestionIds(List.of("spouse_car_value"))).isEmpty();
        assertThat(resolver.findQuestionIds(List.of("spouse_car_value", "residence_start_date")))
            .containsExactly("Q01-1");
    }

    @Test
    void placeholdersUseNoticeRegionAndConditionLabel() {
        NoticeRegion region = new NoticeRegion("41150", "41000", null, "경기도 의정부시", "경기도", "의정부시");
        Condition condition = condition("R-1", List.of());
        QuestionResolver resolver = resolver(Map.of("residence_sigungu", ProfileAnswer.answered("41150")), List.of(),
            List.of(region), response(List.of(ask(1, "residence_start_date")), List.of(condition)));

        QuestionInstance question = resolver.listQuestions(false).getFirst();

        assertThat(resolver.fillTitle(question)).startsWith("의정부시에");
        assertThat(resolver.fillReason(question)).isEqualTo("연속거주 기간을 확인할 때 사용해요.");
    }

    @Test
    void noticeRegionConditionHidesQuestionForOtherRegion() {
        NoticeRegion region = new NoticeRegion("41150", "41000", null, "경기도 의정부시", "경기도", "의정부시");
        QuestionResolver resolver = resolver(Map.of("residence_sigungu", ProfileAnswer.answered("11680")), List.of(),
            List.of(region), response(List.of(ask(1, "residence_start_date")), List.of()));

        assertThat(resolver.listQuestions(false)).isEmpty();
    }

    private static QuestionResolver resolver(Map<String, ProfileAnswer> answers, List<HouseholdPerson> persons,
        List<NoticeRegion> regions, JudgmentDetailResponse response) {
        Map<String, String> labels = new LinkedHashMap<>();
        for (int i = 0; i < persons.size(); i++) {
            labels.put(String.valueOf(persons.get(i).personId()), "자녀 " + (i + 1));
        }
        return new QuestionResolver(CATALOG, answers, persons, labels, List.of(), regions, TODAY, response);
    }

    private static HouseholdPerson child(long personId) {
        return new HouseholdPerson(personId, HouseholdPerson.Type.CHILD, null, Map.of(
            "birth_date", ProfileAnswer.answered(LocalDate.of(2020, 3, 12)),
            "is_adopted", new ProfileAnswer(AnswerState.NOT_ANSWERED, null, null)));
    }

    private static NoticeAskField ask(int order, String field) {
        return new NoticeAskField(order, "ELIGIBILITY", "FIELD", field, null, List.of("R-" + order), null,
            List.of(TRACK));
    }

    private static NoticeAskField memberAsk(int order, String memberId, String field) {
        return new NoticeAskField(order, "ELIGIBILITY", "MEMBER_FIELD", field, memberId, List.of("R-" + order), null,
            List.of(TRACK));
    }

    private static Condition condition(String ruleId, List<String> unknownFields) {
        Display display = new Display("본인", "연속거주 기간", "SELF", null, null, null, null, null, List.of(),
            List.of());
        return new Condition(ruleId, null, null, null, "APPLY", null, true, "NEEDS_REVIEW", List.of("USER_UNKNOWN"),
            "USER_UNKNOWN", List.of(), null, List.of("C-1"), List.of(), unknownFields, display);
    }

    private static JudgmentDetailResponse response(List<NoticeAskField> asks, List<Condition> conditions) {
        Track track = new Track(TRACK, null, "NEEDS_INPUT", null, null, List.of(), List.of(), List.of(), conditions,
            List.of(), null, null, null, List.of());
        return new JudgmentDetailResponse(null, null, null, List.of(track), asks, List.of(), null);
    }
}
