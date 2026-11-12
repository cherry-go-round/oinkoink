package com.oinkoink.domain.member.profile.application.dto.response;

import java.time.LocalDate;
import java.util.List;

import org.jspecify.annotations.Nullable;

/**
 * 자녀 전체(명세 A27 응답). 모양은 추가 질문 A22 {@code subjects[]}와 같고 등록 순서다.
 */
public record ChildrenResponse(List<ChildSubject> children) {

    /**
     * 자녀 한 명.
     *
     * @param subjectId 자녀 행 id 문자열. 판정 요청 {@code members[].member_id}와 같다
     * @param relation 늘 {@code CHILD}
     * @param label 「자녀 n」
     */
    public record ChildSubject(String subjectId, String relation, String label, Child child) {
    }

    /**
     * @param isResidentTogether 같은 세대인지. 태아면 null
     */
    public record Child(LocalDate birthDate, @Nullable Boolean isResidentTogether) {
    }
}
