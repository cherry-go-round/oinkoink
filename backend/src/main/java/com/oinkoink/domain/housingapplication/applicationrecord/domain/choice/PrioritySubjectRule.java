package com.oinkoink.domain.housingapplication.applicationrecord.domain.choice;

import java.util.Set;
import java.util.regex.Pattern;

import org.jspecify.annotations.Nullable;

/**
 * 순위 규칙 대상 이름({@code subject_label})을 선정순위 선택지(B9)에 붙일 만큼 짧게 다듬는다(-672).
 * 원문 표기가 「일반공급 1순위 나.」처럼 번호뿐인 공고도 대상으로 선택지를 나눌 수 있게 한다.
 *
 * <p>예: 「장애인(소득·자산 충족)」 → 「장애인」, 「2순위 충남 인근 시·군 및 세종시 거주자」 → 「충남 인근 시·군 및 세종시 거주자」.
 * 「일반공급 1순위」, 「2순위 신청자」처럼 대상을 알 수 없는 이름은 쓰지 않는다.
 */
public final class PrioritySubjectRule {
    /** 앞의 「1순위 」·「2 순위 」. 선택지 앞에 순위를 이미 쓴다 */
    private static final Pattern LEADING_RANK = Pattern.compile("^\\d+\\s*순위\\s*");
    /** 끝의 괄호 설명. 소득·자산 같은 조건은 판정 화면에 따로 나온다 */
    private static final Pattern TRAILING_NOTE = Pattern.compile("\\s*\\([^()]*\\)\\s*$");
    /** 순위만 다시 말하는 이름. 원문 표기가 더 낫다 */
    private static final Set<String> GENERIC_SUBJECTS = Set.of("신청자", "입주자");

    private PrioritySubjectRule() {
    }

    /**
     * @param subject 순위 규칙 대상 이름. 추출이 비워 둘 수 있다
     * @return 다듬고 남은 글자가 없거나 대상을 알 수 없는 이름(순위·「신청자」뿐)이면 null
     */
    public static @Nullable String shorten(@Nullable String subject) {
        if (subject == null) {
            return null;
        }
        String withoutRank = LEADING_RANK.matcher(subject.strip()).replaceFirst("");
        String shortened = TRAILING_NOTE.matcher(withoutRank).replaceFirst("").strip();
        if (shortened.isEmpty() || shortened.contains("순위") || GENERIC_SUBJECTS.contains(shortened)) {
            return null;
        }
        return shortened;
    }
}
