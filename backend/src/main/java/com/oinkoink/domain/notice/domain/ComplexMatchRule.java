package com.oinkoink.domain.notice.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.OptionalInt;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import org.jspecify.annotations.Nullable;

/**
 * 공고의 추출 모집단위(A15)를 기관 단지(A28 {@code notice_complex})에 잇는다(-608). 두 이름은 출처가 달라
 * 상품·블록 표기가 다르다(「안성아양B-4(공임리츠) B-4」 ↔ 「아양 B-4」).
 *
 * <ol>
 *   <li>괄호·한글 아닌 글자·「행복주택·블록·단지」 같은 말을 빼고 남은 지명이 서로 포함되는 단지가 딱 하나면 그 단지다.
 *       FE 주택 상세의 {@code findComplexForUnit}과 같은 규칙이다.</li>
 *   <li>지명이 하나도 안 맞는데 공고의 단지가 하나뿐이면 그 단지다(이름이 전혀 달라도 고를 단지가 그것뿐이다).</li>
 *   <li>지명이 여럿 맞거나 지명으로 고르지 못하면, 그 후보 중 블록 코드(「B-4」·「A-1」을 하이픈 없이 대문자로)가 같은 단지가
 *       딱 하나일 때 그 단지다.</li>
 * </ol>
 *
 * <p>그 밖에는 고르지 않는다. 잘못된 단지의 생활환경을 보여 주는 것보다 없는 편이 낫다.
 */
public final class ComplexMatchRule {
    /** 기관 단지명과 모집단위 이름에서 상품·블록 표기라 지명 비교에서 빼는 말. FE {@code complexMap.ts}와 같은 목록 */
    private static final List<String> NAME_NOISE_WORDS = List.of(
        "통합공공임대", "공공임대", "국민임대", "영구임대", "행복주택", "아파트", "역세권", "블록", "단지");
    private static final Pattern PARENTHESES = Pattern.compile("\\([^)]*\\)");
    private static final Pattern NON_HANGUL = Pattern.compile("[^가-힣]");
    /** 영문 1~3자 + (하이픈) + 숫자(+ 하이픈 숫자). 예: B-4, B2, A-10, Aab1, RH10-2, A4-1 */
    private static final Pattern BLOCK_CODE = Pattern.compile(
        "(?<![A-Za-z0-9])([A-Za-z]{1,3})-?(\\d{1,3}(?:-\\d{1,2})?)(?![0-9])");
    private static final int MIN_CORE_LENGTH = 2;

    private ComplexMatchRule() {
    }

    /**
     * @param complexNames 공고 버전의 기관 단지 이름, 기관 목록 순서. 이름이 없는 단지는 null
     * @param unitName 모집단위 이름(A15 {@code name}). 모르면 null
     * @return 이어지는 단지의 순번(0부터, {@code complexNames}와 같은 순서). 고를 수 없으면 비어 있다
     */
    public static OptionalInt findComplexIndex(List<@Nullable String> complexNames, @Nullable String unitName) {
        if (complexNames.isEmpty()) {
            return OptionalInt.empty();
        }
        String unitCore = toNameCore(unitName);
        List<Integer> nameMatched = new ArrayList<>();
        if (unitCore.length() >= MIN_CORE_LENGTH) {
            for (int index = 0; index < complexNames.size(); index++) {
                String core = toNameCore(complexNames.get(index));
                if (core.length() >= MIN_CORE_LENGTH && (core.contains(unitCore) || unitCore.contains(core))) {
                    nameMatched.add(index);
                }
            }
        }
        if (nameMatched.size() == 1) {
            return OptionalInt.of(nameMatched.getFirst());
        }
        if (nameMatched.isEmpty() && complexNames.size() == 1) {
            return OptionalInt.of(0);
        }
        List<Integer> candidates = nameMatched.isEmpty()
            ? IntStream.range(0, complexNames.size()).boxed().toList()
            : nameMatched;
        return findByBlockCode(complexNames, candidates, toBlockCodes(unitName));
    }

    private static OptionalInt findByBlockCode(List<@Nullable String> complexNames, List<Integer> candidates,
        Set<String> unitBlocks) {
        if (unitBlocks.isEmpty()) {
            return OptionalInt.empty();
        }
        List<Integer> blockMatched = candidates.stream()
            .filter(index -> toBlockCodes(complexNames.get(index)).stream().anyMatch(unitBlocks::contains))
            .toList();
        return blockMatched.size() == 1 ? OptionalInt.of(blockMatched.getFirst()) : OptionalInt.empty();
    }

    /** 괄호 안·한글 아닌 글자·상품 표기를 뺀 지명 */
    private static String toNameCore(@Nullable String name) {
        if (name == null) {
            return "";
        }
        String core = NON_HANGUL.matcher(PARENTHESES.matcher(name).replaceAll("")).replaceAll("");
        for (String word : NAME_NOISE_WORDS) {
            core = core.replace(word, "");
        }
        return core;
    }

    /** 이름 안의 블록 코드. 괄호 안(「(B-4BL)」)도 본다 */
    private static Set<String> toBlockCodes(@Nullable String name) {
        Set<String> codes = new HashSet<>();
        if (name == null) {
            return codes;
        }
        Matcher matcher = BLOCK_CODE.matcher(name);
        while (matcher.find()) {
            codes.add((matcher.group(1) + matcher.group(2).replace("-", "")).toUpperCase(Locale.ROOT));
        }
        return codes;
    }
}
