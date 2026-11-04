package com.oinkoink.domain.member.domain.profile;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

/**
 * 온보딩 4-1-1 자녀 목록의 자녀 한 명({@code member_household_person} CHILD 행). 태아도 한 명으로 둔다.
 *
 * @param birthDate 생년월일 또는 출산 예정일. 기준일보다 뒤면 태아다
 * @param residentTogether 주민등록상 같은 세대인지. 태아면 null
 * @param residentTogetherState 같은 세대 여부의 응답 상태. 출생한 자녀는 ANSWERED, 태아는 NOT_APPLICABLE
 */
public record ChildProfile(LocalDate birthDate, @Nullable Boolean residentTogether, AnswerState residentTogetherState) {

    /**
     * 자녀 추가 시트의 입력으로 만든다. 오늘 이후 날짜면 태아로 보고 같은 세대 여부를 묻지 않는다.
     *
     * @throws InvalidProfileAnswerException 출생한 자녀인데 같은 세대 여부가 없을 때(넘어가기 없음)
     */
    public static ChildProfile of(LocalDate birthDate, @Nullable Boolean residentTogether, LocalDate today) {
        if (birthDate.isAfter(today)) {
            return new ChildProfile(birthDate, null, AnswerState.NOT_APPLICABLE);
        }
        if (residentTogether == null) {
            throw InvalidProfileAnswerException.invalid("출생한 자녀는 같은 세대 여부가 필요합니다: " + birthDate);
        }
        return new ChildProfile(birthDate, residentTogether, AnswerState.ANSWERED);
    }

    /** 기준일 기준 태아인지 */
    public boolean isFetus(LocalDate today) {
        return birthDate.isAfter(today);
    }
}
