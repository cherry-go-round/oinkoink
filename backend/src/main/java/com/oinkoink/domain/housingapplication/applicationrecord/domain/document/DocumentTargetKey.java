package com.oinkoink.domain.housingapplication.applicationrecord.domain.document;

import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;

/**
 * 서류를 준비하는 사람의 구분 키.
 *
 * @param value {@code SELF} 본인, {@code SPOUSE} 배우자(세대원 행이 없어 판정 엔진이 이 이름으로 낸다),
 *     {@code PERSON:{세대원 id}}, {@code HOUSEHOLD} 가구원 정보가 없어 한 항목으로 묶은 세대원
 */
public record DocumentTargetKey(String value) {
    private static final String PERSON_PREFIX = "PERSON:";
    private static final Pattern FORMAT = Pattern.compile("SELF|SPOUSE|HOUSEHOLD|PERSON:[1-9][0-9]{0,17}");

    public DocumentTargetKey {
        if (!FORMAT.matcher(value).matches()) {
            throw new IllegalArgumentException("서류 대상자 키 형식이 아닙니다.");
        }
    }

    /** 세대원 키의 id. 본인·배우자·세대원 묶음이면 null이다. */
    public @Nullable Long personId() {
        return value.startsWith(PERSON_PREFIX) ? Long.valueOf(value.substring(PERSON_PREFIX.length())) : null;
    }
}
