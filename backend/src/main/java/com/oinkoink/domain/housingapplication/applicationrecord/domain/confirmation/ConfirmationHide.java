package com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation;

/** 상태 확인 건 숨김(명세 B19 {@code hide}). 「그냥 닫기」는 저장하지 않으므로 여기에 없다. */
public enum ConfirmationHide {
    /** 오늘(KST) 하루 숨긴다. 다음 날 다시 보인다 */
    TODAY,
    /** 이 기록의 이 확인 건만 계속 숨긴다. 후속 단계의 확인 건은 다른 키라 보인다 */
    PERMANENT
}
