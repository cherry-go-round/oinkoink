package com.oinkoink.domain.member.profile.application.dto.response;

import java.util.List;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;

/**
 * 세대원 카드 전체(명세 A24~A26 공통 응답, 「세대원 카드」). 저장 뒤의 카드를 카드 순서로 준다.
 */
public record HouseholdMembersResponse(List<MemberCard> members) {

    /**
     * 세대원 카드 한 장.
     *
     * @param memberId 세대원 행 id 문자열. 판정 요청 {@code members[].member_id}와 같다
     * @param relation 본인 기준 관계 코드
     * @param ordinal 같은 관계 안의 번호(「부모 1」의 1)
     * @param label 카드 제목
     * @param origin {@code ONBOARDING}(온보딩 인원으로 만듦) / {@code MANUAL}(따로 사는 가족 추가)
     * @param relationLocked 관계를 바꿀 수 없는지(온보딩 카드)
     * @param deletable 지울 수 있는지(따로 사는 가족 카드)
     * @param isComplete 두 칸을 모두 한 번은 답했는지. 아니면 「정보 입력 필요」
     */
    public record MemberCard(
        String memberId,
        String relation,
        int ordinal,
        String label,
        String origin,
        boolean relationLocked,
        boolean deletable,
        boolean isComplete,
        FieldValue birthDate,
        FieldValue isResidentTogether) {
    }

    /**
     * 카드 칸 하나의 상태와 값.
     *
     * @param value ANSWERED일 때만 있다
     */
    public record FieldValue(AnswerState answerState, @Nullable Object value) {
    }
}
