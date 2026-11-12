package com.oinkoink.domain.judgment.additionalquestion.application;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.AskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.Condition;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.condition.NoticeAskField;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.track.Track;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao.NoticeAnswerItem;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.HouseholdPerson;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.domain.question.SaveScope;
import com.oinkoink.domain.member.profile.domain.question.ShownWhen;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.NoticeRegion;

/**
 * 판정 기록의 물을 칸 → 추가 질문 인스턴스(-309 「질문 만들기 규칙」). A22·A23과 A1·A3·A4의 {@code linkAction}이 같이 써서
 * 질문 ID가 어디서나 같다. 저장소를 읽지 않고 받은 값만 쓴다({@link QuestionResolverFactory}가 모은다).
 *
 * <ol>
 *     <li>칸 → 질문: 본인 칸은 {@code field_keys}, 같은 등본 묶음 칸은 {@code together.field_keys},
 *     세대원 칸({@code 31.monthly_income})은 그 사람이 자녀면 {@code children[].}, 세대원이면 {@code household_members[].}로 찾는다</li>
 *     <li>질문 ID: 본인·자녀별은 코드, 묶음은 {@code 코드:parents-together}, 따로 사는 가족은 {@code 코드:31}</li>
 *     <li>거르기: 값이 있거나 NOT_APPLICABLE이면 뺀다. UNKNOWN은 모름 칸을 부를 때만 둔다. 노출 조건이 거짓이면 뺀다</li>
 *     <li>선행: 칼럼 없는 선행(…p)의 뒤 질문, 또는 칼럼 있는 선행에 아직 답이 없는 뒤 질문은 선행으로 바꾼다</li>
 *     <li>카탈로그 질문이 없는 칸은 질문을 만들지 않고 칼럼 키만 로그로 남긴다</li>
 * </ol>
 */
final class QuestionResolver {

    private static final Logger log = LoggerFactory.getLogger(QuestionResolver.class);

    static final String SELF = "SELF";
    static final String SPOUSE = "SPOUSE";
    static final String CHILD_PREFIX = "children[].";
    static final String MEMBER_PREFIX = "household_members[].";
    private static final String FALLBACK_CONDITION = "이 공고의 조건";
    private static final String FALLBACK_REGION = "공고 지역";
    private static final Set<String> QUESTION_KINDS = Set.of("FIELD", "MEMBER_FIELD");

    private final QuestionCatalog catalog;
    private final Map<String, ProfileAnswer> selfAnswers;
    private final Map<String, HouseholdPerson> persons;
    private final Map<String, String> personLabels;
    private final List<NoticeAnswerItem> noticeAnswers;
    private final List<NoticeRegion> regions;
    private final LocalDate today;
    private final JudgmentDetailResponse response;
    private @Nullable Set<String> askableQuestionIds;

    /**
     * @param personLabels 자녀·세대원 행 id → 화면 이름(「부모 1」·「자녀 2」)
     * @param regions 공고 지역. 전국이거나 모르면 비어 있다
     */
    QuestionResolver(QuestionCatalog catalog, Map<String, ProfileAnswer> selfAnswers, List<HouseholdPerson> persons,
        Map<String, String> personLabels, List<NoticeAnswerItem> noticeAnswers, List<NoticeRegion> regions,
        LocalDate today, JudgmentDetailResponse response) {
        this.catalog = catalog;
        this.selfAnswers = selfAnswers;
        this.persons = persons.stream().collect(Collectors.toMap(person -> String.valueOf(person.personId()),
            person -> person, (first, second) -> first, LinkedHashMap::new));
        this.personLabels = personLabels;
        this.noticeAnswers = noticeAnswers;
        this.regions = regions;
        this.today = today;
        this.response = response;
    }

