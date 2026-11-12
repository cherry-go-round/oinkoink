package com.oinkoink.domain.housingapplication.applicationrecord.application.confirmation;

import java.time.LocalDate;
import java.util.Set;

/**
 * 상태 확인 건 숨김 설정({@code housing.confirmation_preference}) 읽기 계약(-313). 저장은
 * {@code infrastructure.ConfirmationPreferenceDao}가 한다.
 */
public interface ConfirmationPreferenceQueryRepository {

    /**
     * 회원의 기록 중 지금 숨김 중인 확인 건. 다시 보지 않기로 했거나, 오늘 숨김 날짜가 오늘(KST) 이후인 건이다.
     *
     * @param today 오늘(KST). 어제 숨긴 건은 오늘 다시 보인다
     */
    Set<HiddenConfirmation> findHiddenConfirmations(long memberId, LocalDate today);

    /**
     * @param applicationId 신청 기록 내부 id
     * @param confirmationKey {@code StatusConfirmationKey.value()} 문자열
     */
    record HiddenConfirmation(long applicationId, String confirmationKey) {
    }
}
