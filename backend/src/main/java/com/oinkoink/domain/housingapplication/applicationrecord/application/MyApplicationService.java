package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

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
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.NoticeTask;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.Situation;
import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository.NoticeAction;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;

/**
 * 내 신청 목록(B2)과 신청 상세(B3). 카드의 주택(-535)은 등록 때 적어 둔 실제 신청 대상을 지금 차수로 바꿔 내린다.
 *
 * <p>B2 카드의 다음 할 일 안내 코드(-837)는 B17과 같은 {@link NextTaskRule}로 정한다. 제출 기록·공고 행동은 목록 전체를
 * 한 번에 읽는다.
 */
@Service
public class MyApplicationService {
    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final DocumentSubmissionQueryRepository submissionQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final RecordAssessmentService recordAssessmentService;
    private final ApplicationTargetQueryRepository targetQueryRepository;
    private final CurrentHousesService currentHousesService;
    private final NoticeActionQueryRepository noticeActionQueryRepository;
    private final Clock clock;

    MyApplicationService(ApplicationRecordQueryRepository recordQueryRepository,
        DocumentSubmissionQueryRepository submissionQueryRepository,
        LinkedNoticeService linkedNoticeService, RecordAssessmentService recordAssessmentService,
        ApplicationTargetQueryRepository targetQueryRepository, CurrentHousesService currentHousesService,
        NoticeActionQueryRepository noticeActionQueryRepository, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.submissionQueryRepository = submissionQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.recordAssessmentService = recordAssessmentService;
        this.targetQueryRepository = targetQueryRepository;
        this.currentHousesService = currentHousesService;
        this.noticeActionQueryRepository = noticeActionQueryRepository;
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
        List<ListedRecord> listed = records.stream()
            .map(recorded -> new ListedRecord(recorded, linkedNoticeService.findNotice(recorded.summary())))
            .toList();
        GuideMaterial material = findGuideMaterial(listed);
        return new MyApplicationListResponse(asOf, listed.stream()
            .map(record -> toItem(memberId, record, targets.get(record.recorded().summary().id()), material, today))
            .toList());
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
    private Item toItem(long memberId, ListedRecord record, @Nullable AppliedHouse target, GuideMaterial material,
        LocalDate today) {
        RecordDetail recorded = record.recorded();
        RecordSummary summary = recorded.summary();
        LinkedNotice notice = record.notice();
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
            decideGuide(record, material, today), findHouse(notice, target).orElse(null));
    }

    /** 진행 중 기록의 심사 단계 제출 기록과, 그 기록이 연결한 공고의 공고 행동을 한 번씩 읽는다. 종료 기록은 읽지 않는다. */
    private GuideMaterial findGuideMaterial(List<ListedRecord> listed) {
        List<ListedRecord> active = listed.stream().filter(record -> !record.recorded().completed()).toList();
        Set<Long> reviewSubmitted = active.isEmpty() ? Set.of()
            : submissionQueryRepository.findSubmittedIds(
                active.stream().map(record -> record.recorded().summary().id()).toList(),
                DocumentStage.REVIEW.name());
        Map<Long, Integer> revisions = active.stream()
            .map(record -> record.notice().version())
            .filter(MyApplicationService::guidesNotice)
            .collect(Collectors.toMap(NoticeVersion::noticeVersionId, NoticeVersion::ruleRevision,
                (first, _) -> first));
        return new GuideMaterial(reviewSubmitted, noticeActionQueryRepository.findActions(revisions));
    }

    /**
     * B17({@code NextTaskService})과 같은 재료로 안내 코드를 정한다. 취소한 공고나 공개한 분석이 없는 공고는 일정·공고
     * 행동 없이 정한다. 공고 행동의 기한 일정은 안내 코드에 쓰이지 않아 연결하지 않는다.
     */
    private static String decideGuide(ListedRecord record, GuideMaterial material, LocalDate today) {
        RecordSummary summary = record.recorded().summary();
        LinkedNotice notice = record.notice();
        NoticeVersion version = notice.version();
        boolean guided = guidesNotice(version);
        List<NoticeTask> tasks = version == null || !guided ? List.of()
            : material.actions().getOrDefault(version.noticeVersionId(), List.of()).stream()
                .map(MyApplicationService::toNoticeTask).toList();
        Situation situation = new Situation(
            ApplicationStatus.valueOf(summary.status()),
            record.recorded().completed(),
            notice.decideFlow(),
            summary.trackId(),
            material.reviewSubmitted().contains(summary.id()),
            guided ? notice.schedule() : List.of(),
            tasks);
        return NextTaskRule.decide(situation, today).guide().name();
    }

    /** 공고의 일정·공고 행동을 안내하는지. 공고 미연결·공개한 분석 없음·취소면 안내하지 않는다(B17과 같음). */
    private static boolean guidesNotice(@Nullable NoticeVersion version) {
        return version != null && version.ruleRevision() != null && !"CANCELLED".equals(version.postStatus());
    }

    private static NoticeTask toNoticeTask(NoticeAction action) {
        return new NoticeTask(action.actionId(), action.actionKind(), action.trackId(), action.sourceLabel(),
            action.methodText(), null, action.validation().status(), action.validation().failureReasons());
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

    /** 목록의 기록 하나와 연결한 공고. 공고는 기록마다 한 번만 읽는다. */
    private record ListedRecord(RecordDetail recorded, LinkedNotice notice) {
    }

    /**
     * @param reviewSubmitted 심사 단계 제출 기록이 있는 신청 기록 id
     * @param actions 내부 공고 버전 키 → 공고 행동
     */
    private record GuideMaterial(Set<Long> reviewSubmitted, Map<Long, List<NoticeAction>> actions) {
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