    /**
     * 공고 단위 물을 칸의 질문, 엔진 순서. 모름 칸을 넣으면 조건의 모름 칸({@code unknown_fields}) 질문을 뒤에 붙인다.
     */
    List<QuestionInstance> listQuestions(boolean includeUnknown) {
        Map<String, InstanceBuilder> builders = new LinkedHashMap<>();
        List<NoticeAskField> asks = response.fieldsToAsk() == null ? List.of() : response.fieldsToAsk();
        int lastOrder = 0;
        for (NoticeAskField ask : asks) {
            lastOrder = Math.max(lastOrder, ask.order());
            if (!QUESTION_KINDS.contains(ask.kind()) || ask.field() == null) {
                continue;
            }
            String label = toLabel(ask.kind(), ask.field(), ask.memberId());
            Optional<Target> target = resolve(label, false);
            int order = ask.order();
            target.ifPresent(found -> merge(builders, found, order, ask.purpose(),
                orEmpty(ask.applyTrackIds()), orEmpty(ask.forRuleIds())));
        }
        if (includeUnknown) {
            int order = lastOrder;
            for (Track track : orEmpty(response.tracks())) {
                for (Condition condition : orEmpty(track.conditions())) {
                    for (String label : orEmpty(condition.unknownFields())) {
                        Optional<Target> target = resolve(label, true);
                        if (target.isEmpty()) {
                            continue;
                        }
                        order++;
                        merge(builders, target.get(), order, purposeOf(condition),
                            List.of(track.applyTrackId()), List.of(condition.ruleId()));
                    }
                }
            }
        }
        return builders.values().stream()
            .map(InstanceBuilder::build)
            .sorted(Comparator.comparingInt(QuestionInstance::order))
            .toList();
    }

    /**
     * 엔진 칸 이름(빠진 칸·모름 칸) → 질문 ID, 엔진 순서(-309 linkAction 규칙). 질문이 없는 칸과
     * 엔진이 묻지 않는 칸(결과를 바꿀 수 없는 칸)은 빠진다. A22가 주지 않는 질문을 연결하면 눌러도 질문이 없다(-481).
     */
    List<String> findQuestionIds(List<String> labels) {
        Set<String> askable = findAskableQuestionIds();
        Map<String, Integer> orders = new LinkedHashMap<>();
        for (NoticeAskField ask : response.fieldsToAsk() == null ? List.<NoticeAskField>of() : response.fieldsToAsk()) {
            if (ask.field() != null) {
                orders.putIfAbsent(toLabel(ask.kind(), ask.field(), ask.memberId()), ask.order());
            }
        }
        Map<String, Integer> ids = new LinkedHashMap<>();
        for (String label : labels) {
            resolve(label, true)
                .filter(target -> askable.contains(target.questionId()))
                .ifPresent(target -> ids.merge(target.questionId(),
                    orders.getOrDefault(label, Integer.MAX_VALUE), Math::min));
        }
        return ids.entrySet().stream()
            .sorted(Map.Entry.comparingByValue())
            .map(Map.Entry::getKey)
            .toList();
    }

    // A22가 questionIds로 줄 수 있는 질문. 조건마다 부르므로 한 번만 만든다
    private Set<String> findAskableQuestionIds() {
        if (askableQuestionIds == null) {
            askableQuestionIds = listQuestions(true).stream()
                .map(QuestionInstance::questionId)
                .collect(Collectors.toUnmodifiableSet());
        }
        return askableQuestionIds;
    }

    /** 경로의 물을 칸 중 목적이 같은 칸의 질문 ID(A1 경로 식별 NEED_USER_INFO) */
    List<String> findQuestionIds(Track track, String purpose) {
        List<String> labels = new ArrayList<>();
        for (AskField ask : orEmpty(track.fieldsToAsk())) {
            if (purpose.equals(ask.purpose()) && QUESTION_KINDS.contains(ask.kind()) && ask.field() != null) {
                labels.add(toLabel(ask.kind(), ask.field(), ask.memberId()));
            }
        }
        return findQuestionIds(labels);
    }

