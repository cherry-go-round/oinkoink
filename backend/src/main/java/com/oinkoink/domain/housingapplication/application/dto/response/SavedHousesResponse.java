package com.oinkoink.domain.housingapplication.application.dto.response;

import java.time.OffsetDateTime;
import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.application.dto.response.MyApplicationListResponse.NextSchedule;

/**
 * 저장한 주택 목록(명세 F6, -535). 신청 관리 「진행 중」 탭 맨 위의 「저장됨」 카드(진행 단계 「아직 신청 전」, 다음 할 일
 * 「신청하기」)가 쓴다. 문장과 D-day는 FE가 만든다.
 *
 * @param asOf D-day 기준 시각(KST). B2와 같다
 * @param items 신청 기록이 아직 없는 공고의 저장한 주택, 저장한 순서. 같은 공고에 공고 연결 신청 기록이 있으면(종료 포함) 빠지고
 *     그 공고는 B2 카드 {@code house}로 보인다. 지금 공고에 그 주택이 없으면 빠진다
 */
public record SavedHousesResponse(OffsetDateTime asOf, List<Item> items) {

    /**
     * 저장됨 카드 한 장.
     *
     * @param noticeId 공고 id
     * @param agency 공급기관 코드. 모르면 null
     * @param noticeTitle 공고 현재 버전 제목(B2와 같음)
     * @param corrected 정정 공고인지(B2와 같음)
     * @param recruitUnitId 「주택 바로보기 ›」의 지금 차수 모집단위 id(A15와 같음)
     * @param houseType 「주택 바로보기 ›」의 주택형
     * @param savedAt 저장한 시각(KST)
     * @param nextSchedule 접수(APPLY) 일정. B2 {@code nextSchedule}과 같은 모양이다. 접수가 끝났으면 null
     */
    public record Item(
        String noticeId,
        @Nullable String agency,
        String noticeTitle,
        boolean corrected,
        String recruitUnitId,
        String houseType,
        OffsetDateTime savedAt,
        @Nullable NextSchedule nextSchedule) {
    }
}
