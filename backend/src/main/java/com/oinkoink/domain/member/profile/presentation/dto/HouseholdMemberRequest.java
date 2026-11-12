package com.oinkoink.domain.member.profile.presentation.dto;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.application.dto.request.HouseholdMemberServiceRequest;
import com.oinkoink.domain.member.profile.domain.AnswerState;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/**
 * 세대원 카드 한 장(명세 A24 추가·A25 수정). A25는 보낸 내용으로 두 칸을 통째 바꾼다.
 *
 * @param relation 본인 기준 관계 코드. PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD
 * @param birthDate 생년월일. 비우면 아직 묻지 않은 상태로 저장한다
 * @param isResidentTogether 주민등록상 같은 등본인지. 비우면 아직 묻지 않은 상태로 저장한다(온보딩 카드는 늘 예)
 */
public record HouseholdMemberRequest(
    @NotBlank String relation,
    @Nullable @Valid DateAnswer birthDate,
    @Nullable @Valid BooleanAnswer isResidentTogether) {

    public HouseholdMemberServiceRequest toServiceRequest() {
        return new HouseholdMemberServiceRequest(
            relation,
            birthDate == null ? null
                : new HouseholdMemberServiceRequest.DateAnswer(birthDate.answerState(), birthDate.value()),
            isResidentTogether == null ? null
                : new HouseholdMemberServiceRequest.BooleanAnswer(
                    isResidentTogether.answerState(), isResidentTogether.value()));
    }

    /**
     * @param answerState ANSWERED 또는 UNKNOWN(잘 모르겠어요)
     * @param value ANSWERED일 때 값
     */
    public record DateAnswer(@NotNull AnswerState answerState, @Nullable LocalDate value) {
    }

    /**
     * @param answerState ANSWERED 또는 UNKNOWN(잘 모르겠어요)
     * @param value ANSWERED일 때 값
     */
    public record BooleanAnswer(@NotNull AnswerState answerState, @Nullable Boolean value) {
    }
}