    /**
     * 질문 ID를 질문 인스턴스로 만든다. 물을 칸과 상관없이(A23 뒤 질문·저장 검사) 정의와 대상만으로 만든다.
     * 순서·목적은 비어 있다.
     */
    Optional<QuestionInstance> findInstance(String questionId) {
        int colon = questionId.indexOf(':');
        String code = colon < 0 ? questionId : questionId.substring(0, colon);
        String suffix = colon < 0 ? null : questionId.substring(colon + 1);
        Optional<QuestionDefinition> found = catalog.findQuestion(code);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        QuestionDefinition question = found.get();
        if (suffix == null) {
            if (question.isPerPerson()) {
                return Optional.empty();
            }
            if (question.isPerChild()) {
                List<Subject> children = persons.values().stream()
                    .filter(person -> person.type() == HouseholdPerson.Type.CHILD)
                    .map(this::toSubject)
                    .toList();
                return Optional.of(new InstanceBuilder(new Target(question, Kind.CHILDREN, null, questionId))
                    .withSubjects(children).build());
            }
            return Optional.of(new InstanceBuilder(new Target(question, Kind.SELF, null, questionId)).build());
        }
        QuestionDefinition.Together together = question.together();
        if (together == null) {
            return Optional.empty();
        }
        if (together.subjectId().equals(suffix)) {
            return hasTogetherGroup(question) ? Optional.of(
                new InstanceBuilder(new Target(question, Kind.TOGETHER, null, questionId)).build()) : Optional.empty();
        }
        HouseholdPerson person = persons.get(suffix);
        if (person == null || !isSeparateMember(person, question)) {
            return Optional.empty();
        }
        return Optional.of(new InstanceBuilder(new Target(question, Kind.PERSON, person, questionId)).build());
    }

    /** 이 질문 대상의 칸 키(본인·묶음·사람 칸). 칼럼 없는 선행이면 비어 있다 */
    static List<String> listFieldKeys(QuestionInstance instance) {
        QuestionDefinition.Together together = instance.question().together();
        if (instance.kind() == Kind.TOGETHER && together != null) {
            return together.fieldKeys();
        }
        return instance.question().fieldKeys();
    }

    /** 대상자 한 명의 칸 값. 공고 전용 칸은 이 공고 버전의 답이다 */
    ProfileAnswer findAnswer(QuestionInstance instance, String fieldKey, @Nullable String personId) {
        if (instance.question().saveScope() == SaveScope.NOTICE_ONLY) {
            return noticeAnswers.stream()
                .filter(item -> item.isSameField(fieldKey, personId))
                .findFirst()
                .map(item -> new ProfileAnswer(AnswerState.valueOf(item.answerState()), item.value(), null))
                .orElse(ProfileAnswer.notAnswered());
        }
        if (personId == null) {
            return selfAnswers.getOrDefault(fieldKey, ProfileAnswer.notAnswered());
        }
        HouseholdPerson person = persons.get(personId);
        return person == null ? ProfileAnswer.notAnswered()
            : person.answers().getOrDefault(stripPersonPrefix(fieldKey), ProfileAnswer.notAnswered());
    }

    /** 칸 이름이 사람 칸이면 그 사람 행 id */
    Optional<HouseholdPerson> findPerson(String personId) {
        return Optional.ofNullable(persons.get(personId));
    }

    /** 제목·이유 자리 표시자를 바꾼다. {@code {판정 조건}}은 그 칸을 부른 첫 규칙의 조건 이름이다 */
    String fillTitle(QuestionInstance instance) {
        QuestionDefinition question = instance.question();
        String title = instance.kind() == Kind.PERSON && question.separateTitle() != null
            ? question.separateTitle()
            : question.title();
        return fillPlaceholders(title, instance);
    }

    String fillReason(QuestionInstance instance) {
        return fillPlaceholders(instance.question().reason(), instance);
    }

