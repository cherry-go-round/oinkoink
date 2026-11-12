package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Procedure;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Record;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Restriction;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/** 기대값은 DUP-04 상태 표에서 작성한다. 구현의 activeCode 메서드를 기대값 계산에 사용하지 않는다. */
class MultipleApplicationSpecificationTest {
    private static final LocalDate ANNOUNCEMENT = LocalDate.of(2026, 12, 14);
    private static final LocalDate END = LocalDate.of(2027, 2, 12);
    private static final Set<String> BOTH = Set.of("DOC_SUBMITTED", "RESERVE_HOLD");

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @MethodSource("stateCases")
    @DisplayName("S01 상태·절차·제출 사실·조항 코드의 전체 결정표가 DUP-04와 일치한다")
    void stateDecisionTable(String status, Procedure procedure, boolean submitted, Set<String> codes,
        String expectedCode, String expectedLabel) {
        var result = review(record(status, submitted), procedure, restriction(codes, List.of(), true, false),
            "LH:YOUTH", ANNOUNCEMENT.minusDays(1));
        if (expectedCode.equals("NONE")) {
            assertThat(result).isEmpty();
        } else {
            assertThat(result).singleElement().satisfies(guidance -> {
                assertThat(guidance.restrictionCode()).isEqualTo(expectedCode);
                assertThat(guidance.label()).isEqualTo(Label.valueOf(expectedLabel));
                assertThat(guidance.sourceNoticeId()).isEqualTo("jeju");
                assertThat(guidance.evidenceClauseIds()).containsExactly("jeju-clause");
            });
        }
    }

    /** 열: 상태, 제출 여부, 단독 DOC 결과, 단독 HOLD 결과, 두 코드 동시 결과. */
    private static Stream<Arguments> stateCases() {
        String rows = """
            SUBMITTED,false,NONE,NONE,NONE
            SUBMITTED,true,NONE,NONE,NONE
            DOCUMENT_TARGET,false,FUTURE_IMPACT,NONE,FUTURE_IMPACT
            DOCUMENT_TARGET,true,CURRENT_RESTRICTION,NONE,CURRENT_RESTRICTION
            RESERVE,false,NONE,CURRENT_RESTRICTION,CURRENT_RESTRICTION
            RESERVE,true,NONE,CURRENT_RESTRICTION,CURRENT_RESTRICTION
            SELECTED,false,NONE,CURRENT_RESTRICTION,CURRENT_RESTRICTION
            SELECTED,true,NONE,CURRENT_RESTRICTION,CURRENT_RESTRICTION
            CONTRACTED,false,NONE,NONE,NONE
            CONTRACTED,true,NONE,NONE,NONE
            UNKNOWN,false,STATUS_CHECK,STATUS_CHECK,STATUS_CHECK
            UNKNOWN,true,STATUS_CHECK,STATUS_CHECK,STATUS_CHECK
            HOUSING_SELECTED,false,NONE,NONE,NONE
            HOUSING_SELECTED,true,NONE,NONE,NONE
            """;
        List<Arguments> cases = new ArrayList<>();
        for (String row : rows.strip().split("\n")) {
            String[] values = row.strip().split(",");
            for (Procedure procedure : Procedure.values()) {
                // 이 두 절차에는 DOCUMENT_TARGET 단계가 없다. 정정 뒤 잔존 상태 해석은 별도 미결정이다.
                if (values[0].equals("DOCUMENT_TARGET")
                    && (procedure == Procedure.DOCS_AT_APPLY || procedure == Procedure.WIN_FIRST)) {
                    continue;
                }
                boolean atApply = values[0].equals("SUBMITTED") && procedure == Procedure.DOCS_AT_APPLY;
                String doc = atApply ? "CURRENT_RESTRICTION" : values[2];
                String both = atApply ? "CURRENT_RESTRICTION" : values[4];
                cases.add(stateCase(values, procedure, Set.of("DOC_SUBMITTED"), "DOC_SUBMITTED", doc));
                cases.add(stateCase(values, procedure, Set.of("RESERVE_HOLD"), "RESERVE_HOLD", values[3]));
                String active = values[0].equals("RESERVE") || values[0].equals("SELECTED")
                    ? "RESERVE_HOLD" : "DOC_SUBMITTED";
                cases.add(stateCase(values, procedure, BOTH, active, both));
                cases.add(stateCase(values, procedure, Set.of(), "NONE", "NONE"));
                cases.add(stateCase(values, procedure,
                    Set.of("SAME_NOTICE_DATE", "RESERVE_REPLACED", "MOVE_IN_CLEAR"), "NONE", "NONE"));
            }
        }
        return cases.stream();
    }

