package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import java.util.Set;

import org.jspecify.annotations.Nullable;

/**
 * 신청 기록 애그리거트의 루트({@code housing_application_record}). 기록의 상태·종료와 자식(제출 기록, 서류 체크)을 바꿀 수
 * 있는지 판단한다. 저장은 하지 않는다. 판단한 결과를 서비스가 Writer로 저장한다.
 *
 * <p>서류 체크 행은 많을 수 있어 싣지 않는다. 체크를 저장해도 되는지만 이 객체가 판단하고, 한 요건·대상자의 현재 항목 하나와
 * 재분석 재연결은 저장 SQL과 DB 인덱스가 지킨다.
 *
 * @param noticeId 공고 연결 기록의 서비스 공고 id. 직접 입력 기록이면 null
 * @param manualNotice 직접 입력 기록의 공고. 공고 연결 기록이면 null
 * @param completed 종료 목록 기록인가. 종료는 {@code CLOSED} 상태로 두지 않는다(ADR 0008)
 * @param terminationReason 종료 사유. 진행 중이거나 계약 완료 종료면 null
 * @param submittedStages 제출 기록이 있는 단계({@code document_submission_fact})
 */
public record HousingApplicationRecord(
    long id,
    @Nullable String noticeId,
    @Nullable ManualNotice manualNotice,
    ApplicationStatus status,
    boolean completed,
    @Nullable TerminationReason terminationReason,
    Set<SubmissionStage> submittedStages) {

    public HousingApplicationRecord {
        submittedStages = Set.copyOf(submittedStages);
    }

    /**
     * 진행 상태를 바꾼다(B4). 중간 단계를 건너뛸 수 있고 종료 기록도 진행 상태로 되돌린다.
     *
     * @param flow 공고 절차. 직접 입력이거나 공급 틀을 몰라 정할 수 없으면 null이고 진행 상태를 모두 받는다
     * @throws StatusNotInFlowException 그 공고 절차에 없는 상태
     */
    public StatusChange changeStatus(ApplicationStatus target, @Nullable ApplicationFlow flow) {
        if (flow != null && !flow.allows(target)) {
            throw new StatusNotInFlowException(Long.toString(id));
        }
        return decide(target, false, null);
    }

    /**
     * 종료 목록으로 옮긴다(B4). 진행 상태는 마지막 값을 둔다.
     *
     * @throws InvalidApplicationRecordException 사유가 없음
     */
    public StatusChange close(@Nullable TerminationReason reason) {
        if (reason == null) {
            throw new InvalidApplicationRecordException("종료는 사유가 필요합니다.");
        }
        return decide(status, true, reason);
    }

    /**
     * 계약 완료로 종료한다(B4). 사유는 두지 않는다.
     *
     * @throws StatusNotInFlowException 지금 상태가 {@code CONTRACTED}가 아님
     */
    public StatusChange closeAsContracted() {
        if (status != ApplicationStatus.CONTRACTED) {
            throw new StatusNotInFlowException(Long.toString(id));
        }
        return decide(ApplicationStatus.CONTRACTED, true, null);
    }

    /**
     * 진행 중 기록인지 확인한다. 종료 기록의 제출 기록(B5·B6)과 서류 체크는 바꿀 수 없다.
     *
     * @throws ApplicationClosedException 종료 목록 기록
     */
    public void verifyOpen() {
        if (completed) {
            throw new ApplicationClosedException(Long.toString(id));
        }
    }

    /**
     * 그 단계의 서류 체크를 바꿀 수 있는지 확인한다. 제출한 단계의 체크는 읽기 전용이다.
     *
     * @throws DocumentStageSubmittedException 그 단계에 제출 기록이 있음
     */
    public void verifyStageNotSubmitted(DocumentStage stage) {
        boolean submitted = submittedStages.stream().anyMatch(submission -> submission.name().equals(stage.name()));
        if (submitted) {
            throw new DocumentStageSubmittedException();
        }
    }

    /**
     * 앱에서 지울 수 있는지 확인한다(B7). 진행 중 기록은 지울 수 없다.
     *
     * @throws ApplicationNotClosedException 진행 중 기록
     */
    public void verifyDeletable() {
        if (!completed) {
            throw new ApplicationNotClosedException(Long.toString(id));
        }
    }

    /**
     * 칸별 답으로 고칠 수 있는 공고 연결 기록의 공고(B12).
     *
     * @return 서비스 공고 id
     * @throws InvalidApplicationRecordException 직접 입력 기록
     */
    public String linkedNoticeId() {
        if (noticeId == null) {
            throw new InvalidApplicationRecordException("직접 입력 기록은 공고명·공급기관·링크로 고칩니다.");
        }
        return noticeId;
    }

    /**
     * 공고명·공급기관·링크로 고칠 수 있는 직접 입력 기록인지 확인한다(B13).
     *
     * @throws InvalidApplicationRecordException 공고 연결 기록
     */
    public void verifyManual() {
        if (manualNotice == null) {
            throw new InvalidApplicationRecordException("공고 연결 기록은 신청 항목으로 고칩니다.");
        }
    }

    /** 저장한 직접 입력 공고와 같은가. 같으면 저장하지 않는다(B13). */
    public boolean hasManualNotice(ManualNotice notice) {
        return notice.equals(manualNotice);
    }

    private StatusChange decide(ApplicationStatus target, boolean close, @Nullable TerminationReason reason) {
        boolean changed = target != status || close != completed || reason != terminationReason;
        return new StatusChange(status, target, close, reason, changed);
    }
}
