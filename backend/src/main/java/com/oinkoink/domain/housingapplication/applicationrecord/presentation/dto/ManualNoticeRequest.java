package com.oinkoink.domain.housingapplication.applicationrecord.presentation.dto;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * 직접 입력 기록의 입력 내용 수정(명세 B13). 칸·검사는 등록(B11)과 같고 세 칸을 통째로 바꾼다.
 *
 * @param name 회원이 적은 공고명. 앞뒤 공백을 지워 저장한다
 * @param agency 자유 입력 공급기관. 비우면 null
 * @param url 공고 링크. http·https만
 */
public record ManualNoticeRequest(
    @NotBlank @Size(max = 200) String name,
    @Nullable @Size(max = 100) String agency,
    @Nullable @Size(max = 2048) String url) {
}
