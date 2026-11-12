package com.oinkoink.domain.judgment.assessment.application;

/**
 * 판정 기록 재사용 키에 들어가는 회원 값. 입력 버전은 member 모듈의 {@code MemberProfileQueryService}에서 읽는다.
 */
record JudgmentMember(long memberId, long inputVersion) {
}
