package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ApplicationFlowTest {
    @Test
    void eachFlowAcceptsItsOwnStatusesAndSharedEndpoints() {
        assertThat(ApplicationFlow.STANDARD.allows(ApplicationStatus.DOCUMENT_TARGET)).isTrue();
        assertThat(ApplicationFlow.STANDARD.allows(ApplicationStatus.HOUSING_SELECTED)).isFalse();
        assertThat(ApplicationFlow.STANDARD_NO_DOC_TARGET.allows(ApplicationStatus.DOCUMENT_TARGET)).isFalse();
        assertThat(ApplicationFlow.STANDARD_NO_DOC_TARGET.allows(ApplicationStatus.RESERVE)).isTrue();
        assertThat(ApplicationFlow.HOUSING_SEARCH.allows(ApplicationStatus.HOUSING_SELECTED)).isTrue();
        assertThat(ApplicationFlow.HOUSING_SEARCH.allows(ApplicationStatus.DOCUMENT_TARGET)).isFalse();
        for (var flow : ApplicationFlow.values()) {
            assertThat(flow.allows(ApplicationStatus.UNKNOWN)).isTrue();
            assertThat(flow.allows(ApplicationStatus.SUBMITTED)).isTrue();
            assertThat(flow.allows(ApplicationStatus.CONTRACTED)).isTrue();
        }
    }
}
