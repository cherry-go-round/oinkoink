package com.oinkoink.domain.housingapplication.applicationrecord.application.status;

import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;

/**
 * 신청 상태 변경(B4)과 제출 기록 쓰기(B5·B6)의 저장. 읽기는 {@link ApplicationRecordQueryRepository}·
 * {@link DocumentSubmissionQueryRepository}다.
 */
public interface ApplicationStatusWriter {

    /** 진행 상태·완료 여부·종료 사유를 바꾸고, 새 선정·계약 사실이 있으면 더한다(B4). */
    void updateStatus(long applicationId, StatusUpdate update);

    /**
     * 제출 사실을 더한다. 한 기록·한 단계에 1건이며 이미 있으면 그대로 둔다(B5).
     *
     * @return 새로 생기면 true
     */
    boolean insertSubmission(long applicationId, SubmissionStage stage);

    /**
     * 제출 사실을 지운다. 없어도 성공이다(B6).
     *
     * @return 지웠으면 true
     */
    boolean deleteSubmission(long applicationId, SubmissionStage stage);

    /**
     * @param status 저장할 진행 상태
     *     ({@link com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus})
     * @param terminationReason 종료 사유. 진행 중이거나 계약 완료 종료면 null
     * @param selectionFact 이번에 선정·예비·입주대상으로 바뀌었으면 더할 사실. 아니면 null
     * @param contractFact 이번에 계약 완료로 바뀌었으면 더할 사실. 아니면 null
     */
    record StatusUpdate(
        String status,
        boolean completed,
        @Nullable String terminationReason,
        @Nullable StatusFact selectionFact,
        @Nullable StatusFact contractFact) {
    }

    /** {@code selection_facts_json}·{@code contract_facts_json}에 더하는 사실. 날짜는 받지 않고 기록 시각만 남긴다. */
    record StatusFact(String status, OffsetDateTime recordedAt) {
    }
}
