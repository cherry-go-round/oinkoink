package com.oinkoink.domain.member.profile.domain;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.onboarding.ChildListChange;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingMemberSlots;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingProfile;
import com.oinkoink.domain.member.profile.domain.onboarding.OnboardingStepNotFoundException;
import com.oinkoink.domain.member.profile.domain.question.FollowUpStates;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;

/**
 * 회원 프로필 애그리거트 루트: 본인 답(프로필 표 3개), 자녀·세대원, 공고 화면에서 답한 칸의 출처 키.
 * 프로필을 바꾸는 규칙을 모두 여기서 계산한다. 저장소를 모르는 불변 값이며 바꾼 결과는 새 객체로 돌려준다.
 * 저장은 {@code ProfileRepository.save}가 저장 전 객체와 견주어 바뀐 것만 쓴다.
 *
 * <p>엮는 규칙:
 * <ul>
 *     <li>온보딩 단계 저장: {@link OnboardingProfile}(검사·후속 질문 상태) → 관계별 인원에 세대원 맞추기
 *     ({@link OnboardingMemberSlots}) → 자녀 목록 맞추기({@link ChildListChange})</li>
 *     <li>추가 질문 답·내 정보의 추가 질문 칸: 금액 입력일, 뒤 칸 상태 다시 계산({@link FollowUpStates}), 출처 키</li>
 *     <li>세대원 카드 추가·수정·삭제, 자녀 한 명 추가</li>
 * </ul>
 */
public final class Profile {

    private static final String COUNTS = "co_registered_counts";

    private static final String HAS_CHILDREN = "has_children";

    private static final String CHILD_PREFIX = "children[].";

    private static final String MEMBER_PREFIX = "household_members[].";

    private static final ProfileAnswer RESIDENT_TOGETHER = ProfileAnswer.answered(true);

    private final ProfileCatalog catalog;

    private final QuestionCatalog questionCatalog;

    private final Map<String, ProfileAnswer> answers;

    private final Set<String> noticeAnsweredKeys;

    private final List<ProfilePerson> persons;

    private Profile(ProfileCatalog catalog, QuestionCatalog questionCatalog, Map<String, ProfileAnswer> answers,
        Set<String> noticeAnsweredKeys, List<ProfilePerson> persons) {
        this.catalog = catalog;
        this.questionCatalog = questionCatalog;
        this.answers = Collections.unmodifiableMap(new LinkedHashMap<>(answers));
        this.noticeAnsweredKeys = Collections.unmodifiableSet(new LinkedHashSet<>(noticeAnsweredKeys));
        this.persons = List.copyOf(persons);
    }

    /**
     * 저장된 값으로 만든다.
     *
     * @param answers 본인 표 3개의 칸 → 답. 행이 없는 표의 칸은 없어도 되고 미입력으로 본다
     * @param noticeAnsweredKeys 본인 표에서 공고 화면으로 답한 칸
     * @param persons 자녀·세대원, 등록 순서
     */
    public static Profile of(ProfileCatalog catalog, QuestionCatalog questionCatalog,
        Map<String, ProfileAnswer> answers, Set<String> noticeAnsweredKeys, List<ProfilePerson> persons) {
        return new Profile(catalog, questionCatalog, answers, noticeAnsweredKeys, persons);
    }

    /**
     * 온보딩 한 단계의 답을 반영한다. 인원 답이 바뀌면 온보딩 출처 세대원을 인원에 맞추고, 자녀 목록이 바뀌면 남는 자녀의
     * 행을 유지하며 맞춘다.
     *
     * @param step 1~8
     * @param input 그 단계의 칸별 답(ANSWERED·UNKNOWN)
     * @param children 4단계의 자녀 목록 전체. 4단계가 아니거나 null이면 기존 목록을 쓴다
     * @param today 한국 날짜. 태아 판단과 금액 입력일에 쓴다
     * @throws OnboardingStepNotFoundException 없는 단계
     * @throws InvalidProfileAnswerException 받을 수 없는 답
     */
    public Profile applyOnboardingStep(int step, Map<String, ProfileAnswer> input,
        @Nullable List<ChildProfile> children, LocalDate today) {
        OnboardingProfile before = toOnboardingProfile();
        OnboardingProfile after = before.applyStep(step, input, children, today);

        Map<String, ProfileAnswer> nextAnswers = answers;
        List<ProfilePerson> nextPersons = persons;
        if (!after.hasSameAnswers(before)) {
            nextAnswers = merge(answers, after.getAnswers());
            nextPersons = matchOnboardingMembers(nextPersons, Objects.requireNonNull(after.getAnswers().get(COUNTS)));
        }
        if (!after.hasSameChildren(before)) {
            nextPersons = matchChildren(nextPersons, after.getChildren());
        }
        return new Profile(catalog, questionCatalog, nextAnswers, noticeAnsweredKeys, nextPersons);
    }

