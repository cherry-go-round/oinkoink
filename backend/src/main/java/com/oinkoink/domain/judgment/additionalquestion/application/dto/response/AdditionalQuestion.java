package com.oinkoink.domain.judgment.additionalquestion.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;

/**
 * 추가 질문 한 건(명세 A22 {@code questions[]}, A23 {@code followUpQuestion}). 문구는 카탈로그 고정 문구이고
 * 자리 표시자만 BE가 바꾼다.
 *
 * @param questionId 질문 인스턴스 ID. 본인·자녀별은 코드, 묶음은 {@code Q22-1:parents-together}, 따로 사는 가족은 {@code Q22-1:31}
 * @param purpose 엔진 목적. 물을 칸 없이 만든 뒤 질문이면 null
 * @param order 엔진 순서. 물을 칸 없이 만든 뒤 질문이면 0
 * @param checkGuide 「어디서 확인하나요?」. 없으면 null
 * @param list LIST 질문의 항목 정의. 그 밖은 null
 * @param flow 선행 관계. 없으면 null
 */
public record AdditionalQuestion(
    String questionId,
    String questionCode,
    String label,
    String title,
    String reason,
    @Nullable String termHelp,
    @Nullable String purpose,
    int order,
    List<String> applyTrackIds,
    String target,
    String saveScope,
    boolean allowUnknown,
    AssessmentCondition.@Nullable CheckGuide checkGuide,
    String inputType,
    List<Field> fields,
    List<Subject> subjects,
    @Nullable ListSpec list,
    @Nullable Flow flow,
    List<Answer> currentAnswers) {

    /**
     * 시트의 입력 칸.
     *
     * @param fieldKey 카탈로그 식별자. 칼럼 없는 선행이면 질문 코드다. A23에 그대로 되돌려 보낸다
     * @param regionLevel REGION이면 SIDO·SIGUNGU
     */
    public record Field(
        String fieldKey,
        @Nullable String label,
        @Nullable String unit,
        @Nullable String placeholder,
        @Nullable String regionLevel,
        List<Option> options,
        List<QuickValue> quickValues) {
    }

    /**
     * @param answerState 이 선택지를 고르면 저장할 상태(ANSWERED·NOT_APPLICABLE)
     * @param exclusive 다른 선택지와 같이 고를 수 없는지
     */
    public record Option(String code, String label, String answerState, boolean exclusive) {
    }

    public record QuickValue(String label, Object value) {
    }

    /**
     * 답의 대상자.
     *
     * @param subjectId 본인 {@code SELF}, 배우자 {@code SPOUSE}, 묶음 {@code parents-together}, 자녀·세대원은 행 id
     * @param child 자녀별 질문의 카드 표시 값. 그 밖은 null
     */
    public record Subject(String subjectId, String relation, String label, @Nullable Child child) {
    }

    public record Child(@Nullable String birthDate, @Nullable Boolean isResidentTogether) {
    }

    /**
     * @param kind PERIOD(기간 목록)·HOUSEHOLD_MEMBER(세대원 카드)
     * @param itemFields 추가·수정 시트의 칸. 세대원 카드면 null
     * @param items 이미 있는 항목
     */
    public record ListSpec(String kind, @Nullable List<ItemField> itemFields, List<?> items) {
    }

    public record ItemField(String fieldKey, String label, String inputType) {
    }

    /**
     * 선행 관계. 선행이면 {@code role: GATE}와 여는 답·뒤 질문, 뒤 질문이면 {@code role: DEPENDENT}와 선행 질문이다.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Flow(
        String role,
        @Nullable List<Object> opensOn,
        @Nullable List<String> dependentQuestionIds,
        @Nullable String gateQuestionId) {
    }

    /**
     * 저장된 답(A23 {@code answers[]}와 같은 모양).
     *
     * @param value ANSWERED일 때 값. 날짜는 {@code yyyy-MM-dd}
     */
    public record Answer(String fieldKey, String subjectId, String answerState, @Nullable Object value) {
    }
}
