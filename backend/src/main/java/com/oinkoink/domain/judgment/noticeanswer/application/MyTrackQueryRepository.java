package com.oinkoink.domain.judgment.noticeanswer.application;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 회원이 공고에서 지정한 내 신청 구분(A6 -358) 읽기 계약. 읽기만 한다. 쓰는 쪽은 {@code MyTrackWriter}다.
 */
public interface MyTrackQueryRepository {

    /**
     * 회원이 이 공고에서 지정한 신청 구분의 추출 계약 id. 지정하지 않았으면 비어 있다.
     */
    Optional<String> findMyTrackId(long memberId, long noticeId);

    /**
     * 여러 공고의 내 신청 구분을 한 번에 읽는다(다건 판정). 공고 id → 원천 신청 구분 id, 지정하지 않은 공고는 없다.
     */
    Map<Long, String> findMyTrackIds(long memberId, List<Long> noticeIds);
}
