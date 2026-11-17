package com.oinkoink.domain.judgment.assessment.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition.MissingField;
import com.oinkoink.domain.judgment.assessment.application.dto.response.LinkAction;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.Points;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PointsItem;
import com.oinkoink.domain.judgment.assessment.application.dto.response.RankingResponse.PointsTier;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.History;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeAnswers;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Person;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.PointItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.PointsRule;

import tools.jackson.databind.json.JsonMapper;

/**
 * 명세 A4 points 조립(-275). 엔진 응답은 제주 청년매입(U4-01 기준)의 항목 모양이다.
 */
class PointsAssemblerTest {

    private static final JudgmentDetailRequest REQUEST = request(
        new Member("M1", "PARENT", Map.of(), List.of(), List.of()),
        new Member("M2", "PARENT", Map.of(), List.of(), List.of()));
    private static final Map<String, String> DOC_LABELS = Map.of("DR-M08-04", "청약통장 순위(가입) 확인서");

    @Test
    void itemsCarryStatePointsAndLinks() {
        PointItem parentHouse = new PointItem("POINTS_PARENT_HOUSE", "② 부모 무주택 2점", 2, 2, "SCORED",
            List.of("R-M08-12"), List.of(), List.of(), null, List.of("C-1"), List.of());
        PointItem disabled = new PointItem("POINTS_DISABLED_PARENT", "③-나 부모 장애인 1점", 0, 1, "NOT_MET",
            List.of("R-M08-14"), List.of(), List.of(), null, List.of("C-2"), List.of());
        PointItem subscription = new PointItem("POINTS_SUBSCRIPTION", "⑤ 청약 납입 24회 이상 3점", null, 3,
            "UNDETERMINED", List.of("R-M08-17", "R-M08-18", "R-M08-19"), List.of("subscription_payment_count"),
            List.of("FIELD_MISSING"), "FIELD_MISSING", List.of("C-3", "C-4"), List.of("DR-M08-04", "DR-NONE"));
        Track track = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points(
            true,
            List.of(parentHouse, disabled, subscription), 2, null, true));

        Points points = PointsAssembler.createPoints(track, REQUEST, DOC_LABELS, Map.of());

