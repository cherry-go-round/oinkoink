package com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation;

import java.util.List;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.InvalidApplicationRecordException;

/**
 * 상태 확인 건(07-5, 명세 B18·B19)을 한 신청 기록 안에서 구별하는 키. 「그 상태에서 지난 일정 종류」로 만들고 날짜는 넣지
 * 않는다. 정정으로 날짜만 바뀌면 같은 키라 숨김이 유지되고, 상태가 바뀌면 다른 키라 후속 단계 확인 건은 따로 숨긴다.
 *
 * <p>DB {@code confirmation_preference.confirmation_key}에 {@link #value()}로 저장한다.
 *
 * @param status 확인 건이 생긴 진행 상태
 * @param event 지난 공고 일정 종류(공고 일정 {@code event})
 */
public record StatusConfirmationKey(ApplicationStatus status, String event) {

    /** 신청 완료 + 서류제출 대상 발표 예정일 지남(서류 먼저 공고) */
    public static final StatusConfirmationKey DOC_TARGET_RESULT =
        new StatusConfirmationKey(ApplicationStatus.SUBMITTED, "DOC_TARGET_ANNOUNCE");
    /** 신청 완료 + 당첨(물색형은 입주대상자) 발표 예정일 지남(당첨 먼저·물색형 공고) */
    public static final StatusConfirmationKey WINNER_RESULT =
        new StatusConfirmationKey(ApplicationStatus.SUBMITTED, "WINNER_ANNOUNCE");
    /** 서류제출 대상 + 서류 마감 지남 + 제출 기록 없음 */
    public static final StatusConfirmationKey DOC_SUBMIT_CHECK =
        new StatusConfirmationKey(ApplicationStatus.DOCUMENT_TARGET, "DOC_SUBMIT");
    /** 서류제출 대상 + 제출 기록 있음 + 당첨 발표 예정일 지남 */
    public static final StatusConfirmationKey REVIEWED_WINNER_RESULT =
        new StatusConfirmationKey(ApplicationStatus.DOCUMENT_TARGET, "WINNER_ANNOUNCE");
    /** 당첨 먼저 공고의 당첨 + 당첨자 서류 마감 지남 + 제출 기록 없음(결정 67) */
    public static final StatusConfirmationKey WINNER_DOC_SUBMIT_CHECK =
        new StatusConfirmationKey(ApplicationStatus.SELECTED, "DOC_SUBMIT");
    /** 당첨 + 계약 예정일 지남 */
    public static final StatusConfirmationKey WINNER_CONTRACT_CHECK =
        new StatusConfirmationKey(ApplicationStatus.SELECTED, "CONTRACT");
    /** 예비입주자 + 계약 예정일 지남 */
    public static final StatusConfirmationKey RESERVE_CONTRACT_CHECK =
        new StatusConfirmationKey(ApplicationStatus.RESERVE, "CONTRACT");

    private static final List<StatusConfirmationKey> KNOWN = List.of(DOC_TARGET_RESULT, WINNER_RESULT,
        DOC_SUBMIT_CHECK, REVIEWED_WINNER_RESULT, WINNER_DOC_SUBMIT_CHECK, WINNER_CONTRACT_CHECK,
        RESERVE_CONTRACT_CHECK);

    /**
     * 저장·요청에 쓰는 키 문자열({@code 상태:일정}, 예: {@code SUBMITTED:DOC_TARGET_ANNOUNCE})을 읽는다.
     *
     * @throws InvalidApplicationRecordException 확인 건 표에 없는 키
     */
    public static StatusConfirmationKey parse(String value) {
        return KNOWN.stream()
            .filter(key -> key.value().equals(value))
            .findFirst()
            .orElseThrow(() -> new InvalidApplicationRecordException("모르는 상태 확인 건입니다."));
    }

    /** 저장·응답에 쓰는 키 문자열. */
    public String value() {
        return status.name() + ":" + event;
    }
}
