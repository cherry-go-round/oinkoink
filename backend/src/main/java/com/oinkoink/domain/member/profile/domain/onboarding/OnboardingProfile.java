package com.oinkoink.domain.member.profile.domain.onboarding;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Predicate;

import org.jspecify.annotations.Nullable;

import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ChildProfile;
import com.oinkoink.domain.member.profile.domain.InvalidProfileAnswerException;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.field.ProfileCatalog;
import com.oinkoink.domain.member.profile.domain.field.ProfileField;
import com.oinkoink.domain.member.profile.domain.field.ProfileSection;
import com.oinkoink.domain.member.profile.domain.field.ProfileValueType;

/**
 * 회원의 온보딩 프로필: {@code member_profile_basic} 본인 항목 29개와 자녀 목록. 단계 저장 때 입력을 검사하고
 * 후속 질문 상태를 노출 조건으로 다시 계산한다(인계서 4.5). 저장하지 않는 불변 값이며 바뀐 결과는 새 객체로 돌려준다.
 *
 * <p>후속 질문 규칙. 앞 질문의 답이
 * <ul>
 *     <li>후속을 숨기면 NOT_APPLICABLE(값 지움)</li>
 *     <li>넘어가기(UNKNOWN)면 UNKNOWN(값 지움)</li>
 *     <li>아직 미답이면 NOT_ANSWERED</li>
 *     <li>후속을 보여 주면, 이번 요청에 후속 답이 있으면 그 답, 직전에도 보여 주던 상태면 기존 값 유지,
 *     직전엔 숨김·넘어가기·미답이었으면 NOT_ANSWERED(다시 물음)</li>
 * </ul>
 */
public final class OnboardingProfile {

    private static final String HAS_CO_REGISTERED = "has_co_registered_members";
    private static final String RELATIONS = "co_registered_relations";
    private static final String COUNTS = "co_registered_counts";
    private static final String MARRIED = "is_married_or_engaged";
    private static final String HAS_CHILDREN = "has_children";
    private static final String WELFARE = "welfare_qualifications";

    private static final int CHILDREN_STEP = 4;

    /**
     * 1-4-2 관계별 최대 인원(FE 온보딩 {@code COUNTED_RELATION_MAX}와 같다). 인원만큼 세대원 행을 만들므로(-455) BE도 막는다
     */
    private static final Map<String, Integer> MAX_COUNTS = Map.of(
        "PARENT", 2,
        "GRANDPARENT", 4,
        "SPOUSE_PARENT_OR_GRANDPARENT", 4,
        "GRANDCHILD", 9);

    /** 노출 조건이 있는 후속 질문. 앞 질문이 먼저 계산되도록 화면 순서로 둔다 */
    private static final List<FollowUp> FOLLOW_UPS = List.of(
        new FollowUp(RELATIONS, after(HAS_CO_REGISTERED, ProfileAnswer::isYes)),
        new FollowUp(COUNTS, after(RELATIONS, OnboardingProfile::hasCountedRelation)),
        new FollowUp("graduation_date", after("is_job_seeker", ProfileAnswer::isYes)),
        new FollowUp("is_engaged", after(MARRIED, ProfileAnswer::isYes)),
        // 3-1-1에서 「아직 혼인신고 전이에요」를 고르면 혼인신고일은 묻지 않는다
        new FollowUp("marriage_date", after("is_engaged", answer -> Boolean.FALSE.equals(answer.value()))),
        new FollowUp("spouse_has_income", after(MARRIED, ProfileAnswer::isYes)),
        new FollowUp("spouse_monthly_income", after("spouse_has_income", ProfileAnswer::isYes)),
        new FollowUp("household_member_owns_house", OnboardingProfile::householdMemberHouseVisibility),
        new FollowUp("applicant_car_value", after("owns_car", ProfileAnswer::isYes)),
        new FollowUp("subscription_join_date", after("has_subscription_account", ProfileAnswer::isYes)),
        new FollowUp("subscription_payment_count", after("has_subscription_account", ProfileAnswer::isYes)),
        new FollowUp("subscription_payment_amount", after("has_subscription_account", ProfileAnswer::isYes)));

    private final ProfileCatalog catalog;

    private final Map<String, ProfileAnswer> answers;

    private final List<ChildProfile> children;

    private OnboardingProfile(ProfileCatalog catalog, Map<String, ProfileAnswer> answers,
        List<ChildProfile> children) {
        this.catalog = catalog;
        this.answers = answers;
        this.children = children;
    }

