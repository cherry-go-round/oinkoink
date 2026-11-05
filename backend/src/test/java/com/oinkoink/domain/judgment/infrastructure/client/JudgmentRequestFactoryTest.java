package com.oinkoink.domain.judgment.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.infrastructure.client.dto.History;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Member;
import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeContext;
import com.oinkoink.domain.judgment.infrastructure.client.dto.Person;

/**
 * 요청 스냅샷 조립(-270 D27): 공고 값 우선, 모름·미입력 구분, 서울 날짜.
 */
class JudgmentRequestFactoryTest {

    // UTC로는 10/28 15:30, 서울로는 10/29 00:30
    private static final Instant NEAR_MIDNIGHT = Instant.parse("2026-10-28T15:30:00Z");

    private final JudgmentRequestFactory factory = new JudgmentRequestFactory(
        Clock.fixed(NEAR_MIDNIGHT, ZoneId.of("Asia/Seoul")));

    private final Member parent = new Member("M-1", "PARENT", Map.of("monthly_income", 4000000), List.of(),
        List.of());

    @Test
    void noticeAnswerOverridesProfileValue() {
        ProfileSnapshot profile = profile(Map.of("monthly_income", 2800000, "is_married", false), Set.of());
        NoticeAnswers answers = new NoticeAnswers(Map.of("monthly_income", 3000000), Set.of());

        Person person = factory.createPerson(profile, answers);

        assertThat(person.facts()).containsExactlyInAnyOrderEntriesOf(
            Map.of("monthly_income", 3000000, "is_married", false));
        assertThat(person.unknownFields()).isEmpty();
    }

    @Test
    void noticeAnswerClearsProfileUnknown() {
        ProfileSnapshot profile = profile(Map.of(), Set.of("total_asset"));
        NoticeAnswers answers = new NoticeAnswers(Map.of("total_asset", 50000000), Set.of());

        Person person = factory.createPerson(profile, answers);

        assertThat(person.facts()).containsEntry("total_asset", 50000000);
        assertThat(person.unknownFields()).isEmpty();
    }

    @Test
    void noticeUnknownRemovesProfileValue() {
        ProfileSnapshot profile = profile(Map.of("car_value", 0), Set.of());
        NoticeAnswers answers = new NoticeAnswers(Map.of(), Set.of("car_value"));

        Person person = factory.createPerson(profile, answers);

        assertThat(person.facts()).doesNotContainKey("car_value");
        assertThat(person.unknownFields()).containsExactly("car_value");
    }

    @Test
    void missingValueHasNoKeyAndZeroIsKept() {
        Map<String, Object> facts = new HashMap<>();
        facts.put("car_value", 0);
        facts.put("monthly_income", null);
        ProfileSnapshot profile = profile(facts, Set.of());

        Person person = factory.createPerson(profile, NoticeAnswers.empty());

        assertThat(person.facts()).containsExactly(Map.entry("car_value", 0));
        assertThat(person.unknownFields()).isEmpty();
    }

    @Test
    void detailRequestCarriesNoticeFieldsAndSeoulDate() {
        NoticeContext notice = new NoticeContext("NV-M08-1", "AT-M08-youth-general", null, List.of(),
            List.of("POINTS_SUBSCRIPTION"), Map.of("rank", "2"), Map.of("R-M08-04", "YES"));

        JudgmentDetailRequest request = factory.createDetailRequest("REQ-1", profile(Map.of(), Set.of()), notice,
            NoticeAnswers.empty());

        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 29));
        assertThat(request.noticeVersionId()).isEqualTo("NV-M08-1");
        assertThat(request.myApplyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(request.selected()).containsEntry("rank", "2");
        assertThat(request.pointsSelected()).containsExactly("POINTS_SUBSCRIPTION");
        assertThat(request.selfCheckAnswers()).containsEntry("R-M08-04", "YES");
        assertThat(request.person().members()).containsExactly(parent);
        assertThat(request.person().profileVersion()).isEqualTo(7);
    }

    @Test
    void batchRequestUsesProfileOnly() {
        List<NoticeContext> notices = List.of(
            new NoticeContext("NV-1", null, null, null, null, null, null),
            new NoticeContext("NV-2", null, null, null, null, Map.of("rank", "1"), null));

        JudgmentBatchRequest request = factory.createBatchRequest("REQ-2",
            profile(Map.of("monthly_income", 2800000), Set.of("total_asset")), notices);

        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 29));
        assertThat(request.items()).isEqualTo(notices);
        assertThat(request.person().facts()).containsExactly(Map.entry("monthly_income", 2800000));
        assertThat(request.person().unknownFields()).containsExactly("total_asset");
    }

    @Test
    void notApplicableIsKeptUnlessThisNoticeAnswers() {
        ProfileSnapshot profile = new ProfileSnapshot(7, Map.of("is_married_or_engaged", false), Set.of(),
            Set.of("marriage_date", "is_engaged"), List.of(), new History("NONE", List.of()));
        NoticeAnswers answers = new NoticeAnswers(Map.of("is_engaged", true), Set.of());

        Person person = factory.createPerson(profile, answers);

        // 해당 없음은 미입력·모름과 따로 간다. 이 공고에서 답한 칸은 해당 없음에서 뺀다
        assertThat(person.notApplicableFields()).containsExactly("marriage_date");
        assertThat(person.facts()).containsEntry("is_engaged", true).doesNotContainKey("marriage_date");
        assertThat(person.unknownFields()).isEmpty();
    }

    private ProfileSnapshot profile(Map<String, Object> facts, Set<String> unknownFields) {
        return new ProfileSnapshot(7, facts, unknownFields, Set.of(), List.of(parent), new History("NONE", List.of()));
    }

}