    /**
     * 내 정보에서 고친 본인 추가 질문 칸을 반영한다. 뒤 칸 상태를 다시 계산하고 금액 입력일을 정한다. 바뀐 칸은
     * 「공고에서 답함」이 아니게 되어 출처 키에서 뺀다. 칸·값 검사는 부르는 쪽이 끝냈다고 본다.
     *
     * @param updated 칸별 답(본인 추가 질문 칸만)
     */
    public Profile applySelfAnswers(Map<String, ProfileAnswer> updated, LocalDate today) {
        Map<String, ProfileAnswer> scope = new LinkedHashMap<>(answers);
        Map<String, ProfileAnswer> updates = findUpdates(scope, updated, today);
        if (updates.isEmpty()) {
            return this;
        }
        scope.putAll(updates);
        updates.putAll(FollowUpStates.recompute(questionCatalog, scope, updates.keySet(), this::isSelfQuestionColumn,
            today));
        return new Profile(catalog, questionCatalog, merge(answers, updates),
            changeKeys(noticeAnsweredKeys, Set.of(), updates.keySet()), persons);
    }

    /**
     * 추가 질문 하나의 답을 한 대상(본인 또는 자녀·세대원 한 명)에 반영한다. 칸·대상·값 검사는 부르는 쪽이 끝냈다고 본다.
     *
     * <ul>
     *     <li>칼럼 없는 선행(…p)은 저장하지 않고 같은 대상의 뒤 칸 상태만 바꾼다</li>
     *     <li>금액 칸은 값이 바뀔 때 입력일을 오늘로 둔다</li>
     *     <li>출처 키: 이번에 답한 칸을 넣고, 뒤 칸 계산으로 NOT_ANSWERED가 된 칸을 뺀다</li>
     * </ul>
     *
     * @param together 같은 등본 묶음 대상으로 답했는지. 칼럼 없는 선행의 뒤 칸을 묶음 칼럼으로 고를 때 쓴다
     * @param personId 자녀·따로 사는 가족 행 id. 본인·배우자·묶음 칸이면 null
     * @param writes 카탈로그 식별자({@code children[].is_adopted} 꼴 포함) → 답. 칼럼 없는 선행이면 질문 코드 → 답 하나다
     * @throws IllegalArgumentException 이 프로필의 자녀·세대원이 아닌 id
     */
    public Profile answerQuestion(QuestionDefinition question, boolean together, @Nullable Long personId,
        Map<String, ProfileAnswer> writes, LocalDate today) {
        ProfilePerson person = personId == null ? null : getPerson(personId);
        String prefix = person == null ? "" : person.isChild() ? CHILD_PREFIX : MEMBER_PREFIX;
        Map<String, ProfileAnswer> scope = new LinkedHashMap<>(answers);
        if (person != null) {
            person.answers().forEach((name, answer) -> scope.put(prefix + name, answer));
        }

        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        Set<String> answeredKeys = new LinkedHashSet<>();
        if (question.isGateWithoutColumn()) {
            updates.putAll(FollowUpStates.applyGateWithoutColumn(questionCatalog, scope,
                listDependentKeys(question, person != null, together), writes.values().iterator().next()));
        } else {
            updates.putAll(findUpdates(scope, writes, today));
            answeredKeys.addAll(writes.keySet());
        }
        scope.putAll(updates);
        Predicate<String> inScope = person == null ? this::isSelfQuestionColumn
            : key -> key.startsWith(prefix) && isProfileColumn(key);
        updates.putAll(FollowUpStates.recompute(questionCatalog, scope, updates.keySet(), inScope, today));

        Set<String> removedKeys = new LinkedHashSet<>();
        updates.forEach((key, answer) -> {
            if (answer.state() == AnswerState.NOT_ANSWERED && !answeredKeys.contains(key)) {
                removedKeys.add(key);
            }
        });
        if (person == null) {
            return new Profile(catalog, questionCatalog, merge(answers, updates),
                changeKeys(noticeAnsweredKeys, answeredKeys, removedKeys), persons);
        }
        Map<String, ProfileAnswer> byName = new LinkedHashMap<>();
        updates.forEach((key, answer) -> byName.put(key.substring(prefix.length()), answer));
        ProfilePerson answered = person.withAnswers(byName)
            .withNoticeAnsweredKeys(changeKeys(person.noticeAnsweredKeys(), answeredKeys, removedKeys));
        return withPersons(replace(persons, person, answered));
    }

