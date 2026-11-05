package com.oinkoink.domain.member.domain.profile.question;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Predicate;

import com.oinkoink.domain.member.domain.profile.AnswerState;
import com.oinkoink.domain.member.domain.profile.ProfileAnswer;

/**
 * 앞 답이 바뀌었을 때 뒤 칸 상태를 다시 계산한다(B1 인계서 4.5, 명세 「선행 질문」).
 *
 * <ul>
 *     <li>조건이 거짓(「아니요」·{@code opens_on} 밖) → NOT_APPLICABLE, 값을 지운다</li>
 *     <li>앞 칸이 모름 → UNKNOWN</li>
 *     <li>조건이 참인데 뒤 칸이 NOT_APPLICABLE·UNKNOWN이었음 → NOT_ANSWERED(다시 묻는다)</li>
 *     <li>그 밖(이미 답한 값, 앞 칸 미입력)은 그대로 둔다</li>
 * </ul>
 * 바뀐 칸이 또 다른 칸의 앞 칸이면 이어서 계산한다.
 */
public final class FollowUpStates {

    /** 이어지는 계산 단계 상한. 카탈로그의 선행 깊이는 2단계다 */
    private static final int MAX_ROUNDS = 10;

    private FollowUpStates() {
    }

    /**
     * 칼럼 있는 앞 칸이 바뀐 뒤의 뒤 칸 상태.
     *
     * @param answers 계산에 쓰는 지금 값(키 = 카탈로그 식별자). 사람 칸은 {@code children[].is_adopted} 꼴로 넣는다
     * @param changedKeys 이번에 바뀐 칸
     * @param inScope 바꿔도 되는 칸(같은 사람의 질문 칸)
     * @return 바뀐 뒤 칸만
     */
    public static Map<String, ProfileAnswer> recompute(QuestionCatalog catalog, Map<String, ProfileAnswer> answers,
        Set<String> changedKeys, Predicate<String> inScope, LocalDate today) {
        Map<String, ProfileAnswer> working = new LinkedHashMap<>(answers);
        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        Set<String> changed = new HashSet<>(changedKeys);
        for (int round = 0; round < MAX_ROUNDS && !changed.isEmpty(); round++) {
            Set<String> next = new HashSet<>();
            for (String key : catalog.findFollowUpColumns(changed)) {
                if (!inScope.test(key)) {
                    continue;
                }
                ShownWhen rule = catalog.findFollowUpRule(key).orElseThrow();
                ProfileAnswer current = working.getOrDefault(key, ProfileAnswer.notAnswered());
                ProfileAnswer after = decide(rule.evaluate(createContext(working, today)), current,
                    catalog.getColumn(key));
                if (!after.equals(current)) {
                    working.put(key, after);
                    updates.put(key, after);
                    next.add(key);
                }
            }
            changed = next;
        }
        return updates;
    }

    /**
     * 칼럼 없는 선행(…p)의 답에 따른 뒤 칸 상태. 「네」는 NOT_APPLICABLE·UNKNOWN이던 뒤 칸만 NOT_ANSWERED로 되돌린다.
     *
     * @param dependentKeys 같은 사람의 뒤 질문 칸
     * @param gateAnswer 선행 답(ANSWERED true·false 또는 UNKNOWN)
     * @return 바뀐 뒤 칸만
     */
    public static Map<String, ProfileAnswer> applyGateWithoutColumn(QuestionCatalog catalog,
        Map<String, ProfileAnswer> answers, List<String> dependentKeys, ProfileAnswer gateAnswer) {
        ShownWhen.Truth truth = switch (gateAnswer.state()) {
            case UNKNOWN -> ShownWhen.Truth.UNKNOWN;
            case ANSWERED -> gateAnswer.isYes() ? ShownWhen.Truth.TRUE : ShownWhen.Truth.FALSE;
            default -> ShownWhen.Truth.PENDING;
        };
        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        for (String key : dependentKeys) {
            ProfileAnswer current = answers.getOrDefault(key, ProfileAnswer.notAnswered());
            ProfileAnswer after = decide(truth, current, catalog.getColumn(key));
            if (!after.equals(current)) {
                updates.put(key, after);
            }
        }
        return updates;
    }

    /** 칼럼 타입에 맞는 NOT_APPLICABLE 답. 목록 칼럼은 빈 목록을 둔다(DB CHECK) */
    public static ProfileAnswer notApplicable(QuestionColumn column) {
        return new ProfileAnswer(AnswerState.NOT_APPLICABLE, "ENUM_LIST".equals(column.valueType()) ? List.of() : null,
            null);
    }

    private static ProfileAnswer decide(ShownWhen.Truth truth, ProfileAnswer current, QuestionColumn column) {
        return switch (truth) {
            case FALSE -> notApplicable(column);
            case UNKNOWN -> ProfileAnswer.unknown();
            case TRUE -> current.state() == AnswerState.NOT_APPLICABLE || current.state() == AnswerState.UNKNOWN
                ? ProfileAnswer.notAnswered()
                : current;
            case PENDING -> current;
        };
    }

    private static ShownWhen.Context createContext(Map<String, ProfileAnswer> answers, LocalDate today) {
        return new ShownWhen.Context() {
            @Override
            public Optional<ProfileAnswer> findAnswer(String column) {
                return Optional.ofNullable(answers.get(column));
            }

            @Override
            public LocalDate today() {
                return today;
            }

            @Override
            public Optional<Set<String>> findNoticeRegionCodes(String level) {
                // 공고 화면 밖 계산이다. 공고 지역 조건은 거르지 않는다
                return Optional.empty();
            }
        };
    }
}
