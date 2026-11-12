package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentListRule;

class DocumentListRuleTest {

    @Test
    void myMyGoesToTheOtherSourceAndAloneIsItsOwnGroup() {
        assertThat(DocumentListRule.findGroup(List.of("MYMY", "EXTERNAL_ISSUE"))).isEqualTo("EXTERNAL_ISSUE");
        assertThat(DocumentListRule.findGroup(List.of("POST_FORM", "ONLINE_SIGN"))).isEqualTo("POST_FORM");
        assertThat(DocumentListRule.findGroup(List.of("MYMY"))).isEqualTo("MYMY");
    }

    @Test
    void groupsFollowTheSourceOrderAndUnknownCodesGoLast() {
        assertThat(DocumentListRule.findGroupOrder("NOTICE_FORM")).isLessThan(DocumentListRule.findGroupOrder("SELF"));
        assertThat(DocumentListRule.findGroupOrder("NEW_CODE")).isGreaterThan(DocumentListRule.findGroupOrder("SELF"));
    }

    @ParameterizedTest
    @CsvSource(value = {
        "COMMON, REQUIRED",
        "ELIGIBILITY, REQUIRED",
        "POST_SELECTION, REQUIRED",
        "EXTRA, CONDITIONAL",
        "null, CONDITIONAL"
    }, nullValues = "null")
    void requirementGroupDecidesRequiredOrConditional(String requirementGroup, DocumentDecision expected) {
        assertThat(DocumentListRule.decide(requirementGroup, DocumentListRule.OTHER_CONDITION_GROUP, false, List.of()))
            .isEqualTo(expected);
    }