    /**
     * 따로 사는 가족을 더한다(A24). 출처는 MANUAL이다.
     *
     * @throws InvalidHouseholdMemberException 추가할 수 없는 관계
     */
    public Profile addHouseholdMember(String relation, HouseholdMember.Fields fields) {
        List<ProfilePerson> next = new ArrayList<>(persons);
        next.add(ProfilePerson.createManualMember(requireAddableRelation(relation), fields));
        return withPersons(next);
    }

    /**
     * 세대원 카드를 고친다(A25). 온보딩 카드는 관계를 바꿀 수 없고 같은 등본은 늘 예다.
     *
     * @throws HouseholdMemberNotFoundException 이 프로필의 세대원이 아닐 때
     * @throws InvalidHouseholdMemberException 받을 수 없는 관계, 온보딩 카드의 관계·같은 등본 변경
     */
    public Profile updateHouseholdMember(long personId, String relation, HouseholdMember.Fields fields) {
        ProfilePerson person = getMemberPerson(personId);
        HouseholdMember.Fields accepted = fields;
        if (person.isOnboardingMember()) {
            if (!relation.equals(person.relation())) {
                throw new InvalidHouseholdMemberException("온보딩에서 입력한 세대원은 관계를 바꿀 수 없습니다");
            }
            accepted = keepResidentTogether(fields);
        } else {
            requireAddableRelation(relation);
        }
        return withPersons(replace(persons, person, person.withMember(relation, accepted)));
    }

    /**
     * 세대원 카드를 지운다(A26). 행 칸에 저장한 답도 함께 사라진다.
     *
     * @throws HouseholdMemberNotFoundException 이 프로필의 세대원이 아닐 때
     * @throws HouseholdMemberNotDeletableException 온보딩 카드
     */
    public Profile removeHouseholdMember(long personId) {
        ProfilePerson person = getMemberPerson(personId);
        if (person.isOnboardingMember()) {
            throw new HouseholdMemberNotDeletableException();
        }
        List<ProfilePerson> next = new ArrayList<>(persons);
        next.remove(person);
        return withPersons(next);
    }

    /**
     * 자녀 한 명을 더한다(A27). 4-1 「자녀가 있나요?」가 「예」가 아니면 「예」로 바꾼다(-455 D5). 그대로 두면 다음 온보딩
     * 저장이 자녀 목록을 비운다.
     *
     * @param residentTogether 주민등록상 같은 세대인지. 태아(오늘 이후 날짜)면 쓰지 않는다
     * @throws InvalidHouseholdMemberException 출생한 자녀인데 같은 세대 여부가 없을 때
     */
    public Profile addChild(LocalDate birthDate, @Nullable Boolean residentTogether, LocalDate today) {
        if (!birthDate.isAfter(today) && residentTogether == null) {
            throw new InvalidHouseholdMemberException("출생한 자녀는 같은 세대 여부가 필요합니다");
        }
        Map<String, ProfileAnswer> nextAnswers = answers;
        if (!getAnswer(HAS_CHILDREN).isYes()) {
            nextAnswers = merge(answers, Map.of(HAS_CHILDREN, ProfileAnswer.answered(true)));
        }
        List<ProfilePerson> nextPersons = new ArrayList<>(persons);
        nextPersons.add(ProfilePerson.createChild(ChildProfile.of(birthDate, residentTogether, today)));
        return new Profile(catalog, questionCatalog, nextAnswers, noticeAnsweredKeys, nextPersons);
    }

    /** 온보딩을 다시 들어왔을 때 이어서 물을 첫 단계. 모두 답했으면 null */
    public @Nullable Integer findResumeStep() {
        return toOnboardingProfile().findResumeStep();
    }

    /**
     * 세대원 카드 한 장.
     *
     * @throws HouseholdMemberNotFoundException 이 프로필의 세대원이 아닐 때(자녀 행 포함)
     */
    public HouseholdMember getHouseholdMember(long personId) {
        ProfilePerson person = getMemberPerson(personId);
        HouseholdMember.Fields fields = person.toMemberFields();
        return new HouseholdMember(personId, Objects.requireNonNull(person.relation()),
            Objects.requireNonNull(person.origin()), person.slot(), fields.birthDate(), fields.residentTogether());
    }

