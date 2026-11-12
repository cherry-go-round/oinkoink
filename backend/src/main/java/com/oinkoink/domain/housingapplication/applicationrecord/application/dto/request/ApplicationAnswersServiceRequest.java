package com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.housingapplication.applicationrecord.application.dto.request.LinkedApplicationServiceRequest.Answers;

/**
 * 공고 연결 기록의 입력 내용 수정(명세 B12). 칸 모양은 등록(B10)과 같고 세 칸을 통째로 바꾼다.
 *
 * @param answers 칸을 보내지 않으면 미입력이다
 */
public record ApplicationAnswersServiceRequest(@Nullable Answers answers) {
}
