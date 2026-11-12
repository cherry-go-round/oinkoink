package com.oinkoink.domain.member.profile.presentation.dto;

import java.time.LocalDate;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotNull;

/**
 * 자녀 한 명 추가(명세 A27). 기존 자녀는 그대로 둔다.
 *
 * @param birthDate 생년월일 또는 출산 예정일. 오늘 이후면 태아다
 * @param isResidentTogether 주민등록상 같은 세대인지. 출생한 자녀는 필수, 태아는 보내지 않는다
 */
public record ChildAddRequest(@NotNull LocalDate birthDate, @Nullable Boolean isResidentTogether) {
}
