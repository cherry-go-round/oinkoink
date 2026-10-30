package com.oinkoink.domain.judgment.dto.response;

import java.util.List;

import com.oinkoink.domain.judgment.dto.AskField;
import com.oinkoink.domain.judgment.dto.Rank;
import com.oinkoink.domain.judgment.dto.ScopeUnit;
import com.oinkoink.domain.judgment.dto.Track;

/**
 * 신청 경로 하나의 판정 결과(02 경로 칩·내 자격 카드). 판정 API 응답의 경로 칸에서 화면이 쓰는 값만 옮긴다.
 *
 * @param idStatus 경로 식별 상태(MATCH·NO_MATCH·NEED_USER_INFO·NEED_NOTICE_CHECK)
 * @param result 경로 결과(ELIGIBLE·NEEDS_INPUT·NEEDS_REVIEW·INELIGIBLE)
 * @param mainReason 결과 사유 한 줄
 * @param fieldsToAsk 이 경로에서 추가로 물을 칸("추가 확인이 필요해요 (n)")
 */
public record TrackJudgment(
    String applyTrackId,
    String idStatus,
    String result,
    ScopeUnit bestScopeUnit,
    String mainReason,
    Rank rank,
    List<AskField> fieldsToAsk) {

    public static TrackJudgment from(Track track) {
        return new TrackJudgment(
            track.applyTrackId(),
            track.identification() == null ? null : track.identification().idStatus(),
            track.result(),
            track.bestScopeUnit(),
            track.mainReason(),
            track.rank(),
            track.fieldsToAsk() == null ? List.of() : track.fieldsToAsk());
    }

}
