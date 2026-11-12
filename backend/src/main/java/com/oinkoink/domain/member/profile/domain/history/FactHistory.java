package com.oinkoink.domain.member.profile.domain.history;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;

/**
 * 프로필 시점별 값의 대상 칸과 행을 쌓는 규칙(-578, ADR 0020). 내 정보 수정은 모두 「현실이 바뀜」으로 보고, 바뀐 값은
 * 저장한 날부터 적용한다. 기준일에 맞는 값은 판정 엔진이 고른다.
 *
 * <p>바뀐 칸마다:
 * <ol>
 *     <li>가장 늦은 행이 오늘이면 그 행을 덮어쓴다(같은 날 여러 번 고침)</li>
 *     <li>가장 늦은 행이 모름·미입력이면 그 행을 덮어쓴다. 「몰랐던 것을 알게 됨」이라 시점을 나누지 않는다.
 *     행이 없을 때도 첫 행이 된다</li>
 *     <li>그 밖에는 오늘부터의 행을 더한다</li>
 *     <li>거주지 칸은 하나라도 오늘부터의 행이 생기면 모두 같은 날부터의 행을 둔다. 엔진이 거주 기간을 시작일부터
 *     기준일까지로 계산해서 주소와 시작일이 함께 바뀌어야 한다</li>
 * </ol>
 */
public final class FactHistory {

    /** 거주지 칸. 같은 날부터의 행으로 함께 남긴다 */
    public static final List<String> RESIDENCE_KEYS = List.of("residence_sido", "residence_sigungu",
        "residence_move_in_date", "residence_start_date", "sido_residence_start_date");

    /** 이력 대상 칸. 살면서 바뀌고 공고가 기준일 현재 값으로 보는 본인 표 칸이다 */
    public static final Set<String> KEYS = Set.of(
        // 소득
        "applicant_monthly_income", "spouse_has_income", "spouse_monthly_income",
        "co_registered_parents_monthly_income", "co_registered_members_monthly_income",
        // 자산
        "applicant_total_assets", "spouse_total_assets", "co_registered_parents_total_assets",
        "co_registered_members_total_assets",
        // 자동차
        "owns_car", "applicant_car_value", "spouse_car_value", "co_registered_parents_car_value",
        "co_registered_members_car_value",
        // 무주택
        "owns_house", "household_member_owns_house", "spouse_owns_house", "co_registered_parents_owns_house",
        "co_registered_members_owns_house", "supported_ascendant_owns_house",
        // 거주지
        "residence_sido", "residence_sigungu", "residence_move_in_date", "residence_start_date",
        "sido_residence_start_date",
        // 세대주·수급 자격
        "is_household_head", "welfare_qualifications");

    private FactHistory() {
    }

    /** 저장 전후 답에서 값이나 상태가 바뀐 대상 칸의 새 답. 없는 칸은 미입력으로 본다. 입력일만 다르면 바뀐 게 아니다 */
    public static Map<String, ProfileAnswer> findChanges(Map<String, ProfileAnswer> before,
        Map<String, ProfileAnswer> after) {
        Map<String, ProfileAnswer> changes = new LinkedHashMap<>();
        after.forEach((key, answer) -> {
            ProfileAnswer old = before.getOrDefault(key, ProfileAnswer.notAnswered());
            if (KEYS.contains(key)
                && (old.state() != answer.state() || !Objects.equals(old.value(), answer.value()))) {
                changes.put(key, answer);
            }
        });
        return changes;
    }

    /**
     * 바뀐 칸 → 저장할 행. 행은 (칸, 적용 시작일)로 덮어쓴다.
     *
     * @param changes 값이나 상태가 바뀐 대상 칸의 새 답({@link #findChanges})
     * @param latest 칸별 가장 늦은 행. 행이 없는 칸은 키가 없다
     * @return 칸 → 저장할 행
     */
    public static Map<String, FactRecord> decide(Map<String, ProfileAnswer> changes, Map<String, FactRecord> latest,
        LocalDate today) {
        Map<String, FactRecord> writes = new LinkedHashMap<>();
        boolean residenceAdded = false;
        for (Map.Entry<String, ProfileAnswer> change : changes.entrySet()) {
            String key = change.getKey();
            if (!KEYS.contains(key)) {
                continue;
            }
            FactRecord last = latest.get(key);
            LocalDate from = last != null && keepsDate(last, today) ? last.from() : today;
            writes.put(key, FactRecord.of(from, change.getValue()));
            residenceAdded |= RESIDENCE_KEYS.contains(key) && last != null && !last.from().equals(from);
        }
        if (residenceAdded) {
            alignResidence(writes, latest, today);
        }
        return writes;
    }

    // 같은 날 고친 행이 아니고 모름·미입력이었으면 그 날짜를 둔다
    private static boolean keepsDate(FactRecord last, LocalDate today) {
        return !last.from().equals(today)
            && (last.state() == AnswerState.UNKNOWN || last.state() == AnswerState.NOT_ANSWERED);
    }

    // 거주지 칸을 모두 오늘부터의 행으로 맞춘다. 안 바뀐 칸은 가장 늦은 값을 오늘부터 다시 둔다
    private static void alignResidence(Map<String, FactRecord> writes, Map<String, FactRecord> latest,
        LocalDate today) {
        for (String key : RESIDENCE_KEYS) {
            FactRecord write = writes.get(key);
            if (write != null) {
                writes.put(key, write.startingFrom(today));
                continue;
            }
            FactRecord last = latest.get(key);
            if (last != null && !last.from().equals(today)) {
                writes.put(key, last.startingFrom(today));
            }
        }
    }
}
