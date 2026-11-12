package com.oinkoink.domain.judgment.assessment.application.dto.response;

/**
 * 처음 화면에 보여 줄 신청 구분(명세 A1·A2 `defaultTrack`).
 */
public record DefaultTrack(String trackId, Source source) {

    public enum Source {

        /** 사용자가 지정한 신청 구분 */
        MY_TRACK,

        /** 지정이 없고 지원 가능한 첫 신청 구분 */
        FIRST_MATCH,

        /** 지원 가능한 신청 구분이 없다. 첫 신청 구분을 준다 */
        ALL

    }
}
