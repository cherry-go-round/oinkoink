package com.oinkoink.domain.member.profile.domain;

import java.util.Map;

import org.jspecify.annotations.Nullable;

/**
 * 자녀·세대원 한 사람({@code member_household_person} 행). 사람마다 받는 칸의 값·상태를 칸 이름으로 담는다.
 *
 * @param personId 행 id. 판정 요청의 세대원 id로도 쓴다
 * @param type 자녀(4-1-1 자녀 목록)인지 세대원(MEMBER)인지
 * @param relation 세대원의 관계 코드(PARENT·GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD·OTHER). 자녀는 null
 * @param answers 칸 이름({@code birth_date} 등) → 값·상태. 자녀 전용 칸(입양 등)은 세대원 행에서 NOT_ANSWERED다
 */
public record HouseholdPerson(long personId, Type type, @Nullable String relation, Map<String, ProfileAnswer> answers) {

    /** {@code member_household_person.person_type} */
    public enum Type {
        CHILD,
        MEMBER
    }
}
