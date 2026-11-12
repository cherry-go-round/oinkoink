package com.oinkoink.domain.judgment.assessment.application;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.judgment.assessment.application.dto.response.Comparison;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.BaseDate;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Display;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.DisplayPart;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.Threshold;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.display.ThresholdRef;

/**
 * 판정 응답의 사유 문구 재료(display) → 명세 공통 비교 모델(-355). A1 blockingConditions·A3 conditions·A4가 같이 쓴다.
 *
 * <p>값은 옮기기만 한다. 화면 문장은 FE가 만든다. 기준표 축 이름은 API 이름 규칙대로 camelCase로 바꾼다.
 */
final class ComparisonMapper {

    /** 기준일의 kind를 판정 응답 기준일 목록에서 못 찾으면 공고일로 본다 */
    private static final String DEFAULT_BASE_DATE_KIND = "NOTICE_DATE";

    private ComparisonMapper() {
    }

    /**
     * 비교가 하나인 재료. 기준값이 없으면(비교가 여럿이거나 비교 꼴이 아님) null이다.
     *
     * @param baseDates 판정 응답 {@code judged.base_dates}. 기준일의 kind를 찾는다
     */
    static @Nullable Comparison toComparison(@Nullable Display display, List<BaseDate> baseDates) {
        if (display == null || display.threshold() == null) {
            return null;
        }
        return new Comparison(display.field(), display.agg(), toThreshold(display.threshold()), display.userValue(),
            toBaseDate(display.baseDate(), baseDates));
    }

    static List<Comparison.Part> toParts(@Nullable Display display) {
        if (display == null || display.parts() == null) {
            return List.of();
        }
        return display.parts().stream()
            .filter(part -> part.threshold() != null)
            .map(ComparisonMapper::toPart)
            .toList();
    }

    private static Comparison.Part toPart(DisplayPart part) {
        return new Comparison.Part(part.field(), part.agg(), toThreshold(part.threshold()), part.userValue(),
            part.result());
    }

    private static Comparison.Threshold toThreshold(Threshold threshold) {
        return new Comparison.Threshold(threshold.op(), threshold.value(), threshold.unit(), toRef(threshold.ref()));
    }

    private static Comparison.@Nullable Ref toRef(@Nullable ThresholdRef ref) {
        if (ref == null) {
            return null;
        }
        Map<String, @Nullable Object> axes = new LinkedHashMap<>();
        if (ref.axes() != null) {
            ref.axes().forEach((name, value) -> axes.put(toCamelCase(name), value));
        }
        return new Comparison.Ref(ref.lookupTableId(), axes, ref.sourceLabel());
    }

    private static Comparison.@Nullable BaseDate toBaseDate(@Nullable LocalDate date, List<BaseDate> baseDates) {
        if (date == null) {
            return null;
        }
        String kind = baseDates.stream()
            .filter(baseDate -> date.equals(baseDate.date()))
            .map(BaseDate::kind)
            .findFirst()
            .orElse(DEFAULT_BASE_DATE_KIND);
        return new Comparison.BaseDate(kind, date);
    }

    /** household_size → householdSize */
    static String toCamelCase(String snake) {
        StringBuilder camel = new StringBuilder(snake.length());
        boolean upper = false;
        for (char c : snake.toCharArray()) {
            if (c == '_') {
                upper = true;
            } else {
                camel.append(upper ? Character.toUpperCase(c) : c);
                upper = false;
            }
        }
        return camel.toString();
    }
}
