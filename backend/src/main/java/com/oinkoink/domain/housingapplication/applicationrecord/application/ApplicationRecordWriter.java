package com.oinkoink.domain.housingapplication.applicationrecord.application;

import java.time.OffsetDateTime;
import java.util.Optional;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.HousingApplicationRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ManualNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.house.AppliedHouse;

/** 신청 기록 등록(B10·B11)·수정(B12·B13)·삭제(B7)의 저장. 등록 시각은 호출자가 정하고, 수정 시각은 DB 트리거가
 * {@code updated_at}에 남긴다. */
public interface ApplicationRecordWriter {

    /** @return 새 신청 기록 id */
    long createLinked(LinkedRecord record);

    /** @return 새 신청 기록 id */
    long createManual(ManualRecord record);

    /** 회원의 기록 한 건과 그 제출 단계. 다른 회원 기록은 없는 것으로 답한다 */
    Optional<StoredRecord> findRecord(long memberId, long applicationId);

    /** 칸별 답과 공고 버전·규칙 차수·신청 구분을 바꾼다(B12) */
    void updateLinked(long applicationId, LinkedUpdate update);

    /** 공고명·공급기관·링크를 바꾼다(B13) */
    void updateManual(long applicationId, ManualNotice notice);

    /** 행을 지운다. 준비 항목·제출 기록·확인 안내 숨김은 DB CASCADE로 함께 지워진다(B7) */
    void delete(long applicationId);

    /**
     * @param noticeId 공고 내부 id
     * @param ruleRevision 공개한 규칙 차수. 분석 전이면 null
     * @param applyTrackId 신청 구분 내부 id. 정할 수 없으면 null
     * @param actualTarget 실제 신청 대상. 등록 때 그 공고에 저장한 주택이 있으면 그 주택이고(-535), 없으면 null
     */
    record LinkedRecord(
        long memberId,
        long noticeId,
        long noticeVersionId,
        @Nullable Integer ruleRevision,
        @Nullable Long applyTrackId,
        ApplicationAnswers answers,
        @Nullable AppliedHouse actualTarget,
        String status,
        boolean completed,
        @Nullable String terminationReason,
        OffsetDateTime createdAt) {
    }

    /**
     * 저장한 기록 한 건. 규칙 판단은 루트가 하고, 나머지는 칸별 답 수정(B12)이 공고 현재 버전으로 다시 정한 값과 견주는 데
     * 쓴다.
     *
     * @param record 신청 기록 애그리거트의 루트(제출한 단계 포함)
     * @param answers 공고 연결 기록의 칸별 답. 직접 입력이거나 칸이 생기기 전(-310) 기록이면 null
     */
    record StoredRecord(
        HousingApplicationRecord record,
        @Nullable Long noticeVersionId,
        @Nullable Integer ruleRevision,
        @Nullable Long applyTrackId,
        @Nullable ApplicationAnswers answers) {
    }

    record LinkedUpdate(
        long noticeVersionId,
        @Nullable Integer ruleRevision,
        @Nullable Long applyTrackId,
        ApplicationAnswers answers) {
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
