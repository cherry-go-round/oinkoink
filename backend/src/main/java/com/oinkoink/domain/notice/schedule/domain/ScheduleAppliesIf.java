package com.oinkoink.domain.notice.schedule.domain;

import java.util.ArrayList;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 일정이 해당하는 대상 하나(추출 {@code applies_if_key}의 한 키, -617). 예: 신청 방법 {@code CHANNEL=ONLINE},
 * 순위 {@code RANK=1}, 소득 구간 {@code INCOME=LE50}.
 *
 * @param key 대상 종류(CHANNEL·RANK·INCOME 등). 추출이 정한 코드라 그대로 둔다
 * @param values 그 종류의 값. 둘 이상이면 그중 하나에 해당하는 사람의 일정이다({@code RANK=1,2,3})
 */
public record ScheduleAppliesIf(String key, List<String> values) {

    private static final String ALL = "ALL";

    public ScheduleAppliesIf {
        values = List.copyOf(values);
    }

    /**
     * {@code applies_if_key}를 키마다 나눈다. 모두에게 같은 일정({@code ALL}·빈 값)이면 빈 목록이다.
     *
     * <p>형식은 {@code KEY=값[,값…][,KEY=값…]}이다. 값 목록에도 쉼표가 들어가서
     * ({@code INCOME=50TO70,RANK=1,2,3}) 쉼표로 자른 조각 중 {@code =}가 없는 것은 앞 키의 값으로 붙인다.
     * 키보다 먼저 온 값 조각은 버린다.
     */
    public static List<ScheduleAppliesIf> parse(@Nullable String appliesIfKey) {
        if (appliesIfKey == null || appliesIfKey.isBlank() || ALL.equals(appliesIfKey.strip())) {
            return List.of();
        }
        List<String> keys = new ArrayList<>();
        List<List<String>> values = new ArrayList<>();
        for (String piece : appliesIfKey.split(",")) {
            String part = piece.strip();
            int equals = part.indexOf('=');
            if (equals > 0) {
                keys.add(part.substring(0, equals).strip());
                values.add(new ArrayList<>(List.of(part.substring(equals + 1).strip())));
            } else if (!part.isEmpty() && !values.isEmpty()) {
                values.getLast().add(part);
            }
        }
        List<ScheduleAppliesIf> conditions = new ArrayList<>();
        for (int i = 0; i < keys.size(); i++) {
            conditions.add(new ScheduleAppliesIf(keys.get(i), values.get(i)));
        }
        return List.copyOf(conditions);
    }
}
