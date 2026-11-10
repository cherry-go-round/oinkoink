package com.oinkoink.domain.housingapplication.application;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.ApplicationStatusWriter.StatusFact;
import com.oinkoink.domain.housingapplication.application.ApplicationStatusWriter.StatusUpdate;
import com.oinkoink.domain.housingapplication.application.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.application.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.application.dto.request.StatusChangeServiceRequest.TerminationReasonInput;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.application.exception.StatusNotInFlowException;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.domain.TerminationReason;
import com.oinkoink.domain.member.application.MemberInputVersionService;

/**
 * 신청 상태 변경(B4)과 제출 기록·제출 취소(B5·B6). 등록·수정·삭제({@link HousingApplicationRecordService})와 달리 상태와
 * 제출 사실만 다룬다. 판정·중복 대조를 돌리지 않고, 값이 실제로 바뀔 때만 회원 입력 버전을 올린다.
 *
 * <p>종료는 {@code CLOSED} 상태로 저장하지 않는다(-375/ADR 0008). 진행 상태는 마지막 값을 두고 {@code is_completed}와
 * 종료 사유로 종료를 표현한다. 계약 완료 종료는 {@code CONTRACTED}를 두고 사유를 비운다.
 */
@Service
public class HousingApplicationStatusService {

    private static final Set<ApplicationStatus> SELECTION_STATUSES = Set.of(ApplicationStatus.SELECTED,
        ApplicationStatus.RESERVE, ApplicationStatus.HOUSING_SELECTED);

    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final LinkedNoticeService linkedNoticeService;
    private final ApplicationStatusWriter writer;
    private final MemberInputVersionService inputVersionService;
    private final Clock clock;

    HousingApplicationStatusService(ApplicationRecordQueryRepository recordQueryRepository,
        LinkedNoticeService linkedNoticeService,
        ApplicationStatusWriter writer, MemberInputVersionService inputVersionService, Clock clock) {
        this.recordQueryRepository = recordQueryRepository;
        this.linkedNoticeService = linkedNoticeService;
        this.writer = writer;
        this.inputVersionService = inputVersionService;
        this.clock = clock;
    }

    /**
     * 진행 상태를 바꾸거나 종료 목록으로 옮긴다(B4). 중간 단계를 건너뛸 수 있고 종료 기록도 받는다. 같은 값이면 저장하지 않고
     * 성공으로 답한다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws InvalidApplicationRecordException {@code CLOSED}인데 사유가 없거나, 진행 상태인데 사유를 보냄
     * @throws StatusNotInFlowException 그 공고 절차에 없는 상태이거나 {@code CONTRACTED}가 아닌데 계약 완료 종료
     */
    @Transactional
    public void changeStatus(long memberId, String applicationId, StatusChangeServiceRequest request) {
        RecordDetail recorded = getRecord(memberId, applicationId);
        RecordSummary summary = recorded.summary();
        ApplicationStatus current = ApplicationStatus.valueOf(summary.status());
        Target target = resolveTarget(applicationId, summary, current, request);

        boolean changed = target.status() != current || target.completed() != recorded.completed()
            || !Objects.equals(target.terminationReason(), recorded.terminationReason());
        if (!changed) {
            return;
        }

        boolean enteredStatus = target.status() != current;
        StatusFact selectionFact = enteredStatus && SELECTION_STATUSES.contains(target.status())
            ? fact(target.status()) : null;
        StatusFact contractFact = enteredStatus && target.status() == ApplicationStatus.CONTRACTED
            ? fact(target.status()) : null;
        writer.updateStatus(summary.id(), new StatusUpdate(target.status().name(), target.completed(),
            target.terminationReason(), selectionFact, contractFact));
        inputVersionService.increaseInputVersion(memberId);
    }

    /**
     * 「제출했어요」를 기록한다(B5). 이미 있으면 그대로 성공이고 입력 버전을 올리지 않는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws ApplicationClosedException 종료 목록 기록
     */
    @Transactional
    public void recordSubmission(long memberId, String applicationId, SubmissionStage stage) {
        RecordDetail recorded = getActiveRecord(memberId, applicationId);
        if (writer.insertSubmission(recorded.summary().id(), stage)) {
            inputVersionService.increaseInputVersion(memberId);
        }
    }

    /**
     * 제출 기록을 되돌린다(B6). 기록이 없어도 성공이고 입력 버전을 올리지 않는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws ApplicationClosedException 종료 목록 기록
     */
    @Transactional
    public void cancelSubmission(long memberId, String applicationId, SubmissionStage stage) {
        RecordDetail recorded = getActiveRecord(memberId, applicationId);
        if (writer.deleteSubmission(recorded.summary().id(), stage)) {
            inputVersionService.increaseInputVersion(memberId);
        }
    }

    /** 저장할 진행 상태·완료 여부·종료 사유를 정한다. */
    private Target resolveTarget(String applicationId, RecordSummary summary, ApplicationStatus current,
        StatusChangeServiceRequest request) {
        TerminationReasonInput reason = request.terminationReason();
        if (request.status() == TargetStatus.CLOSED) {
            if (reason == null) {
                throw new InvalidApplicationRecordException("종료는 사유가 필요합니다.");
            }
            if (reason == TerminationReasonInput.CONTRACT_COMPLETED) {
                if (current != ApplicationStatus.CONTRACTED) {
                    throw new StatusNotInFlowException(applicationId);
                }
                return new Target(ApplicationStatus.CONTRACTED, true, null);
            }
            return new Target(current, true, TerminationReason.valueOf(reason.name()).name());
        }
        if (reason != null) {
            throw new InvalidApplicationRecordException("진행 상태에는 종료 사유를 보내지 않습니다.");
        }
        ApplicationStatus status = ApplicationStatus.valueOf(request.status().name());
        // 직접 입력이거나 공급 틀을 몰라 절차가 없으면 진행 상태를 모두 받는다(명세 「위 상태 전부」, 물색형일 수도 있다).
        ApplicationFlow flow = linkedNoticeService.findNotice(summary).decideFlow();
        if (flow != null && !flow.allows(status)) {
            throw new StatusNotInFlowException(applicationId);
        }
        return new Target(status, false, null);
    }

    private RecordDetail getActiveRecord(long memberId, String applicationId) {
        RecordDetail recorded = getRecord(memberId, applicationId);
        if (recorded.completed()) {
            throw new ApplicationClosedException(applicationId);
        }
        return recorded;
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음). */
    private RecordDetail getRecord(long memberId, String applicationId) {
        if (!applicationId.matches("[0-9]{1,18}")) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return recordQueryRepository.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    private StatusFact fact(ApplicationStatus status) {
        return new StatusFact(status.name(), OffsetDateTime.now(clock));
    }

    private record Target(ApplicationStatus status, boolean completed, @Nullable String terminationReason) {
    }
}
