package com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition;

import java.util.List;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.ScopeUnit;

/**
 * 자동 판정에 넣지 않은 신청 제한 조건(-392, 직접 확인할 사항). 결격 칼럼 규칙과 재추출 전 막는 효과의
 * 자가 확인 규칙이다. 종합에서 빠지고 조건 목록에도 종합 제외 줄(사유 DIRECT_CHECK)로 있다.
 * 엔진은 안내 문장을 만들지 않는다(칼럼과 근거 조항만).
 *
 * @param columns 결격 칼럼(카탈로그 키·이름). 옛 자가 확인 규칙은 비어 있다
 */
public record CheckGuide(
    String ruleId,
    String stage,
    ScopeUnit scopeUnit,
    List<Column> columns,
    List<String> evidenceClauseIds) {

    /**
     * @param name 카탈로그 이름(고정 이름, AI가 만든 문장이 아니다)
     */
    public record Column(String key, String name) {
    }
}
