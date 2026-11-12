package com.oinkoink.domain.notice.detail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import java.util.OptionalInt;

import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

/** 모집단위 ↔ 기관 단지 잇기(-608, SH·GH -636). 이름은 개발 DB의 실제 값이다(LH 11/10, SH·GH 11/11). */
class ComplexMatchRuleTest {
    /** N-LH-0000061206 평택·안성 10년 공공임대 리츠, 기관 목록 순서 */
    private static final List<@Nullable String> PYEONGTAEK = List.of(
        "안성아양B-4(공임리츠) B-4",
        "평택소사벌B-2(공임리츠) B2",
        "평택고덕AB-10(공임리츠) Ab-10",
        "안성아양B-6(공임리츠) B-6",
        "평택고덕국제화계획 Aab1(공임리츠) A-1");

    @Test
    void uniqueNameCoreMatchesEvenWithDifferentProductWords() {
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "소사벌 B-2")).hasValue(1);
        assertThat(ComplexMatchRule.findComplexIndex(
            List.of("구리갈매(09,보금4) S1", "다산 진건 A1 행복주택"), "구리갈매역세권 A-1블록")).hasValue(0);
    }

    @Test
    void blockCodeSplitsComplexesSharingThePlaceName() {
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "아양 B-4")).hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "아양 B-6")).hasValue(3);
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "고덕 A-1")).hasValue(4);
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "안성아양4 (B-4BL)")).as("괄호 안 블록도 본다")
            .hasValue(0);
    }

    @Test
    void ambiguousOrDifferentBlockIsNotChosen() {
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "고덕 A-10")).as("기관 이름은 AB-10이라 다르다")
            .isEmpty();
        assertThat(ComplexMatchRule.findComplexIndex(PYEONGTAEK, "아양")).as("블록이 없으면 둘 중 고를 수 없다")
            .isEmpty();
        assertThat(ComplexMatchRule.findComplexIndex(
            List.of("구리갈매(09,보금4) S1", "다산 진건 A1 행복주택"), "수원광교 행복주택")).isEmpty();
    }

    @Test
    void onlyComplexOfNoticeIsChosenWhenNamesDiffer() {
        assertThat(ComplexMatchRule.findComplexIndex(List.of("여수미평1"), "미평주공1단지")).hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(List.of("과천지식정보타운 S12블록 행복주택"), "B04-1"))
            .hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(List.of("도청이전신도시 RH10-2BL 국민임대"), "")).hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(List.of("정선사북 행복주택(행복주택)"), null)).hasValue(0);
    }

    @Test
    void blockCodeAloneChoosesAmongManyComplexesWhenNamesCannot() {
        List<@Nullable String> dongtan = List.of(
            "화성동탄2 A-53블록 행복주택", "화성동탄2 A-54블록 행복주택", "화성동탄2 A4-1블록 행복주택");

        assertThat(ComplexMatchRule.findComplexIndex(dongtan, "A53블록")).hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(dongtan, "A4-1블록")).hasValue(2);
        assertThat(ComplexMatchRule.findComplexIndex(dongtan, "지원6-2블록")).isEmpty();
    }

    /** 숫자·영문만 다른 단지는 지명(한글)만으로 가를 수 없어 전체 이름으로 가른다(-636) */
    @Test
    void sameFullNameSplitsComplexesDifferingOnlyInNumbersOrLatin() {
        List<@Nullable String> gangdong = List.of("강동리엔파크 11단지", "강동리엔파크 14단지");
        List<@Nullable String> gyeonggi = List.of(
            "화성진안1 경기행복주택", "화성진안2 경기행복주택", "평택BIX 경기행복주택", "연천BIX 경기행복주택",
            "평택고덕 경기행복주택");

        assertThat(ComplexMatchRule.findComplexIndex(gangdong, "강동리엔파크 14단지")).hasValue(1);
        assertThat(ComplexMatchRule.findComplexIndex(gyeonggi, "화성 진안2")).hasValue(1);
        assertThat(ComplexMatchRule.findComplexIndex(gyeonggi, "평택BIX")).hasValue(2);
        assertThat(ComplexMatchRule.findComplexIndex(gyeonggi, "평택 고덕")).hasValue(4);
    }

    /** SH 모집단위 이름 끝의 리츠 표기와 괄호는 빼고, 괄호 안 지구(「수색9」)는 남겨 비교한다(-636) */
    @Test
    void sameFullNameIgnoresSeoulReitsSuffixAndSpacing() {
        List<@Nullable String> sh = List.of("DMC센트럴 자이(증산2)", "DMC SK뷰(수색9)", "고덕그라시움");

        assertThat(ComplexMatchRule.findComplexIndex(sh, "DMC SK뷰(수색9)_ 서울리츠2호")).hasValue(1);
        assertThat(ComplexMatchRule.findComplexIndex(sh, "DMC센트럴자이 (증산2)_서울리츠2호")).hasValue(0);
        assertThat(ComplexMatchRule.findComplexIndex(sh, "고덕 그라시움")).hasValue(2);
    }

    @Test
    void duplicatedFullNameFallsBackToTheOtherSteps() {
        assertThat(ComplexMatchRule.findComplexIndex(List.of("은뜨락", "은뜨락"), "은뜨락 (서울리츠1호)"))
            .as("같은 이름이 둘이면 고르지 않는다").isEmpty();
    }

    @Test
    void noComplexOrNamelessComplexesChooseNothing() {
        assertThat(ComplexMatchRule.findComplexIndex(List.of(), "강동리엔파크 11단지")).isEmpty();
        List<@Nullable String> nameless = Arrays.asList(null, null);
        OptionalInt chosen = ComplexMatchRule.findComplexIndex(nameless, "강동리엔파크 11단지");
        assertThat(chosen).isEmpty();
    }
}