    /** 본인 칸의 답. 없는 칸은 미입력이다 */
    public ProfileAnswer getAnswer(String key) {
        return answers.getOrDefault(key, ProfileAnswer.notAnswered());
    }

    /** 본인 표 3개의 칸 → 답. 한 번도 저장하지 않은 표의 칸은 없을 수 있다 */
    public Map<String, ProfileAnswer> getAnswers() {
        return answers;
    }

    /** 본인 표에서 공고 화면으로 답한 칸 */
    public Set<String> getNoticeAnsweredKeys() {
        return noticeAnsweredKeys;
    }

    /** 자녀·세대원. 저장된 사람이 등록 순서로 먼저 오고 새로 더한 사람이 뒤에 온다 */
    public List<ProfilePerson> getPersons() {
        return persons;
    }

    /** 저장 전 프로필과 견주어 값이나 상태가 바뀐 본인 칸 */
    public Map<String, ProfileAnswer> findChangedAnswers(Profile before) {
        return findChangedAnswers(before.answers, answers);
    }

    /** {@code after}의 칸 가운데 {@code before}와 다른 것. 없는 칸은 미입력으로 본다 */
    static Map<String, ProfileAnswer> findChangedAnswers(Map<String, ProfileAnswer> before,
        Map<String, ProfileAnswer> after) {
        Map<String, ProfileAnswer> changed = new LinkedHashMap<>();
        after.forEach((key, answer) -> {
            if (!answer.equals(before.getOrDefault(key, ProfileAnswer.notAnswered()))) {
                changed.put(key, answer);
            }
        });
        return changed;
    }

    private OnboardingProfile toOnboardingProfile() {
        List<ChildProfile> children = persons.stream()
            .filter(ProfilePerson::isChild)
            .map(ProfilePerson::toChild)
            .toList();
        return OnboardingProfile.of(catalog, answers, children);
    }

    // 새로 더한 사람은 행 id가 없어, 맞추기 계산의 손잡이로 목록 위치를 쓴다
    private static List<ProfilePerson> matchOnboardingMembers(List<ProfilePerson> persons, ProfileAnswer counts) {
        List<OnboardingMemberSlots.Row> rows = new ArrayList<>();
        for (int index = 0; index < persons.size(); index++) {
            ProfilePerson person = persons.get(index);
            if (person.isOnboardingMember()) {
                rows.add(new OnboardingMemberSlots.Row(index, Objects.requireNonNull(person.relation()),
                    Objects.requireNonNull(person.slot())));
            }
        }
        OnboardingMemberSlots.Change change = OnboardingMemberSlots.compare(counts, rows);
        List<ProfilePerson> next = removeAt(persons, change.toDelete());
        change.toAdd().forEach(slot -> next.add(ProfilePerson.createOnboardingMember(slot)));
        return next;
    }

    private static List<ProfilePerson> matchChildren(List<ProfilePerson> persons, List<ChildProfile> children) {
        Map<Long, ChildProfile> stored = new LinkedHashMap<>();
        for (int index = 0; index < persons.size(); index++) {
            if (persons.get(index).isChild()) {
                stored.put((long) index, persons.get(index).toChild());
            }
        }
        ChildListChange change = ChildListChange.compare(stored, children);
        List<ProfilePerson> updated = new ArrayList<>(persons);
        change.toUpdate().forEach((index, child) ->
            updated.set(index.intValue(), persons.get(index.intValue()).withChild(child)));
        List<ProfilePerson> next = removeAt(updated, change.toDelete());
        change.toAdd().forEach(child -> next.add(ProfilePerson.createChild(child)));
        return next;
    }

    private static List<ProfilePerson> removeAt(List<ProfilePerson> persons, List<Long> indexes) {
        List<ProfilePerson> kept = new ArrayList<>();
        for (int index = 0; index < persons.size(); index++) {
            if (!indexes.contains((long) index)) {
                kept.add(persons.get(index));
            }
        }
        return kept;
    }

    // 받은 답 가운데 지금 값과 다른 것. 금액 칸의 입력일을 정한 뒤 견준다
    private Map<String, ProfileAnswer> findUpdates(Map<String, ProfileAnswer> scope, Map<String, ProfileAnswer> writes,
        LocalDate today) {
        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        writes.forEach((key, answer) -> {
            ProfileAnswer current = scope.getOrDefault(key, ProfileAnswer.notAnswered());
            ProfileAnswer next = withAsOf(key, answer, current, today);
            if (!next.equals(current)) {
                updates.put(key, next);
            }
        });
        return updates;
    }

