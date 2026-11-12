package com.oinkoink.domain.notice.search.application;

import org.jspecify.annotations.Nullable;

/** 공통 지역 사전의 선택값. 시·도는 district가 null이며 일반구는 parentCode로 시 전체에 연결된다. */
public record NoticeRegionOption(
    String code,
    String provinceCode,
    @Nullable String parentCode,
    String province,
    @Nullable String district) {
}
