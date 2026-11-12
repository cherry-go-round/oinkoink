package com.oinkoink.domain.member.profile.domain;

import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.HouseholdMember.Origin;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingMemberSlots;

/**
 * {@link Profile}이 갖는 자녀·세대원 한 사람({@code member_household_person} 행). 새로 더한 사람은 아직 행이 없어
 * id가 없고, 저장할 때 행이 생긴다. 다른 모듈이 읽는 {@link HouseholdPerson}과 달리 출처·순서·출처 키까지 담는다.
 *
 * @param personId 행 id. 아직 저장하지 않은 사람은 null
 * @param type 자녀인지 세대원인지
 * @param relation 세대원의 관계 코드. 자녀는 null
 * @param origin 세대원 행을 만든 곳. 자녀는 null
 * @param slot 온보딩 출처 세대원의 관계 안 순서(1부터). 그 밖에는 null
 * @param answers 칸 이름({@code birth_date} 등) → 값·상태. 없는 칸은 미입력이다
 * @param noticeAnsweredKeys 공고 화면에서 답한 칸의 카탈로그 식별자({@code children[].is_adopted} 꼴)
 */
public record ProfilePerson(
    @Nullable Long personId,
    HouseholdPerson.Type type,
    @Nullable String relation,
    @Nullable Origin origin,
    @Nullable Integer slot,
    Map<String, ProfileAnswer> answers,
    Set<String> noticeAnsweredKeys) {

    static final String BIRTH_DATE = "birth_date";

    static final String RESIDENT_TOGETHER = "is_resident_together";

    public ProfilePerson {
        answers = Collections.unmodifiableMap(new LinkedHashMap<>(answers));
        noticeAnsweredKeys = Collections.unmodifiableSet(new LinkedHashSet<>(noticeAnsweredKeys));
    }

    /** 새 자녀. 생년월일은 늘 답한 값이다 */
    static ProfilePerson createChild(ChildProfile child) {
        return new ProfilePerson(null, HouseholdPerson.Type.CHILD, null, null, null,
            toChildAnswers(child), Set.of());
    }

    /** 온보딩 인원으로 만드는 새 세대원. 같은 등본은 늘 예, 생년월일은 미입력이다 */
    static ProfilePerson createOnboardingMember(OnboardingMemberSlots.Slot slot) {
        return new ProfilePerson(null, HouseholdPerson.Type.MEMBER, slot.relation(), HouseholdMember.Origin.ONBOARDING,
            slot.slot(), Map.of(RESIDENT_TOGETHER, ProfileAnswer.answered(true)), Set.of());
    }

    /** 「따로 사는 가족 추가」로 만드는 새 세대원 */
    static ProfilePerson createManualMember(String relation, HouseholdMember.Fields fields) {
        return new ProfilePerson(null, HouseholdPerson.Type.MEMBER, relation, HouseholdMember.Origin.MANUAL, null,
            toMemberAnswers(fields), Set.of());
    }

    public boolean isChild() {
        return type == HouseholdPerson.Type.CHILD;
    }

    public boolean isOnboardingMember() {
        return origin == HouseholdMember.Origin.ONBOARDING;
    }

    /** 칸의 답. 없는 칸은 미입력이다 */
    public ProfileAnswer getAnswer(String name) {
        return answers.getOrDefault(name, ProfileAnswer.notAnswered());
    }

    /** 자녀 목록에서 쓰는 모양. 자녀 행에만 부른다 */
    public ChildProfile toChild() {
        ProfileAnswer resident = getAnswer(RESIDENT_TOGETHER);
        return new ChildProfile(
            (LocalDate) Objects.requireNonNull(getAnswer(BIRTH_DATE).value()),
            (Boolean) resident.value(),
            resident.state());
    }

    /** 세대원 카드에서 쓰는 모양의 두 칸 */
    public HouseholdMember.Fields toMemberFields() {
        return new HouseholdMember.Fields(getAnswer(BIRTH_DATE), getAnswer(RESIDENT_TOGETHER));
    }

    /** 저장 전 상태와 견주어 값이나 상태가 바뀐 칸 */
    public Map<String, ProfileAnswer> findChangedAnswers(ProfilePerson before) {
        return Profile.findChangedAnswers(before.answers, answers);
    }

    ProfilePerson withChild(ChildProfile child) {
        return withAnswers(toChildAnswers(child));
    }

    ProfilePerson withMember(String newRelation, HouseholdMember.Fields fields) {
        return new ProfilePerson(personId, type, newRelation, origin, slot, answers, noticeAnsweredKeys)
            .withAnswers(toMemberAnswers(fields));
    }

    /** 받은 칸만 바꾼다. 나머지 칸은 그대로다 */
    ProfilePerson withAnswers(Map<String, ProfileAnswer> updates) {
        Map<String, ProfileAnswer> merged = new LinkedHashMap<>(answers);
        merged.putAll(updates);
        return new ProfilePerson(personId, type, relation, origin, slot, merged, noticeAnsweredKeys);
    }

    ProfilePerson withNoticeAnsweredKeys(Set<String> keys) {
        return new ProfilePerson(personId, type, relation, origin, slot, answers, keys);
    }

    private static Map<String, ProfileAnswer> toChildAnswers(ChildProfile child) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        answers.put(BIRTH_DATE, ProfileAnswer.answered(child.birthDate()));
        answers.put(RESIDENT_TOGETHER,
            new ProfileAnswer(child.residentTogetherState(), child.residentTogether(), null));
        return answers;
    }

    private static Map<String, ProfileAnswer> toMemberAnswers(HouseholdMember.Fields fields) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        answers.put(BIRTH_DATE, fields.birthDate());
        answers.put(RESIDENT_TOGETHER, fields.residentTogether());
        return answers;
    }
}
