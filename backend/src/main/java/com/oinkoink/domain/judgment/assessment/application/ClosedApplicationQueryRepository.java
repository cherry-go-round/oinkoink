package com.oinkoink.domain.judgment.assessment.application;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 판정 요청의 과거 신청 기록(history.records)에 싣는 회원의 종료 목록 기록. 신청 기록은 뒤 모듈(housingapplication)에
 * 있어 판정이 이 인터페이스를 정하고 그 모듈이 구현한다(-242). 판정에서 기록을 쓰는 규칙은 엔진이 정한다.
 */
public interface ClosedApplicationQueryRepository {

    /** 종료 목록 기록. 진행 중 기록은 넣지 않는다. 없으면 빈 목록 */
    List<ClosedApplication> findClosedApplications(long memberId);

    /**
     * @param source {@code LINKED} 공고 연결 · {@code MANUAL} 직접 입력
     * @param noticeId 공고 연결 기록의 서비스 공고 id(N-…)
     * @param productKey 공고의 상품 키. 직접 입력이거나 공고에 상품이 없으면 null
     * @param regions 기록한 신청 구분(정할 수 없으면 공고 전체) 모집단위의 시·도·시·군·구 이름. 직접 입력이면 빈 목록
     * @param status 마지막 진행 상태. 계약 완료로 종료하면 {@code CONTRACTED}이고 종료 사유는 null이다
     * @param terminationReason {@code NOT_SELECTED}·{@code WITHDRAWN}·{@code OTHER}
     * @param recordedAt 기록을 마지막으로 저장한 시각(B2·B3 {@code statusRecordedAt})
     */
    record ClosedApplication(
        String applicationId,
        String source,
        @Nullable String noticeId,
        @Nullable String productKey,
        List<String> regions,
        String status,
        @Nullable String terminationReason,
        OffsetDateTime recordedAt) {
    }
}
