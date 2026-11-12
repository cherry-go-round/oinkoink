package com.oinkoink.domain.housingapplication.applicationrecord.domain;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Set;

import org.jspecify.annotations.Nullable;

/**
 * 직접 입력 기록의 공고(명세 B11·B13). 공고명·공급기관·링크는 앞뒤 공백을 지운 값이고, 빈 공급기관·링크는 null이다.
 *
 * @param agency 공급기관. 없으면 null
 * @param url http·https 공고 링크. 없으면 null
 */
public record ManualNotice(String name, @Nullable String agency, @Nullable String url) {

    private static final Set<String> URL_SCHEMES = Set.of("http", "https");

    /**
     * 회원이 보낸 값을 정리하고 검사한다.
     *
     * @throws InvalidApplicationRecordException 빈 공고명이거나 http·https 링크가 아님
     */
    public static ManualNotice of(String rawName, @Nullable String rawAgency, @Nullable String rawUrl) {
        String name = rawName.strip();
        if (name.isEmpty()) {
            throw new InvalidApplicationRecordException("공고명이 비었습니다.");
        }
        String url = blankToNull(rawUrl);
        if (url != null && !isWebUrl(url)) {
            throw new InvalidApplicationRecordException("공고 링크는 http·https 주소여야 합니다.");
        }
        return new ManualNotice(name, blankToNull(rawAgency), url);
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.strip();
    }

    private static boolean isWebUrl(String url) {
        try {
            URI uri = new URI(url);
            String scheme = uri.getScheme();
            return scheme != null && URL_SCHEMES.contains(scheme.toLowerCase(Locale.ROOT)) && uri.getHost() != null;
        } catch (URISyntaxException exception) {
            return false;
        }
    }
}
