package com.oinkoink.domain.housingapplication.applicationrecord.domain;



/**
 * 그 공고 절차에 없는 상태이거나, 지금 상태가 {@code CONTRACTED}가 아닌데 계약 완료 종료를 보냈다(명세 B4
 * {@code STATUS_NOT_IN_FLOW}). presentation에서 400으로 변환한다.
 */
public class StatusNotInFlowException extends RuntimeException {

    public StatusNotInFlowException(String applicationId) {
        super("그 공고 절차에 없는 상태입니다: " + applicationId);
    }
}