    private List<String> listDependentKeys(QuestionDefinition gate, boolean perPerson, boolean together) {
        List<String> keys = new ArrayList<>();
        for (String code : Objects.requireNonNull(gate.gate()).dependents()) {
            QuestionDefinition dependent = questionCatalog.findQuestion(code).orElseThrow();
            QuestionDefinition.Together group = dependent.together();
            keys.addAll(!perPerson && together && group != null ? group.fieldKeys() : dependent.fieldKeys());
        }
        return keys;
    }

    // 값이 같으면 원래 입력일을 둔다. 금액이 바뀌면 오늘
    private ProfileAnswer withAsOf(String key, ProfileAnswer answer, ProfileAnswer current, LocalDate today) {
        if (!hasAsOf(key) || !answer.isAnswered()) {
            return answer;
        }
        if (current.isAnswered() && Objects.equals(current.value(), answer.value())) {
            return answer.withAsOf(current.asOf());
        }
        return answer.withAsOf(today);
    }

    private boolean hasAsOf(String key) {
        if (key.startsWith(CHILD_PREFIX) || key.startsWith(MEMBER_PREFIX)) {
            return "LONG".equals(questionCatalog.getColumn(key).valueType());
        }
        return catalog.findField(key).map(ProfileField::hasAsOf).orElse(false);
    }

    // 본인 표의 추가 정보·체크리스트 칸만 바꾼다. 온보딩 칸은 온보딩 규칙이 정한다
    private boolean isSelfQuestionColumn(String key) {
        return isProfileColumn(key) && catalog.findField(key).map(field -> !field.isOnboarding()).orElse(false);
    }

    private boolean isProfileColumn(String key) {
        return questionCatalog.findColumn(key).filter(column -> !column.isNoticeSpecific()).isPresent();
    }

    private ProfilePerson getPerson(long personId) {
        return persons.stream()
            .filter(person -> Objects.equals(person.personId(), personId))
            .findFirst()
            .orElseThrow(() -> new IllegalArgumentException("회원의 자녀·세대원이 아닙니다: " + personId));
    }

    private ProfilePerson getMemberPerson(long personId) {
        return persons.stream()
            .filter(person -> !person.isChild() && Objects.equals(person.personId(), personId))
            .findFirst()
            .orElseThrow(HouseholdMemberNotFoundException::new);
    }

    private Profile withPersons(List<ProfilePerson> nextPersons) {
        return new Profile(catalog, questionCatalog, answers, noticeAnsweredKeys, nextPersons);
    }

    private static String requireAddableRelation(String relation) {
        if (!HouseholdMember.ADDABLE_RELATIONS.contains(relation)) {
            throw new InvalidHouseholdMemberException("추가할 수 없는 관계입니다: " + relation);
        }
        return relation;
    }

    // 온보딩 카드의 같은 등본은 늘 예다(1-4가 「본인 등본에 함께 등록된 사람」). 비우면 예로 두고, 다른 값은 받지 않는다
    private static HouseholdMember.Fields keepResidentTogether(HouseholdMember.Fields fields) {
        ProfileAnswer resident = fields.residentTogether();
        if (resident.equals(ProfileAnswer.notAnswered()) || resident.equals(RESIDENT_TOGETHER)) {
            return new HouseholdMember.Fields(fields.birthDate(), RESIDENT_TOGETHER);
        }
        throw new InvalidHouseholdMemberException("온보딩에서 입력한 세대원은 같은 등본 여부를 바꿀 수 없습니다");
    }

    private static Map<String, ProfileAnswer> merge(Map<String, ProfileAnswer> answers,
        Map<String, ProfileAnswer> updates) {
        Map<String, ProfileAnswer> merged = new LinkedHashMap<>(answers);
        merged.putAll(updates);
        return merged;
    }

    private static Set<String> changeKeys(Set<String> keys, Set<String> added, Set<String> removed) {
        Set<String> changed = new LinkedHashSet<>(keys);
        changed.addAll(added);
        changed.removeAll(removed);
        return changed;
    }

    private static List<ProfilePerson> replace(List<ProfilePerson> persons, ProfilePerson old,
        ProfilePerson updated) {
        List<ProfilePerson> next = new ArrayList<>(persons);
        next.set(next.indexOf(old), updated);
        return next;
    }
}
