package com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;

/** DUP-01~04. 현재 기록과 확인된 조항만 대조하며 기록·기관 신청 상태를 변경하지 않는다. */
public final class MultipleApplicationRule {
    /** 기록 하나와 조항으로 신청을 막는 제한(188). 공고 상세의 이미 신청한 공고 처리가 이 둘에만 걸린다. */
    private static final Set<String> APPLY_RESTRICTION_CODES = Set.of("DOC_SUBMITTED", "RESERVE_HOLD");

    private MultipleApplicationRule() {
    }

    public enum Label { CURRENT_RESTRICTION, FUTURE_IMPACT, STATUS_CHECK }

    /**
     * 문장의 종류. 실제 문장은 화면 문맥에 따라 FE가 만든다. ALREADY_APPLIED_MAY_NOT_COUNT는 공고 상세(B14)에서 그 공고에
     * 이미 진행 중 기록이 있을 때만 쓴다.
     */
    public enum Wording { WILL_RESTRICT, MAY_RESTRICT, RESTRICTED, MAY_BE_RESTRICTED, STATUS_UNKNOWN, RESULT_CHECK,
        RESERVE_MAY_BE_REPLACED, RESERVE_ONE_OF_TWO, RESERVE_FUTURE_MAY_BE_REPLACED,
        RESERVE_FUTURE_ONE_OF_TWO, MOVE_IN_WILL_CLEAR, MOVE_IN_MAY_CLEAR, ALREADY_APPLIED_MAY_NOT_COUNT }

    /** 제한이 풀리는 시점의 기준. STATUS_END는 계약 또는 예비자 지위 종료다. */
    public enum ReleaseEvent { ANNOUNCEMENT, DOC_SUBMIT_END, STATUS_END, APPLICATION_RECORD_END }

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

    /**
     * 근거는 조항을 소유한 공고다. 빈 결과는 제한 없음의 확정이 아니다.
     * 예비 지위 교체·입주에 따른 명부 제외 안내는 상대 공고를 채운다.
     * 입주 명부 제외 안내만 상대 기록의 상태(당첨·계약 완료)를 채운다. 그 밖의 안내는 null이다.
     */
    public record Guidance(
        String restrictionCode,
        Label label,
        Wording wording,
        ReleaseEvent releaseEvent,
        @Nullable LocalDate releaseDate,
        boolean regionCheckRequired,
        String sourceNoticeId,
        String sourceNoticeName,
        List<String> evidenceClauseIds,
        @Nullable String counterpartNoticeId,
        @Nullable String counterpartNoticeName,
        @Nullable ApplicationStatus counterpartStatus,
        @Nullable String recordNoticeId,
        @Nullable String recordNoticeName,
        @Nullable ApplicationStatus recordStatus,
        @Nullable LocalDate recordNoticeDate,
        @Nullable FutureReserveImpact futureReserveImpact) {
        public Guidance(String restrictionCode, Label label, Wording wording, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, String sourceNoticeId,
            String sourceNoticeName, List<String> evidenceClauseIds) {
            this(restrictionCode, label, wording, releaseEvent, releaseDate, regionCheckRequired, sourceNoticeId,
                sourceNoticeName, evidenceClauseIds, null, null, null, null, null, null, null, null);
        }

        public Guidance(String restrictionCode, Label label, Wording wording, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, String sourceNoticeId,
            String sourceNoticeName, List<String> evidenceClauseIds, @Nullable String counterpartNoticeId,
            @Nullable String counterpartNoticeName) {
            this(restrictionCode, label, wording, releaseEvent, releaseDate, regionCheckRequired, sourceNoticeId,
                sourceNoticeName, evidenceClauseIds, counterpartNoticeId, counterpartNoticeName, null,
                null, null, null, null, null);
        }

        public Guidance(String restrictionCode, Label label, Wording wording, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, String sourceNoticeId,
            String sourceNoticeName, List<String> evidenceClauseIds, @Nullable String recordNoticeId,
            @Nullable String recordNoticeName, @Nullable ApplicationStatus recordStatus,
            @Nullable LocalDate recordNoticeDate) {
            this(restrictionCode, label, wording, releaseEvent, releaseDate, regionCheckRequired, sourceNoticeId,
                sourceNoticeName, evidenceClauseIds, null, null, null, recordNoticeId, recordNoticeName,
                recordStatus, recordNoticeDate, null);
        }

        public Guidance(String restrictionCode, Label label, Wording wording, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, String sourceNoticeId,
            String sourceNoticeName, List<String> evidenceClauseIds, @Nullable String counterpartNoticeId,
            @Nullable String counterpartNoticeName, @Nullable ApplicationStatus counterpartStatus) {
            this(restrictionCode, label, wording, releaseEvent, releaseDate, regionCheckRequired, sourceNoticeId,
                sourceNoticeName, evidenceClauseIds, counterpartNoticeId, counterpartNoticeName,
                counterpartStatus, null, null, null, null, null);
        }

        private Guidance withPhrase(Label newLabel, Wording newWording) {
            return new Guidance(restrictionCode, newLabel, newWording, releaseEvent, releaseDate, regionCheckRequired,
                sourceNoticeId, sourceNoticeName, evidenceClauseIds, counterpartNoticeId, counterpartNoticeName,
                counterpartStatus, recordNoticeId, recordNoticeName, recordStatus, recordNoticeDate,
                futureReserveImpact);
        }
    }

