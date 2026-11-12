package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;

/**
 * 지금 신청 상태 다음에 볼 공고 일정 하나를 고른다(명세 B2 {@code nextSchedule}, -252 규칙).
 *
 * <p>상태마다 후보 일정 종류를 앞에서부터 보고, 아직 지나지 않은 첫 일정을 고른다. 날짜가 정해지지 않은 일정은 지나지 않은
 * 것으로 본다. 계약 완료와 완료한 기록은 다음 일정이 없다.
 */
public final class NextScheduleRule {
    private static final List<String> ALL_EVENTS = List.of("DOC_TARGET_ANNOUNCE", "DOC_SUBMIT", "WINNER_ANNOUNCE",
        "HOUSE_SEARCH_DEADLINE", "CONTRACT");
    private static final List<String> AFTER_SELECTION = List.of("HOUSE_SEARCH_DEADLINE", "CONTRACT");
    private static final Map<ApplicationStatus, List<String>> CANDIDATES = Map.of(
        ApplicationStatus.UNKNOWN, ALL_EVENTS,
        ApplicationStatus.SUBMITTED, List.of("DOC_TARGET_ANNOUNCE", "WINNER_ANNOUNCE"),
        ApplicationStatus.DOCUMENT_TARGET, List.of("DOC_SUBMIT", "WINNER_ANNOUNCE"),
        ApplicationStatus.SELECTED, AFTER_SELECTION,
        ApplicationStatus.RESERVE, AFTER_SELECTION,
        ApplicationStatus.HOUSING_SELECTED, AFTER_SELECTION,
        ApplicationStatus.CONTRACTED, List.of());

    private NextScheduleRule() {
    }

    /**
     * @param trackId 기록한 신청 구분. 없으면 공통 일정만 본다
     * @param schedule 공고 현재 버전의 일정 전체. 공고 기재 순서대로
     * @param today 오늘(KST)
     */
    public static Optional<NextSchedule> find(ApplicationStatus status, @Nullable String trackId,
        List<ScheduleEntry> schedule, LocalDate today) {
        return findUpcoming(findCandidateEvents(status), trackId, schedule, today);
    }

    /** 상태마다 보는 후보 일정 종류. 앞에 있는 것부터 본다. 계약 완료는 빈 목록이다. */
    public static List<String> findCandidateEvents(ApplicationStatus status) {
        return CANDIDATES.getOrDefault(status, List.of());
    }

    /**
     * 후보 일정 종류를 앞에서부터 보고, 아직 지나지 않은 첫 일정을 고른다. 다음 할 일(B17)이 제출 기록에 맞춰 후보를 바꿀 때
     * 쓴다. 후보가 같으면 {@link #find}와 같은 일정을 고른다.
     *
     * @param events 후보 일정 종류. 앞에 있을수록 먼저 본다
     * @param trackId 기록한 신청 구분. 없으면 공통 일정만 본다
     * @param schedule 공고 현재 버전의 일정 전체. 공고 기재 순서대로
     * @param today 오늘(KST)
     */
    public static Optional<NextSchedule> findUpcoming(List<String> events, @Nullable String trackId,
        List<ScheduleEntry> schedule, LocalDate today) {
        for (String event : events) {
            for (ScheduleEntry entry : schedule) {
                boolean applies = entry.trackId() == null || Objects.equals(entry.trackId(), trackId);
                if (entry.event().equals(event) && applies && !entry.passed(today)) {
                    return Optional.of(NextSchedule.of(entry));
                }
            }
        }
        return Optional.empty();
    }

    /**
     * 고른 일정의 표시 재료. 문장과 D-day는 FE가 만든다.
     *
     * @param point 기간 일정이면 END(끝 날짜를 보인다), 하루짜리면 null
     * @param date 확정 날짜가 아니면 null
     */
    public record NextSchedule(
        String event,
        @Nullable String point,
        String sourceLabel,
        String dateStatus,
        @Nullable LocalDate date,
        @Nullable LocalTime time) {

        /** 일정 한 건의 표시 재료. 기간 일정이면 끝 날짜를 보이고, 확정 날짜가 아니면 날짜·시각을 만들지 않는다. */
        public static NextSchedule of(ScheduleEntry entry) {
            if (!entry.fixed()) {
                return new NextSchedule(entry.event(), null, entry.sourceLabel(), entry.dateStatus(), null, null);
            }
            if (entry.period()) {
                return new NextSchedule(entry.event(), "END", entry.sourceLabel(), entry.dateStatus(),
                    entry.endDate(), entry.endTime());
            }
            boolean hasStart = entry.startDate() != null;
            return new NextSchedule(entry.event(), null, entry.sourceLabel(), entry.dateStatus(),
                hasStart ? entry.startDate() : entry.endDate(), hasStart ? entry.startTime() : entry.endTime());
        }
    }
}
