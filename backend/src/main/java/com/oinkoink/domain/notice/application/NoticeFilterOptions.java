package com.oinkoink.domain.notice.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

public record NoticeFilterOptions(List<String> agencies, List<SupplyType> supplyTypes,
    List<RegionOption> regions, List<String> statuses, List<String> applicantTypes, List<String> results) {

    public record SupplyType(String code, List<Product> products) {
    }

    public record Product(String key, String label) {
    }

    public record RegionOption(String code, String provinceCode, @Nullable String parentCode,
        String province, @Nullable String district) {
    }
}
