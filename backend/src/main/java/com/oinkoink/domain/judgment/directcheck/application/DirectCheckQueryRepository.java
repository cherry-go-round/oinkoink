package com.oinkoink.domain.judgment.directcheck.application;

import java.util.Set;

/**
 * 직접 확인 조건 「해당 없음」 체크(-665) 읽기 계약. 읽기만 한다. 쓰는 쪽은 {@code DirectCheckWriter}다.
 */
public interface DirectCheckQueryRepository {

    /**
     * 회원이 이 공고 버전에서 「해당 없음」으로 체크한 규칙 id(A3 {@code conditionId}). 체크가 없으면 빈 집합이다.
     *
     * @param noticeVersionId 판정 기록의 공고 버전. 규칙 차수와 상관없이 그 버전의 체크를 모두 읽는다
     */
    Set<String> findCheckedRuleIds(long memberId, long noticeVersionId);
}
