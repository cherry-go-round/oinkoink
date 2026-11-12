package com.oinkoink.domain.judgment.assessment.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 조건 한 줄(명세 A3 {@code conditions[]}). 판정 기록의 조건 결과와 사유 문구 재료를 옮긴다.
 *
 * @param itemCode 대상 항목 코드(-284 {@code topic_code}). -284 이전 기록이면 null
 * @param reasonCode NEEDS_INPUT·NEEDS_REVIEW의 대표 사유. 그 밖에는 null
 * @param comparison 비교가 하나인 규칙의 비교 재료. 비교가 여럿이거나 비교 꼴이 아니면 null
 * @param parts 비교가 여럿인 규칙의 개별 비교
 * @param checkGuide 저장된 질문 도움말. v1은 항상 null(-352, 출처는 -309)
 * @param checked 직접 확인 줄(사유 DIRECT_CHECK)이면 회원이 「해당 없음」으로 체크했는지(-665). 그 밖의 줄은 null이다.
 *     체크는 판정 결과({@code result})를 바꾸지 않는다
 */
public record AssessmentCondition(
    String conditionId,
    Scope scope,
    @Nullable String itemCode,
    String subjectLabel,
    String sourceLabel,
    String target,
    String result,
    @Nullable String reasonCode,
    @Nullable Comparison comparison,
    List<Comparison.Part> parts,
    List<CauseMember> causeMembers,
    List<MissingField> missingFields,
    List<String> tags,
    LinkAction linkAction,
    @Nullable CheckGuide checkGuide,
    int evidenceCount,
    @Nullable Boolean checked) {

    /**
     * @param kind COMMON(공통 조건)·RANK(순위 조건)
     * @param rank RANK일 때 순위. COMMON이면 null
     */
    public record Scope(String kind, @Nullable Integer rank) {

        public static Scope common() {
            return new Scope("COMMON", null);
        }
    }

    /**
     * 판정 결과의 원인이 된 세대원.
     */
    public record CauseMember(String memberId, String relation) {
    }

    /**
     * 빠진 사용자 정보.
     *
     * @param relation 세대원 칸이면 그 세대원의 관계, 본인 칸이면 null
     */
    public record MissingField(String field, @Nullable String relation) {
    }

    public record CheckGuide(String text, @Nullable String url) {
    }
}
