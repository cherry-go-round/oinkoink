package com.oinkoink.domain.notice.schedule.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.notice.detail.application.exception.InvalidNoticeFilterException;
import com.oinkoink.domain.notice.schedule.application.dto.response.NoticeScheduleResponse;
import com.oinkoink.domain.notice.schedule.application.dto.response.NoticeScheduleResponse.Event;
import com.oinkoink.domain.notice.schedule.domain.ReceiptStatus;
import com.oinkoink.domain.notice.search.application.NoticeListQueryRepository;
import com.oinkoink.domain.notice.search.application.NoticeRegionOption;
import com.oinkoink.domain.notice.search.application.dto.request.NoticeSearchServiceRequest;
import com.oinkoink.domain.notice.search.application.dto.response.NoticeListResponse;
import com.oinkoink.domain.notice.search.domain.RecruitmentStatus;
import com.oinkoink.domain.notice.search.domain.RegionSelection;

@Service
@Transactional(readOnly = true)
public class NoticeScheduleService {
    private final NoticeListQueryRepository noticeListQueryRepository;
    private final NoticeQueryRepository noticeQueryRepository;
    private final ActiveApplicationNoticeQueryRepository activeNoticeQueryRepository;
    private final Clock clock;

    public NoticeScheduleService(NoticeListQueryRepository noticeListQueryRepository,
        NoticeQueryRepository noticeQueryRepository, ActiveApplicationNoticeQueryRepository activeNoticeQueryRepository,
        Clock clock) {
        this.noticeListQueryRepository = noticeListQueryRepository;
        this.noticeQueryRepository = noticeQueryRepository;
        this.activeNoticeQueryRepository = activeNoticeQueryRepository;
        this.clock = clock;
    }

    public NoticeScheduleResponse findSchedules(long memberId, LocalDate from, LocalDate to, List<String> regions) {
        return findSchedules(memberId, from, to, regions, false);
    }

    /**
     * @param includeOverlapping true면 조회 범위와 겹치는 기간의 시작·끝 점을 범위 밖이어도 원문 날짜로 낸다.
     *     한 달 달력(일정 탭)이 범위를 통째로 걸친 기간을 그리기 위해 쓴다(-324). 홈 주간 달력은 쓰지 않는다
     */
    public NoticeScheduleResponse findSchedules(long memberId, LocalDate from, LocalDate to, List<String> regions,
        boolean includeOverlapping) {
        if (to.isBefore(from) || ChronoUnit.DAYS.between(from, to) >= 31) {
            throw new InvalidNoticeFilterException();
        }
        Set<String> known = noticeListQueryRepository.findRegions().stream()
            .map(NoticeRegionOption::code).collect(Collectors.toSet());
        if (regions.size() > 284 || regions.stream().anyMatch(code -> !code.matches("[0-9]{5}")
            || !known.contains(code))) {
            throw new InvalidNoticeFilterException();
        }
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        Set<Long> mine = activeNoticeQueryRepository.findNoticeIds(memberId);
        List<Event> events = new ArrayList<>();
        for (var candidate : noticeListQueryRepository.findNotices(NoticeSearchServiceRequest.empty())) {
            var version = noticeQueryRepository.findCurrentVersion(candidate.noticeId()).orElse(null);
            if (version == null) {
                continue;
            }
            Integer revision = version.ruleRevision();
            if (revision == null) {
                continue;
            }
            boolean isMine = mine.contains(version.noticeId());
            var coverage = candidate.regionCoverage();
            boolean regionMatched = RegionSelection.matchesAny(regions,
                coverage.regions().stream().map(NoticeListResponse.Region::code).toList(), coverage.nationwide());
            var status = ReceiptStatus.calculate(candidate.recruitment().periods(), asOf.toLocalDateTime()).status();
            boolean general = regionMatched && !candidate.publication().canceled()
                && status != RecruitmentStatus.CLOSED;
            if (!isMine && !general) {
                continue;
            }
            String title = candidate.title().replaceFirst("^\\s*\\[정정공고]\\s*", "").strip();
            for (var item : noticeQueryRepository.findSchedule(version.noticeVersionId(), revision)) {
                if (isMine || "APPLY".equals(item.event())) {
                    events.addAll(toEvents(candidate.noticeId(), title, isMine, item, from, to, includeOverlapping));
                }
            }
        }
        var unique = new LinkedHashMap<String, Event>();
        events.forEach(event -> unique.put(event.eventId(), event));
        return new NoticeScheduleResponse(asOf, from, to, unique.values().stream()
            .sorted(Comparator.comparing(Event::date).thenComparing(Event::time,
                Comparator.nullsLast(Comparator.naturalOrder())).thenComparing(Event::eventId)).toList());
    }

    static List<Event> toEvents(String noticeId, String title, boolean mine, ScheduleItem item,
        LocalDate from, LocalDate to) {
        return toEvents(noticeId, title, mine, item, from, to, false);
    }

    static List<Event> toEvents(String noticeId, String title, boolean mine, ScheduleItem item,
        LocalDate from, LocalDate to, boolean includeOverlapping) {
        List<Event> events = new ArrayList<>();
        if (!"FIXED".equals(item.dateStatus())) {
            return events;
        }
        boolean period = item.startDate() != null && item.endDate() != null
            && (!item.startDate().equals(item.endDate())
                || !java.util.Objects.equals(item.startTime(), item.endTime()));
        LocalDate start = item.startDate();
        LocalDate end = item.endDate();
        if (period && includeOverlapping && start != null && end != null) {
            if (!end.isBefore(from) && !start.isAfter(to)) {
                addEvent(events, noticeId, title, mine, item, start, item.startTime(), "START", start, start);
                addEvent(events, noticeId, title, mine, item, end, item.endTime(), "END", end, end);
            }
            return events;
        }
        addEvent(events, noticeId, title, mine, item, item.startDate(), item.startTime(),
            period ? "START" : null, from, to);
        if (period || item.startDate() == null) {
            addEvent(events, noticeId, title, mine, item, item.endDate(), item.endTime(),
                period ? "END" : null, from, to);
        }
        return events;
    }

    private static void addEvent(List<Event> events, String noticeId, String title, boolean mine,
        ScheduleItem item, @Nullable LocalDate date, @Nullable LocalTime time, @Nullable String point,
        LocalDate from, LocalDate to) {
        if (date == null || date.isBefore(from) || date.isAfter(to)) {
            return;
        }
        String id = noticeId + ":" + item.scheduleItemId() + ":" + (point == null ? "DAY" : point);
        events.add(new Event(id, date, time == null ? null : time.format(DateTimeFormatter.ofPattern("HH:mm")),
            item.event(), point, item.sourceLabel(), noticeId, title, mine));
    }
}
