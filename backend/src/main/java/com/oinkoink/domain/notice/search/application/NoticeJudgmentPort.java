package com.oinkoink.domain.notice.search.application;

import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고 목록(A11·A13)이 붙이는 회원의 공고별 대표 판정. 판정 모듈이 구현한다.
 *
 * <p>공고 모듈은 판정 모듈보다 앞 순서라 판정 모듈을 참조하지 않는다. 그래서 목록에 필요한 값만 이 계약으로 받는다.
 * 목록은 이전 기준 결과를 보이지 않으므로(-249) 구현은 판정 기록을 재사용하거나 남기지 않는다.
 */
public interface NoticeJudgmentPort {

    /**
     * @param memberId 토큰의 회원 id
     * @return 받은 순서대로 공고 버전마다 하나. DB에 없는 공고 버전은 뺀다
     */
    List<Judgment> findJudgments(long memberId, List<String> noticeVersionIds);

    /**
     * 공고 한 건의 대표 판정.
     *
     * @param outcome {@link Status#JUDGED}일 때만 채운다
     * @param tracks {@link Status#JUDGED}일 때만 채운다(경로가 없으면 빈 목록). 그 밖에는 null
     */
    record Judgment(
        String noticeVersionId,
        Status status,
        @Nullable Outcome outcome,
        @Nullable List<TrackIdentity> tracks) {

        public static Judgment withoutResult(String noticeVersionId, Status status) {
            return new Judgment(noticeVersionId, status, null, null);
        }
    }

    /** 화면이 분기하는 판정 상태. 이름이 A11 응답의 {@code assessment.state}로 그대로 나간다. */
    enum Status {
        /** 판정 결과가 있다 */
        JUDGED,
        /** 프로필이 없다 */
        NOT_EVALUATED,
        /** 공개된 규칙이 없다 */
        UPDATING,
        /** 판정 미지원 공고 */
        NOT_SUPPORTED,
        /** 판정 API가 실패했거나 응답을 받지 못했다 */
        FAILED
    }

    /**
     * 공고 단위 대표 결과.
     *
     * @param result ELIGIBLE·INELIGIBLE·NEEDS_INPUT·NEEDS_REVIEW
     * @param bestRank 대표 결과를 낸 신청 경로의 예상 순위. 순위로 나뉘지 않으면 null
     */
    record Outcome(String result, int eligibleCount, int totalCount, @Nullable Integer bestRank) {
    }

    /**
     * 신청 경로 하나가 회원에게 맞는 유형인지. 목록의 신청자 유형 칩이 쓴다.
     *
     * @param idStatus MATCH·NO_MATCH 등 식별 상태. 판정 API가 주지 않았으면 null
     */
    record TrackIdentity(String applyTrackId, @Nullable String idStatus) {
    }
}
