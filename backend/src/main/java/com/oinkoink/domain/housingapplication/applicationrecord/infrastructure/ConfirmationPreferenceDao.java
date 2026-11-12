package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.time.LocalDate;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.domain.confirmation.ConfirmationHide;

/**
 * 상태 확인 건 숨김 설정 저장(-313). 기록 × 확인 건 키에 한 행이고, 없으면 만들고 있으면 그 숨김만 고친다. 오늘 숨김과 다시 보지
 * 않기는 서로 지우지 않는다. 해소 시각({@code resolved_at})은 쓰지 않는다. 해소는 조회할 때 상태로 다시 계산한다.
 */
@Repository
public class ConfirmationPreferenceDao {
    private final JdbcClient jdbc;

    public ConfirmationPreferenceDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * @param applicationId 소유 확인을 마친 신청 기록 내부 id
     * @param confirmationKey {@code StatusConfirmationKey.value()} 문자열
     * @param today 오늘(KST). 오늘 숨김이면 이 날짜를 저장한다
     */
    public void hide(long applicationId, String confirmationKey, ConfirmationHide hide, LocalDate today) {
        String sql = switch (hide) {
            case TODAY -> """
                insert into housing.confirmation_preference
                    (housing_application_record_id, confirmation_key, hidden_until_kst_date)
                values (:applicationId, :confirmationKey, :today)
                on conflict (housing_application_record_id, confirmation_key)
                do update set hidden_until_kst_date = excluded.hidden_until_kst_date
                """;
            case PERMANENT -> """
                insert into housing.confirmation_preference
                    (housing_application_record_id, confirmation_key, hidden_permanently)
                values (:applicationId, :confirmationKey, true)
                on conflict (housing_application_record_id, confirmation_key)
                do update set hidden_permanently = true
                """;
        };
        jdbc.sql(sql)
            .param("applicationId", applicationId)
            .param("confirmationKey", confirmationKey)
            .param("today", today)
            .update();
    }
}