    private String fillPlaceholders(String text, QuestionInstance instance) {
        String personLabel = instance.subjects().isEmpty() ? "" : instance.subjects().get(0).label();
        return text
            .replace("{시·도}", joinRegions(regions.stream().map(NoticeRegion::provinceFullName)))
            .replace("{공고 시·군}", joinRegions(regions.stream()
                .map(region -> region.districtName() == null ? region.fullName() : region.districtName())))
            .replace("{공고 지역}", joinRegions(regions.stream().map(NoticeRegion::fullName)))
            .replace("{부모}", personLabel)
            .replace("{세대원}", personLabel)
            .replace("{판정 조건}", findConditionLabel(instance.ruleIds()));
    }

    private String findConditionLabel(List<String> ruleIds) {
        for (String ruleId : ruleIds) {
            for (Track track : orEmpty(response.tracks())) {
                for (Condition condition : orEmpty(track.conditions())) {
                    if (ruleId.equals(condition.ruleId()) && condition.display() != null
                        && condition.display().sourceLabel() != null
                        && !condition.display().sourceLabel().isBlank()) {
                        return condition.display().sourceLabel();
                    }
                }
            }
        }
        return FALLBACK_CONDITION;
    }

    private static String joinRegions(java.util.stream.Stream<String> names) {
        String joined = names.distinct().collect(Collectors.joining("·"));
        return joined.isEmpty() ? FALLBACK_REGION : joined;
    }

    /**
     * 엔진 칸 이름 → 질문 대상. 답이 있거나 묻지 않을 칸이면 빈 결과.
     */
    private Optional<Target> resolve(String label, boolean allowUnknown) {
        int dot = label.indexOf('.');
        HouseholdPerson person = dot > 0 ? persons.get(label.substring(0, dot)) : null;
        Optional<Target> target = person == null ? resolveSelf(label) : resolvePerson(person, label.substring(dot + 1));
        if (target.isEmpty()) {
            log.warn("카탈로그 질문이 없는 물을 칸. field={}", person == null ? label : label.substring(dot + 1));
            return Optional.empty();
        }
        return target.filter(found -> isOpen(found, allowUnknown)).map(this::replaceWithGate);
    }

    private Optional<Target> resolveSelf(String key) {
        Optional<QuestionDefinition> byField = catalog.findQuestionByFieldKey(key);
        if (byField.isPresent()) {
            return Optional.of(new Target(byField.get(), Kind.SELF, null, byField.get().code()));
        }
        return catalog.findQuestionByTogetherKey(key)
            .map(question -> new Target(question, Kind.TOGETHER, null,
                question.code() + ":" + Objects.requireNonNull(question.together()).subjectId()));
    }

    private Optional<Target> resolvePerson(HouseholdPerson person, String name) {
        String key = (person.type() == HouseholdPerson.Type.CHILD ? CHILD_PREFIX : MEMBER_PREFIX) + name;
        return catalog.findQuestionByFieldKey(key).map(question -> question.isPerChild()
            ? new Target(question, Kind.CHILDREN, person, question.code())
            : new Target(question, Kind.PERSON, person, question.code() + ":" + person.personId()));
    }

    // 답 상태·노출 조건으로 거른다
    private boolean isOpen(Target target, boolean allowUnknown) {
        QuestionInstance probe = new InstanceBuilder(target).build();
        String personId = target.person() == null ? null : String.valueOf(target.person().personId());
        for (String key : listFieldKeys(probe)) {
            AnswerState state = findAnswer(probe, key, personId).state();
            if (state == AnswerState.ANSWERED || state == AnswerState.NOT_APPLICABLE
                || state == AnswerState.UNKNOWN && !allowUnknown) {
                return false;
            }
        }
        ShownWhen shownWhen = target.question().shownWhen();
        return shownWhen == null || shownWhen.evaluate(createContext(target.person())) != ShownWhen.Truth.FALSE;
    }