    /**
     * 저장된 값으로 만든다. 저장된 값이 없는 항목은 NOT_ANSWERED다(온보딩 첫 저장 전에는 행이 없다).
     *
     * @param catalog 항목 명단. 단계·넘어가기·허용 코드·인원 칼럼을 여기서 읽는다
     */
    public static OnboardingProfile of(ProfileCatalog catalog, Map<String, ProfileAnswer> stored,
        List<ChildProfile> children) {
        Map<String, ProfileAnswer> answers = new LinkedHashMap<>();
        catalog.findFields(ProfileSection.BASIC)
            .forEach(field -> answers.put(field.key(), stored.getOrDefault(field.key(), ProfileAnswer.notAnswered())));
        return new OnboardingProfile(catalog, answers, List.copyOf(children));
    }

    /**
     * 한 단계의 답을 저장한 결과. 받은 키는 모두 그 단계의 키여야 한다. 같은 단계의 키를 빠뜨리면 기존 값이 남는다.
     *
     * @param step 1~8
     * @param input 키별 답. 상태는 ANSWERED 또는 UNKNOWN만 받는다
     * @param newChildren 4단계의 자녀 목록 전체. 4단계가 아니거나 null이면 기존 목록을 쓴다
     * @param today 한국 날짜. 태아 판단과 금액 입력일에 쓴다
     */
    public OnboardingProfile applyStep(int step, Map<String, ProfileAnswer> input,
        @Nullable List<ChildProfile> newChildren, LocalDate today) {
        if (step < 1 || step > ProfileCatalog.ONBOARDING_STEPS) {
            throw new OnboardingStepNotFoundException(step);
        }
        Map<String, ProfileAnswer> merged = new LinkedHashMap<>(answers);
        input.forEach((key, answer) -> merged.put(key, normalize(step, key, answer)));

        Set<String> inputKeys = new HashSet<>(input.keySet());
        if (inputKeys.contains(RELATIONS) && !inputKeys.contains(COUNTS)) {
            // 관계를 다시 골랐는데 인원이 없으면 예전 인원은 맞지 않을 수 있어 다시 묻는다
            merged.put(COUNTS, ProfileAnswer.notAnswered());
            inputKeys.add(COUNTS);
        }
        for (FollowUp followUp : FOLLOW_UPS) {
            merged.put(followUp.key(), resolve(followUp, merged, inputKeys));
        }
        checkCounts(merged);
        stampAmountDates(merged, today);
        return new OnboardingProfile(catalog, merged, resolveChildren(step, merged, newChildren));
    }

    /**
     * 「확인했어요」로 완료할 수 있는지. 모든 항목을 지나왔고(NOT_ANSWERED 없음) 자녀가 있다고 했으면 자녀가 한 명 이상이다.
     * 넘어가기가 없는 항목은 저장 때 UNKNOWN을 받지 않으므로 여기서는 미답만 본다.
     */
    public boolean isComplete() {
        return findResumeStep() == null;
    }

    /** 다시 들어왔을 때 이어서 물을 첫 단계. 모두 답했으면 null */
    public @Nullable Integer findResumeStep() {
        for (int step = 1; step <= ProfileCatalog.ONBOARDING_STEPS; step++) {
            boolean unanswered = catalog.findOnboardingFields(step).stream()
                .anyMatch(field -> answerOf(answers, field.key()).state() == AnswerState.NOT_ANSWERED);
            boolean missingChildren = step == CHILDREN_STEP && answerOf(answers, HAS_CHILDREN).isYes()
                && children.isEmpty();
            if (unanswered || missingChildren) {
                return step;
            }
        }
        return null;
    }

    /** 키별 답(카탈로그 순서) */
    public Map<String, ProfileAnswer> getAnswers() {
        return Collections.unmodifiableMap(answers);
    }

    public List<ChildProfile> getChildren() {
        return children;
    }

    public boolean hasSameAnswers(OnboardingProfile other) {
        return answers.equals(other.answers);
    }

    public boolean hasSameChildren(OnboardingProfile other) {
        return children.equals(other.children);
    }

    private ProfileAnswer normalize(int step, String key, ProfileAnswer answer) {
        ProfileField field = catalog.findField(key)
            .filter(found -> found.section() == ProfileSection.BASIC && found.step() == step)
            .orElseThrow(() -> InvalidProfileAnswerException.invalid(step + "단계의 질문이 아닙니다: " + key));
        return switch (answer.state()) {
            case UNKNOWN -> {
                if (!field.skippable()) {
                    throw InvalidProfileAnswerException.notSkippable(key);
                }
                yield ProfileAnswer.unknown();
            }
            case ANSWERED -> normalizeValue(field, Objects.requireNonNull(answer.value(), key));
            default -> throw InvalidProfileAnswerException.invalid("ANSWERED·UNKNOWN만 보낼 수 있습니다: " + key);
        };
    }

