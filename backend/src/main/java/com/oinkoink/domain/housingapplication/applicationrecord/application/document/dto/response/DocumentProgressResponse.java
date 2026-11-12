package com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;

/**
 * 신청 기록 하나의 서류 준비 진행률(B22, -382). 07·07-6 카드의 「서류 준비 n/m」과 단계 근거·마감 재료다.
 * 문장·D-day는 FE가 만든다.
 *
 * <p>{@code prepared}·{@code total}은 사람별 체크 대상 수다. 서류 목록(B20)의 {@code totalCount}는 서류 수라 단위가 다르다.
 *
 * @param progress 대상이 있는지와 서류 정보가 있는지. 0건은 이 값으로 구분하고 비율은 내리지 않는다
 * @param stage 신청 상태로 정한 지금 서류 단계(B20 {@code currentStage}와 같다)
 * @param basis 단계를 정한 근거
 * @param trackNeeded 신청 구분을 몰라 공통 서류만 셌고, 신청 구분을 정하면 서류가 더 있는지
 * @param prepared 준비 완료·MyMy 대체인 대상 수
 * @param total 지금 단계의 필수 서류 대상 수 + 준비 전이 아닌 해당자 서류 대상 수. 해당자 서류만 있는 단계면 0이다
 * @param conditionalCount 지금 단계의 해당자 서류 수(사람 수가 아니라 서류 수). {@code total}이 0이어도 입구 글자에 쓴다
 * @param groups 출처별 수. B20 묶음과 같은 순서이며 대상이 없으면 빈 목록
 * @param deadline 지금 단계의 제출 마감 일정. 그 단계의 공고 일정이 없거나 공고 미연결·취소면 null
 */
public record DocumentProgressResponse(
    String applicationId,
    Progress progress,
    DocumentStage stage,
    StageBasis basis,
    boolean trackNeeded,
    int prepared,
    int total,
    int conditionalCount,
    List<Group> groups,
    @Nullable Deadline deadline) {

    public enum Progress {
        /** 지금 단계에 서류가 1건 이상(필수·해당자). 해당자 서류만 있으면 {@code total}이 0일 수 있다 */
        READY,
        /** 서류 정보는 있지만 지금 단계에 서류가 없음 */
        NO_TARGETS,
        /** 직접 입력 기록이거나 공고에 서류 정보가 없음(B20 {@code documentInfo: MISSING}) */
        DOCUMENT_INFO_MISSING
    }

    /**
     * 서류 단계를 정한 근거. 신청 상태와 공고 절차로 단계가 정해진다.
     *
     * @param status 기록한 진행 상태
     * @param statusFlow 공고 절차(B3과 같음). 직접 입력이거나 공급 틀을 모르면 null
     */
    public record StageBasis(String status, @Nullable String statusFlow) {
    }

    /**
     * @param acquireType 출처 묶음. B20 {@code groups[].acquireType}과 같은 코드다
     */
    public record Group(String acquireType, int prepared, int total) {
    }

    /**
     * 제출 마감 일정. B17 {@code due}와 같은 모양이다. 지난 일정도 내린다.
     *
     * @param point 기간 일정이면 END(끝 날짜를 보인다), 하루짜리면 null
     * @param date 확정 날짜(FIXED)가 아니면 null
     * @param time 원문에 시각이 없으면 null
     */
    public record Deadline(
        String event,
        @Nullable String point,
        String sourceLabel,
        String dateStatus,
        @Nullable LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time) {
    }
}
