package com.oinkoink.domain.notice.schedule.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.notice.detail.application.dto.response.RecruitUnitsResponse.RecruitGroup;
import com.oinkoink.domain.notice.search.application.dto.response.NoticePageResponse.DateTime;

/**
 * 공고 일정(A16, -299, 명세 A16). 공고에 적힌 이벤트만 기재 순서대로 내리고 원문에 없는 날짜를 만들지 않는다.
 *
 * @param asOf 기준 시각(KST). FE가 접수 줄의 「오늘 마감」을 만든다
 */
public record ScheduleResponse(OffsetDateTime asOf, String noticeId, List<Event> events) {

    /**
     * @param event 일정 이벤트 코드(접수는 APPLY)
     * @param sourceLabel 원문 일정 표기
     * @param trackId 신청 구분 일정이면 그 id, 공고 공통이면 null
     * @param recruitGroup 모집 구분. 공고가 나누지 않았으면 null
     * @param dateStatus FIXED·TBD·INDIVIDUAL_NOTICE
     * @param start 확정(FIXED) 날짜만. 시각은 원문에 있을 때만
     * @param end 기간 일정의 끝. 하루짜리면 null
     * @param timeQualifier 추출 계약에 칸이 없어 늘 null(명세 A16 「BE 구현」)
     * @param sourceText TBD·INDIVIDUAL_NOTICE 일정의 날짜 대신 적힌 원문(「2027. 2월 ~ 3월 예정」, 「개별 안내」).
     *     FIXED이거나 원문이 없으면 null. 일정 이름의 원문 표기는 sourceLabel
     * @param condition 적용 조건 문장이 추출 계약에 없어 늘 null
     * @param appliesIf 이 일정이 해당하는 대상(-617). 신청 방법({@code CHANNEL})·순위({@code RANK})·소득 구간
     *     ({@code INCOME}) 등 추출 코드 그대로다. 모두에게 같은 일정이면 빈 목록
     */
    public record Event(
        String event,
        String sourceLabel,
        @Nullable String trackId,
        @Nullable RecruitGroup recruitGroup,
        String dateStatus,
        @Nullable DateTime start,
        @Nullable DateTime end,
        @Nullable String timeQualifier,
        @Nullable String sourceText,
        @Nullable String condition,
        List<AppliesIf> appliesIf) {
    }

    /**
     * 일정이 해당하는 대상 하나(-617).
     *
     * @param key 대상 종류(CHANNEL·RANK·INCOME 등)
     * @param values 그 종류의 값. 둘 이상이면 그중 하나에 해당하는 사람의 일정이다
     */
    public record AppliesIf(String key, List<String> values) {
    }
}
