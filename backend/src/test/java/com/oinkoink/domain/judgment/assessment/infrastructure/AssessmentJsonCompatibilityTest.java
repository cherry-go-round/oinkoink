package com.oinkoink.domain.judgment.assessment.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.time.OffsetDateTime;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.judgment.assessment.domain.AssessmentRecord;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/** 패키지 이름 없이 보관한 기존 엔진 JSON의 요청·응답·기록 복원 계약을 확인한다. */
class AssessmentJsonCompatibilityTest {

    private final JsonMapper mapper = JudgmentJsonMapper.create();
    private final AssessmentRecordMapper records = new AssessmentRecordMapper();

    @Test
    void storedJsonRestoresRequestAndEveryTrackWithoutTypeMetadata() throws IOException {
        JsonNode input = readJson("01-minsu-detail.request.json");
        JsonNode expected;
        try (InputStream fixture = getClass().getClassLoader().getResourceAsStream("judgment/cases/U4-08.json")) {
            expected = mapper.readTree(fixture).get("expected");
        }
        ObjectNode context = mapper.createObjectNode();
        for (String field : new String[] {"judged", "notice", "fields_to_ask", "applies"}) {
            if (expected.has(field)) {
                context.set(field, expected.get(field));
            }
        }
        // 과거 JSON 문자열을 직접 넣어 복원한다. 새 DTO로 직렬화한 결과를 입력으로 사용하지 않는다.
        AssessmentRecord record = new AssessmentRecord(1L, 1L, 1L, 0, 7L,
            context.toString(), input.toString(), expected.get("tracks").toString(), "ELIGIBLE",
            "[]", "[]", "0.1.0", "1.5", "fixture", OffsetDateTime.parse("2026-10-27T09:00:00+09:00"));

        JudgmentDetailResponse restored = records.toResponse(record);
        JudgmentDetailResponse original = mapper.treeToValue(expected, JudgmentDetailResponse.class);

        assertThat(mapper.<JsonNode>valueToTree(records.readRequest(record))).isEqualTo(input);
        assertThat(restored.tracks()).isEqualTo(original.tracks());
        assertThat(restored.judged()).isEqualTo(original.judged());
        assertThat(restored.notice()).isEqualTo(original.notice());
        assertThat(restored.fieldsToAsk()).isEqualTo(original.fieldsToAsk());
    }

    @Test
    void unknownResponseFieldsAreIgnoredAndMissingValuesStayAbsent() {
        JudgmentDetailResponse response = mapper.readValue(
            "{\"status\":\"NOT_READY\",\"future_field\":{\"version\":2}}", JudgmentDetailResponse.class);

        assertThat(response.tracks()).isNull();
        assertThat(mapper.<JsonNode>valueToTree(response)).isEqualTo(mapper.readTree("{\"status\":\"NOT_READY\"}"));
    }

    private JsonNode readJson(String name) throws IOException {
        try (InputStream input = getClass().getClassLoader().getResourceAsStream("judgment/api/" + name)) {
            return mapper.readTree(input);
        }
    }
}
