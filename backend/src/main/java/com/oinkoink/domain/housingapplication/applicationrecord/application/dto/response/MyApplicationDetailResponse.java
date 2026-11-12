package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.ActiveApplicationsResponse.Assessment;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.House;
import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.response.MyApplicationListResponse.PriorityCategory;

/**
 * 신청 상세·종료 상세(B3). 공고 정보는 주지 않는다. FE가 {@code noticeId}로 공고 요약(A14)을 부른다.
 *
 * @param manualNotice 직접 입력 기록이면 있다
 * @param track 기록한 신청 구분. 없으면 null
 * @param priorityCategory 등록 때 고른 선정순위. 칸별 답이 없는 기록이면 null
 * @param answers 등록 때 저장한 칸별 값. 직접 입력이거나 칸이 생기기 전(-310) 기록이면 null
 * @param statusFlow 상태 칸은 목록(B2)과 같다
 * @param house 「주택 바로보기 ›」의 주택(-535). 목록(B2) {@code house}와 같다
 */
public record MyApplicationDetailResponse(
    String applicationId,
    @Nullable String noticeId,
    @Nullable ManualNotice manualNotice,
    @Nullable Track track,
    @Nullable PriorityCategory priorityCategory,
    @Nullable ApplicationAnswers answers,
    @Nullable Assessment assessment,
    @Nullable String statusFlow,
    boolean completed,
    String status,
    @Nullable String terminationReason,
    OffsetDateTime statusRecordedAt,
    List<Submission> submissions,
    @Nullable House house) {

    public record ManualNotice(String name, @Nullable String agency, @Nullable String url) { }

    public record Track(String trackId, @Nullable String applicantType, @Nullable String supplyClass) { }

    /**
     * @param stage 서류 단계 APPLY·REVIEW·CONTRACT·AFTER_HOUSING
     * @param submittedOn 실제 제출일. 모르면 null
     */
    public record Submission(String stage, @Nullable LocalDate submittedOn, OffsetDateTime recordedAt) { }
}
