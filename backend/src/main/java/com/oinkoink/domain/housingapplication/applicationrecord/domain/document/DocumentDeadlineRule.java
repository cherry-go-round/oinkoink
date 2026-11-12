package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;

/**
 * 서류 단계의 제출 마감 일정을 고른다(-382). 날짜를 만들지 않고 공고 일정의 표시 재료를 그대로 쓴다. D-day는 FE가 만든다.
 *
 * <p>지난 일정도 고른다. 마감이 지났다는 사실도 카드에 필요하기 때문이다(B17 {@code due}는 지나지 않은 일정만 고른다).
 */
public final class DocumentDeadlineRule {
    /** 단계마다 마감으로 보는 공고 일정 종류. 입주 후 단계는 공고 일정이 없다. */
    private static final Map<DocumentStage, String> DEADLINE_EVENTS = Map.of(
        DocumentStage.APPLY, "APPLY",
        DocumentStage.REVIEW, "DOC_SUBMIT",
        DocumentStage.CONTRACT, "CONTRACT");

    private DocumentDeadlineRule() {
    }

    /**
     * 기록한 신청 구분의 일정을 먼저, 없으면 공통 일정을 고른다. 같은 범위 안에서는 공고 기재 순서의 첫 일정이다.
     *
     * @param trackId 기록한 신청 구분. 없으면 공통 일정만 본다
     * @param schedule 공고 현재 버전의 일정 전체. 공고 기재 순서대로
     * @return 그 단계에 마감 일정이 없으면 빈 값
     */
    public static Optional<NextSchedule> findDeadline(DocumentStage stage, @Nullable String trackId,
        List<ScheduleEntry> schedule) {
        String event = DEADLINE_EVENTS.get(stage);
        if (event == null) {
            return Optional.empty();
        }
        List<ScheduleEntry> candidates = schedule.stream()
            .filter(entry -> entry.event().equals(event))
            .toList();
        Optional<ScheduleEntry> trackEntry = trackId == null ? Optional.empty()
            : candidates.stream().filter(entry -> Objects.equals(entry.trackId(), trackId)).findFirst();
        return trackEntry
            .or(() -> candidates.stream().filter(entry -> entry.trackId() == null).findFirst())
            .map(NextSchedule::of);
    }
}