    /** 광주우산 영구임대 자격 증빙(「대상자: 북한이탈주민」 등)처럼 대상자별 증명서는 내 유형일 때만 필수다(-680). */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "수급자|수급자|REQUIRED",
        "국가유공자 등|수급자|CONDITIONAL",
        "장애인||CONDITIONAL",
        "그 밖의 경우|수급자|REQUIRED",
        "마이데이터 이용|수급자|REQUIRED",
        "소득·직장 확인||REQUIRED"
    })
    void eligibilityProofIsRequiredOnlyForMyTargetGroup(String conditionGroup, String myGroup,
        DocumentDecision expected) {
        List<String> myGroups = myGroup == null ? List.of() : List.of(myGroup);

        assertThat(DocumentListRule.decide("ELIGIBILITY", conditionGroup, false, myGroups)).isEqualTo(expected);
    }

    @Test
    void eligibilityProofThatNamesItsTargetIsPerTargetEvenWithoutAKnownGroup() {
        // -680 범위 추가: 광주우산 「해당증빙서류(대상자: 국토교통부장관 … 인정하는 자)」처럼 대상자가 적혀 있으면 모두 내는 서류가 아니다
        assertThat(DocumentListRule.decide("ELIGIBILITY", DocumentListRule.OTHER_CONDITION_GROUP, true, List.of("수급자")))
            .isEqualTo(DocumentDecision.CONDITIONAL);
        assertThat(DocumentListRule.decide("ELIGIBILITY", "입주 필요 인정자", true, List.of("입주 필요 인정자")))
            .isEqualTo(DocumentDecision.REQUIRED);
        assertThat(DocumentListRule.namesTarget("대상자: 귀환국군포로")).isTrue();
        assertThat(DocumentListRule.namesTarget("현장 접수할 때")).isFalse();
        assertThat(DocumentListRule.namesTarget(null)).isFalse();
    }

    @Test
    void onlyEligibilityIsSplitByTargetGroup() {
        // 공통 서류는 유형 단어가 있어도 모두 낸다. 추가 서류는 내 유형이어도 해당자 서류다(화면이 그 묶음을 펼친다)
        assertThat(DocumentListRule.decide("COMMON", "장애인", true, List.of())).isEqualTo(DocumentDecision.REQUIRED);
        assertThat(DocumentListRule.decide("EXTRA", "수급자", false, List.of("수급자")))
            .isEqualTo(DocumentDecision.CONDITIONAL);
    }

    @Test
    void sourceTextComesBeforeTheTemplate() {
        assertThat(DocumentListRule.describeReason("기타 대리인이 대리 신청할 때", DocumentDecision.CONDITIONAL))
            .isEqualTo("기타 대리인이 대리 신청할 때");
        assertThat(DocumentListRule.describeReason(" ", DocumentDecision.REQUIRED))
            .isEqualTo("공고에서 제출하도록 한 서류예요.");
        assertThat(DocumentListRule.describeReason(null, DocumentDecision.CONDITIONAL))
            .isEqualTo("해당하는 경우에만 내는 서류예요. 공고문에서 조건을 확인해 주세요.");
    }

    /** 이름·조건 글은 개발 서버 공고의 실제 해당자 서류에서 가져왔다(-642). */
    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
        "(임신중) 모집공고일로부터 1개월 이내 발급받은 임신진단서|신생아 가구 해당 시 제출 (임신중인 경우)|신혼부부·신생아",
        "(입양) 입양관계증명서|신생아 가구 해당 시 제출 (입양의 경우)|신혼부부·신생아",
        "위임장|기타 대리인이 대리 신청할 때|대리 신청",
        "외국인등록사실 증명서|해당자만 제출: 배우자가 외국인인 경우|외국인",
        "(신청자의 배우자) 주민등록표등본|신청자와 주민등록표가 분리된 신청자의 배우자|배우자 관련",
        "차상위 본인부담 경감 대상자 증명서|차상위계층에 속한 사람|차상위계층",
        "국민기초생활수급자 증명서|생계ㆍ의료급여 수급자(세대원 포함)|수급자",
        "추천서|아동복지시설에서 퇴소하는 자 중 시설의 장이 추천하는 자|아동복지시설 퇴소자",
        "사업자등록증명|공고일 현재 소득활동중이나 국민연금 가입증명서상 지역가입자인 경우|소득·직장 확인",
        "예술활동증명서|예술인|직업별 자격",
        "청약순위확인서|청약 배점을 인정받으려는 경우|가점",
        "여권정보증명서|2020.12.21.이후 발급한 여권을 신분증으로 사용하는 경우|신분증 보완",
        "기타서류|그 밖에 추가 증빙이 필요한 경우 해당 추가 서류를 제출|그 밖의 경우"
    })
    void conditionGroupComesFromNameAndReason(String name, String reason, String expected) {
        assertThat(DocumentListRule.findConditionGroup(name, reason)).isEqualTo(expected);
    }

    @Test
    void firstMatchingGroupWinsAndMissingReasonUsesTheName() {
        // 「배우자」와 「대리」가 함께 있으면 표에서 먼저 나온 대리 신청이다
        assertThat(DocumentListRule.findConditionGroup("배우자의 신분증", "배우자가 대리 신청할 때")).isEqualTo("대리 신청");
        assertThat(DocumentListRule.findConditionGroup("한부모가족 증명서", null)).isEqualTo("한부모가족");
        assertThat(DocumentListRule.findConditionGroup("해당증빙서류", null))
            .isEqualTo(DocumentListRule.OTHER_CONDITION_GROUP);
    }

    @Test
    void targetClauseIsMatchedFirst() {
        // -680 광주우산: 대상 뒤의 「수급자 선정기준」이 아니라 대상(부양하는 자)으로 정한다
        assertThat(DocumentListRule.findConditionGroup("생계․의료급여 수급자 선정기준의 소득인정액 이하임을 증명 하는 서류",
            "대상자: 만65세이상의 직계존속(배우자 직계존속 포함)을 부양하는\n자로서 생계․의료급여수급자 선정기준의 소득"))
            .isEqualTo("고령자·부양");
        assertThat(DocumentListRule.findConditionGroup("북한이탈주민등록확인서", "대상자: 북한이탈주민"))
            .isEqualTo("국가유공자 등");
        // 대상에서 유형을 못 찾으면 전처럼 이름과 조건 전체로 찾는다
        assertThat(DocumentListRule.findConditionGroup("장애인증명서", "대상자: 해당하는 사람")).isEqualTo("장애인");
        // -680 범위 추가 단어
        assertThat(DocumentListRule.findConditionGroup("귀환용사증 사본", "대상자: 귀환국군포로")).isEqualTo("국가유공자 등");
        assertThat(DocumentListRule.findConditionGroup("해당증빙서류",
            "대상자: 국토교통부장관 또는 시도지사가 영구임대 주택의 입주가 필요하다고 인정하는 자")).isEqualTo("입주 필요 인정자");
        assertThat(DocumentListRule.findMyConditionGroups(null, "OTHER_NEED_RECOGNIZED", "영구임대주택 입주 필요 인정자"))
            .containsExactly("입주 필요 인정자");
    }

    @Test
    void myGroupsPutThePriorityFirstThenTheApplicantType() {
        assertThat(DocumentListRule.findMyConditionGroups("NEWLYWED", "WELFARE_BASIC", "생계·의료급여 수급자 가구"))
            .containsExactly("수급자", "신혼부부·신생아");
        // 순위에서 같은 유형이 나오면 한 번만, 정하지 못한 순위·유형은 빠진다
        assertThat(DocumentListRule.findMyConditionGroups("SINGLE_PARENT", "WELFARE_SINGLE_PARENT", "1순위"))
            .containsExactly("한부모가족");
        assertThat(DocumentListRule.findMyConditionGroups("GENERAL", "INCOME_ASSET", "1순위")).isEmpty();
        assertThat(DocumentListRule.findMyConditionGroups(null, null, null)).isEmpty();
    }

    @Test
    void priorityItemCodeComesBeforeTheRuleName() {
        // 화면은 항목 코드로 「1순위 · 차상위계층」을 보여 주므로, 원문 이름에 다른 단어가 있어도 코드를 따른다
        assertThat(DocumentListRule.findMyConditionGroups(null, "WELFARE_NEAR_POVERTY", "장애인 가구 중 1순위"))
            .containsExactly("차상위계층");
        // 표에 없는 코드면 원문 이름의 단어로 정한다
        assertThat(DocumentListRule.findMyConditionGroups(null, "OTHER", "지원대상 한부모가족"))
            .containsExactly("한부모가족");
    }

    @Test
    void numberedRuleNameIsMatchedByItsSubject() {
        // -672 광주오치1: 원문 표기는 「일반공급 1순위 나.」뿐이라 서비스가 다듬은 대상 이름을 앞에 이어 넘긴다
        assertThat(DocumentListRule.findMyConditionGroups(null, "OTHER_NATIONAL_MERIT",
            "국가유공자 등 또는 그 유족 일반공급 1순위 나.")).containsExactly("국가유공자 등");
        assertThat(DocumentListRule.findMyConditionGroups(null, "OTHER_ELDERLY_SUPPORT",
            "65세 이상 직계존속 부양자 일반공급 1순위 사.")).containsExactly("고령자·부양");
    }
}
