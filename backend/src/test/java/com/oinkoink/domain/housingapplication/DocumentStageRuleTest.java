package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentStageRule;

class DocumentStageRuleTest {

    @ParameterizedTest
    @CsvSource({
        "UNKNOWN, STANDARD, APPLY",
        "SUBMITTED, STANDARD, APPLY",
        "DOCUMENT_TARGET, STANDARD, REVIEW",
        "SELECTED, STANDARD, CONTRACT",
        "RESERVE, STANDARD, CONTRACT",
        "CONTRACTED, STANDARD, AFTER_HOUSING",
        "SUBMITTED, STANDARD_NO_DOC_TARGET, APPLY",
        "SELECTED, STANDARD_NO_DOC_TARGET, REVIEW",
        "RESERVE, STANDARD_NO_DOC_TARGET, REVIEW",
        "CONTRACTED, STANDARD_NO_DOC_TARGET, AFTER_HOUSING",
        "SUBMITTED, HOUSING_SEARCH, APPLY",
        "HOUSING_SELECTED, HOUSING_SEARCH, CONTRACT",
        "CONTRACTED, HOUSING_SEARCH, AFTER_HOUSING"
    })
    void statusDecidesTheCurrentStage(ApplicationStatus status, ApplicationFlow flow, DocumentStage expected) {
        assertThat(DocumentStageRule.findCurrentStage(status, flow)).isEqualTo(expected);
    }

    @Test
    void unknownFlowIsReadLikeDocumentsFirst() {
        assertThat(DocumentStageRule.findCurrentStage(ApplicationStatus.SELECTED, null))
            .isEqualTo(DocumentStage.CONTRACT);
    }

    @Test
    void winFirstSubmittedRecordSeesReviewDocumentsOnlyAsPreview() {
        DocumentStage current = DocumentStageRule.findCurrentStage(ApplicationStatus.SUBMITTED,
            ApplicationFlow.STANDARD_NO_DOC_TARGET);

        assertThat(current).isEqualTo(DocumentStage.APPLY);
        assertThat(DocumentStageRule.findNextStage(current, Set.of(DocumentStage.REVIEW, DocumentStage.CONTRACT)))
            .isEqualTo(DocumentStage.REVIEW);
    }

    @Test
    void nextStageSkipsStagesWithoutDocuments() {
        assertThat(DocumentStageRule.findNextStage(DocumentStage.APPLY, Set.of(DocumentStage.APPLY,
            DocumentStage.CONTRACT))).isEqualTo(DocumentStage.CONTRACT);
        assertThat(DocumentStageRule.findNextStage(DocumentStage.CONTRACT, Set.of(DocumentStage.APPLY,
            DocumentStage.CONTRACT))).isNull();
    }
}
