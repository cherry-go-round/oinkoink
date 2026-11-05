package com.oinkoink.domain.member.domain.profile.question;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 추가 질문 하나의 정의(컬럼 카탈로그 {@code questions[]}, -454·-456). 질문 인스턴스 ID·대상자는 API가 조립한다.
 *
 * @param code 질문 코드(Figma 프레임 코드). 칼럼 없는 선행은 {@code Q06-1p}처럼 p로 끝난다
 * @param fieldKeys 묻는 칼럼. 칼럼 없는 선행은 비어 있다. Q22는 따로 사는 가족의 세대원 행 칸이다
 * @param separateTitle 따로 사는 가족에게 한 분씩 물을 때의 제목. 없으면 null
 * @param target 정보 대상 SELF·SPOUSE·PARENT·CHILD·HOUSEHOLD_MEMBER
 * @param checkGuide 「어디서 확인하나요?」 문구. 없으면 null
 * @param inputType DATE·NUMBER·YES_NO·SINGLE_CHOICE·MULTI_CHOICE·REGION·LIST·AMOUNT
 * @param fields 칸 표시 정보. 카탈로그에 없으면 칼럼마다 빈 표시 정보다
 * @param together 같은 등본 묶음으로 물을 때의 대상·칼럼. 없으면 null
 * @param gate 뒤 질문을 여는 선행이면 그 정보. 아니면 null
 * @param gateOf 뒤 질문이면 선행 질문 코드. 아니면 null
 * @param shownWhen 질문 노출 조건(첫 칼럼의 조건과 같음). 없으면 null
 */
public record QuestionDefinition(
    String code,
    List<String> fieldKeys,
    String label,
    String title,
    @Nullable String separateTitle,
    String reason,
    @Nullable String termHelp,
    String target,
    SaveScope saveScope,
    boolean allowUnknown,
    @Nullable String checkGuide,
    String inputType,
    List<Field> fields,
    @Nullable Together together,
    @Nullable Gate gate,
    @Nullable String gateOf,
    @Nullable ShownWhen shownWhen) {

    /** 칼럼 없는 선행(…p). 답을 저장하지 않고 뒤 칸 상태만 바꾼다 */
    public boolean isGateWithoutColumn() {
        return fieldKeys.isEmpty() && (together == null || together.fieldKeys().isEmpty());
    }

    /** 자녀마다 묻는 질문. 질문 하나에 자녀 여럿을 대상으로 담는다 */
    public boolean isPerChild() {
        return fieldKeys.stream().anyMatch(key -> key.startsWith("children[]."));
    }

    /** 같은 등본 묶음이 있는 사람별 질문(Q22) */
    public boolean isPerPerson() {
        return together != null;
    }

    /**
     * 시트의 입력 칸 하나.
     *
     * @param key 칼럼 키
     * @param regionLevel REGION 칸이면 SIDO·SIGUNGU
     */
    public record Field(
        String key,
        @Nullable String label,
        @Nullable String unit,
        @Nullable String regionLevel,
        List<QuickValue> quickValues) {
    }

    /** 칸 아래 빠른 값 칩(「소득 없음」 = 0) */
    public record QuickValue(String label, Object value) {
    }

    /**
     * @param subjectId 묶음 대상 ID({@code parents-together}·{@code members-together})
     * @param fieldKeys 본인 표의 묶음 칼럼. 칼럼 없는 선행이면 비어 있다
     */
    public record Together(String subjectId, List<String> fieldKeys) {
    }

    /**
     * @param opensOn 뒤 질문을 여는 답(예/아니오면 true, 선택이면 코드)
     * @param dependents 뒤 질문 코드, 카탈로그 순서
     */
    public record Gate(List<Object> opensOn, List<String> dependents) {
    }
}
