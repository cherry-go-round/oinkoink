package com.oinkoink.domain.preparation;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.preparation.domain.DocumentDecision;
import com.oinkoink.domain.preparation.domain.DocumentListRule;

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

    @Test
    void anyRequiredPersonMakesTheDocumentRequired() {
        assertThat(DocumentListRule.mergeDecisions(List.of(DocumentDecision.CHECK_NEEDED, DocumentDecision.REQUIRED)))
            .isEqualTo(DocumentDecision.REQUIRED);
        assertThat(DocumentListRule.mergeDecisions(List.of(DocumentDecision.NOT_REQUIRED,
            DocumentDecision.CHECK_NEEDED))).isEqualTo(DocumentDecision.CHECK_NEEDED);
        assertThat(DocumentListRule.mergeDecisions(List.of(DocumentDecision.NOT_REQUIRED)))
            .isEqualTo(DocumentDecision.NOT_REQUIRED);
    }

    @Test
    void sourceTextComesBeforeTheTemplate() {
        assertThat(DocumentListRule.describeReason("모든 신청자가 제출", DocumentDecision.REQUIRED, null))
            .isEqualTo("모든 신청자가 제출");
        assertThat(DocumentListRule.describeReason(" ", DocumentDecision.CHECK_NEEDED, DocumentListRule.NOT_JUDGED))
            .isEqualTo("판정 결과가 없어 필요한지 확인해야 해요.");
    }

    @ParameterizedTest
    @CsvSource(value = {
        "null, SELF",
        "SPOUSE, SPOUSE",
        "990801, PERSON:990801",
        "UNLISTED-SPOUSE_HOUSEHOLD, HOUSEHOLD"
    }, nullValues = "null")
    void judgedMemberBecomesTargetKey(String memberId, String expected) {
        assertThat(DocumentListRule.toTargetKey(memberId).value()).isEqualTo(expected);
    }
}
