package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentBatchRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.Member;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.NoticeContext;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BatchItem;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentBatchResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.NoticeStatus;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.CheckGuide;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.document.Documents;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.TrackSummary;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * -183 예시 요청·응답 4쌍과 182 정답 2건이 Java DTO로 오가는지 본다.
 * 역직렬화 → 직렬화 결과가 원본 JSON과 같은 트리면 칸 이름·값을 빠짐없이 옮긴 것이다.
 * DTO는 null 칸을 보내지 않으므로 원본의 null 칸은 빼고 비교한다.
 */
class JudgmentDtoTest {

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    @Test
    void batchTrackSummaryAcceptsOldPayloadWithoutIdentification() {
        TrackSummary summary = mapper.readValue("""
            {"apply_track_id":"AT-old","result":"ELIGIBLE"}
            """, TrackSummary.class);
        assertThat(summary.idStatus()).isNull();
    }

    @ParameterizedTest
    @CsvSource({
        "01-minsu-detail.request.json, false",
        "02-minsu-parents-income.request.json, false",
        "03-not-supported.request.json, false",
        "04-list-batch.request.json, true",
    })
    void exampleRequestRoundTrips(String file, boolean batch) throws IOException {
        JsonNode original = readJson("judgment/api/" + file);

        Class<?> type = batch ? JudgmentBatchRequest.class : JudgmentDetailRequest.class;

        assertRoundTrip(original, type);
    }

    @ParameterizedTest
    @CsvSource({
        "01-minsu-detail.expected.json, false",
        "02-minsu-parents-income.expected.json, false",
        "03-not-supported.expected.json, false",
        "04-list-batch.expected.json, true",
    })
    void exampleResponseRoundTrips(String file, boolean batch) throws IOException {
        JsonNode original = readJson("judgment/api/" + file);

        Class<?> type = batch ? JudgmentBatchResponse.class : JudgmentDetailResponse.class;

        assertRoundTrip(original, type);
    }

    @ParameterizedTest
    @ValueSource(strings = {"U4-08.json", "MT-02.json"})
    void judgmentCaseRoundTrips(String file) throws IOException {
        JsonNode judgmentCase = readJson("judgment/cases/" + file);

        assertRoundTrip(judgmentCase.get("request"), JudgmentDetailRequest.class);
        assertRoundTrip(judgmentCase.get("expected"), JudgmentDetailResponse.class);
    }

    @Test
    void detailRequestReadsNoticeAndPersonFields() throws IOException {
        JsonNode original = readJson("judgment/api/01-minsu-detail.request.json");

        JudgmentDetailRequest request = mapper.treeToValue(original, JudgmentDetailRequest.class);

        assertThat(request.judgeDate()).isEqualTo(LocalDate.of(2026, 10, 27));
        assertThat(request.noticeVersionId()).isEqualTo("NV-M08-1");
        assertThat(request.noticeAnswers()).isNull();
        assertThat(request.person().facts()).containsEntry("monthly_income", 2800000);
        assertThat(request.person().members()).extracting(Member::relation).containsExactly("PARENT", "PARENT");
        assertThat(request.person().history().state()).isEqualTo("NONE");
    }

    @Test
    void batchResponseReadsStatusPerNotice() throws IOException {
        JsonNode original = readJson("judgment/api/04-list-batch.expected.json");

        JudgmentBatchResponse response = mapper.treeToValue(original, JudgmentBatchResponse.class);

        assertThat(response.results()).extracting(BatchItem::status)
            .containsExactly(NoticeStatus.JUDGED, NoticeStatus.NOT_READY, NoticeStatus.NOT_SUPPORTED);
        BatchItem judged = response.results().getFirst();
        assertThat(judged.notice().bestApplyTrackId()).isEqualTo("AT-M08-youth-general");
        assertThat(judged.tracksSummary().getFirst().bestScopeUnit()).isEqualTo(new ScopeUnit("RANK", 3));
    }