    // 뒤 질문의 선행이 칼럼 없는 선행이거나 아직 답이 없으면 선행을 낸다
    private Target replaceWithGate(Target target) {
        String gateCode = target.question().gateOf();
        if (gateCode == null) {
            return target;
        }
        QuestionDefinition gate = catalog.findQuestion(gateCode).orElseThrow();
        String suffix = target.questionId().contains(":")
            ? target.questionId().substring(target.questionId().indexOf(':'))
            : "";
        Target gateTarget = new Target(gate, target.kind(), target.person(), gate.code() + suffix);
        if (gate.isGateWithoutColumn()) {
            return gateTarget;
        }
        QuestionInstance probe = new InstanceBuilder(gateTarget).build();
        String personId = target.person() == null ? null : String.valueOf(target.person().personId());
        boolean unanswered = listFieldKeys(probe).stream()
            .anyMatch(key -> findAnswer(probe, key, personId).state() == AnswerState.NOT_ANSWERED);
        return unanswered ? gateTarget : target;
    }

    ShownWhen.Context createContext(@Nullable HouseholdPerson person) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>(selfAnswers);
        if (person != null) {
            String prefix = person.type() == HouseholdPerson.Type.CHILD ? CHILD_PREFIX : MEMBER_PREFIX;
            person.answers().forEach((name, answer) -> answers.put(prefix + name, answer));
        }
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
                if (regions.isEmpty()) {
                    return Optional.empty();
                }
                Set<String> codes = new LinkedHashSet<>();
                regions.forEach(region -> {
                    if ("SIDO".equals(level)) {
                        codes.add(region.provinceCode());
                    } else {
                        codes.add(region.regionCode());
                        if (region.parentCode() != null && !region.parentCode().equals(region.provinceCode())) {
                            codes.add(region.parentCode());
                        }
                    }
                });
                return Optional.of(codes);
            }
        };
    }

    // 같은 등본 묶음에 든 사람이 있는지(-456: 묶음 질문은 묶음에 든 행이 있을 때만)
    private boolean hasTogetherGroup(QuestionDefinition question) {
        boolean parents = "PARENT".equals(question.target());
        return persons.values().stream()
            .anyMatch(person -> person.type() == HouseholdPerson.Type.MEMBER && isResidentTogether(person)
                && "PARENT".equals(person.relation()) == parents);
    }

    // 따로 사는 가족(같은 등본 「예」가 아님)이고 질문 대상 관계와 맞는지
    private static boolean isSeparateMember(HouseholdPerson person, QuestionDefinition question) {
        boolean parents = "PARENT".equals(question.target());
        return person.type() == HouseholdPerson.Type.MEMBER && !isResidentTogether(person)
            && "PARENT".equals(person.relation()) == parents;
    }

    private static boolean isResidentTogether(HouseholdPerson person) {
        ProfileAnswer answer = person.answers().get("is_resident_together");
        return answer != null && answer.isYes();
    }

    private Subject toSubject(HouseholdPerson person) {
        String id = String.valueOf(person.personId());
        String label = personLabels.getOrDefault(id, id);
        if (person.type() == HouseholdPerson.Type.CHILD) {
            ProfileAnswer birth = person.answers().get("birth_date");
            ProfileAnswer together = person.answers().get("is_resident_together");
            return new Subject(id, "CHILD", label, new ChildInfo(
                birth == null || birth.value() == null ? null : birth.value().toString(),
                together == null || !together.isAnswered() ? null : (Boolean) together.value()));
        }
        return new Subject(id, Objects.requireNonNullElse(person.relation(), "OTHER"), label, null);
    }

    private void merge(Map<String, InstanceBuilder> builders, Target target, int order, @Nullable String purpose,
        List<String> applyTrackIds, List<String> ruleIds) {
        InstanceBuilder builder = builders.computeIfAbsent(target.questionId(), ignored -> new InstanceBuilder(target));
        builder.add(order, purpose, applyTrackIds, ruleIds);
        if (target.kind() == Kind.CHILDREN && target.person() != null) {
            builder.addSubject(toSubject(target.person()));
        }
    }

    private static @Nullable String purposeOf(Condition condition) {
        return condition.scopeUnit() != null && "RANK".equals(condition.scopeUnit().kind()) ? "RANK" : "ELIGIBILITY";
    }

    private static String toLabel(String kind, String field, @Nullable String memberId) {
        return "MEMBER_FIELD".equals(kind) && memberId != null ? memberId + "." + field : field;
    }

    static String stripPersonPrefix(String fieldKey) {
        int dot = fieldKey.indexOf("].");
        return dot < 0 ? fieldKey : fieldKey.substring(dot + 2);
    }

    private static <T> List<T> orEmpty(@Nullable List<T> values) {
        return values == null ? List.of() : values;
    }

    /** 질문 대상 종류 */
    enum Kind {
        /** 본인·배우자 칸 */
        SELF,
        /** 같은 등본 묶음 */
        TOGETHER,
        /** 따로 사는 가족 한 분 */
        PERSON,
        /** 자녀별(질문 하나에 자녀 여럿) */
        CHILDREN
    }

    /** 칸 하나가 가리키는 질문 */
    private record Target(QuestionDefinition question, Kind kind, @Nullable HouseholdPerson person,
        String questionId) {
    }

    /**
     * 질문 인스턴스.
     *
     * @param order 엔진 순서. 물을 칸 없이 만들면 0
     * @param purpose 엔진 목적. 물을 칸 없이 만들면 null
     * @param ruleIds 이 질문을 부른 규칙(물을 칸 {@code for_rule_ids})
     */
    record QuestionInstance(
        String questionId,
        QuestionDefinition question,
        Kind kind,
        List<Subject> subjects,
        int order,
        @Nullable String purpose,
        List<String> applyTrackIds,
        List<String> ruleIds) {
    }

    /**
     * 답의 대상자(명세 A22 {@code subjects[]}).
     *
     * @param child 자녀별 질문의 카드 표시 값. 그 밖은 null
     */
    record Subject(String subjectId, String relation, String label, @Nullable ChildInfo child) {
    }

    record ChildInfo(@Nullable String birthDate, @Nullable Boolean isResidentTogether) {
    }

    /** 같은 질문으로 모이는 칸을 합친다 */
    private final class InstanceBuilder {

        private final Target target;
        private final List<Subject> subjects = new ArrayList<>();
        private final Set<String> applyTrackIds = new LinkedHashSet<>();
        private final Set<String> ruleIds = new LinkedHashSet<>();
        private int order;
        private @Nullable String purpose;
        private boolean ordered;

        InstanceBuilder(Target target) {
            this.target = target;
            switch (target.kind()) {
                case SELF -> subjects.add(SPOUSE.equals(target.question().target())
                    ? new Subject(SPOUSE, SPOUSE, "배우자", null)
                    : new Subject(SELF, SELF, "본인", null));
                case TOGETHER -> {
                    QuestionDefinition.Together together = Objects.requireNonNull(target.question().together());
                    boolean parents = "PARENT".equals(target.question().target());
                    subjects.add(new Subject(together.subjectId(), parents ? "PARENT" : "HOUSEHOLD_MEMBER",
                        parents ? "같이 사는 부모님" : "같이 사는 세대원", null));
                }
                case PERSON -> subjects.add(toSubject(Objects.requireNonNull(target.person())));
                case CHILDREN -> {
                    // 자녀는 칸마다 더한다
                }
            }
        }

        InstanceBuilder withSubjects(List<Subject> children) {
            children.forEach(this::addSubject);
            return this;
        }

        void addSubject(Subject subject) {
            if (subjects.stream().noneMatch(existing -> existing.subjectId().equals(subject.subjectId()))) {
                subjects.add(subject);
            }
        }

        void add(int askOrder, @Nullable String askPurpose, List<String> trackIds, List<String> rules) {
            if (!ordered || askOrder < order) {
                order = askOrder;
                purpose = askPurpose;
                ordered = true;
            }
            applyTrackIds.addAll(trackIds);
            ruleIds.addAll(rules);
        }

        QuestionInstance build() {
            return new QuestionInstance(target.questionId(), target.question(), target.kind(), List.copyOf(subjects),
                order, purpose, List.copyOf(applyTrackIds), List.copyOf(ruleIds));
        }
    }
}
