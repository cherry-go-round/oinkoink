package com.oinkoink.domain.notice.detail.domain;

import java.util.List;
import java.util.Map;

/** 전세임대 계산에 필요한 기존 lookup_table의 값과 원본 식별자. */
public record JeonseTable(String kind, String naturalKey, List<Axis> axes,
    Map<String, Object> cells, String unit, List<String> evidenceIds) {

    public record Axis(String name, List<String> values) {
    }
}
