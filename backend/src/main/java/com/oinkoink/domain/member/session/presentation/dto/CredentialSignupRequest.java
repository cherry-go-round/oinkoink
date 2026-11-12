package com.oinkoink.domain.member.session.presentation.dto;

import java.util.List;
import java.util.Objects;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/**
 * 아이디·비밀번호 회원가입 요청(-470). 카카오 가입과 달리 가입용 임시 토큰이 없고 아이디·비밀번호를 직접 받는다.
 *
 * @param loginId 아이디(필수). 영문 소문자로 시작하는 소문자·숫자 4~20자
 * @param password 비밀번호 원문(필수). 영문·숫자를 포함하고 공백이 없는 8~64자. 저장하거나 로그에 남기지 않는다
 * @param agreedTermIds 동의한 약관 id 목록(필수, 예: service·privacy·sensitive). 필수 약관이 모두 있어야 가입된다
 * @param deviceId 기기 식별값(선택). Refresh 토큰을 기기별로 구분하는 데 참고한다
 */
public record CredentialSignupRequest(
    @NotBlank @Pattern(regexp = LOGIN_ID_PATTERN, message = "아이디 형식이 올바르지 않습니다.") String loginId,
    @NotBlank @Pattern(regexp = PASSWORD_PATTERN, message = "비밀번호 형식이 올바르지 않습니다.") String password,
    @NotNull List<@NotBlank String> agreedTermIds,
    @Nullable String deviceId) {

    /** 아이디: 영문 소문자로 시작하는 소문자·숫자 4~20자 */
    public static final String LOGIN_ID_PATTERN = "^[a-z][a-z0-9]{3,19}$";

    /** 비밀번호: 영문과 숫자를 모두 포함하고 공백이 없는 8~64자(특수문자 허용) */
    public static final String PASSWORD_PATTERN = "^(?=.*[A-Za-z])(?=.*\\d)\\S{8,64}$";

    /** 비밀번호를 아이디와 같게 둘 수 없다 */
    @AssertTrue(message = "비밀번호를 아이디와 다르게 설정해 주세요.")
    public boolean isPasswordDifferentFromLoginId() {
        // 비어 있는 값은 @NotBlank가 따로 알린다. 여기서는 아이디와 비밀번호가 같은 경우만 막는다(null 안전)
        return !Objects.equals(loginId, password);
    }

    /** 비밀번호 원문이 로그·예외 메시지에 찍히지 않게 가린다 */
    @Override
    public String toString() {
        return "CredentialSignupRequest[loginId=" + loginId + ", password=***, agreedTermIds=" + agreedTermIds
            + ", deviceId=" + deviceId + "]";
    }
}
