package com.oinkoink.domain.member.profile.domain.question;

/**
 * 추가 질문 답의 저장 범위(명세 A22 {@code saveScope}).
 */
public enum SaveScope {
    /** 프로필·세대원에 저장하고 다른 공고에서 다시 쓴다 */
    PROFILE,
    /** 그 공고 버전에만 쓴다({@code notice_specific_response}) */
    NOTICE_ONLY
}
