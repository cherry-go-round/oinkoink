package com.oinkoink.domain.member.profile.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

/**
 * 저장 전 확인(CHG). 저장하지 않고 이 수정이 미칠 영향과 바뀔 항목만 돌려준다. 안내 문장은 FE가 만든다(ADR 0013).
 *
 * @param affectedNoticeCount 결과가 달라질 수 있는 공고 수(진행 중 LINKED 신청 공고 수)
 * @param changes 저장하면 바뀌는 항목. 앞선 답을 바꿔 후속 질문이 함께 바뀌는 항목도 포함한다. 바뀌는 게 없으면 빈 목록
 */
public record ProfileChangePreviewResponse(int affectedNoticeCount, List<Change> changes) {

    /**
     * 바뀌는 항목 하나의 이전·새 값.
     *
     * @param key 카탈로그 컬럼명
     * @param previousState 저장 전 응답 상태
     * @param previousValue 저장 전 값. ANSWERED가 아니면 null(목록의 「해당 없음」은 빈 배열)
     * @param newState 저장하면 될 응답 상태
     * @param newValue 저장하면 될 값. ANSWERED가 아니면 null
     */
    public record Change(String key, AnswerState previousState, @Nullable Object previousValue,
        AnswerState newState, @Nullable Object newValue) {
    }
}
