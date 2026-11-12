package com.oinkoink.domain.member.profile.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.member.member.application.MemberInputVersionService;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.ProfileField;
import com.oinkoink.domain.member.profile.domain.ProfileSection;
import com.oinkoink.domain.member.profile.domain.question.FollowUpStates;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao;
import com.oinkoink.domain.member.profile.infrastructure.MemberProfileDao.StoredSection;

/**
 * 다른 모듈이 추가 질문의 공통 답(saveScope PROFILE)을 프로필에 저장하는 공개 쓰기(-309, 명세 A23).
 * 칸·대상·값 검사는 부르는 쪽이 끝냈다고 본다({@link QuestionAnswerConverter}).
 *
 * <p>저장 순서: 답 반영 → 뒤 칸 상태 다시 계산({@link FollowUpStates}) → 바뀐 칸만 저장 → 출처 키 넣고 빼기 →
 * 값이 실제로 바뀌었으면 입력 버전 +1 한 번. 판정은 돌리지 않는다.
 *
 * <ul>
 *     <li>본인·배우자·같은 등본 묶음 칸은 본인 표(행이 없으면 만든다), 자녀·따로 사는 가족 칸은 그 사람 행에 저장한다</li>
 *     <li>칼럼 없는 선행(…p)은 저장하지 않고 같은 사람의 뒤 칸 상태만 바꾼다</li>
 *     <li>금액 칸은 값이 바뀔 때 입력일을 오늘로 둔다</li>
 *     <li>출처 키: 이 요청에서 답한 칸을 넣고, 뒤 칸 계산으로 NOT_ANSWERED가 된 칸을 뺀다</li>
 * </ul>
 */
@Service
public class ProfileAnswerWriter {

    private static final String CHILD_PREFIX = "children[].";
    private static final String MEMBER_PREFIX = "household_members[].";

    private final ProfileCatalog profileCatalog;
    private final QuestionCatalog questionCatalog;
    private final MemberProfileDao profileRepository;
    private final MemberInputVersionService inputVersionService;
    private final ProfileFactHistoryWriter factHistoryWriter;
    private final Clock clock;

    public ProfileAnswerWriter(ProfileCatalog profileCatalog, QuestionCatalog questionCatalog,
        MemberProfileDao profileRepository, MemberInputVersionService inputVersionService,
        ProfileFactHistoryWriter factHistoryWriter, Clock clock) {
        this.profileCatalog = profileCatalog;
        this.questionCatalog = questionCatalog;
        this.profileRepository = profileRepository;
        this.inputVersionService = inputVersionService;
        this.factHistoryWriter = factHistoryWriter;
        this.clock = clock;
    }

    /**
     * 질문 하나의 답을 저장한다. 같은 답을 다시 보내면 값·입력 버전이 그대로다.
     *
     * @param together 같은 등본 묶음 대상으로 답했는지. 칼럼 없는 선행의 뒤 칸을 묶음 칼럼으로 고를 때 쓴다
     * @param writes 칸별 답. 칼럼 없는 선행이면 칸 이름이 질문 코드인 답 하나다
     * @return 값이나 상태가 바뀐 칸이 있으면 true
     */
    @Transactional
    public boolean saveQuestionAnswers(long memberId, QuestionDefinition question, boolean together,
        List<AnswerWrite> writes) {
        LocalDate today = LocalDate.now(clock);
        Map<String, ProfileAnswer> self = findSelfAnswers(memberId);
        Map<Long, HouseholdPerson> persons = new LinkedHashMap<>();
        profileRepository.findHouseholdPersons(memberId).forEach(person -> persons.put(person.personId(), person));

        Map<@Nullable Long, List<AnswerWrite>> byPerson = new LinkedHashMap<>();
        writes.forEach(write -> byPerson.computeIfAbsent(write.personId(), ignored -> new ArrayList<>()).add(write));
        boolean changed = false;
        for (Map.Entry<@Nullable Long, List<AnswerWrite>> group : byPerson.entrySet()) {
            Long personId = group.getKey();
            HouseholdPerson person = personId == null ? null : persons.get(personId);
            if (personId != null && person == null) {
                throw new IllegalArgumentException("회원의 자녀·세대원이 아닙니다: " + personId);
            }
            changed |= saveScope(memberId, question, together, person, self, group.getValue(), today);
        }
        if (changed) {
            inputVersionService.increaseInputVersion(memberId);
        }
        return changed;
    }

