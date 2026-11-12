package com.oinkoink.domain.housingapplication.wishlist.domain;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

/**
 * 저장한 주택 카드에 보일 접수 일정 하나를 고른다(명세 F6 {@code nextSchedule}, -535 D6).
 *
 * <p>저장한 주택은 신청 구분과 무관해서 공고 공통 접수({@code APPLY}) 일정을 먼저 보고, 없으면 신청 구분별 접수 일정 중 날짜가
 * 가장 이른 것을 고른다. 지난 일정은 고르지 않고, 날짜가 정해지지 않은 일정은 지나지 않은 것으로 본다({@link NextScheduleRule}과
 * 같음). 접수가 모두 끝났으면 비어 있다.
 */
public final class SavedHouseScheduleRule {
    private static final String APPLY = "APPLY";

    private SavedHouseScheduleRule() {
    }

    /**
     * @param schedule 공고 현재 버전의 일정 전체. 공고 기재 순서대로
     * @param today 오늘(KST)
     */
    public static Optional<NextSchedule> find(List<ScheduleEntry> schedule, LocalDate today) {
        Optional<NextSchedule> common = NextScheduleRule.findUpcoming(List.of(APPLY), null, schedule, today);
        if (common.isPresent()) {
            return common;
        }
        return schedule.stream()
            .filter(entry -> entry.event().equals(APPLY) && entry.trackId() != null && !entry.passed(today))
            .map(NextSchedule::of)
            .min(Comparator.comparing(NextSchedule::date, Comparator.nullsLast(Comparator.naturalOrder())));
    }
}
