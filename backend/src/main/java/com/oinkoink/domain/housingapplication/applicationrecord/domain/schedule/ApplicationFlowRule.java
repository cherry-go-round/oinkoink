package com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;

/**
 * 공고의 공급 틀과 일정으로 신청 흐름을 정한다(명세 「Reference · 신청 관리 코드」의 「정하는 규칙」).
 *
 * <p>절차를 모르면 {@link ApplicationFlow#STANDARD}로 둔다. 없는 선택지가 하나 더 보이는 쪽이 있는 상태를 못 고르는
 * 쪽보다 낫기 때문이다.
 */
public final class ApplicationFlowRule {
    private static final Set<String> STANDARD_FRAMES = Set.of("COMPLEX", "UNIT");

    private ApplicationFlowRule() {
    }

    /**
     * @param supplyFrame 공급 틀 COMPLEX·UNIT·SEARCH. 미매핑이면 null
     * @param schedule 공고 현재 버전의 일정 전체. 공고 기재 순서대로
     * @return 공급 틀을 모르면 null
     */
    public static @Nullable ApplicationFlow decide(@Nullable String supplyFrame, List<ScheduleEntry> schedule) {
        if ("SEARCH".equals(supplyFrame)) {
            return ApplicationFlow.HOUSING_SEARCH;
        }
        if (supplyFrame == null || !STANDARD_FRAMES.contains(supplyFrame)) {
            return null;
        }
        if (schedule.isEmpty() || hasDocumentTargetAnnouncement(schedule)
            || submitsDocumentsBeforeWinner(schedule)) {
            return ApplicationFlow.STANDARD;
        }
        return ApplicationFlow.STANDARD_NO_DOC_TARGET;
    }

    private static boolean hasDocumentTargetAnnouncement(List<ScheduleEntry> schedule) {
        return schedule.stream().anyMatch(entry -> entry.event().equals("DOC_TARGET_ANNOUNCE"));
    }

    /** 두 일정이 모두 확정 날짜면 시작 날짜로, 아니면 공고 기재 순서로 비교한다. */
    private static boolean submitsDocumentsBeforeWinner(List<ScheduleEntry> schedule) {
        int submit = indexOf(schedule, "DOC_SUBMIT");
        int winner = indexOf(schedule, "WINNER_ANNOUNCE");
        if (submit < 0 || winner < 0) {
            return false;
        }
        LocalDate submitDate = fixedStart(schedule.get(submit));
        LocalDate winnerDate = fixedStart(schedule.get(winner));
        if (submitDate != null && winnerDate != null) {
            return submitDate.isBefore(winnerDate);
        }
        return submit < winner;
    }

    private static int indexOf(List<ScheduleEntry> schedule, String event) {
        for (int i = 0; i < schedule.size(); i++) {
            if (schedule.get(i).event().equals(event)) {
                return i;
            }
        }
        return -1;
    }

    private static @Nullable LocalDate fixedStart(ScheduleEntry entry) {
        return entry.fixed() ? entry.startDate() : null;
    }
}