    @Test
    void detailResponseReadsTracksAndNoticeAskFields() throws IOException {
        JsonNode expected = readJson("judgment/cases/MT-02.json").get("expected");

        JudgmentDetailResponse response = mapper.treeToValue(expected, JudgmentDetailResponse.class);

        assertThat(response.status()).isEqualTo(NoticeStatus.JUDGED);
        assertThat(response.judged().judgeDate()).isEqualTo(LocalDate.of(2026, 9, 1));
        assertThat(response.tracks()).isNotEmpty();
        assertThat(response.tracks().getFirst().conditions()).isNotEmpty();
        NoticeAskField first = response.fieldsToAsk().getFirst();
        assertThat(first.purpose()).isEqualTo("TRACK_ID");
        assertThat(first.applyTrackIds()).containsExactly("AT-SH428-university-general");
    }

    @Test
    void engineDocumentsRoundTrip() {
        // Python 엔진(0.4.0)이 제주 U4-01(장애 여부 미입력)에 낸 서류 선별(-385) 중 3줄
        JsonNode documents = mapper.readTree("""
            {"stage": "REVIEW", "next_stage": null, "items": [
              {"doc_requirement_id": "DR-M08-01", "member_id": null, "decision": "REQUIRED", "reason": null,
               "missing_fields": [], "preview": false},
              {"doc_requirement_id": "DR-M08-04", "member_id": null, "decision": "NOT_REQUIRED",
               "reason": "POINTS_NOT_SELECTED", "missing_fields": [], "preview": false},
              {"doc_requirement_id": "DR-M08-05", "member_id": null, "decision": "CHECK_NEEDED",
               "reason": "INFO_MISSING", "missing_fields": ["is_disabled"], "preview": false}]}
            """);

        assertRoundTrip(documents, Documents.class);
        Documents read = mapper.treeToValue(documents, Documents.class);
        assertThat(read.items().getLast().missingFields()).containsExactly("is_disabled");
    }

    @Test
    void noticeAnswersAndCheckGuidesRoundTrip() {
        // 공고 전용 답(-392 D3)과 직접 확인할 사항(-392)
        JsonNode notice = mapper.readTree("""
            {"notice_version_id": "NV-1", "notice_answers": {
              "facts": {"district_residence_periods": [12, 30]}, "unknown_fields": [], "not_applicable_fields": [],
              "members": [{"member_id": "31", "facts": {"is_enrolled_seoha_elementary": true},
                "unknown_fields": [], "not_applicable_fields": []}]}}
            """);
        JsonNode guide = mapper.readTree("""
            {"rule_id": "R-1", "stage": "APPLY", "columns": [{"key": "nationality_status", "name": "국적·거주 신분"}],
             "evidence_clause_ids": ["C-1"]}
            """);

        assertRoundTrip(notice, NoticeContext.class);
        assertRoundTrip(guide, CheckGuide.class);
        NoticeContext read = mapper.treeToValue(notice, NoticeContext.class);
        assertThat(read.noticeAnswers().members().getFirst().facts())
            .containsEntry("is_enrolled_seoha_elementary", true);
    }

    @Test
    void requestOmitsNullFieldsAndUsesSnakeCase() {
        NoticeContext notice = new NoticeContext("NV-1", null, null, null, List.of("P-1"), null, null);

        JsonNode written = mapper.valueToTree(notice);

        assertThat(written.propertyNames()).containsExactly("notice_version_id", "points_selected");
    }

    private void assertRoundTrip(JsonNode original, Class<?> type) {
        Object value = mapper.treeToValue(original, type);

        JsonNode written = mapper.readTree(mapper.writeValueAsString(value));

        assertThat(written).isEqualTo(removeNulls(original.deepCopy()));
    }

    /** 객체 칸 중 값이 null인 칸을 모든 깊이에서 뺀다 */
    private static JsonNode removeNulls(JsonNode node) {
        if (node instanceof ObjectNode object) {
            List<String> nullNames = object.properties().stream()
                .filter(entry -> entry.getValue().isNull())
                .map(Map.Entry::getKey)
                .toList();
            object.remove(nullNames);
            object.values().forEach(JudgmentDtoTest::removeNulls);
        } else if (node instanceof ArrayNode array) {
            array.values().forEach(JudgmentDtoTest::removeNulls);
        }
        return node;
    }

    private JsonNode readJson(String path) throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream(path)) {
            assertThat(input).as(path).isNotNull();
            return mapper.readTree(input);
        }
    }

}
