package com.oinkoink.domain.member.member.domain;

import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.jspecify.annotations.NullMarked;

/**
 * 가입 때 동의를 받는 약관 항목(결정 21). 항목 id는 FE 가입 화면(H2)의 약관 id와 같다.
 *
 * <p>버전은 약관 시행일이다. 서버가 정한 현재 버전으로 동의 내역을 남기며, 클라이언트가 보낸 버전은 받지 않는다.
 * 약관 내용이 바뀌면 버전을 올리고, DB의 {@code term_code} CHECK 제약과 함께 맞춘다.
 */
@NullMarked
public enum TermType {

    SERVICE("service", "서비스 이용약관", true, "2026-11-01"),
    PRIVACY("privacy", "개인정보 수집·이용", true, "2026-11-10"),
    SENSITIVE("sensitive", "민감정보 수집·이용", true, "2026-11-01");

    private final String id;
    private final String title;
    private final boolean required;
    private final String currentVersion;

    TermType(String id, String title, boolean required, String currentVersion) {
        this.id = id;
        this.title = title;
        this.required = required;
        this.currentVersion = currentVersion;
    }

    /** FE가 보낸 약관 id로 항목을 찾는다. 모르는 id면 비어 있다 */
    public static Optional<TermType> findById(String id) {
        return Arrays.stream(values()).filter(term -> term.id.equals(id)).findFirst();
    }

    /** 동의한 항목에서 빠진 필수 약관. 비어 있으면 가입할 수 있다 */
    public static List<TermType> findMissingRequiredTerms(Collection<TermType> agreedTerms) {
        return Arrays.stream(values())
            .filter(term -> term.required && !agreedTerms.contains(term))
            .toList();
    }

    public String getId() {
        return id;
    }

    public String getTitle() {
        return title;
    }

    public boolean isRequired() {
        return required;
    }

    public String getCurrentVersion() {
        return currentVersion;
    }
}
