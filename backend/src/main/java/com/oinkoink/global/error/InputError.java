package com.oinkoink.global.error;

import org.jspecify.annotations.Nullable;

/**
 * 입력 위치와 검증 사유. 사용자 입력이 보간될 수 있는 원래 검증 메시지 대신 정해진 문구를 쓴다.
 */
public record InputError(String field, String message) {

    public static InputError from(String field, String @Nullable [] codes) {
        String code = codes == null || codes.length == 0 ? "" : codes[codes.length - 1];
        String message = switch (code) {
            case "NotNull", "NotBlank", "NotEmpty" -> "필수 입력값입니다.";
            case "Size", "Length" -> "입력 길이 또는 항목 수가 올바르지 않습니다.";
            case "Min", "Max", "DecimalMin", "DecimalMax", "Positive", "PositiveOrZero",
                "Negative", "NegativeOrZero", "Digits" -> "허용된 숫자 범위를 확인해 주세요.";
            case "Pattern", "Email", "typeMismatch" -> "입력 형식이 올바르지 않습니다.";
            case "Past", "PastOrPresent", "Future", "FutureOrPresent" -> "허용된 날짜 범위를 확인해 주세요.";
            default -> "입력값이 올바르지 않습니다.";
        };
        return new InputError(field, message);
    }
}
