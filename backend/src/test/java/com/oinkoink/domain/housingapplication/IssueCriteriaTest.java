package com.oinkoink.domain.housingapplication;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria.IssueGuide;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssuedOnWarning;

class IssueCriteriaTest {
    private static final LocalDate NOTICE_DATE = LocalDate.of(2026, 10, 2);
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 6);
    private static final IssueCriteria AFTER_NOTICE = new IssueCriteria("NOTICE_DATE", "AFTER", null, NOTICE_DATE);
    private static final IssueCriteria WITHIN_14_DAYS = new IssueCriteria("APPLY_DATE", "WITHIN_DAYS", 14, null);

    @Test
    void issuedBeforeNoticeDateIsWarnedButNoticeDateItselfIsNot() {
        assertThat(AFTER_NOTICE.findWarnings(NOTICE_DATE.minusDays(1), TODAY))
            .containsExactly(IssuedOnWarning.ISSUED_BEFORE_NOTICE_DATE);
        assertThat(AFTER_NOTICE.findWarnings(NOTICE_DATE, TODAY)).isEmpty();
    }

    @Test
    void windowExceededIsWarnedOnlyAfterTheLastDay() {
        assertThat(WITHIN_14_DAYS.findWarnings(TODAY.minusDays(14), TODAY)).isEmpty();
        assertThat(WITHIN_14_DAYS.findWarnings(TODAY.minusDays(15), TODAY))
            .containsExactly(IssuedOnWarning.ISSUE_WINDOW_EXCEEDED);
    }

    @Test
    void submitDateWindowUsesTheNoticeDays() {
        IssueCriteria within30Days = new IssueCriteria("SUBMIT_DATE", "WITHIN_DAYS", 30, null);

        assertThat(within30Days.findWarnings(TODAY.minusDays(30), TODAY)).isEmpty();
        assertThat(within30Days.findWarnings(TODAY.minusDays(31), TODAY))
            .containsExactly(IssuedOnWarning.ISSUE_WINDOW_EXCEEDED);
    }

    @Test
    void missingValuesProduceNoWarning() {
        LocalDate old = LocalDate.of(2020, 1, 1);

        assertThat(AFTER_NOTICE.findWarnings(null, TODAY)).isEmpty();
        assertThat(new IssueCriteria(null, null, null, null).findWarnings(old, TODAY)).isEmpty();
        assertThat(new IssueCriteria("NOTICE_DATE", "AFTER", null, null).findWarnings(old, TODAY)).isEmpty();
        assertThat(new IssueCriteria("APPLY_DATE", "AFTER", null, NOTICE_DATE).findWarnings(old, TODAY)).isEmpty();
    }

    @Test
    void noticeDateAnchorBecomesADate() {
        assertThat(AFTER_NOTICE.describe())
            .isEqualTo(new IssueGuide(NOTICE_DATE, "2026.10.02 이후 발급분", false));
        assertThat(new IssueCriteria("NOTICE_DATE", "WITHIN_DAYS", 30, NOTICE_DATE).describe())
            .isEqualTo(new IssueGuide(null, "공고일(2026.10.02) 기준 30일 이내 발급분", false));
    }

    @Test
    void applyAndSubmitDatesStayAsWords() {
        assertThat(WITHIN_14_DAYS.describe()).isEqualTo(new IssueGuide(null, "신청일 기준 14일 이내 발급분", false));
        assertThat(new IssueCriteria("SUBMIT_DATE", "AFTER", null, NOTICE_DATE).describe())
            .isEqualTo(new IssueGuide(null, "제출일 이후 발급분", false));
    }

    @Test
    void missingCriteriaMakesNoDate() {
        IssueGuide missing = new IssueGuide(null, "발급 기준일 공고 미기재 — 공급기관 확인 필요", true);

        assertThat(new IssueCriteria(null, null, null, NOTICE_DATE).describe()).isEqualTo(missing);
        assertThat(new IssueCriteria("NOTICE_DATE", "AFTER", null, null).describe()).isEqualTo(missing);
        assertThat(new IssueCriteria("APPLY_DATE", "WITHIN_DAYS", null, null).describe()).isEqualTo(missing);
    }
}
