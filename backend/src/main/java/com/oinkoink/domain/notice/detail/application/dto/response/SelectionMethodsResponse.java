package com.oinkoink.domain.notice.detail.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 공고의 선정 방식(A5, -357, 명세 A5). 사용자와 무관한 공고 데이터다. 화면 문장은 FE가 만든다.
 *
 * @param noticeDate 현재 버전의 공고일. 원문에서 못 찾으면 null
 * @param tracks 신청 구분별 선정 방식. 추출 순서. 공개한 분석 결과가 없으면 빈 목록
 */
public record SelectionMethodsResponse(String noticeId, @Nullable LocalDate noticeDate, List<Track> tracks) {

    /**
     * @param stepCodes 선정 단계 코드(고정 8개). 목록 밖 값은 OTHER
     * @param rankLevels 순위를 주는 규칙의 원문을 순위별로 묶은 것. 순위 오름차순
     * @param tieBreakerSourceText 동점 처리 원문 그대로. 없으면 null
     * @param priorityRatio 우선공급 비율(%). 없으면 null
     * @param shortfallTransferTrackId 미달 물량 전환 대상 신청 구분. 추출이 채우지 않았거나 같은 공고 버전에 없으면 null
     * @param waitlistValidity 예비입주자 유지기간. 공고에 없으면 null
     */
    public record Track(
        String trackId,
        List<String> stepCodes,
        List<RankLevel> rankLevels,
        @Nullable String tieBreakerSourceText,
        @Nullable Double priorityRatio,
        @Nullable String shortfallTransferTrackId,
        @Nullable WaitlistValidity waitlistValidity,
        int evidenceCount) {
    }

    /**
     * @param labels 그 순위를 주는 규칙의 원문 표기. 공고 기재 순서
     */
    public record RankLevel(int rank, List<String> labels) {
    }

    /**
     * @param value 유지기간 값. {@code noLimit}이면 null
     * @param unit DAYS·WEEKS·MONTHS·YEARS. {@code noLimit}이면 null
     * @param startEvent 기간 시작 시점(일정 이벤트 코드, 예: WINNER_ANNOUNCE). {@code noLimit}이면 null
     * @param noLimit 공고가 예비자 유효기간을 따로 두지 않음(영구, -497)
     */
    public record WaitlistValidity(@Nullable Integer value, @Nullable String unit, @Nullable String startEvent,
        boolean noLimit) {
    }
}
