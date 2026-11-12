package com.oinkoink.domain.housingapplication.applicationrecord.application.status;

import java.time.Clock;
import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter;
import com.oinkoink.domain.housingapplication.applicationrecord.application.HousingApplicationRecordService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.LinkedNoticeService;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.ApplicationStatusWriter.StatusFact;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.ApplicationStatusWriter.StatusUpdate;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TargetStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.application.status.dto.request.StatusChangeServiceRequest.TerminationReasonInput;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.HousingApplicationRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.StatusChange;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.StatusNotInFlowException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;
import com.oinkoink.domain.member.member.application.MemberInputVersionService;

/**
 * 신청 상태 변경(B4)과 제출 기록·제출 취소(B5·B6). 등록·수정·삭제({@link HousingApplicationRecordService})와 달리 상태와
 * 제출 사실만 다룬다. 판정·중복 대조를 돌리지 않고, 값이 실제로 바뀔 때만 회원 입력 버전을 올린다. 바꿀 수 있는지는 신청 기록
 * 루트({@link HousingApplicationRecord})가 정한다.
 *
 * <p>종료는 {@code CLOSED} 상태로 저장하지 않는다(-375/ADR 0008). 진행 상태는 마지막 값을 두고 {@code is_completed}와
 * 종료 사유로 종료를 표현한다. 계약 완료 종료는 {@code CONTRACTED}를 두고 사유를 비운다.
 */
@Service
public class HousingApplicationStatusService {

    private final ApplicationRecordWriter recordWriter;
    private final LinkedNoticeService linkedNoticeService;
    private final ApplicationStatusWriter writer;
    private final MemberInputVersionService inputVersionService;
    private final Clock clock;

    HousingApplicationStatusService(ApplicationRecordWriter recordWriter, LinkedNoticeService linkedNoticeService,
        ApplicationStatusWriter writer, MemberInputVersionService inputVersionService, Clock clock) {
        this.recordWriter = recordWriter;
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
        HousingApplicationRecord record = getRecord(memberId, applicationId);
        StatusChange change = request.status() == TargetStatus.CLOSED
            ? close(record, request.terminationReason())
            : changeProgress(record, request);
        if (!change.changed()) {
            return;
        }
        writer.updateStatus(record.id(), new StatusUpdate(change.status().name(), change.completed(),
            name(change.terminationReason()), change.entersSelection() ? fact(change.status()) : null,
            change.entersContract() ? fact(change.status()) : null));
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
        HousingApplicationRecord record = getRecord(memberId, applicationId);
        record.verifyOpen();
        if (writer.insertSubmission(record.id(), stage)) {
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
        HousingApplicationRecord record = getRecord(memberId, applicationId);
        record.verifyOpen();
        if (writer.deleteSubmission(record.id(), stage)) {
            inputVersionService.increaseInputVersion(memberId);
        }
    }

    /** 종료 지시를 루트의 종료·계약 완료 종료로 옮긴다. 사유가 없는지는 루트가 본다. */
    private static StatusChange close(HousingApplicationRecord record, @Nullable TerminationReasonInput reason) {
        if (reason == TerminationReasonInput.CONTRACT_COMPLETED) {
            return record.closeAsContracted();
        }
        return record.close(reason == null ? null : TerminationReason.valueOf(reason.name()));
    }

    /**
     * 진행 상태 요청에는 종료 사유를 받지 않는다. 직접 입력이거나 공급 틀을 몰라 절차가 없으면 진행 상태를 모두 받는다(명세 「위
     * 상태 전부」, 물색형일 수도 있다).
     */
    private StatusChange changeProgress(HousingApplicationRecord record, StatusChangeServiceRequest request) {
        if (request.terminationReason() != null) {
            throw new InvalidApplicationRecordException("진행 상태에는 종료 사유를 보내지 않습니다.");
        }
        ApplicationFlow flow = linkedNoticeService.findNotice(record.noticeId()).decideFlow();
        return record.changeStatus(ApplicationStatus.valueOf(request.status().name()), flow);
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음). */
    private HousingApplicationRecord getRecord(long memberId, String applicationId) {
        if (!applicationId.matches("[0-9]{1,18}")) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return recordWriter.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId))
            .record();
    }

    private StatusFact fact(ApplicationStatus status) {
        return new StatusFact(status.name(), OffsetDateTime.now(clock));
    }

    private static @Nullable String name(@Nullable TerminationReason reason) {
        return reason == null ? null : reason.name();
    }
}