    private ProfileAnswer normalizeValue(ProfileField field, Object value) {
        String key = field.key();
        return switch (field.type()) {
            case DATE -> ProfileAnswer.answered(requireType(key, value, LocalDate.class));
            case BOOLEAN -> ProfileAnswer.answered(requireType(key, value, Boolean.class));
            case LONG -> ProfileAnswer.answered(requireNonNegative(key, requireType(key, value, Long.class)));
            case INTEGER -> ProfileAnswer.answered(requireNonNegative(key, requireType(key, value, Integer.class)));
            case DECIMAL -> ProfileAnswer.answered(
                requireNonNegative(key, requireType(key, value, BigDecimal.class)).stripTrailingZeros());
            case TEXT -> ProfileAnswer.answered(
                requireAllowedCode(field, requireText(key, requireType(key, value, String.class))));
            case CODES -> normalizeCodes(field, value);
            case COUNTS -> normalizeCounts(key, value);
        };
    }

    // 허용 코드만 받고, 비교가 흔들리지 않게 중복을 빼고 카탈로그 순서로 정렬한다
    private static ProfileAnswer normalizeCodes(ProfileField field, Object value) {
        List<?> raw = requireType(field.key(), value, List.class);
        List<String> codes = new ArrayList<>();
        for (Object item : raw) {
            if (!(item instanceof String code) || !field.allowsCode(code)) {
                throw notAllowedCode(field, item);
            }
            if (!codes.contains(code)) {
                codes.add(code);
            }
        }
        if (!field.codes().isEmpty()) {
            codes.sort(java.util.Comparator.comparingInt(field.codes()::indexOf));
        }
        if (codes.isEmpty() && field.key().equals(RELATIONS)) {
            throw InvalidProfileAnswerException.invalid("함께 등록된 관계를 하나 이상 골라 주세요");
        }
        if (codes.isEmpty() && field.key().equals(WELFARE)) {
            // 7-1 「해당 없음」
            return ProfileAnswer.notApplicable(ProfileValueType.CODES);
        }
        return ProfileAnswer.answered(List.copyOf(codes));
    }

