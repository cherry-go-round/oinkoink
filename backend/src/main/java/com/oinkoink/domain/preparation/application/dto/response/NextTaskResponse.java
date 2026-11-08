package com.oinkoink.domain.preparation.application.dto.response;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;

/**
 * 신청 기록 하나의 다음 할 일(명세 B17, -243). 화면 문장과 D-day는 FE가 {@code guide}·날짜·{@code asOf}로 만든다.
 *
 * @param asOf 계산 기준 시각(KST)
 * @param noticeLinked 공고에 연결한 기록인지. 직접 입력 기록은 공고 일정·행동 없이 직접 추가 할 일만 있다
 * @param status 기록한 진행 상태. 종료 기록이면 종료 직전 상태다
 * @param statusFlow 공고 절차(B3과 같음). 직접 입력이거나 공급 틀을 모르면 null
 * @param guide 상태 안내 코드(WAIT_DOC_TARGET_ANNOUNCE·WAIT_RESULT_ANNOUNCE·SUBMIT_DOCUMENTS·
 *     SELECT_HOUSE_AND_CONTRACT·WAIT_RESERVE_TURN·SEARCH_HOUSE·CONTRACTED·REGISTER_STATUS·CLOSED)
 * @param due 안내의 기한. 고를 일정이 없으면 null
 * @param trackNeeded 신청 구분을 고르면 일정·할 일이 더 보이는지. 입력은 B12로 고친다
 * @param tasks 지금 할 공고 행동 → 미완료 직접 할 일(기한순, 기한 없음은 뒤) → 그 밖의 공고 행동 → 완료한 직접 할 일
 */
public record NextTaskResponse(
    OffsetDateTime asOf,
    String applicationId,
    boolean noticeLinked,
    String status,
    @Nullable String statusFlow,
    String guide,
    @Nullable Due due,
    boolean trackNeeded,
    List<Task> tasks) {

    /**
     * 안내의 기한. B2 {@code nextSchedule}과 같은 모양이다.
     *
     * @param point 기간 일정이면 END(끝 날짜를 보인다), 하루짜리면 null
     * @param date 확정 날짜(FIXED)가 아니면 null
     * @param time 원문에 시각이 없으면 null
     */
    public record Due(
        String event,
        @Nullable String point,
        String sourceLabel,
        String dateStatus,
        @Nullable LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time) {
    }

    /**
     * 할 일 하나의 기한.
     *
     * @param dateStatus FIXED·TBD·INDIVIDUAL_NOTICE. 직접 추가 할 일은 FIXED
     * @param point 기간 일정이면 END, 그 밖은 null
     * @param date 확정 날짜가 아니면 null
     */
    public record TaskDue(
        String dateStatus,
        @Nullable String point,
        @Nullable LocalDate date,
        @Nullable @JsonFormat(pattern = "HH:mm") LocalTime time) {
    }

    /**
     * 할 일 하나. 출처(공고 안내·직접 추가)를 색이 아니라 {@code source}로 가른다.
     *
     * @param taskKey 목록 안에서 유일한 키. {@code NOTICE:{공고 행동 id}} 또는 {@code CUSTOM:{taskId}}
     * @param source NOTICE·CUSTOM
     * @param actionKind 공고 행동 종류. 직접 추가 할 일은 null
     * @param title 공고 원문의 절차 이름 또는 회원이 쓴 제목
     * @param methodText 공고가 안내한 방법. 검증하지 못한 공고 행동과 직접 추가 할 일은 null
     * @param due 기한. 검증하지 못한 공고 행동, 기한 일정이 없는 공고 행동, 기한 없는 직접 추가 할 일은 null
     * @param verified 공고 행동의 추출 검증을 통과했는지. false면 FE는 기한·방법 자리에 「공고 원문에서 확인」을 보인다.
     *     직접 추가 할 일은 true
     * @param documentStage 서류 카드를 붙일 서류 단계. 서류 제출 공고 행동만 REVIEW, 그 밖은 null
     * @param current 지금 상태에서 할 공고 행동인지. 직접 추가 할 일은 false
     * @param completed 서류 제출은 심사 단계 제출 기록(B5)이 있으면 true, 직접 추가 할 일은 자기 완료 값. 완료를 저장하는
     *     곳이 없는 공고 행동은 null
     * @param taskId 직접 추가 할 일 id(-379). 공고 행동은 null
     * @param memo 직접 추가 할 일 메모. 공고 행동은 null
     */
    public record Task(
        String taskKey,
        String source,
        @Nullable String actionKind,
        String title,
        @Nullable String methodText,
        @Nullable TaskDue due,
        boolean verified,
        @Nullable String documentStage,
        boolean current,
        @Nullable Boolean completed,
        @Nullable String taskId,
        @Nullable String memo) {
    }
}