    /** 공고 상세의 조건부 예비 영향. 순서를 알 수 없으면 두 값이 모두 null이다. */
    public record FutureReserveImpact(@Nullable String affectedNoticeId, @Nullable String affectedNoticeName) { }

    private record Phrase(Label label, Wording wording) { }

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
        LocalDate releaseDate = hold ? restriction.waitlistEnd() : restriction.announcement();
        ReleaseEvent releaseEvent = hold ? ReleaseEvent.STATUS_END
            : restriction.documentEndRelease() ? ReleaseEvent.DOC_SUBMIT_END : ReleaseEvent.ANNOUNCEMENT;
        Phrase phrase = choosePhrase(record, procedure, restriction, hold, releaseDate, today);
        return List.of(new Guidance(
            code,
            phrase.label(),
            phrase.wording(),
            releaseEvent,
            releaseDate,
            restriction.regionalScope(),
            noticeId,
            record.title(),
            restriction.evidenceClauseIds()));
    }

    /**
     * 공고 상세(B14)에서 보는 공고에 이미 진행 중 기록이 있을 때 DOC_SUBMITTED·RESERVE_HOLD 안내를 고친다.
     * 앱에는 실제 신청일이 없어 어느 쪽을 먼저 신청했는지 알 수 없다.
     * 아직 서류를 내지 않은 앞으로 영향은 이 공고 신청이 먼저인 게 분명하고 원문에 처리가 없어 안내하지 않는다(DUP 결정 47).
     * 이미 걸린 제한은 「신청할 수 없어요」로 단정하지 않고 상태 확인으로 바꾼다. 상태 모름·날짜 경과와 다른 제한은 그대로다.
     */
    public static Optional<Guidance> reviewForAppliedNotice(Guidance guidance) {
        if (!APPLY_RESTRICTION_CODES.contains(guidance.restrictionCode())) {
            return Optional.of(guidance);
        }
        return switch (guidance.wording()) {
            case WILL_RESTRICT, MAY_RESTRICT -> Optional.empty();
            case RESTRICTED, MAY_BE_RESTRICTED ->
                Optional.of(guidance.withPhrase(Label.STATUS_CHECK, Wording.ALREADY_APPLIED_MAY_NOT_COUNT));
            default -> Optional.of(guidance);
        };
    }

    /** 날짜 경과가 상태 모름보다 먼저다. 지역 범위는 비교하지 않으므로 현재 제한을 단정하지 않고 상태 확인으로 둔다. */
    private static Phrase choosePhrase(Record record, Procedure procedure, Restriction restriction, boolean hold,
        @Nullable LocalDate releaseDate, LocalDate today) {
        if (releaseDate != null && today.isAfter(releaseDate)) {
            return new Phrase(Label.STATUS_CHECK, Wording.RESULT_CHECK);
        }
        if (record.status() == ApplicationStatus.UNKNOWN) {
            return new Phrase(Label.STATUS_CHECK, Wording.STATUS_UNKNOWN);
        }
        boolean future = !hold && !record.submitted() && procedure != Procedure.DOCS_AT_APPLY;
        boolean possible = restriction.conflict() || restriction.regionalScope();
        if (future) {
            return new Phrase(Label.FUTURE_IMPACT, possible ? Wording.MAY_RESTRICT : Wording.WILL_RESTRICT);
        }
        return new Phrase(restriction.regionalScope() ? Label.STATUS_CHECK : Label.CURRENT_RESTRICTION,
            possible ? Wording.MAY_BE_RESTRICTED : Wording.RESTRICTED);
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
