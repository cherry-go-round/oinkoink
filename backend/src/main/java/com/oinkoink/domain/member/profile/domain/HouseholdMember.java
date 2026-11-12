package com.oinkoink.domain.member.profile.domain;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 세대원 한 사람({@code member_household_person} MEMBER 행, -455). 배우자·자녀는 세대원 행이 아니다.
 *
 * @param personId 행 id. 추가 질문의 {@code memberId}·판정 요청의 {@code member_id}와 같은 값이다
 * @param relation 본인 기준 관계 코드(PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD·OTHER)
 * @param origin 온보딩 인원으로 만든 행인지, 따로 사는 가족으로 더한 행인지
 * @param slot ONBOARDING 행의 관계 안 순서(1부터). MANUAL 행은 null
 * @param birthDate 생년월일 값·상태
 * @param residentTogether 같은 등본 여부 값·상태. ONBOARDING 행은 늘 ANSWERED 예다
 */
public record HouseholdMember(long personId, String relation, Origin origin, @Nullable Integer slot,
    ProfileAnswer birthDate, ProfileAnswer residentTogether) {

    /** 「따로 사는 가족 추가」(A24)로 받을 수 있는 관계. 「그 외 사람」은 세대구성원이 아니라 받지 않는다 */
    public static final List<String> ADDABLE_RELATIONS =
        List.of("PARENT", "GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD");

    /** 카드 순서. FE 온보딩 1-4-1 관계 순서와 같다 */
    private static final List<String> RELATION_ORDER =
        List.of("PARENT", "GRANDPARENT", "SPOUSE_PARENT_OR_GRANDPARENT", "GRANDCHILD", "OTHER");

    private static final Map<String, String> RELATION_LABELS = Map.of(
        "PARENT", "부모",
        "GRANDPARENT", "조부모",
        "SPOUSE_PARENT_OR_GRANDPARENT", "배우자의 부모·조부모",
        "GRANDCHILD", "손자녀",
        "OTHER", "그 외 사람");

    /** {@code member_household_person.origin} */
    public enum Origin {
        /** 온보딩 1-4-2 관계별 인원으로 서버가 만든 행. 인원을 바꾸면 맞춰진다 */
        ONBOARDING,
        /** 추가 질문의 「따로 사는 가족 추가」(A24)로 만든 행 */
        MANUAL
    }

    /** 온보딩 행은 관계를 바꿀 수 없다(카드 {@code relationLocked}) */
    public boolean isRelationLocked() {
        return origin == Origin.ONBOARDING;
    }

    /** 온보딩 행은 카드에서 지우지 않는다. 인원은 내 정보에서 바꾼다(카드 {@code deletable}) */
    public boolean isDeletable() {
        return origin == Origin.MANUAL;
    }

    /** 두 칸 모두 한 번은 답했는지(모름 포함). 아니면 카드에 「정보 입력 필요」 */
    public boolean isComplete() {
        return birthDate.state() != AnswerState.NOT_ANSWERED && residentTogether.state() != AnswerState.NOT_ANSWERED;
    }

    /**
     * 카드 순서로 줄 세우고 관계 안 번호를 붙인다. 관계는 {@link #RELATION_ORDER} 순서, 같은 관계는 온보딩 행(순서대로)
     * 다음 따로 사는 가족(등록 순서)이다. 행이 지워지면 번호를 다시 매긴다.
     */
    public static List<Numbered> number(List<HouseholdMember> members) {
        List<HouseholdMember> sorted = new ArrayList<>(members);
        sorted.sort(Comparator
            .comparingInt((HouseholdMember member) -> RELATION_ORDER.indexOf(member.relation()))
            .thenComparing(member -> member.origin() == Origin.ONBOARDING ? 0 : 1)
            .thenComparingInt(member -> member.slot() == null ? 0 : member.slot())
            .thenComparingLong(HouseholdMember::personId));
        Map<String, Integer> counters = new HashMap<>();
        List<Numbered> numbered = new ArrayList<>();
        for (HouseholdMember member : sorted) {
            int ordinal = counters.merge(member.relation(), 1, Integer::sum);
            String label = RELATION_LABELS.getOrDefault(member.relation(), "세대원") + " " + ordinal;
            numbered.add(new Numbered(member, ordinal, label));
        }
        return numbered;
    }

    /**
     * 카드 번호를 붙인 세대원.
     *
     * @param ordinal 같은 관계 안의 번호(「부모 1」의 1)
     * @param label 카드 제목(「부모 1」)
     */
    public record Numbered(HouseholdMember member, int ordinal, String label) {
    }

    /**
     * 카드에서 받은 두 칸(A24·A25). 칸을 비우면 아직 묻지 않은 상태로 저장한다.
     *
     * @param birthDate 생년월일. ANSWERED면 값이 있다
     * @param residentTogether 같은 등본 여부. ANSWERED면 값이 있다
     */
    public record Fields(ProfileAnswer birthDate, ProfileAnswer residentTogether) {

        /**
         * 요청 값으로 만든다. 상태는 ANSWERED·UNKNOWN만 받고, 칸이 없으면 NOT_ANSWERED다.
         *
         * @throws InvalidHouseholdMemberException 상태와 값이 맞지 않을 때
         */
        public static Fields of(@Nullable AnswerState birthDateState, @Nullable LocalDate birthDate,
            @Nullable AnswerState residentState, @Nullable Boolean residentTogether) {
            return new Fields(toAnswer("birthDate", birthDateState, birthDate),
                toAnswer("isResidentTogether", residentState, residentTogether));
        }

        private static ProfileAnswer toAnswer(String field, @Nullable AnswerState state, @Nullable Object value) {
            if (state == null) {
                if (value != null) {
                    throw new InvalidHouseholdMemberException(field + ".answerState가 필요합니다");
                }
                return ProfileAnswer.notAnswered();
            }
            return switch (state) {
                case ANSWERED -> {
                    if (value == null) {
                        throw new InvalidHouseholdMemberException(field + ".value가 필요합니다");
                    }
                    yield ProfileAnswer.answered(value);
                }
                case UNKNOWN -> {
                    if (value != null) {
                        throw new InvalidHouseholdMemberException(field + ".value는 ANSWERED일 때만 보냅니다");
                    }
                    yield ProfileAnswer.unknown();
                }
                default -> throw new InvalidHouseholdMemberException(field + ".answerState는 ANSWERED·UNKNOWN만 받습니다");
            };
        }
    }
}
