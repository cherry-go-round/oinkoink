package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.request;

import java.util.List;
import java.util.Map;

/**
 * 세대원 한 사람의 사실값. 부모·세대 합계 값은 보내지 않는다(-270 D27).
 *
 * <p>relation은 카탈로그 관계 코드(CHILD·PARENT·GRANDPARENT 등)를 그대로 보낸다. 배우자는 사람을 만들지 않고
 * 본인 칸 {@code spouse_*}로 보내며, 엔진이 member_id {@code SPOUSE}로 만든다(-414 D3).
 */
public record Member(
    String memberId,
    String relation,
    Map<String, Object> facts,
    List<String> unknownFields,
    List<String> notApplicableFields) {
}