        assertThat(points).isNotNull();
        assertThat(points.knownTotal()).isEqualTo(2);
        assertThat(points.maxTotal()).isNull();
        assertThat(points.undeterminedCount()).isEqualTo(1);
        assertThat(points.items()).extracting(PointsItem::itemId)
            .containsExactly("POINTS_PARENT_HOUSE", "POINTS_DISABLED_PARENT", "POINTS_SUBSCRIPTION");
        assertThat(points.items().getFirst()).isEqualTo(new PointsItem("POINTS_PARENT_HOUSE", "POINTS_PARENT_HOUSE",
            "② 부모 무주택 2점", "SCORED", 2, 2, null, List.of(), List.of(), LinkAction.viewEvidence(), 1, List.of(), null));
        // NOT_MET은 점수 0이 아니라 null(명세: SCORED일 때만 점수)
        assertThat(points.items().get(1).points()).isNull();
        assertThat(points.items().get(1).reasonCode()).isNull();
        PointsItem undetermined = points.items().getLast();
        assertThat(undetermined.points()).isNull();
        assertThat(undetermined.maxPoints()).isEqualTo(3);
        assertThat(undetermined.reasonCode()).isEqualTo("FIELD_MISSING");
        assertThat(undetermined.missingFields())
            .containsExactly(new MissingField("subscription_payment_count", null));
        // 없는 서류 요건 id는 뺀다
        assertThat(undetermined.proofDocumentNames()).containsExactly("청약통장 순위(가입) 확인서");
        assertThat(undetermined.linkAction()).isEqualTo(LinkAction.input());
        assertThat(undetermined.evidenceCount()).isEqualTo(2);
    }

    @Test
    void memberFieldsGetRelationOnce() {
        PointItem parentHouse = new PointItem("POINTS_PARENT_HOUSE", "② 부모 무주택 2점", null, 2, "UNDETERMINED",
            List.of("R-M08-12"), List.of("M1.owns_house", "M2.owns_house"), List.of("FIELD_MISSING"),
            "FIELD_MISSING", List.of("C-1"), List.of());
        Track track = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points(
            true,
            List.of(parentHouse), 0, 9, true));

        Points points = PointsAssembler.createPoints(track, REQUEST, Map.of(), Map.of());

        assertThat(points).isNotNull();
        assertThat(points.maxTotal()).isEqualTo(9);
        // 부모 두 명의 같은 칸은 하나로(A3과 같은 관계 규칙)
        assertThat(points.items().getFirst().missingFields()).containsExactly(new MissingField("owns_house", "PARENT"));
    }

    @Test
    void engineResponseIsRead() {
        // Python 엔진(0.2.0)이 제주 U4-01(부모 무주택·청약 횟수 미입력)에 실제로 낸 항목 두 개
        String json = """
            {"applicable": true, "items": [
              {"item_code": "POINTS_PARENT_HOUSE", "label": "② 부모 무주택 2점", "points": 2, "max_points": 2,
               "state": "SCORED", "rule_ids": ["R-M08-12"], "missing_fields": [], "reasons": [],
               "main_reason": null, "evidence_clause_ids": ["C-b40127b8-0039", "C-b40127b8-0040"],
               "proof_doc_requirement_ids": []},
              {"item_code": "POINTS_SUBSCRIPTION", "label": "⑤ 청약저축·주택청약종합저축 납입 24회 이상 3점",
               "points": null, "max_points": 3, "state": "UNDETERMINED",
               "rule_ids": ["R-M08-17", "R-M08-18", "R-M08-19"], "missing_fields": ["subscription_payment_count"],
               "reasons": ["FIELD_MISSING"], "main_reason": "FIELD_MISSING",
               "evidence_clause_ids": ["C-b40127b8-0039", "C-b40127b8-0040", "C-b40127b8-0061"],
               "proof_doc_requirement_ids": ["DR-M08-04"]}],
             "total_known": 2, "max": null, "undetermined": true}
            """;
        JsonMapper mapper = JudgmentJsonMapper.create();
        var engine = mapper.readValue(json,
            com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points.class);

        Points points = PointsAssembler.createPoints(track(engine), REQUEST, DOC_LABELS, Map.of());

        assertThat(points).isNotNull();
        assertThat(points.knownTotal()).isEqualTo(2);
        assertThat(points.items()).extracting(PointsItem::state).containsExactly("SCORED", "UNDETERMINED");
        assertThat(points.items().getLast().proofDocumentNames()).containsExactly("청약통장 순위(가입) 확인서");
        assertThat(points.items().getLast().evidenceCount()).isEqualTo(3);
    }

    @Test
    void noPointsSystemOrEmptyPointsIsNull() {
        Track notApplicable = track(
            new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points(
                false, List.of(), null, null, null));

        assertThat(PointsAssembler.createPoints(notApplicable, REQUEST, Map.of(), Map.of())).isNull();
        assertThat(PointsAssembler.createPoints(track(null), REQUEST, Map.of(), Map.of())).isNull();
        assertThat(PointsAssembler.listProofDocIds(track(null))).isEmpty();
    }

    @Test
    void proofDocIdsAreCollectedOnce() {
        PointItem first = new PointItem("A", "a", 1, 1, "SCORED", List.of("R-1"), List.of(), List.of(), null,
            List.of(), List.of("DR-1", "DR-2"));
        PointItem second = new PointItem("B", "b", 1, 1, "SCORED", List.of("R-2"), List.of(), List.of(), null,
            List.of(), List.of("DR-2"));
        Track track = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points(
            true,
            List.of(first, second), 2, null, false));

        assertThat(PointsAssembler.listProofDocIds(track)).containsExactly("DR-1", "DR-2");
    }

    @Test
    void tiersKeepRuleOrderAndSkipRulesOfOtherTracks() {
        PointItem residence = new PointItem("POINTS_RESIDENCE", "배점기준 ①", 3, 3, "SCORED",
            List.of("R-1", "R-2", "R-NONE"), List.of(), List.of(), null, List.of("C-1"), List.of());
        PointItem prior = new PointItem("POINTS_PRIOR_CONTRACT", "배점기준 ⑦", null, 0, "UNDETERMINED",
            List.of("R-3"), List.of(), List.of(), null, List.of("C-2"), List.of());
        Track track = track(new com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points(
            true,
            List.of(residence, prior), 3, null, true));
        Map<String, PointsRule> rules = Map.of(
            "R-1", new PointsRule("R-1", "공주시 계속거주 1년 이상", 1, null),
            "R-2", new PointsRule("R-2", "공주시 계속거주 5년 이상", 3, null),
            "R-3", new PointsRule("R-3", "최근 1년 이내 계약 감점", -5, "배점기준 ⑦"),
            "R-OTHER", new PointsRule("R-OTHER", "다른 경로 구간", 9, null));

        Points points = PointsAssembler.createPoints(track, REQUEST, DOC_LABELS, rules);

        assertThat(points).isNotNull();
        assertThat(points.items().getFirst().tiers()).containsExactly(
            new PointsTier("공주시 계속거주 1년 이상", 1), new PointsTier("공주시 계속거주 5년 이상", 3));
        assertThat(points.items().getFirst().exclusiveGroup()).isNull();
        assertThat(points.items().getLast().tiers()).containsExactly(new PointsTier("최근 1년 이내 계약 감점", -5));
        assertThat(points.items().getLast().exclusiveGroup()).isEqualTo("배점기준 ⑦");
        // 구간을 더해도 점수 칸은 엔진 값 그대로다
        assertThat(points.items().getFirst().points()).isEqualTo(3);
    }

    private static Track track(
        com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Points points) {
        return new Track("AT-M08-youth-general", null, "ELIGIBLE", new ScopeUnit("RANK", 2), null, List.of(),
            List.of(), List.of(), List.of(), List.of(), null, points, null, List.of());
    }

    private static JudgmentDetailRequest request(Member... members) {
        Person person = new Person(7, Map.of(), List.of(), List.of(), List.of(members),
            new History("NONE", List.of()), null);
        return new JudgmentDetailRequest("req-1", LocalDate.of(2026, 10, 2), "NV-1", null, null, List.of(),
            List.of(), Map.of(), NoticeAnswers.empty(), person, null);
    }
}
