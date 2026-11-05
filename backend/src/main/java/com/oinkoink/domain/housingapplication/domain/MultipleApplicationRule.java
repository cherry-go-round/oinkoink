package com.oinkoink.domain.housingapplication.domain;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;

/** DUP-01~04. 현재 기록과 확인된 조항만 대조하며 기록·기관 신청 상태를 변경하지 않는다. */
public final class MultipleApplicationRule {
    private static final DateTimeFormatter MONTH_DAY = DateTimeFormatter.ofPattern("MM.dd");

    private MultipleApplicationRule() {
    }

    public enum Label { CURRENT_RESTRICTION, FUTURE_IMPACT, STATUS_CHECK }

    /** 화면 statusFlow와 달리 신청 시 서류와 당첨 먼저를 구분한다. UNKNOWN을 추측으로 보충하지 않는다. */
    public enum Procedure { DOCS_FIRST, DOCS_AT_APPLY, WIN_FIRST, UNKNOWN }

    /** 제출일을 몰라도 제출 사실은 유효하다. noticeId가 null이면 직접 입력 기록이다. */
    public record Record(@Nullable String noticeId, String title, String productKey,
        ApplicationStatus status, boolean completed, @Nullable String terminationReason, boolean submitted) { }

    /** 날짜는 확정된 날짜만 전달한다. 미정·개별 안내·시작점 충돌은 null이다. */
    public record Restriction(Set<String> codes, List<String> productKeys, boolean validated,
        boolean conflict, @Nullable LocalDate announcement, @Nullable LocalDate waitlistEnd,
        List<String> evidenceClauseIds, boolean documentEndRelease, boolean regionalScope) {
        public Restriction(Set<String> codes, List<String> productKeys, boolean validated,
            boolean conflict, @Nullable LocalDate announcement, @Nullable LocalDate waitlistEnd,
            List<String> evidenceClauseIds) {
            this(codes, productKeys, validated, conflict, announcement, waitlistEnd, evidenceClauseIds, false, false);
        }
    }

    /** 근거는 새 공고가 아닌 기존 신청 공고의 조항이다. 빈 결과는 제한 없음의 확정이 아니다. */
    public record Guidance(String restrictionCode, Label label, String message, String sourceNoticeId,
        List<String> evidenceClauseIds) { }

    public static List<Guidance> review(Record record, Procedure procedure, Restriction restriction,
        String targetProductKey, LocalDate today) {
        String noticeId = record.noticeId();
        if (noticeId == null || record.completed() || record.terminationReason() != null
            || record.status() == ApplicationStatus.CONTRACTED || !restriction.validated()
            || restriction.evidenceClauseIds().isEmpty() || !matchesProduct(record, restriction, targetProductKey)) {
            return List.of();
        }
        String code = activeCode(record, procedure, restriction.codes());
        if (code == null) {
            return List.of();
        }
        boolean hold = code.equals("RESERVE_HOLD");
        LocalDate end = hold ? restriction.waitlistEnd() : restriction.announcement();
        if (end != null && today.isAfter(end)) {
            String message = hold ? "예비자 지위가 끝났을 수 있어요 · 상태 등록"
                : restriction.documentEndRelease() ? "서류제출 기간이 끝났을 수 있어요 · 상태 등록"
                    : "발표가 났을 수 있어요 · 결과 등록";
            return List.of(new Guidance(code, Label.STATUS_CHECK, withRegionNotice(message, restriction), noticeId,
                restriction.evidenceClauseIds()));
        }
        if (record.status() == ApplicationStatus.UNKNOWN) {
            return List.of(new Guidance(code, Label.STATUS_CHECK, withRegionNotice(
                record.title() + "에 서류를 냈거나 예비·당첨 상태라면 신청이 제한될 수 있어요 · 상태 등록하기", restriction),
                noticeId, restriction.evidenceClauseIds()));
        }
        boolean future = !hold && !record.submitted() && procedure != Procedure.DOCS_AT_APPLY;
        String event = restriction.documentEndRelease() ? "서류제출 종료" : "발표";
        String until = hold ? "계약하거나 지위가 끝날 때까지"
            : (end == null ? event + " 때까지" : MONTH_DAY.format(end) + " " + event + "까지");
        String message;
        if (restriction.conflict() || restriction.regionalScope()) {
            message = record.title() + (future ? "에 서류를 내면 " : " 공고 규정에 따라 ")
                + until + " 이 공고의 신청이 제한될 수 있어요";
        } else if (future) {
            message = record.title() + "에 서류를 내면 " + until + " 이 공고는 신청할 수 없게 돼요";
        } else {
            message = record.title() + " 때문에 " + until + " 이 공고는 신청할 수 없어요";
        }
        Label label = future ? Label.FUTURE_IMPACT
            : restriction.regionalScope() ? Label.STATUS_CHECK : Label.CURRENT_RESTRICTION;
        return List.of(new Guidance(code, label, withRegionNotice(message, restriction),
            noticeId, restriction.evidenceClauseIds()));
    }

    private static String withRegionNotice(String message, Restriction restriction) {
        return restriction.regionalScope() ? message + " · 적용 지역을 확인해 주세요" : message;
    }

    private static boolean matchesProduct(Record record, Restriction restriction, String target) {
        return restriction.productKeys().isEmpty() ? record.productKey().equals(target)
            : restriction.productKeys().contains(target);
    }

    private static @Nullable String activeCode(Record record, Procedure procedure, Set<String> codes) {
        if (record.status() == ApplicationStatus.RESERVE || record.status() == ApplicationStatus.SELECTED) {
            return codes.contains("RESERVE_HOLD") ? "RESERVE_HOLD" : null;
        }
        if (record.status() == ApplicationStatus.UNKNOWN) {
            return codes.contains("DOC_SUBMITTED") ? "DOC_SUBMITTED"
                : codes.contains("RESERVE_HOLD") ? "RESERVE_HOLD" : null;
        }
        boolean documents = record.status() == ApplicationStatus.DOCUMENT_TARGET
            || record.status() == ApplicationStatus.SUBMITTED && procedure == Procedure.DOCS_AT_APPLY;
        return documents && codes.contains("DOC_SUBMITTED") ? "DOC_SUBMITTED" : null;
    }
}
