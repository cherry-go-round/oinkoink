package com.oinkoink.domain.notice.infrastructure;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.application.NoticeListResponse.Amounts;
import com.oinkoink.domain.notice.application.NoticeListResponse.Region;
import com.oinkoink.domain.notice.domain.ReceiptPeriod;

/** 한 공고의 현재 판본과 활성 차수만 모은 목록 전용 조회 투영이다. */
public record NoticeCandidate(String noticeId, @Nullable String versionId, String title, String agency,
    @Nullable String displayType, @Nullable String productKey, @Nullable String supplyTypeName,
    @Nullable String supplyFrame, @Nullable LocalDate firstNoticeDate, @Nullable LocalDate noticeDate,
    boolean corrected, boolean canceled, boolean firstCome, List<Region> regions, boolean nationwide,
    boolean unknownRegion, List<ReceiptPeriod> periods, List<Applicant> applicants,
    List<String> recruitmentGroups, Amounts amounts, boolean judgmentEnabled, @Nullable String processingStatus) {

    public record Applicant(String applyTrackId, String code, String label) {
    }
}
