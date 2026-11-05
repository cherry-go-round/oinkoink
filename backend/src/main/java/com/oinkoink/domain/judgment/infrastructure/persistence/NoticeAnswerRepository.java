package com.oinkoink.domain.judgment.infrastructure.persistence;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.judgment.infrastructure.client.dto.NoticeAnswers;

import tools.jackson.databind.json.JsonMapper;

/**
 * 공고 전용 답(-309 D2). 공고별 응답 행({@code notice_specific_response}, 회원·공고당 한 행)의 {@code answers_json}에
 * 답한 공고 버전과 칸별 답을 담는다. 내 신청 구분 칸(A6, {@link MyTrackWriter})은 건드리지 않는다.
 *
 * <pre>{@code
 * {"noticeVersionId": 123,
 *  "items": [{"fieldKey": "district_residence_periods", "personId": null, "ruleIds": ["R-1"],
 *             "answerState": "ANSWERED", "value": [...], "answeredAt": "2026-11-05T10:00:00+09:00"}]}
 * }</pre>
 * 정정으로 공고 버전이 바뀌면 이어 쓰지 않는다. 읽을 때 다른 버전의 답은 없는 것으로 보고, 다음 저장이 덮어쓴다.
 */
@Repository
public class NoticeAnswerRepository {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private final JdbcClient jdbcClient;

    public NoticeAnswerRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** 이 공고 버전의 답. 행이 없거나 다른 버전에서 답했으면 빈 목록 */
    public List<NoticeAnswerItem> findAnswers(long memberId, long noticeId, long noticeVersionId) {
        return jdbcClient.sql("""
                select answers_json::text from housing.notice_specific_response
                where member_id = :memberId and notice_id = :noticeId
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .query(String.class)
            .optional()
            .map(NoticeAnswerRepository::readAnswers)
            .filter(stored -> stored.noticeVersionId() != null && stored.noticeVersionId() == noticeVersionId)
            .map(StoredAnswers::items)
            .orElse(List.of());
    }

    /**
     * 이 공고 버전의 답을 통째로 바꾼다. 행이 없으면 답만 담아 만든다(내 신청 구분은 비워 둔다).
     */
    public void saveAnswers(long memberId, long noticeId, long noticeVersionId, List<NoticeAnswerItem> items) {
        String json = MAPPER.writeValueAsString(new StoredAnswers(noticeVersionId, List.copyOf(items)));
        jdbcClient.sql("""
                insert into housing.notice_specific_response (member_id, notice_id, notice_version_id, answers_json)
                values (:memberId, :noticeId, :noticeVersionId, cast(:answers as jsonb))
                on conflict (member_id, notice_id) do update set answers_json = excluded.answers_json
                """)
            .param("memberId", memberId)
            .param("noticeId", noticeId)
            .param("noticeVersionId", noticeVersionId)
            .param("answers", json)
            .update();
    }

    /**
     * 공고 여러 건의 판정 요청 칸. 키는 공고 id이고 답이 없으면 빈 값이다.
     *
     * @param noticeVersionIds 공고 id → 지금 판정할 공고 버전 id
     * @param personIds 회원의 지금 자녀·세대원 행 id. 지워진 사람의 답은 뺀다
     */
    public Map<Long, NoticeAnswers> findNoticeAnswers(long memberId, Map<Long, Long> noticeVersionIds,
        Set<String> personIds) {
        Map<Long, NoticeAnswers> result = new HashMap<>();
        noticeVersionIds.forEach((noticeId, versionId) -> result.put(noticeId,
            toNoticeAnswers(findAnswers(memberId, noticeId, versionId), personIds)));
        return result;
    }

    /**
     * 저장한 답 → 판정 요청 공고별 칸(-392 D3). 상태마다 칸을 나누고, 자녀 답은 {@code children[].}을 뗀 칸 이름으로
     * 그 사람의 {@code members[]}에 담는다.
     */
    public static NoticeAnswers toNoticeAnswers(List<NoticeAnswerItem> items, Set<String> personIds) {
        Map<String, Object> facts = new LinkedHashMap<>();
        List<String> unknown = new ArrayList<>();
        List<String> notApplicable = new ArrayList<>();
        Map<String, MemberParts> members = new LinkedHashMap<>();
        for (NoticeAnswerItem item : items) {
            String personId = item.personId();
            if (personId != null && !personIds.contains(personId)) {
                continue;
            }
            String field = personId == null ? item.fieldKey() : stripPersonPrefix(item.fieldKey());
            MemberParts target = personId == null ? null
                : members.computeIfAbsent(personId, ignored -> new MemberParts());
            switch (item.answerState()) {
                case "ANSWERED" -> {
                    if (item.value() != null) {
                        (target == null ? facts : target.facts).put(field, item.value());
                    }
                }
                case "UNKNOWN" -> (target == null ? unknown : target.unknown).add(field);
                case "NOT_APPLICABLE" -> (target == null ? notApplicable : target.notApplicable).add(field);
                default -> {
                    // 저장하지 않는 상태다
                }
            }
        }
        List<NoticeAnswers.NoticeMemberAnswers> memberAnswers = members.entrySet().stream()
            .map(entry -> new NoticeAnswers.NoticeMemberAnswers(entry.getKey(), entry.getValue().facts,
                List.copyOf(entry.getValue().unknown), List.copyOf(entry.getValue().notApplicable)))
            .toList();
        return new NoticeAnswers(facts, List.copyOf(unknown), List.copyOf(notApplicable), memberAnswers);
    }

    private static String stripPersonPrefix(String fieldKey) {
        int dot = fieldKey.indexOf("].");
        return dot < 0 ? fieldKey : fieldKey.substring(dot + 2);
    }

    private static StoredAnswers readAnswers(String json) {
        StoredAnswers stored = MAPPER.readValue(json, StoredAnswers.class);
        return new StoredAnswers(stored.noticeVersionId(), stored.items() == null ? List.of() : stored.items());
    }

    /** 사람별 칸을 모으는 동안 쓰는 그릇 */
    private static final class MemberParts {
        private final Map<String, Object> facts = new LinkedHashMap<>();
        private final List<String> unknown = new ArrayList<>();
        private final List<String> notApplicable = new ArrayList<>();
    }

    /**
     * {@code answers_json} 전체. A6만 저장한 행은 {@code {}}라 두 칸이 비어 있다.
     */
    record StoredAnswers(@Nullable Long noticeVersionId, @Nullable List<NoticeAnswerItem> items) {
    }

    /**
     * 칸 하나의 공고 전용 답.
     *
     * @param fieldKey 카탈로그 식별자. 자녀 칸은 {@code children[].is_enrolled_seoha_elementary}
     * @param personId 자녀 행 id. 본인 칸이면 null
     * @param ruleIds 저장할 때 그 칸을 물은 규칙 id(물을 칸 {@code for_rule_ids})
     * @param answerState ANSWERED·UNKNOWN·NOT_APPLICABLE
     * @param value ANSWERED일 때 값(불·정수·문자·날짜 문자열·목록). 그 밖은 null
     * @param answeredAt 답 시각(ISO-8601)
     */
    public record NoticeAnswerItem(
        String fieldKey,
        @Nullable String personId,
        List<String> ruleIds,
        String answerState,
        @Nullable Object value,
        String answeredAt) {

        /** 같은 칸·같은 사람의 답인지 */
        public boolean isSameField(String otherFieldKey, @Nullable String otherPersonId) {
            return fieldKey.equals(otherFieldKey) && Objects.equals(personId, otherPersonId);
        }
    }
}
