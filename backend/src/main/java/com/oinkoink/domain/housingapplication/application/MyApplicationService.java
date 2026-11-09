package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationDetailResponse.ManualNotice;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationDetailResponse.Submission;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationDetailResponse.Track;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationListResponse.Item;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationListResponse.NextSchedule;
import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationListResponse.PriorityCategory;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.NextScheduleRule;

/** 내 신청 목록(B2)과 신청 상세(B3). */
@Service
public class MyApplicationService {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm");

    private final ApplicationRecordQueryRepository cards;
    private final DocumentSubmissionQueryRepository submissions;
    private final ApplicationCardParts parts;
    private final Clock clock;

    MyApplicationService(ApplicationRecordQueryRepository cards, DocumentSubmissionQueryRepository submissions,
        ApplicationCardParts parts, Clock clock) {
        this.cards = cards;
        this.submissions = submissions;
        this.parts = parts;
        this.clock = clock;
    }

    /**
     * @param scope 없으면 진행 중·종료 전체
     * @param noticeId 서비스 공고 id. 없는 공고면 빈 목록이다
     */
    public MyApplicationListResponse findApplications(long memberId, @Nullable ApplicationScope scope,
        @Nullable String noticeId) {
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        LocalDate today = asOf.toLocalDate();
        return new MyApplicationListResponse(asOf, cards.findRecords(memberId, scope, noticeId).stream()
            .map(recorded -> toItem(memberId, recorded, today)).toList());
    }

    /** 본인 기록이 아니거나 숫자가 아닌 id도 없는 기록으로 답한다. */
    public MyApplicationDetailResponse getApplication(long memberId, String applicationId) {
        Long id = parseId(applicationId);
        RecordDetail recorded = id == null ? null : cards.findRecord(memberId, id).orElse(null);
        if (recorded == null) {
            throw new ApplicationNotFoundException(applicationId);
        }
        RecordSummary card = recorded.summary();
        ManualNotice manualNotice = card.noticeId() != null ? null
            : new ManualNotice(card.title(), card.agency(), recorded.manualUrl());
        Track track = card.trackId() == null ? null
            : new Track(card.trackId(), card.applicantType(), card.supplyClass());
        var submitted = submissions.findSubmissions(card.id()).stream()
            .map(fact -> new Submission(fact.stage(), fact.submittedOn(), fact.recordedAt())).toList();
        return new MyApplicationDetailResponse(applicationId, card.noticeId(), manualNotice, track,
            toPriorityCategory(recorded.answers()), recorded.answers(),
            recorded.completed() ? null : parts.findAssessment(memberId, card), parts.findNotice(card).flow(),
            recorded.completed(), card.status(), recorded.terminationReason(), recorded.statusRecordedAt(),
            submitted);
    }

    private Item toItem(long memberId, RecordDetail recorded, LocalDate today) {
        RecordSummary card = recorded.summary();
        var notice = parts.findNotice(card);
        boolean active = !recorded.completed();
        NextSchedule next = active
            ? NextScheduleRule.find(ApplicationStatus.valueOf(card.status()), card.trackId(), notice.schedule(), today)
                .map(MyApplicationService::toNextSchedule).orElse(null)
            : null;
        return new Item(Long.toString(card.id()), card.noticeId(), card.agency(), card.title(),
            notice.corrected(), notice.flow(), recorded.completed(), card.status(), recorded.terminationReason(),
            recorded.statusRecordedAt(), card.applicantType(), card.supplyClass(),
            toPriorityCategory(recorded.answers()),
            active ? parts.findAssessment(memberId, card) : null, next);
    }

    private static @Nullable PriorityCategory toPriorityCategory(@Nullable ApplicationAnswers answers) {
        if (answers == null) {
            return null;
        }
        var priority = answers.priorityCategory();
        return new PriorityCategory(priority.answerState().name(), priority.rank());
    }

    private static NextSchedule toNextSchedule(NextScheduleRule.NextSchedule schedule) {
        LocalTime time = schedule.time();
        return new NextSchedule(schedule.event(), schedule.point(), schedule.sourceLabel(), schedule.dateStatus(),
            schedule.date(), time == null ? null : time.format(TIME));
    }

    private static @Nullable Long parseId(String applicationId) {
        if (!applicationId.matches("[0-9]{1,18}")) {
            return null;
        }
        return Long.parseLong(applicationId);
    }
}
