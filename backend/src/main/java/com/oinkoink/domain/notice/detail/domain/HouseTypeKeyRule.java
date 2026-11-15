package com.oinkoink.domain.notice.detail.domain;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;

/**
 * 저장된 주택형 키(-784·-799)끼리 같은 주택형인지 본다. 키는 AI가 배정·임대조건·평면도의 주택형을 LH 공급 주택형에 맞춰
 * 저장한 값이다(「16AS (주거약자)」·「16AS」 → {@code 16AS}). 표기가 달라도 키가 같으면 같은 주택형이다.
 *
 * <p>한 행이 주택형 여럿이면 키도 여러 조각이다(「25A 25B」 → {@code 25A,25B}, 「21Aa/21Ab」 → {@code 21AA/21AB}).
 * 한쪽 조각이 다른 쪽 조각에 모두 들어 있으면 같다고 본다. 「25A」 배정은 「25A·25B」 금액 행과 이어진다.
 * 범위 표기 「44A-S~44R-S」는 한 조각이라 「44A」와 다르다.
 */
public final class HouseTypeKeyRule {

    private HouseTypeKeyRule() {
    }

    /** 둘 다 키가 있고, 한쪽 조각이 다른 쪽 조각에 모두 들어 있으면 true. 어느 한쪽이라도 키가 없으면 false */
    public static boolean matches(@Nullable String left, @Nullable String right) {
        if (left == null || right == null || left.isBlank() || right.isBlank()) {
            return false;
        }
        Set<String> leftPieces = pieces(left);
        Set<String> rightPieces = pieces(right);
        return leftPieces.containsAll(rightPieces) || rightPieces.containsAll(leftPieces);
    }

    private static Set<String> pieces(String key) {
        return Arrays.stream(key.split("[/,]"))
            .map(String::strip)
            .filter(piece -> !piece.isEmpty())
            .collect(Collectors.toSet());
    }
}
