package com.oinkoink.domain.housingapplication.applicationrecord.application.schedule;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.PreparationScheduleResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.PreparationScheduleResponse.Event;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.SchedulePoint;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;

@Service
@Transactional(readOnly = true)
public class PreparationScheduleService {
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final NoticeQueryRepository noticeQueryRepository;
    private final Clock clock;

    public PreparationScheduleService(ApplicationRecordQueryRepository recordQueryRepository,
        NoticeQueryRepository noticeQueryRepository, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.noticeQueryRepository = noticeQueryRepository;
        this.clock = clock;
    }

    public PreparationScheduleResponse findSchedules(long memberId, LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("조회 날짜 범위를 확인해 주세요.");
        }
        var events = new LinkedHashMap<String, Event>();
        for (var card : recordQueryRepository.findActiveSummaries(memberId)) {
            String noticeId = card.noticeId();
            if (noticeId == null) {
                continue;
            }
            var version = noticeQueryRepository.findCurrentVersion(noticeId).orElse(null);
            if (version == null || "CANCELLED".equals(version.postStatus())) {
                continue;
            }
            Integer revision = version.ruleRevision();
            if (revision == null) {
                continue;
            }
            String noticeTitle = card.title().replaceFirst("^\\s*\\[정정공고]\\s*", "").strip();
            String applicationId = String.valueOf(card.id());
            for (var item : noticeQueryRepository.findSchedule(version.noticeVersionId(), revision)) {
                if (item.trackId() != null && !item.trackId().equals(card.trackId())) {
                    continue;
                }
                for (var point : SchedulePoint.findPoints(item.dateStatus(), item.startDate(), item.startTime(),
                    item.endDate(), item.endTime(), from, to)) {
                    String id = "NOTICE:" + noticeId + ":" + item.scheduleItemId() + ":"
                        + (point.point() == null ? "DAY" : point.point());
                    events.putIfAbsent(id, new Event(id, point.date(), point.time(), "NOTICE", item.event(),
                        item.sourceLabel(), noticeId, noticeTitle, applicationId, point.point(), false));
                }
            }
        }
        return new PreparationScheduleResponse(OffsetDateTime.now(clock), from, to, events.values().stream()
            .sorted(Comparator.comparing(Event::date).thenComparing(Event::time,
                Comparator.nullsLast(Comparator.naturalOrder())).thenComparing(Event::eventId)).toList());
    }
}
