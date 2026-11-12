package com.oinkoink.domain.housingapplication.applicationrecord.application.schedule;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse.Due;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse.Task;
import com.oinkoink.domain.housingapplication.applicationrecord.application.schedule.dto.response.NextTaskResponse.TaskDue;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.NextTasks;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.NoticeTask;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.PlannedTask;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextTaskRule.Situation;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.ScheduleEntry;
import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeActionQueryRepository.NoticeAction;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.ScheduleItem;

/**
 * 신청 기록 하나의 다음 할 일(B17, -243). 신청 기록·제출 기록·공고 현재 버전의 일정과 공고 행동을 읽어 {@link NextTaskRule}에
 * 넘긴다. 읽기만 하며 상태를 바꾸지 않는다.
 *
 * <p>전체 일정은 따로 내리지 않는다. 07-6은 공고 일정 A16을 그대로 쓴다.
 */
@Service
@Transactional(readOnly = true)
public class NextTaskService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");

    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final DocumentSubmissionQueryRepository submissionQueryRepository;
    private final NoticeQueryRepository noticeQueryRepository;
    private final NoticeActionQueryRepository noticeActionQueryRepository;
    private final Clock clock;

    public NextTaskService(ApplicationRecordQueryRepository recordQueryRepository,
        DocumentSubmissionQueryRepository submissionQueryRepository, NoticeQueryRepository noticeQueryRepository,
        NoticeActionQueryRepository noticeActionQueryRepository, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.submissionQueryRepository = submissionQueryRepository;
        this.noticeQueryRepository = noticeQueryRepository;
        this.noticeActionQueryRepository = noticeActionQueryRepository;
        this.clock = clock;
    }

    /**
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다(B3과 같음)
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     */
    public NextTaskResponse getNextTasks(long memberId, String applicationId) {
        RecordDetail recorded = getRecord(memberId, applicationId);
        RecordSummary card = recorded.summary();
        OffsetDateTime asOf = OffsetDateTime.now(clock);

        NoticeMaterial notice = findNotice(card);
        boolean reviewSubmitted = submissionQueryRepository.findSubmissions(card.id()).stream()
            .anyMatch(submission -> DocumentStage.REVIEW.name().equals(submission.stage()));
        Situation situation = new Situation(
            ApplicationStatus.valueOf(card.status()),
            recorded.completed(),
            notice.flow(),
            card.trackId(),
            reviewSubmitted,
            notice.schedule(),
            notice.tasks());
        NextTasks next = NextTaskRule.decide(situation, asOf.toLocalDate());

        ApplicationFlow flow = notice.flow();
        NextSchedule due = next.due();
        return new NextTaskResponse(
            asOf,
            applicationId,
            card.noticeId() != null,
            card.status(),
            flow == null ? null : flow.name(),
            next.guide().name(),
            due == null ? null : new Due(due.event(), due.point(), due.sourceLabel(), due.dateStatus(), due.date(),
                due.time()),
            next.trackNeeded(),
            arrangeTasks(next.tasks()));
    }

    /**
     * 연결한 공고의 현재 버전에서 일정과 공고 행동을 읽는다. 신청 흐름은 B3과 같이 공고가 취소돼도 정하지만, 취소한 공고의
     * 일정·행동은 안내하지 않는다(-254 달력과 같은 기준). 공개한 분석이 없으면 일정·행동이 없다.
     */
    private NoticeMaterial findNotice(RecordSummary card) {
        NoticeVersion version = card.noticeId() == null ? null
            : noticeQueryRepository.findCurrentVersion(card.noticeId()).orElse(null);
        if (version == null) {
            return new NoticeMaterial(null, List.of(), List.of());
        }
        Integer revision = version.ruleRevision();
        List<ScheduleItem> items = revision == null ? List.of()
            : noticeQueryRepository.findSchedule(version.noticeVersionId(), revision);
        List<ScheduleEntry> schedule = items.stream().map(NextTaskService::toEntry).toList();
        ApplicationFlow flow = ApplicationFlowRule.decide(version.supplyFrame(), schedule);
        if (revision == null || "CANCELLED".equals(version.postStatus())) {
            return new NoticeMaterial(flow, List.of(), List.of());
        }
        Map<String, ScheduleEntry> scheduleById = items.stream()
            .collect(Collectors.toMap(ScheduleItem::scheduleItemId, NextTaskService::toEntry));
        List<NoticeTask> tasks = noticeActionQueryRepository.findActions(version.noticeVersionId(), revision).stream()
            .map(action -> toNoticeTask(action, scheduleById))
            .toList();
        return new NoticeMaterial(flow, schedule, tasks);
    }

    /** 지금 할 공고 행동 → 그 밖의 공고 행동. FE는 첫 항목을 「바로 다음 할 일」로 쓴다. */
    private static List<Task> arrangeTasks(List<PlannedTask> noticeTasks) {
        List<Task> tasks = new ArrayList<>();
        noticeTasks.stream().filter(PlannedTask::current).map(NextTaskService::toTask).forEach(tasks::add);
        noticeTasks.stream().filter(task -> !task.current()).map(NextTaskService::toTask).forEach(tasks::add);
        return List.copyOf(tasks);
    }

    private static Task toTask(PlannedTask task) {
        NextSchedule due = task.due();
        DocumentStage stage = task.documentStage();
        return new Task(
            "NOTICE:" + task.actionId(),
            "NOTICE",
            task.actionKind(),
            task.title(),
            task.methodText(),
            due == null ? null : new TaskDue(due.dateStatus(), due.point(), due.date(), due.time()),
            task.verified(),
            stage == null ? null : stage.name(),
            task.current(),
            task.completed());
    }

    private static NoticeTask toNoticeTask(NoticeAction action, Map<String, ScheduleEntry> scheduleById) {
        String deadlineId = action.deadlineScheduleItemId();
        return new NoticeTask(
            action.actionId(),
            action.actionKind(),
            action.trackId(),
            action.sourceLabel(),
            action.methodText(),
            deadlineId == null ? null : scheduleById.get(deadlineId),
            action.validation().status(),
            action.validation().failureReasons());
    }

    private static ScheduleEntry toEntry(ScheduleItem item) {
        return new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(), item.startTime(),
            item.endDate(), item.endTime(), item.sourceLabel());
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음). */
    private RecordDetail getRecord(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return recordQueryRepository.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    /**
     * @param flow 공고 절차. 직접 입력이거나 공급 틀을 모르면 null
     * @param schedule 안내할 일정. 공고 미연결·취소이거나 공개한 분석이 없으면 빈 목록
     * @param tasks 안내할 공고 행동. 빈 목록이 되는 경우는 {@code schedule}과 같다
     */
    private record NoticeMaterial(@Nullable ApplicationFlow flow, List<ScheduleEntry> schedule,
        List<NoticeTask> tasks) {
    }
}
