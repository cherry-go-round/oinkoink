package com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;

/**
 * 상태 확인 건 목록(07-5·홈 알림 「확인할 것」, 명세 B18, -313). 문장은 FE가 {@code confirmationKey}·일정으로 만든다.
 *
 * @param asOf 계산 기준 시각(KST)
 * @param items 지난 일정 날짜가 이른 순, 같으면 기록 id 순. 숨긴 건은 없다. 없으면 빈 목록
 */
public record StatusConfirmationResponse(OffsetDateTime asOf, List<Item> items) {

    /**
     * 확인 건 하나. 기록 하나에 최대 한 건이다.
     *
     * @param confirmationKey 기록 안에서 확인 건을 구별하는 키({@code 상태:일정}). 숨김 저장(B19)에 그대로 보낸다
     * @param noticeId 공고 id. 확인 건은 공고에 연결한 기록에만 생기므로 늘 있다
     * @param title 공고 제목
     * @param status 확인 건이 생긴 진행 상태(B3과 같음)
     * @param statusFlow 공고 절차(B3과 같음). 공급 틀을 모르면 null
     * @param schedule 지난 공고 일정
     * @param options 답 버튼, 보이는 순서대로
     */
    public record Item(
        String confirmationKey,
        String applicationId,
        String noticeId,
        String title,
        String status,
        @Nullable String statusFlow,
        Schedule schedule,
        List<Option> options) {
    }

    /**
     * 지난 공고 일정.
     *
     * @param event 일정 종류(A16과 같음)
     * @param sourceLabel 원문 일정 표기
     * @param point 기간 일정이면 END(끝 날짜), 하루짜리면 null
     * @param date 지난 날짜. 기간이면 끝 날짜
     * @param time 원문에 시각이 없으면 null
     */
    public record Schedule(
        String event,
        String sourceLabel,
        @Nullable String point,
        @Nullable LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time) {
    }

    /**
     * 답 버튼 하나와 저장 방법. FE는 이 값대로 B4·B5를 부르거나 07-1을 연다.
     *
     * @param answer 답 코드(DOCUMENT_TARGET·NOT_SELECTED·SUBMITTED_DOCUMENTS·NOT_SUBMITTED·SELECTED·RESERVE·
     *     HOUSING_SELECTED·CONTRACTED·CHANGE_STATUS·NOT_YET)
     * @param save 저장 방법. STATUS(B4)·SUBMISSION(B5)·STATUS_SHEET(07-1 열기)·NONE(저장 안 함)
     * @param status {@code save}가 STATUS일 때 B4 요청의 {@code status}. 그 밖은 null
     * @param terminationReason B4 요청의 {@code terminationReason}. 종료 답이 아니면 null
     * @param stage {@code save}가 SUBMISSION일 때 B5 경로의 {@code stage}. 그 밖은 null
     */
    public record Option(
        String answer,
        String save,
        @Nullable String status,
        @Nullable String terminationReason,
        @Nullable String stage) {
    }
}
