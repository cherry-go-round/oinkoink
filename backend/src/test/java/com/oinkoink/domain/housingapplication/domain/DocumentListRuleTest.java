package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.housingapplication.domain.DocumentDecision;
import com.oinkoink.domain.housingapplication.domain.DocumentListRule;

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
        assertThat(DocumentListRule.decide(requirementGroup)).isEqualTo(expected);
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
}
