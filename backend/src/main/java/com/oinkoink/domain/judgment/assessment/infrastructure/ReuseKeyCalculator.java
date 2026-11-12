package com.oinkoink.domain.judgment.assessment.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

import org.springframework.stereotype.Component;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.JudgmentJsonMapper;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request.JudgmentDetailRequest;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * 판정 기록 재사용 키(SHA-256 소문자 64자리, {@code assessment_record.reuse_key})를 만든다(-236).
 *
 * <p>키에 넣는 것: 회원·입력 버전, 공고 버전 id·규칙 차수·스키마 버전, 엔진 버전, 판정 요청 본문.
 * 요청 본문에는 사람 스냅샷·신청 경로·선택값·자가 확인 답·이 공고에서 답한 값이 모두 들어 있다.
 * {@code request_id}와 {@code judge_date}는 뺀다. 매번 바뀌는 값이고, 날짜에 따른 재사용 범위는 키와 따로 본다.
 * 객체 칸은 이름 순으로 정렬해 같은 값이면 같은 키가 나오게 한다.
 */
@Component
public class ReuseKeyCalculator {

    private static final List<String> EXCLUDED_REQUEST_FIELDS = List.of("request_id", "judge_date");

    private final JsonMapper mapper = JudgmentJsonMapper.create();

    public String calculate(ReuseKeySource source) {
        String text = String.join("\n",
            "member_id=" + source.memberId(),
            "input_version=" + source.inputVersion(),
            "notice_version_id=" + source.noticeVersionId(),
            "rule_revision=" + source.ruleRevision(),
            "schema_version=" + source.schemaVersion(),
            "engine_version=" + source.engineVersion(),
            "request=" + toCanonicalRequest(source.request()));
        return sha256(text);
    }

    private String toCanonicalRequest(JudgmentDetailRequest request) {
        ObjectNode node = mapper.valueToTree(request);
        EXCLUDED_REQUEST_FIELDS.forEach(node::remove);
        return mapper.writeValueAsString(sortFields(node));
    }

    private JsonNode sortFields(JsonNode node) {
        if (node.isObject()) {
            ObjectNode sorted = mapper.createObjectNode();
            List<String> names = new ArrayList<>(node.propertyNames());
            names.sort(null);
            names.forEach(name -> sorted.set(name, sortFields(node.get(name))));
            return sorted;
        }
        if (node.isArray()) {
            ArrayNode array = mapper.createArrayNode();
            node.forEach(item -> array.add(sortFields(item)));
            return array;
        }
        return node;
    }

    private static String sha256(String text) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            // 모든 JDK가 SHA-256을 제공해야 한다(MessageDigest 명세)
            throw new IllegalStateException(exception);
        }
    }

    /**
     * 조회 전에는 DB 값과 설정의 엔진 버전으로, 저장할 때는 판정 API 응답 judged 값으로 채운다.
     *
     * @param ruleRevision 공개된 규칙이 아직 없으면 null
     */
    public record ReuseKeySource(
        long memberId,
        long inputVersion,
        String noticeVersionId,
        Integer ruleRevision,
        String schemaVersion,
        String engineVersion,
        JudgmentDetailRequest request) {
    }

}