    private static Arguments stateCase(String[] row, Procedure procedure, Set<String> codes,
        String active, String expected) {
        return Arguments.of(row[0], procedure, Boolean.parseBoolean(row[1]), codes,
            expected.equals("NONE") ? "NONE" : active, expected);
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @MethodSource("excludedCases")
    @DisplayName("S02 직접 입력·종료·검증 실패·근거 없음은 활성 상태여도 안내하지 않는다")
    void eligibilityGuards(String status, boolean submitted, String gate) {
        var record = new Record(gate.equals("MANUAL") ? null : "jeju", "제주 청년매입", "LH:YOUTH",
            ApplicationStatus.valueOf(status), gate.startsWith("CLOSED"),
            gate.equals("CLOSED_CONTRACT") ? null : gate.startsWith("CLOSED") ? gate.substring(7) : null,
            submitted);
        var rule = new Restriction(BOTH, List.of(), !gate.equals("INVALID"), false, ANNOUNCEMENT, END,
            gate.equals("NO_EVIDENCE") ? List.of() : List.of("jeju-clause"));
        assertThat(review(record, Procedure.DOCS_FIRST, rule, "LH:YOUTH", ANNOUNCEMENT.minusDays(1))).isEmpty();
    }

    private static Stream<Arguments> excludedCases() {
        List<Arguments> cases = new ArrayList<>();
        for (String status : List.of("DOCUMENT_TARGET", "RESERVE", "SELECTED", "UNKNOWN")) {
            for (boolean submitted : List.of(false, true)) {
                for (String gate : List.of("MANUAL", "CLOSED_NOT_SELECTED", "CLOSED_WITHDRAWN", "CLOSED_OTHER",
                    "INVALID", "NO_EVIDENCE")) {
                    cases.add(Arguments.of(status, submitted, gate));
                }
            }
        }
        cases.add(Arguments.of("CONTRACTED", true, "CLOSED_CONTRACT"));
        return cases.stream();
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({
        "DOCUMENT_TARGET,false,-1,FUTURE_IMPACT", "DOCUMENT_TARGET,false,0,FUTURE_IMPACT",
        "DOCUMENT_TARGET,false,1,STATUS_CHECK", "DOCUMENT_TARGET,true,-1,CURRENT_RESTRICTION",
        "DOCUMENT_TARGET,true,0,CURRENT_RESTRICTION", "DOCUMENT_TARGET,true,1,STATUS_CHECK",
        "RESERVE,false,-1,CURRENT_RESTRICTION", "RESERVE,false,0,CURRENT_RESTRICTION",
        "RESERVE,false,1,STATUS_CHECK", "SELECTED,true,-1,CURRENT_RESTRICTION",
        "SELECTED,true,0,CURRENT_RESTRICTION", "SELECTED,true,1,STATUS_CHECK"
    })
    @DisplayName("S03 발표일·유지기간의 전날과 당일은 유지하고 다음 날은 상태 확인으로 바꾼다")
    void dateBoundaries(String status, boolean submitted, int offset, Label expected) {
        boolean documents = status.equals("DOCUMENT_TARGET");
        LocalDate boundary = documents ? ANNOUNCEMENT : END;
        var result = review(record(status, submitted), Procedure.DOCS_FIRST,
            restriction(BOTH, List.of(), true, false), "LH:YOUTH", boundary.plusDays(offset));
        assertThat(result).singleElement().satisfies(guidance -> {
            assertThat(guidance.label()).isEqualTo(expected);
            if (offset > 0) {
                assertThat(guidance.wording()).isEqualTo(Wording.RESULT_CHECK);
                assertThat(guidance.releaseEvent()).isEqualTo(documents
                    ? ReleaseEvent.ANNOUNCEMENT : ReleaseEvent.STATUS_END);
            }
        });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"DOCUMENT_TARGET,false,FUTURE_IMPACT", "DOCUMENT_TARGET,true,CURRENT_RESTRICTION",
        "RESERVE,false,CURRENT_RESTRICTION", "SELECTED,true,CURRENT_RESTRICTION"})
    @DisplayName("S04 날짜·유지기간 미확인은 임의의 날짜나 경과 요청을 생성하지 않는다")
    void missingDates(String status, boolean submitted, Label expected) {
        var rule = new Restriction(BOTH, List.of(), true, false, null, null, List.of("jeju-clause"));
        assertThat(review(record(status, submitted), Procedure.DOCS_FIRST, rule, "LH:YOUTH", END.plusYears(1)))
            .singleElement().satisfies(guidance -> {
                assertThat(guidance.label()).isEqualTo(expected);
                assertThat(guidance.releaseEvent()).isEqualTo(status.equals("DOCUMENT_TARGET")
                    ? ReleaseEvent.ANNOUNCEMENT : ReleaseEvent.STATUS_END);
                assertThat(guidance.releaseDate()).isNull();
                assertThat(guidance.wording()).isNotEqualTo(Wording.RESULT_CHECK);
            });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @CsvSource({"DOCUMENT_TARGET,false", "DOCUMENT_TARGET,true", "RESERVE,false", "SELECTED,true",
        "UNKNOWN,false", "UNKNOWN,true"})
    @DisplayName("S05 원문 충돌과 상태 모름은 단정 금지·상태별 라벨·원래 근거를 함께 유지한다")
    void conflicts(String status, boolean submitted) {
        assertThat(review(record(status, submitted), Procedure.DOCS_FIRST,
            restriction(BOTH, List.of(), true, true), "LH:YOUTH", ANNOUNCEMENT.minusDays(1)))
            .singleElement().satisfies(guidance -> {
                assertThat(guidance.wording()).isEqualTo(status.equals("UNKNOWN") ? Wording.STATUS_UNKNOWN
                    : status.equals("DOCUMENT_TARGET") && !submitted ? Wording.MAY_RESTRICT
                        : Wording.MAY_BE_RESTRICTED);
                assertThat(guidance.label()).isEqualTo(status.equals("UNKNOWN") ? Label.STATUS_CHECK
                    : status.equals("DOCUMENT_TARGET") && !submitted ? Label.FUTURE_IMPACT
                        : Label.CURRENT_RESTRICTION);
                assertThat(guidance.sourceNoticeId()).isEqualTo("jeju");
                assertThat(guidance.evidenceClauseIds()).containsExactly("jeju-clause");
            });
    }

    @ParameterizedTest(name = "{displayName} [{index}] {arguments}")
    @MethodSource("productCases")
    @DisplayName("S06 동일 유형은 원문 열거 우선이며 열거 없이는 기관을 포함한 상품 키가 같아야 한다")
    void productScope(List<String> scope, String target, boolean expected) {
        var result = review(record("DOCUMENT_TARGET", true), Procedure.DOCS_FIRST,
            restriction(BOTH, scope, true, false), target, ANNOUNCEMENT.minusDays(1));
        assertThat(result).hasSize(expected ? 1 : 0);
    }

    private static Stream<Arguments> productCases() {
        return Stream.of(
            Arguments.of(List.of(), "LH:YOUTH", true),
            Arguments.of(List.of(), "SH:YOUTH", false),
            Arguments.of(List.of(), "LH:NATIONAL", false),
            Arguments.of(List.of("LH:NEWLYWED", "LH:JEONSE"), "LH:YOUTH", false),
            Arguments.of(List.of("LH:NEWLYWED", "LH:JEONSE"), "LH:NEWLYWED", true),
            Arguments.of(List.of("LH:NEWLYWED", "LH:JEONSE"), "LH:JEONSE", true),
            Arguments.of(List.of("LH:YOUTH"), "LH:YOUTH", true),
            Arguments.of(List.of("LH:YOUTH"), "LH:NATIONAL", false));
    }

    @Test
    @DisplayName("S07 정정으로 유지기간이 연장되면 경과 안내가 다시 현재 제한 문형으로 바뀐다")
    void correctedWaitlistPeriod() {
        var before = restriction(BOTH, List.of(), true, false);
        var after = new Restriction(BOTH, List.of(), true, false, ANNOUNCEMENT, END.plusDays(4),
            List.of("corrected-clause"));
        assertThat(review(record("RESERVE", false), Procedure.DOCS_FIRST, before, "LH:YOUTH", END.plusDays(1)))
            .singleElement().extracting(Guidance::label).isEqualTo(Label.STATUS_CHECK);
        assertThat(review(record("RESERVE", false), Procedure.DOCS_FIRST, after, "LH:YOUTH", END.plusDays(1)))
            .singleElement().satisfies(guidance -> {
                assertThat(guidance.label()).isEqualTo(Label.CURRENT_RESTRICTION);
                assertThat(guidance.evidenceClauseIds()).containsExactly("corrected-clause");
            });
    }

    private static Record record(String status, boolean submitted) {
        return new Record("jeju", "제주 청년매입", "LH:YOUTH", ApplicationStatus.valueOf(status),
            false, null, submitted);
    }

    private static Restriction restriction(Set<String> codes, List<String> scope, boolean validated,
        boolean conflict) {
        return new Restriction(codes, scope, validated, conflict, ANNOUNCEMENT, END, List.of("jeju-clause"));
    }

    private static List<Guidance> review(Record record, Procedure procedure, Restriction restriction,
        String target, LocalDate today) {
        return MultipleApplicationRule.review(record, procedure, restriction, target, today);
    }
}
