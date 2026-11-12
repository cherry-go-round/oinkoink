package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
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
    private static final Map<String, String> USER_DATE_LABELS = Map.of("APPLY_DATE", "신청일", "SUBMIT_DATE", "제출일");
    private static final String AFTER = "AFTER";
    private static final String WITHIN_DAYS = "WITHIN_DAYS";
    private static final String MISSING_GUIDE = "발급 기준일 공고 미기재 — 공급기관 확인 필요";
    private static final DateTimeFormatter GUIDE_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");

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

    /**
     * 발급 기준 상세(10-1)의 안내. 공고일 기준은 날짜로 바꾸고, 신청일·제출일 기준은 기록에 없는 날짜라 문구로만 준다.
     * 기준을 공고에서 찾지 못했으면 날짜를 만들지 않고 미기재로 답한다.
     */
    public IssueGuide describe() {
        if ("NOTICE_DATE".equals(anchor) && noticeReferenceDate != null) {
            String date = noticeReferenceDate.format(GUIDE_DATE);
            if (AFTER.equals(windowKind)) {
                return new IssueGuide(noticeReferenceDate, date + " 이후 발급분", false);
            }
            if (WITHIN_DAYS.equals(windowKind) && days != null) {
                return new IssueGuide(null, "공고일(" + date + ") 기준 " + days + "일 이내 발급분", false);
            }
        }
        String event = USER_DATE_LABELS.get(anchor == null ? "" : anchor);
        if (event != null && AFTER.equals(windowKind)) {
            return new IssueGuide(null, event + " 이후 발급분", false);
        }
        if (event != null && WITHIN_DAYS.equals(windowKind) && days != null) {
            return new IssueGuide(null, event + " 기준 " + days + "일 이내 발급분", false);
        }
        return new IssueGuide(null, MISSING_GUIDE, true);
    }

    /**
     * @param issuedFrom 이날 이후 발급분이어야 한다. 공고일 기준 「이후」일 때만 있다
     * @param text 화면에 그대로 보일 문구
     * @param missing 공고에서 발급 기준을 찾지 못해 공급기관에 확인해야 하는지
     */
    public record IssueGuide(@Nullable LocalDate issuedFrom, String text, boolean missing) {
    }

    private boolean isBeforeNoticeReferenceDate(LocalDate issuedOn) {
        return "NOTICE_DATE".equals(anchor) && AFTER.equals(windowKind)
            && noticeReferenceDate != null && issuedOn.isBefore(noticeReferenceDate);
    }

    private boolean isWindowExceeded(LocalDate issuedOn, LocalDate today) {
        return anchor != null && USER_DATE_ANCHORS.contains(anchor) && WITHIN_DAYS.equals(windowKind)
            && days != null && ChronoUnit.DAYS.between(issuedOn, today) > days;
    }
}
