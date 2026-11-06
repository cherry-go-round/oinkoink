package com.oinkoink.domain.preparation.presentation.dto;

import java.time.LocalDate;
import java.time.LocalTime;

import org.jspecify.annotations.Nullable;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.oinkoink.domain.preparation.domain.CustomTaskInput;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 할 일 추가·수정 요청 본문. 길이는 여기서 검사하고, 제목·메모·기한의 관계는 {@link CustomTaskInput}이 검사한다.
 *
 * @param dueTime 기한의 시각(HH:mm). 날짜 없이 시각만 보낼 수 없다
 * @param applicationId 할 일을 붙일 신청 기록. 붙이지 않으면 null
 */
public record TaskRequest(
    @NotBlank @Size(max = 200) String title,
    @Nullable LocalDate dueDate,
    @Nullable @JsonFormat(pattern = "HH:mm") LocalTime dueTime,
    @Nullable @Size(max = 2000) String memo,
    @Nullable Long applicationId) {

    public CustomTaskInput toInput() {
        return new CustomTaskInput(title, dueDate, dueTime, memo, applicationId);
    }
}
