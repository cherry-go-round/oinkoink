package com.oinkoink.domain.judgment.assessment.infrastructure.client;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.support.TestClocks;

/**
 * 요청 스냅샷 조립(-270 D27): 공고 값 우선, 모름·미입력 구분, 서울 날짜.
 */
class JudgmentRequestFactoryTest {

    // UTC로는 10/28 15:30, 서울로는 10/29 00:30
    private static final Instant NEAR_MIDNIGHT = Instant.parse("2026-10-28T15:30:00Z");

    private final JudgmentRequestFactory factory = new JudgmentRequestFactory(
        TestClocks.fixedAt(NEAR_MIDNIGHT));

    private final Member parent = new Member("M-1", "PARENT", Map.of("monthly_income", 4000000), List.of(),
        List.of());

    @Test
    void personIsProfileWithoutMixingStates() {
        // 칸 하나는 값·모름·해당 없음 중 한 곳에만 간다. 공고 답을 덮는 것은 엔진이다(-392 D3)
        Map<String, Object> facts = new HashMap<>();
        facts.put("applicant_monthly_income", 2800000);
        facts.put("subscription_payment_count", 3);
        ProfileSnapshot profile = new ProfileSnapshot(7, facts, Set.of("subscription_payment_count"),
            Set.of("marriage_date"), List.of(parent), new History("NONE", List.of()), Map.of());

        Person person = factory.createPerson(profile);

        assertThat(person.facts()).containsExactly(Map.entry("applicant_monthly_income", 2800000));
        assertThat(person.unknownFields()).containsExactly("subscription_payment_count");
        assertThat(person.notApplicableFields()).containsExactly("marriage_date");
        assertThat(person.members()).containsExactly(parent);
    }

    @Test
    void noticeContextHasMyTrackAndEmptyAnswers() {
        NoticeContext notice = factory.createNoticeContext("NV-1", "AT-1");

        assertThat(notice.myApplyTrackId()).isEqualTo("AT-1");
        assertThat(notice.applicationStatus()).isNull();
        assertThat(notice.noticeAnswers()).isEqualTo(NoticeAnswers.empty());
    }

    @Test
    void missingValueHasNoKeyAndZeroIsKept() {
        Map<String, Object> facts = new HashMap<>();
        facts.put("car_value", 0);
        facts.put("monthly_income", null);
        ProfileSnapshot profile = profile(facts, Set.of());

        Person person = factory.createPerson(profile);

        assertThat(person.facts()).containsExactly(Map.entry("car_value", 0));
        assertThat(person.unknownFields()).isEmpty();
    }

    @Test
    void detailRequestCarriesNoticeFieldsAndSeoulDate() {
        NoticeAnswers answers = new NoticeAnswers(Map.of("is_industrial_complex_worker", true), List.of(),
            List.of(), List.of());
        NoticeContext notice = new NoticeContext("NV-M08-1", "AT-M08-youth-general", null, List.of(),
            List.of("POINTS_SUBSCRIPTION"), Map.of("rank", "2"), answers);

        JudgmentDetailRequest request = factory.createDetailRequest("REQ-1", profile(Map.of(), Set.of()), notice);

        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 29));
        assertThat(request.noticeVersionId()).isEqualTo("NV-M08-1");
        assertThat(request.myApplyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(request.selected()).containsEntry("rank", "2");
        assertThat(request.pointsSelected()).containsExactly("POINTS_SUBSCRIPTION");
        // 공고 전용 답은 사람 스냅샷에 섞지 않고 공고별 칸으로 보낸다(-392 D3)
        assertThat(request.noticeAnswers()).isEqualTo(answers);
        assertThat(request.person().facts()).doesNotContainKey("is_industrial_complex_worker");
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

    private ProfileSnapshot profile(Map<String, Object> facts, Set<String> unknownFields) {
        return new ProfileSnapshot(7, facts, unknownFields, Set.of(), List.of(parent), new History("NONE", List.of()),
            Map.of());
    }

}
