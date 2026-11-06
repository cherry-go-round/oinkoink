package com.oinkoink.domain.preparation.domain;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;

/**
 * 서류 요건의 발급 기준. 공고에 없는 값은 null로 두고 경고하지 않는다.
 *
 * <p>신청일·제출일은 기록에 없는 날짜라, 그 기준의 기간은 오늘까지 지난 날수로 판단한다.
 *
 * @param anchor 기준 사건. {@code NOTICE_DATE}·{@code APPLY_DATE}·{@code SUBMIT_DATE}
 * @param windowKind 기간 종류. {@code AFTER}·{@code WITHIN_DAYS}
 * @param days {@code WITHIN_DAYS}의 일수
 * @param noticeReferenceDate 정정이 밝힌 기준일, 없으면 확정된 공고일. 둘 다 없으면 null
 */
public record IssueCriteria(
    @Nullable String anchor,
    @Nullable String windowKind,
    @Nullable Integer days,
    @Nullable LocalDate noticeReferenceDate) {

    private static final Set<String> USER_DATE_ANCHORS = Set.of("APPLY_DATE", "SUBMIT_DATE");

    public List<IssuedOnWarning> findWarnings(@Nullable LocalDate issuedOn, LocalDate today) {
        if (issuedOn == null) {
            return List.of();
        }
        if (isBeforeNoticeReferenceDate(issuedOn)) {
            return List.of(IssuedOnWarning.ISSUED_BEFORE_NOTICE_DATE);
        }
        if (isWindowExceeded(issuedOn, today)) {
            return List.of(IssuedOnWarning.ISSUE_WINDOW_EXCEEDED);
        }
        return List.of();
    }

    private boolean isBeforeNoticeReferenceDate(LocalDate issuedOn) {
        return "NOTICE_DATE".equals(anchor) && "AFTER".equals(windowKind)
            && noticeReferenceDate != null && issuedOn.isBefore(noticeReferenceDate);
    }

    private boolean isWindowExceeded(LocalDate issuedOn, LocalDate today) {
        return anchor != null && USER_DATE_ANCHORS.contains(anchor) && "WITHIN_DAYS".equals(windowKind)
            && days != null && ChronoUnit.DAYS.between(issuedOn, today) > days;
    }
}
