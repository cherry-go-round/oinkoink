package com.oinkoink.domain.housingapplication.applicationrecord.domain.choice;

import java.util.List;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;

/**
 * 선정순위 선택지(B9)에 붙일 거주 지역 요약(-672). 같은 순위 규칙이 여럿인데 원문 이름이 같으면 화면이 이 글자로 나눈다.
 *
 * <p>예: 「대전광역시 유성구 거주」, 「천안시·아산시 외 4곳 거주」, 「그 밖의 지역 거주」.
 */
public final class PriorityRegionRule {
    /** 여러 곳일 때 이름을 보이는 지역 수 */
    private static final int SHOWN_REGIONS = 2;

    private PriorityRegionRule() {
    }

    /**
     * 지역이 1곳이면 이름 그대로, 여러 곳이면 앞 두 곳(시군구는 시도를 뗀다)과 나머지 수를 쓴다. 지역 없이 {@code not} 안에만 거주지
     * 조건이 있으면 나머지 지역 규칙으로 본다.
     *
     * @param regions 순위 규칙 조건식의 거주지 지역 이름. 원문 순서
     * @param excluded 거주지 조건이 {@code not} 안에 있는지
     * @return 거주지 조건이 없으면 null
     */
    public static @Nullable String describe(List<String> regions, boolean excluded) {
        if (regions.isEmpty()) {
            return excluded ? "그 밖의 지역 거주" : null;
        }
        if (regions.size() == 1) {
            return regions.getFirst() + " 거주";
        }
        String shown = regions.stream()
            .limit(SHOWN_REGIONS)
            .map(PriorityRegionRule::dropProvince)
            .collect(Collectors.joining("·"));
        int rest = regions.size() - SHOWN_REGIONS;
        return rest > 0 ? shown + " 외 " + rest + "곳 거주" : shown + " 거주";
    }

    /** 「충청남도 천안시」 → 「천안시」. 시도만 있는 이름(「서울특별시」)은 그대로다. */
    private static String dropProvince(String region) {
        int space = region.indexOf(' ');
        return space < 0 ? region : region.substring(space + 1);
    }
}
