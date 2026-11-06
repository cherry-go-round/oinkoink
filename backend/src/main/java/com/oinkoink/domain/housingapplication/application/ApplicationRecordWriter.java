package com.oinkoink.domain.housingapplication.application;

import java.time.OffsetDateTime;

import org.jspecify.annotations.Nullable;

/** 신청 기록 등록(B10·B11)의 저장. 등록 시각은 호출자가 정한다. */
public interface ApplicationRecordWriter {

    /** @return 새 신청 기록 id */
    long createLinked(LinkedRecord record);

    /** @return 새 신청 기록 id */
    long createManual(ManualRecord record);

    /**
     * @param noticeId 공고 내부 id
     * @param ruleRevision 공개한 규칙 차수. 분석 전이면 null
     * @param applyTrackId 신청 구분 내부 id. 정할 수 없으면 null
     */
    record LinkedRecord(
        long memberId,
        long noticeId,
        long noticeVersionId,
        @Nullable Integer ruleRevision,
        @Nullable Long applyTrackId,
        ApplicationAnswers answers,
        String status,
        boolean completed,
        @Nullable String terminationReason,
        OffsetDateTime createdAt) {
    }

    record ManualRecord(
        long memberId,
        String name,
        @Nullable String agency,
        @Nullable String url,
        String status,
        boolean completed,
        @Nullable String terminationReason,
        OffsetDateTime createdAt) {
    }
}
