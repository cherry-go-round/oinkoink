package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Guidance;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/** 공고 상세에서 보는 공고에 이미 진행 중 기록이 있을 때의 안내(-333). 신청 순서는 알 수 없다. */
class MultipleApplicationAppliedNoticeTest {
    private static final LocalDate ANNOUNCEMENT = LocalDate.of(2026, 12, 14);

    @ParameterizedTest
    @EnumSource(value = Wording.class, names = {"WILL_RESTRICT", "MAY_RESTRICT"})
    @DisplayName("아직 서류를 내지 않은 앞으로 영향은 이 공고 신청이 먼저라 안내하지 않는다")
    void futureImpactIsDropped(Wording wording) {
        var guidance = guidance("DOC_SUBMITTED", Label.FUTURE_IMPACT, wording);

        assertThat(MultipleApplicationRule.reviewForAppliedNotice(guidance)).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({
        "DOC_SUBMITTED, CURRENT_RESTRICTION, RESTRICTED",
        "DOC_SUBMITTED, CURRENT_RESTRICTION, MAY_BE_RESTRICTED",
        "DOC_SUBMITTED, STATUS_CHECK, MAY_BE_RESTRICTED",
        "RESERVE_HOLD, CURRENT_RESTRICTION, RESTRICTED"
    })
    @DisplayName("이미 걸린 제한은 단정하지 않고 상태 확인으로 바꾸며 다른 값은 그대로 둔다")
    void currentRestrictionBecomesStatusCheck(String code, Label label, Wording wording) {
        var guidance = guidance(code, label, wording);

        assertThat(MultipleApplicationRule.reviewForAppliedNotice(guidance)).hasValueSatisfying(result -> {
            assertThat(result.label()).isEqualTo(Label.STATUS_CHECK);
            assertThat(result.wording()).isEqualTo(Wording.ALREADY_APPLIED_MAY_NOT_COUNT);
            assertThat(result.restrictionCode()).isEqualTo(code);
            assertThat(result.releaseDate()).isEqualTo(ANNOUNCEMENT);
            assertThat(result.sourceNoticeId()).isEqualTo("N-JEJU");
            assertThat(result.evidenceClauseIds()).containsExactly("C-1");
        });
    }

    @ParameterizedTest
    @EnumSource(value = Wording.class, names = {"STATUS_UNKNOWN", "RESULT_CHECK"})
    @DisplayName("상태 모름·날짜 경과 안내는 그대로 둔다")
    void statusCheckStaysAsIs(Wording wording) {
        var guidance = guidance("DOC_SUBMITTED", Label.STATUS_CHECK, wording);

        assertThat(MultipleApplicationRule.reviewForAppliedNotice(guidance)).contains(guidance);
    }

    @ParameterizedTest
    @ValueSource(strings = {"SAME_NOTICE_DATE", "RESERVE_REPLACED"})
    @DisplayName("기록 간 대조 안내는 바꾸지 않는다")
    void otherRestrictionsStayAsIs(String code) {
        var guidance = guidance(code, Label.CURRENT_RESTRICTION, Wording.RESTRICTED);

        assertThat(MultipleApplicationRule.reviewForAppliedNotice(guidance)).contains(guidance);
    }

    private static Guidance guidance(String code, Label label, Wording wording) {
        return new Guidance(code, label, wording, ReleaseEvent.ANNOUNCEMENT, ANNOUNCEMENT, false, "N-JEJU",
            "제주 청년매입", List.of("C-1"));
    }
}
