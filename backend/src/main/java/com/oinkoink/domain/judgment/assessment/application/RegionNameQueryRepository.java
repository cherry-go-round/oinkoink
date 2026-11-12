package com.oinkoink.domain.judgment.assessment.application;

import java.util.List;
import java.util.Map;

/**
 * 지역 이름 읽기 계약. 읽기만 한다.
 */
public interface RegionNameQueryRepository {

    /**
     * 지역 코드(5자리)의 정식 이름({@code housing.region.full_name}). 표에 없는 코드는 결과에 없다.
     */
    Map<String, String> findFullNames(List<String> codes);
}
