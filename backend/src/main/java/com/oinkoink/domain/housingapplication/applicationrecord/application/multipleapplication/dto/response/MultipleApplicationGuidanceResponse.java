package com.oinkoink.domain.housingapplication.applicationrecord.application.multipleapplication.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Label;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.ReleaseEvent;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.multipleapplication.MultipleApplicationRule.Wording;

/**
 * 중복신청 안내 목록(B14·B15). 빈 목록은 제한 없음의 확정이 아니다. 문장은 FE가 문형 코드와 값으로 만든다.
 *
 * @param totalCount 자르지 않은 전체 안내 수. 2줄+외 n건은 FE가 표시한다
 */
public record MultipleApplicationGuidanceResponse(int totalCount, List<Item> items) {
    /**
     * 안내 한 건. 홈 카드(B1)는 기록별로 이 항목 하나를 쓴다.
     *
     * @param restrictionId 제한 조항. {@code sourceNoticeId}와 함께 A8 근거를 연다
     * @param sourceNoticeId 제한 조항을 소유한 공고. B14 예비 영향에서는 현재 보는 공고일 수도 있다
     * @param sourceNoticeName 근거 공고의 짧은 이름. 재료가 없으면 원문 공고명
     * @param releaseDate 확정된 해제 날짜. 미정·개별 안내면 null이다
     * @param regionCheckRequired 조항에 지역 범위가 있어 적용 지역 확인이 필요하다
     * @param sameTypeNames 비교 범위의 공급유형 표시명. 표시명을 못 찾는 키가 있으면 범위를 줄여 보이지 않도록 비운다
     * @param counterpartNoticeId RESERVE_REPLACED·MOVE_IN_CLEAR 안내의 상대 공고. 그 밖의 안내는 null이다
     * @param counterpartNoticeName 상대 공고의 짧은 이름. 재료가 없으면 원문 공고명. 그 밖의 안내는 null이다
     * @param counterpartStatus MOVE_IN_CLEAR 안내에서 상대 기록의 상태(SELECTED·CONTRACTED). 그 밖의 안내는 null이다
     * @param futureReserveImpact B14 예비 영향에만 존재하는 영향 공고 필드. 다른 응답에는 필드를 내지 않는다
     */
    public record Item(
        String applicationId,
        String restrictionId,
        String restrictionCode,
        Label label,
        Wording wording,
        String sourceNoticeId,
        String sourceNoticeName,
        ReleaseEvent releaseEvent,
        @Nullable LocalDate releaseDate,
        boolean regionCheckRequired,
        List<String> sameTypeNames,
        @Nullable String counterpartNoticeId,
        @Nullable String counterpartNoticeName,
        @Nullable String counterpartStatus,
        @Nullable String recordNoticeId,
        @Nullable String recordNoticeName,
        @Nullable String recordStatus,
        @Nullable LocalDate recordNoticeDate,
        @JsonUnwrapped @Nullable FutureReserveImpact futureReserveImpact) {
        public Item(String applicationId, String restrictionId, String restrictionCode, Label label, Wording wording,
            String sourceNoticeId, String sourceNoticeName, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, List<String> sameTypeNames,
            @Nullable String counterpartNoticeId, @Nullable String counterpartNoticeName,
            @Nullable String counterpartStatus, @Nullable String recordNoticeId, @Nullable String recordNoticeName,
            @Nullable String recordStatus, @Nullable LocalDate recordNoticeDate) {
            this(applicationId, restrictionId, restrictionCode, label, wording, sourceNoticeId, sourceNoticeName,
                releaseEvent, releaseDate, regionCheckRequired, sameTypeNames, counterpartNoticeId,
                counterpartNoticeName, counterpartStatus, recordNoticeId, recordNoticeName, recordStatus,
                recordNoticeDate, null);
        }

        public Item(String applicationId, String restrictionId, String restrictionCode, Label label, Wording wording,
            String sourceNoticeId, String sourceNoticeName, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, List<String> sameTypeNames) {
            this(applicationId, restrictionId, restrictionCode, label, wording, sourceNoticeId, sourceNoticeName,
                releaseEvent, releaseDate, regionCheckRequired, sameTypeNames, null, null, null,
                null, null, null, null);
        }

        public Item(String applicationId, String restrictionId, String restrictionCode, Label label, Wording wording,
            String sourceNoticeId, String sourceNoticeName, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, List<String> sameTypeNames,
            @Nullable String counterpartNoticeId, @Nullable String counterpartNoticeName) {
            this(applicationId, restrictionId, restrictionCode, label, wording, sourceNoticeId, sourceNoticeName,
                releaseEvent, releaseDate, regionCheckRequired, sameTypeNames, counterpartNoticeId,
                counterpartNoticeName, null, null, null, null, null);
        }

        public Item(String applicationId, String restrictionId, String restrictionCode, Label label, Wording wording,
            String sourceNoticeId, String sourceNoticeName, ReleaseEvent releaseEvent,
            @Nullable LocalDate releaseDate, boolean regionCheckRequired, List<String> sameTypeNames,
            @Nullable String counterpartNoticeId, @Nullable String counterpartNoticeName,
            @Nullable String counterpartStatus) {
            this(applicationId, restrictionId, restrictionCode, label, wording, sourceNoticeId, sourceNoticeName,
                releaseEvent, releaseDate, regionCheckRequired, sameTypeNames, counterpartNoticeId,
                counterpartNoticeName, counterpartStatus, null, null, null, null);
        }
    }

    /** 영향 공고를 정할 수 없으면 두 값은 null이다. */
    public record FutureReserveImpact(@Nullable String affectedNoticeId, @Nullable String affectedNoticeName) { }
}
