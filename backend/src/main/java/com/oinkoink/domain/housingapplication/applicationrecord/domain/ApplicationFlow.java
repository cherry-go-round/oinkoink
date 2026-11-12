package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import java.util.Set;

/** 공고 절차별 신청 상태 선택 규칙. 기존 기록의 읽기와는 구별한다. */
public enum ApplicationFlow {
    STANDARD(Set.of(ApplicationStatus.UNKNOWN, ApplicationStatus.SUBMITTED,
        ApplicationStatus.DOCUMENT_TARGET, ApplicationStatus.SELECTED, ApplicationStatus.RESERVE,
        ApplicationStatus.CONTRACTED)),
    /** 단지형·호별형 중 당첨 발표가 서류 제출보다 앞선 공고. 「서류제출 대상」 단계가 없다. */
    STANDARD_NO_DOC_TARGET(Set.of(ApplicationStatus.UNKNOWN, ApplicationStatus.SUBMITTED,
        ApplicationStatus.SELECTED, ApplicationStatus.RESERVE, ApplicationStatus.CONTRACTED)),
    HOUSING_SEARCH(Set.of(ApplicationStatus.UNKNOWN, ApplicationStatus.SUBMITTED,
        ApplicationStatus.HOUSING_SELECTED, ApplicationStatus.CONTRACTED));

    private final Set<ApplicationStatus> allowedStatuses;

    ApplicationFlow(Set<ApplicationStatus> allowedStatuses) {
        this.allowedStatuses = allowedStatuses;
    }

    public Set<ApplicationStatus> allowedStatuses() {
        return allowedStatuses;
    }

    public boolean allows(ApplicationStatus status) {
        return allowedStatuses.contains(status);
    }
}
