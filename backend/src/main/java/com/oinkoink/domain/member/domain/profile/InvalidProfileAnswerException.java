package com.oinkoink.domain.member.domain.profile;

/**
 * 받을 수 없는 프로필 답(명세 U1). presentation에서 400으로 변환하며 {@link #getCode()}를 오류 코드로 쓴다.
 */
public class InvalidProfileAnswerException extends RuntimeException {

    /** 카탈로그에 없는 키, 다른 단계의 키, 자료형·허용 코드·범위가 맞지 않는 값 */
    public static final String INVALID = "PROFILE_ANSWER_INVALID";

    /** 넘어가기 링크가 없는 질문에 「잘 모르겠어요」를 보냈다 */
    public static final String NOT_SKIPPABLE = "PROFILE_ANSWER_NOT_SKIPPABLE";

    private final String code;

    private InvalidProfileAnswerException(String code, String message) {
        super(message);
        this.code = code;
    }

    public static InvalidProfileAnswerException invalid(String message) {
        return new InvalidProfileAnswerException(INVALID, message);
    }

    public static InvalidProfileAnswerException notSkippable(String key) {
        return new InvalidProfileAnswerException(NOT_SKIPPABLE, "넘어갈 수 없는 질문입니다: " + key);
    }

    public String getCode() {
        return code;
    }
}
