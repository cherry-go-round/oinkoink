package com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.LinkedNoticeService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.LinkedNoticeService.LinkedNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.ConfirmationPreferenceQueryRepository.HiddenConfirmation;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Item;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Option;
import com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response.StatusConfirmationResponse.Schedule;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationAnswer;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationHide;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationKey;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationRule.Situation;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.StatusConfirmationRule.StatusConfirmation;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.schedule.NextScheduleRule.NextSchedule;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.ConfirmationPreferenceDao;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.NoticeVersion;

/**
 * 지난 공고 일정의 상태 확인 건(07-5, B18)과 숨김 저장(B19, -313). 확인 건은 저장하지 않고 조회할 때마다
 * {@link StatusConfirmationRule}로 계산한다. 답은 FE가 B4·B5로 저장하며, 저장 뒤 다시 부르면 그 건은 빠진다.
 */
@Service
public class StatusConfirmationService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");

    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final DocumentSubmissionQueryRepository submissionQueryRepository;
    private final ConfirmationPreferenceQueryRepository preferenceQueryRepository;
    private final ConfirmationPreferenceDao preferenceWriter;
    private final Clock clock;

    public StatusConfirmationService(ApplicationRecordQueryRepository recordQueryRepository,
        LinkedNoticeService linkedNoticeService, DocumentSubmissionQueryRepository submissionQueryRepository,
        ConfirmationPreferenceQueryRepository preferenceQueryRepository,
        ConfirmationPreferenceDao preferenceWriter, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.submissionQueryRepository = submissionQueryRepository;
        this.preferenceQueryRepository = preferenceQueryRepository;
        this.preferenceWriter = preferenceWriter;
        this.clock = clock;
    }

    /**
     * 진행 중 기록마다 확인 건을 찾고 숨긴 건을 뺀다. 직접 입력·취소된 공고·공개한 분석이 없는 공고는 일정이 없어 확인 건이 없다.
     */
    @Transactional(readOnly = true)
    public StatusConfirmationResponse findConfirmations(long memberId) {
        OffsetDateTime asOf = OffsetDateTime.now(clock);
        LocalDate today = asOf.toLocalDate();
        Set<HiddenConfirmation> hidden = preferenceQueryRepository.findHiddenConfirmations(memberId, today);

        List<Item> items = new ArrayList<>();
        for (RecordSummary summary : recordQueryRepository.findActiveSummaries(memberId)) {
            LinkedNotice notice = linkedNoticeService.findNotice(summary);
            NoticeVersion version = notice.version();
            if (version == null || "CANCELLED".equals(version.postStatus())) {
                continue;
            }
            ApplicationFlow flow = notice.decideFlow();
            Situation situation = new Situation(
                ApplicationStatus.valueOf(summary.status()),
                flow,
                summary.trackId(),
                hasReviewSubmission(summary.id()),
                notice.schedule());
            StatusConfirmationRule.find(situation, today)
                .filter(found -> !hidden.contains(new HiddenConfirmation(summary.id(), found.key().value())))
                .ifPresent(found -> items.add(toItem(summary, version, flow, found)));
        }
        items.sort(Comparator.comparing((Item item) -> item.schedule().date(),
                Comparator.nullsLast(Comparator.<LocalDate>naturalOrder()))
            .thenComparing(item -> Long.parseLong(item.applicationId())));
        return new StatusConfirmationResponse(asOf, List.copyOf(items));
    }

    /**
     * 확인 건 하나를 숨긴다(B19). 지금 목록에 없는 키도 확인 건 표에 있는 모양이면 저장한다.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다(B3과 같음)
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException
     *     확인 건 표에 없는 키
     */
    @Transactional
    public void hideConfirmation(long memberId, String applicationId, String confirmationKey, ConfirmationHide hide) {
        long id = getOwnedApplicationId(memberId, applicationId);
        StatusConfirmationKey key = StatusConfirmationKey.parse(confirmationKey);
        preferenceWriter.hide(id, key.value(), hide, LocalDate.now(clock));
    }

    private boolean hasReviewSubmission(long applicationId) {
        return submissionQueryRepository.findSubmissions(applicationId).stream()
            .anyMatch(submission -> SubmissionStage.REVIEW.name().equals(submission.stage()));
    }

    private long getOwnedApplicationId(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        long id = Long.parseLong(applicationId);
        if (recordQueryRepository.findRecord(memberId, id).isEmpty()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return id;
    }

    private static Item toItem(RecordSummary summary, NoticeVersion version, @Nullable ApplicationFlow flow,
        StatusConfirmation found) {
        NextSchedule schedule = found.schedule();
        return new Item(
            found.key().value(),
            Long.toString(summary.id()),
            version.serviceNoticeId(),
            summary.title(),
            summary.status(),
            flow == null ? null : flow.name(),
            new Schedule(schedule.event(), schedule.sourceLabel(), schedule.point(), schedule.date(), schedule.time()),
            found.answers().stream().map(StatusConfirmationService::toOption).toList());
    }

    private static Option toOption(ConfirmationAnswer answer) {
        var reason = answer.terminationReason();
        var stage = answer.stage();
        return new Option(
            answer.name(),
            answer.save().name(),
            answer.status(),
            reason == null ? null : reason.name(),
            stage == null ? null : stage.name());
    }
}
