package com.oinkoink.domain.notice.domain;

import java.util.List;

import org.jspecify.annotations.Nullable;

/** 공통 지역 선택 계약. 전국/선택 없음은 빈 코드 목록으로 정규화한다. */
public record RegionSelection(String provinceCode, @Nullable String districtCode) {

    public RegionSelection {
        if (!provinceCode.matches("[0-9]{5}|ALL") || (districtCode != null
            && (!districtCode.matches("[0-9]{5}") || !districtCode.startsWith(provinceCode.substring(0, 2))))) {
            throw new IllegalArgumentException("지역 선택의 시·도와 시·군·구가 일치해야 합니다.");
        }
    }

    public String regionCode() {
        return districtCode == null ? provinceCode : districtCode;
    }

    public static boolean matches(String requested, String actual) {
        if (requested.equals("ALL")) {
            return true;
        }
        if (actual.equals(requested.substring(0, 2) + "000")) {
            return true;
        }
        if (requested.endsWith("000")) {
            return actual.startsWith(requested.substring(0, 2));
        }
        if (requested.endsWith("0")) {
            return actual.startsWith(requested.substring(0, 4));
        }
        return requested.equals(actual) || actual.equals(requested.substring(0, 2) + "000")
            || actual.equals(requested.substring(0, 4) + "0");
    }

    public static boolean matchesAny(List<String> requested, List<String> actual, boolean nationwide) {
        return requested.isEmpty() || requested.contains("ALL") || nationwide
            || requested.stream().anyMatch(code -> actual.stream().anyMatch(region -> matches(code, region)));
    }
}