    private boolean saveScope(long memberId, QuestionDefinition question, boolean together,
        @Nullable HouseholdPerson person, Map<String, ProfileAnswer> self, List<AnswerWrite> writes,
        LocalDate today) {
        String prefix = person == null ? null : personPrefix(person);
        Map<String, ProfileAnswer> scope = new LinkedHashMap<>(self);
        if (person != null) {
            person.answers().forEach((name, answer) -> scope.put(prefix + name, answer));
        }

        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        Set<String> answeredKeys = new LinkedHashSet<>();
        if (question.isGateWithoutColumn()) {
            updates.putAll(FollowUpStates.applyGateWithoutColumn(questionCatalog, scope,
                listDependentKeys(question, person != null, together), writes.get(0).answer()));
        } else {
            for (AnswerWrite write : writes) {
                ProfileAnswer current = scope.getOrDefault(write.key(), ProfileAnswer.notAnswered());
                ProfileAnswer next = withAsOf(write.key(), write.answer(), current, today);
                answeredKeys.add(write.key());
                if (!next.equals(current)) {
                    updates.put(write.key(), next);
                }
            }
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
        if (updates.isEmpty() && answeredKeys.isEmpty()) {
            return false;
        }
        if (person == null) {
            saveSelf(memberId, self, updates, answeredKeys, removedKeys, today);
            self.putAll(updates);
        } else {
            Map<String, ProfileAnswer> byName = new LinkedHashMap<>();
            updates.forEach((key, answer) -> byName.put(key.substring(Objects.requireNonNull(prefix).length()),
                answer));
            profileRepository.updatePersonAnswers(memberId, person.personId(), byName, answeredKeys, removedKeys);
        }
        return !updates.isEmpty();
    }

    /**
     * 내 정보에서 고친 본인 추가 질문 칸을 저장한다(11 내 정보, CHG). 칸·값 검사는 부르는 쪽이 끝냈다고 본다.
     *
     * <p>A23과 같이 뒤 칸 상태를 다시 계산하고 금액 입력일을 정한다. 다른 점: 바뀐 칸은 「공고에서 답함」이 아니게 되어
     * 출처 키에서 뺀다. 입력 버전은 올리지 않는다. 온보딩 칸과 함께 저장하는 부르는 쪽이 요청 하나에 한 번 올린다.
     *
     * @param answers 칸별 답(본인 추가 질문 칸만)
     * @return 값이나 상태가 바뀐 칸이 있으면 true
     */
    @Transactional
    public boolean updateSelfAnswers(long memberId, Map<String, ProfileAnswer> answers) {
        if (answers.isEmpty()) {
            return false;
        }
        LocalDate today = LocalDate.now(clock);
        Map<String, ProfileAnswer> scope = findSelfAnswers(memberId);
        Map<String, ProfileAnswer> before = new LinkedHashMap<>(scope);
        Map<String, ProfileAnswer> updates = new LinkedHashMap<>();
        answers.forEach((key, answer) -> {
            ProfileAnswer current = scope.getOrDefault(key, ProfileAnswer.notAnswered());
            ProfileAnswer next = withAsOf(key, answer, current, today);
            if (!next.equals(current)) {
                updates.put(key, next);
            }
        });
        if (updates.isEmpty()) {
            return false;
        }
        scope.putAll(updates);
        updates.putAll(FollowUpStates.recompute(questionCatalog, scope, updates.keySet(), this::isSelfQuestionColumn,
            today));
        saveSelf(memberId, before, updates, Set.of(), updates.keySet(), today);
        return true;
    }

    // 표마다 그 표 칸만 저장한다. 답한 칸이 있는 표는 값이 그대로여도 출처 키를 넣으려고 저장한다.
    // 이력 대상 칸은 시점별 값도 남긴다(-578)
    private void saveSelf(long memberId, Map<String, ProfileAnswer> before, Map<String, ProfileAnswer> updates,
        Set<String> answeredKeys, Set<String> removedKeys, LocalDate today) {
        factHistoryWriter.record(memberId, before, updates, today);
        for (ProfileSection section : ProfileSection.values()) {
            Map<String, ProfileAnswer> sectionUpdates = new LinkedHashMap<>();
            updates.forEach((key, answer) -> {
                if (sectionOf(key) == section) {
                    sectionUpdates.put(key, answer);
                }
            });
            List<String> added = answeredKeys.stream().filter(key -> sectionOf(key) == section).toList();
            List<String> removed = removedKeys.stream().filter(key -> sectionOf(key) == section).toList();
            if (!sectionUpdates.isEmpty() || !added.isEmpty()) {
                profileRepository.updateAnswers(memberId, section, sectionUpdates, added, removed);
            }
        }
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
        return profileCatalog.findField(key).map(ProfileField::hasAsOf).orElse(false);
    }

    // 본인 표의 추가 정보·체크리스트 칸만 바꾼다. 온보딩 칸은 온보딩 규칙이 정한다
    private boolean isSelfQuestionColumn(String key) {
        return isProfileColumn(key) && profileCatalog.findField(key).map(field -> !field.isOnboarding()).orElse(false);
    }

    private boolean isProfileColumn(String key) {
        return questionCatalog.findColumn(key).filter(column -> !column.isNoticeSpecific()).isPresent();
    }

    private @Nullable ProfileSection sectionOf(String key) {
        return profileCatalog.findField(key).map(ProfileField::section).orElse(null);
    }

    private Map<String, ProfileAnswer> findSelfAnswers(long memberId) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        for (ProfileSection section : ProfileSection.values()) {
            profileRepository.findSection(memberId, section).map(StoredSection::answers).ifPresent(answers::putAll);
        }
        return answers;
    }

    private static String personPrefix(HouseholdPerson person) {
        return person.type() == HouseholdPerson.Type.CHILD ? CHILD_PREFIX : MEMBER_PREFIX;
    }

    /**
     * 칸 하나의 답.
     *
     * @param personId 자녀·따로 사는 가족 행 id. 본인·배우자·묶음 칸이면 null
     * @param key 카탈로그 식별자({@code children[].is_adopted} 꼴 포함). 칼럼 없는 선행이면 질문 코드
     */
    public record AnswerWrite(@Nullable Long personId, String key, ProfileAnswer answer) {
    }
}
