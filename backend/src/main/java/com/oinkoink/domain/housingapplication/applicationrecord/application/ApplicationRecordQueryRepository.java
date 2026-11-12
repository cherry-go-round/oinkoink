package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

/** 홈과 신청 목록이 공유하는 회원별 신청 기록 원자료. */
public interface ApplicationRecordQueryRepository {
    List<RecordSummary> findActiveSummaries(long memberId);

    /**
     * 내 신청 목록(B2). 최근 등록순이다.
     *
     * @param scope 없으면 진행 중·종료 전체
     * @param noticeId 서비스 공고 id. 주면 그 공고의 기록만
     */
    List<RecordDetail> findRecords(long memberId, @Nullable ApplicationScope scope, @Nullable String noticeId);

    /** 회원 본인의 기록 한 건(B3). 남의 기록이면 비어 있다. */
    Optional<RecordDetail> findRecord(long memberId, long applicationId);

    record RecordSummary(long id, @Nullable String noticeId, @Nullable String agency, String title,
        String status, @Nullable String applicantType, @Nullable String supplyClass,
        @Nullable String trackId) { }

    /**
     * 신청 기록 요약에 종료 여부와 기록 정보를 더한 것.
     *
     * @param statusRecordedAt 지금은 기록의 마지막 수정 시각({@code updated_at})이다. 상태 변경 시각 칸이 없다
     * @param manualUrl 직접 입력 기록의 공고 링크. 없으면 null
     * @param answers 등록 때 칸별 답. 직접 입력이거나 칸이 생기기 전(-310) 기록이면 null
     */
    record RecordDetail(RecordSummary summary, boolean completed, @Nullable String terminationReason,
        OffsetDateTime statusRecordedAt, @Nullable String manualUrl, @Nullable ApplicationAnswers answers) { }
}
