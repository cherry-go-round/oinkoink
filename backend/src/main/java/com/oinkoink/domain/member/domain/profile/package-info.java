/**
 * 회원 프로필 업무 규칙(-281): 컬럼 카탈로그 항목 정의, 응답 상태, 온보딩 단계 저장과 후속 항목 상태 다시 계산, 완료 판단.
 * 저장 방식은 ADR 0009(항목마다 값 칼럼 + {@code _state} 칼럼)를 따른다.
 */
@NullMarked
package com.oinkoink.domain.member.domain.profile;

import org.jspecify.annotations.NullMarked;
