package com.oinkoink.domain.judgment.directcheck.application.dto.response;

/**
 * 직접 확인 조건 체크·체크 풀기(A31·A32, -665)의 결과. 화면은 이 값으로 A3 줄의 {@code checked}를 바꾼다.
 *
 * @param conditionId 요청한 조건(A3 {@code conditionId})
 * @param checked 요청을 처리한 뒤 「해당 없음」 체크 상태. 체크하기는 늘 true, 체크 풀기는 늘 false
 */
public record DirectCheckResponse(String conditionId, boolean checked) {
}
