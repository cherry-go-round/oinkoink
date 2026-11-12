package com.oinkoink.domain.housingapplication.applicationrecord.domain.choice;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** 순위 규칙 대상 이름 다듬기(-672). 예는 개발 서버 광주오치1·창원 매입·공주시 공고의 대상 이름이다. */
class PrioritySubjectRuleTest {

    @Test
    void trailingNoteIsDropped() {
        assertThat(PrioritySubjectRule.shorten("장애인(소득·자산 충족)")).isEqualTo("장애인");
        assertThat(PrioritySubjectRule.shorten("국가유공자 등 또는 그 유족(소득·자산 충족)")).isEqualTo("국가유공자 등 또는 그 유족");
    }

    @Test
    void leadingRankIsDropped() {
        assertThat(PrioritySubjectRule.shorten("2순위 충남 인근 시·군 및 세종시 거주자")).isEqualTo("충남 인근 시·군 및 세종시 거주자");
    }

    @Test
    void subjectWithoutRankOrNoteStays() {
        assertThat(PrioritySubjectRule.shorten("주거지원 시급가구")).isEqualTo("주거지원 시급가구");
        assertThat(PrioritySubjectRule.shorten("소득 70%·자산 충족 장애인")).isEqualTo("소득 70%·자산 충족 장애인");
    }

    @Test
    void emptyOrMissingSubjectHasNoLabel() {
        assertThat(PrioritySubjectRule.shorten(null)).isNull();
        assertThat(PrioritySubjectRule.shorten("  ")).isNull();
        assertThat(PrioritySubjectRule.shorten("(소득 충족)")).isNull();
    }

    @Test
    void subjectThatOnlyRepeatsTheRankHasNoLabel() {
        // 샘플 SH 행복·제주 청년 매입의 대상 이름
        assertThat(PrioritySubjectRule.shorten("일반공급 1순위")).isNull();
        assertThat(PrioritySubjectRule.shorten("2순위 신청자")).isNull();
        assertThat(PrioritySubjectRule.shorten("1순위")).isNull();
    }
}
