package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.LinkedNoticeService.LinkedNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse.ManualNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse.Submission;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationDetailResponse.Track;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.House;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.PriorityCategory;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;

/** 내 신청 목록(B2)과 신청 상세(B3). 카드의 주택(-535)은 등록 때 적어 둔 실제 신청 대상을 지금 차수로 바꿔 내린다. */
@Service
public class MyApplicationService {
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final DocumentSubmissionQueryRepository submissionQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final RecordAssessmentService recordAssessmentService;
    private final ApplicationTargetQueryRepository targetQueryRepository;
    private final CurrentHousesService currentHousesService;
    private final Clock clock;

    MyApplicationService(ApplicationRecordQueryRepository recordQueryRepository,
        DocumentSubmissionQueryRepository submissionQueryRepository,
        LinkedNoticeService linkedNoticeService, RecordAssessmentService recordAssessmentService,
        ApplicationTargetQueryRepository targetQueryRepository, CurrentHousesService currentHousesService,
        Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.submissionQueryRepository = submissionQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.recordAssessmentService = recordAssessmentService;
        this.targetQueryRepository = targetQueryRepository;
        this.currentHousesService = currentHousesService;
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
        List<RecordDetail> records = recordQueryRepository.findRecords(memberId, scope, noticeId);
        Map<Long, AppliedHouse> targets = targetQueryRepository.findActualTargets(memberId,
            records.stream().map(recorded -> recorded.summary().id()).toList());
        return new MyApplicationListResponse(asOf, records.stream()
            .map(recorded -> toItem(memberId, recorded, targets.get(recorded.summary().id()), today)).toList());
    }

    /** 본인 기록이 아니거나 숫자가 아닌 id도 없는 기록으로 답한다. */
    public MyApplicationDetailResponse getApplication(long memberId, String applicationId) {
        Long id = parseId(applicationId);
        RecordDetail recorded = id == null ? null : recordQueryRepository.findRecord(memberId, id).orElse(null);
        if (recorded == null) {
            throw new ApplicationNotFoundException(applicationId);
        }
        RecordSummary summary = recorded.summary();
        ManualNotice manualNotice = summary.noticeId() != null ? null
            : new ManualNotice(summary.title(), summary.agency(), recorded.manualUrl());
        Track track = summary.trackId() == null ? null
            : new Track(summary.trackId(), summary.applicantType(), summary.supplyClass());
        var submitted = submissionQueryRepository.findSubmissions(summary.id()).stream()
            .map(fact -> new Submission(fact.stage(), fact.submittedOn(), fact.recordedAt())).toList();
        LinkedNotice notice = linkedNoticeService.findNotice(summary);
        AppliedHouse target = targetQueryRepository.findActualTarget(memberId, summary.id()).orElse(null);
        return new MyApplicationDetailResponse(applicationId, summary.noticeId(), manualNotice, track,
            toPriorityCategory(recorded.answers()), recorded.answers(),
            recorded.completed() ? null : recordAssessmentService.findAssessment(memberId, summary),
            notice.flow(),
            recorded.completed(), summary.status(), recorded.terminationReason(), recorded.statusRecordedAt(),
            submitted, findHouse(notice, target).orElse(null));
    }

    /**
     * @param target 등록 때 적어 둔 실제 신청 대상. 없으면 null
     */
    private Item toItem(long memberId, RecordDetail recorded, @Nullable AppliedHouse target, LocalDate today) {
        RecordSummary summary = recorded.summary();
        LinkedNotice notice = linkedNoticeService.findNotice(summary);
        boolean active = !recorded.completed();
        NextSchedule next = active
            ? NextScheduleRule.find(ApplicationStatus.valueOf(summary.status()), summary.trackId(), notice.schedule(),
                today)
                .map(NextSchedule::of).orElse(null)
            : null;
        return new Item(Long.toString(summary.id()), summary.noticeId(), summary.agency(), summary.title(),
            notice.corrected(), notice.flow(), recorded.completed(), summary.status(), recorded.terminationReason(),
            recorded.statusRecordedAt(), summary.applicantType(), summary.supplyClass(),
            toPriorityCategory(recorded.answers()),
            active ? recordAssessmentService.findAssessment(memberId, summary) : null, next,
            findHouse(notice, target).orElse(null));
    }

    /** 적어 둔 실제 신청 대상을 지금 차수의 주택으로 바꾼다(찜 F1과 같은 기준). 공고 미연결이거나 지금 공고에 없으면 비어 있다 */
    private Optional<House> findHouse(LinkedNotice notice, @Nullable AppliedHouse target) {
        NoticeVersion version = notice.version();
        if (target == null || version == null) {
            return Optional.empty();
        }
        return currentHousesService.getCurrentHouses(version, null).findHouse(target)
            .map(house -> new House(house.recruitUnitId(), house.houseType()));
    }

    private static @Nullable PriorityCategory toPriorityCategory(@Nullable ApplicationAnswers answers) {
        if (answers == null) {
            return null;
        }
        var priority = answers.priorityCategory();
        return new PriorityCategory(priority.answerState().name(), priority.rank());
    }

    private static @Nullable Long parseId(String applicationId) {
        if (!applicationId.matches("[0-9]{1,18}")) {
            return null;
        }
        return Long.parseLong(applicationId);
    }
}