    private ProfileAnswer normalizeCounts(String key, Object value) {
        Map<?, ?> raw = requireType(key, value, Map.class);
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String relation : catalog.getCountColumns().keySet()) {
            Object count = raw.get(relation);
            counts.put(relation, count == null ? 0 : requireNonNegative(key, requireType(key, count, Integer.class)));
        }
        if (raw.keySet().stream().anyMatch(relation -> !(relation instanceof String name)
            || !catalog.getCountColumns().containsKey(name))) {
            throw InvalidProfileAnswerException.invalid("인원을 받을 수 없는 관계입니다: " + raw.keySet());
        }
        return ProfileAnswer.answered(Collections.unmodifiableMap(counts));
    }

    private ProfileAnswer resolve(FollowUp followUp, Map<String, ProfileAnswer> merged, Set<String> inputKeys) {
        ProfileField field = catalog.getField(followUp.key());
        return switch (followUp.visibility().apply(merged)) {
            case HIDDEN -> ProfileAnswer.notApplicable(field.type());
            case SKIPPED -> ProfileAnswer.unknown();
            case PENDING -> ProfileAnswer.notAnswered();
            case SHOWN -> inputKeys.contains(followUp.key()) || wasShown(followUp)
                ? answerOf(merged, followUp.key())
                : ProfileAnswer.notAnswered();
        };
    }

    // 저장 전 값으로도 이 후속 질문을 보여 주던 상태였는지. 아니었다면(숨김·넘어가기·미답) 다시 묻는다
    private boolean wasShown(FollowUp followUp) {
        return followUp.visibility().apply(answers) == Visibility.SHOWN;
    }

    // 1-4-2: 고른 관계의 인원은 1명 이상 최대 인원 이하, 고르지 않은 관계는 0명
    private void checkCounts(Map<String, ProfileAnswer> merged) {
        ProfileAnswer counts = answerOf(merged, COUNTS);
        if (!counts.isAnswered()) {
            return;
        }
        List<?> relations = (List<?>) Objects.requireNonNull(answerOf(merged, RELATIONS).value());
        Map<String, Integer> fixed = new LinkedHashMap<>();
        Map<?, ?> given = (Map<?, ?>) Objects.requireNonNull(counts.value());
        for (String relation : catalog.getCountColumns().keySet()) {
            int count = (Integer) Objects.requireNonNull(given.get(relation));
            if (relations.contains(relation) && count < 1) {
                throw InvalidProfileAnswerException.invalid("고른 관계의 인원을 1명 이상 입력해 주세요: " + relation);
            }
            if (count > MAX_COUNTS.getOrDefault(relation, Integer.MAX_VALUE)) {
                throw InvalidProfileAnswerException.invalid("인원이 너무 많습니다: " + relation);
            }
            fixed.put(relation, relations.contains(relation) ? count : 0);
        }
        merged.put(COUNTS, ProfileAnswer.answered(Collections.unmodifiableMap(fixed)));
    }

    // 금액은 값이 바뀔 때만 입력일을 오늘로 바꾼다(판정 기준일 비교용). 값이 없으면 입력일도 없다
    private void stampAmountDates(Map<String, ProfileAnswer> merged, LocalDate today) {
        catalog.findFields(ProfileSection.BASIC).stream().filter(ProfileField::hasAsOf).forEach(field -> {
            ProfileAnswer before = answerOf(answers, field.key());
            ProfileAnswer after = answerOf(merged, field.key());
            if (!after.isAnswered()) {
                merged.put(field.key(), after.withAsOf(null));
            } else if (before.isAnswered() && Objects.equals(before.value(), after.value())) {
                merged.put(field.key(), after.withAsOf(before.asOf()));
            } else {
                merged.put(field.key(), after.withAsOf(today));
            }
        });
    }

    private List<ChildProfile> resolveChildren(int step, Map<String, ProfileAnswer> merged,
        @Nullable List<ChildProfile> newChildren) {
        if (!answerOf(merged, HAS_CHILDREN).isYes()) {
            return List.of();
        }
        if (step == CHILDREN_STEP && newChildren != null) {
            return List.copyOf(newChildren);
        }
        return children;
    }

    private static boolean hasCountedRelation(ProfileAnswer relations) {
        return relations.value() instanceof List<?> list && list.stream().anyMatch(code -> !"OTHER".equals(code));
    }

    // 5-2: 1-4 = 네 또는 3-1 = 네일 때 묻는다. 함께 등록된 사람이 없고 미혼이면 묻지 않는다
    private static Visibility householdMemberHouseVisibility(Map<String, ProfileAnswer> merged) {
        ProfileAnswer coRegistered = answerOf(merged, HAS_CO_REGISTERED);
        ProfileAnswer married = answerOf(merged, MARRIED);
        if (coRegistered.isYes() || married.isYes()) {
            return Visibility.SHOWN;
        }
        if (coRegistered.isAnswered() && married.isAnswered()) {
            return Visibility.HIDDEN;
        }
        if (coRegistered.state() == AnswerState.NOT_ANSWERED || married.state() == AnswerState.NOT_ANSWERED) {
            return Visibility.PENDING;
        }
        // 1-4를 넘어갔고 미혼이면 화면은 5-2를 보여 주지 않는다(노출 조건 불충족).
        // 넘어간 질문에 딸린 질문이라 「잘 모르겠어요」로 둔다(UX 최종안 값 저장 원칙)
        return Visibility.SKIPPED;
    }

    private static Function<Map<String, ProfileAnswer>, Visibility> after(String parentKey,
        Predicate<ProfileAnswer> shows) {
        return merged -> {
            ProfileAnswer parent = answerOf(merged, parentKey);
            return switch (parent.state()) {
                case UNKNOWN -> Visibility.SKIPPED;
                case NOT_ANSWERED -> Visibility.PENDING;
                case NOT_APPLICABLE -> Visibility.HIDDEN;
                case ANSWERED -> shows.test(parent) ? Visibility.SHOWN : Visibility.HIDDEN;
            };
        };
    }

    // 표에 없는 키는 아직 묻지 않은 항목이다
    private static ProfileAnswer answerOf(Map<String, ProfileAnswer> answers, String key) {
        return answers.getOrDefault(key, ProfileAnswer.notAnswered());
    }

    private static <T> T requireType(String key, Object value, Class<T> type) {
        if (!type.isInstance(value)) {
            throw InvalidProfileAnswerException.invalid("값의 형식이 맞지 않습니다: " + key);
        }
        return type.cast(value);
    }

    private static <T extends Number> T requireNonNegative(String key, T number) {
        if (number.doubleValue() < 0) {
            throw InvalidProfileAnswerException.invalid("0 이상이어야 합니다: " + key);
        }
        return number;
    }

    private static String requireText(String key, String text) {
        if (text.isBlank() || text.length() > 128) {
            throw InvalidProfileAnswerException.invalid("1~128자로 입력해 주세요: " + key);
        }
        return text;
    }

    // 코드 하나짜리(카탈로그 ENUM)는 허용 코드가 있으면 그중 하나여야 한다. 자유 글자(STRING)는 허용 코드가 없다
    private static String requireAllowedCode(ProfileField field, String text) {
        if (!field.allowsCode(text)) {
            throw notAllowedCode(field, text);
        }
        return text;
    }

    private static InvalidProfileAnswerException notAllowedCode(ProfileField field, Object code) {
        return InvalidProfileAnswerException.invalid("허용하지 않는 코드입니다: " + field.key() + "=" + code);
    }

    private enum Visibility { SHOWN, HIDDEN, SKIPPED, PENDING }

    private record FollowUp(String key, Function<Map<String, ProfileAnswer>, Visibility> visibility) {
    }
}
