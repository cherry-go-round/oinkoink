package com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.TerminationReason;

/**
 * 상태 확인 건(07-5)의 답 버튼과 그 답을 저장하는 방법(명세 B18 {@code options}). 버튼 문장은 FE가 만든다.
 *
 * <p>결과 버튼은 07-1(상태 변경 시트)을 거치지 않고 B4·B5로 바로 저장한다. 「안 냈어요」·「상태 변경」만 07-1을 연다(PRE-04).
 * 날짜가 지났다는 이유로 앱이 이 답을 대신 고르지 않는다.
 */
public enum ConfirmationAnswer {
    /** 서류제출 대상이 됐어요 */
    DOCUMENT_TARGET(Save.STATUS, "DOCUMENT_TARGET", null, null),
    /** 안 됐어요 · 미선정. 종료 목록으로 옮긴다 */
    NOT_SELECTED(Save.STATUS, "CLOSED", TerminationReason.NOT_SELECTED, null),
    /** 제출했어요 */
    SUBMITTED_DOCUMENTS(Save.SUBMISSION, null, null, SubmissionStage.REVIEW),
    /** 안 냈어요. 사용자가 07-1에서 상태를 고른다 */
    NOT_SUBMITTED(Save.STATUS_SHEET, null, null, null),
    /** 당첨 */
    SELECTED(Save.STATUS, "SELECTED", null, null),
    /** 예비입주자 */
    RESERVE(Save.STATUS, "RESERVE", null, null),
    /** 입주대상자로 선정됐어요(물색형) */
    HOUSING_SELECTED(Save.STATUS, "HOUSING_SELECTED", null, null),
    /** 계약했어요 */
    CONTRACTED(Save.STATUS, "CONTRACTED", null, null),
    /** 상태 변경. 07-1을 연다 */
    CHANGE_STATUS(Save.STATUS_SHEET, null, null, null),
    /** 아직 확인 못함 · 아직. 상태를 유지하고 숨기지 않았으면 다음 진입에 다시 묻는다 */
    NOT_YET(Save.NONE, null, null, null);

    private final Save save;
    private final @Nullable String status;
    private final @Nullable TerminationReason terminationReason;
    private final @Nullable SubmissionStage stage;

    ConfirmationAnswer(Save save, @Nullable String status, @Nullable TerminationReason terminationReason,
        @Nullable SubmissionStage stage) {
        this.save = save;
        this.status = status;
        this.terminationReason = terminationReason;
        this.stage = stage;
    }

    public Save save() {
        return save;
    }

    /** B4 요청의 {@code status}. B4로 저장하지 않으면 null. */
    public @Nullable String status() {
        return status;
    }

    /** B4 요청의 {@code terminationReason}. 종료 답이 아니면 null. */
    public @Nullable TerminationReason terminationReason() {
        return terminationReason;
    }

    /** B5 경로의 {@code stage}. B5로 저장하지 않으면 null. */
    public @Nullable SubmissionStage stage() {
        return stage;
    }

    /** 답을 저장하는 곳. */
    public enum Save {
        /** B4 신청 상태 변경 */
        STATUS,
        /** B5 제출 기록 */
        SUBMISSION,
        /** 07-1 상태 변경 시트를 연다. 저장은 사용자가 시트에서 한다 */
        STATUS_SHEET,
        /** 저장하지 않는다 */
        NONE
    }
}
