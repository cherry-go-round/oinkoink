package com.oinkoink.domain.housingapplication.applicationrecord.application.status;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/** 신청 기록의 서류 제출 사실 읽기. 쓰기(B5·B6)는 -186이다. */
public interface DocumentSubmissionQueryRepository {
    /** 서류 단계 순서(APPLY·REVIEW·CONTRACT·AFTER_HOUSING)대로. */
    List<Submission> findSubmissions(long applicationId);

    /**
     * @param submittedOn 실제 제출일. 모르면 null이고 기록 시각으로 채우지 않는다
     * @param recordedAt 앱에 기록한 시각
     */
    record Submission(String stage, @Nullable LocalDate submittedOn, OffsetDateTime recordedAt) { }
}
