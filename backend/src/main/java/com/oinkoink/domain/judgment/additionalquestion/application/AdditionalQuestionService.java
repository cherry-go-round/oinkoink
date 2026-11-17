package com.oinkoink.domain.judgment.additionalquestion.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolver.Kind;
import com.oinkoink.domain.judgment.additionalquestion.application.QuestionResolver.QuestionInstance;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestion;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AdditionalQuestionsResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.dto.response.AnswerSaveResponse;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.GateNotAnsweredException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotAvailableException;
import com.oinkoink.domain.judgment.additionalquestion.application.exception.QuestionNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService;
import com.oinkoink.domain.judgment.assessment.application.NoticeAssessmentService.CurrentAssessment;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentCondition;
import com.oinkoink.domain.judgment.assessment.application.dto.response.AssessmentResponse;
import com.oinkoink.domain.judgment.assessment.application.dto.response.Freshness;
import com.oinkoink.domain.judgment.assessment.application.dto.response.JudgmentStatus;
import com.oinkoink.domain.judgment.assessment.application.exception.AssessmentNotFoundException;
import com.oinkoink.domain.judgment.assessment.application.exception.NoticeNotFoundException;
import com.oinkoink.domain.judgment.assessment.infrastructure.client.dto.response.JudgmentDetailResponse;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao;
import com.oinkoink.domain.judgment.noticeanswer.infrastructure.NoticeAnswerDao.NoticeAnswerItem;
import com.oinkoink.domain.member.profile.application.HouseholdMemberService;
import com.oinkoink.domain.member.profile.application.ProfileAnswerWriter;
import com.oinkoink.domain.member.profile.application.ProfileAnswerWriter.AnswerWrite;
import com.oinkoink.domain.member.profile.application.QuestionAnswerConverter;
import com.oinkoink.domain.member.profile.application.exception.InvalidQuestionAnswerException;
import com.oinkoink.domain.member.profile.domain.AnswerState;
import com.oinkoink.domain.member.profile.domain.ProfileAnswer;
import com.oinkoink.domain.member.profile.domain.question.QuestionCatalog;
import com.oinkoink.domain.member.profile.domain.question.QuestionColumn;
import com.oinkoink.domain.member.profile.domain.question.QuestionDefinition;
import com.oinkoink.domain.member.profile.domain.question.SaveScope;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeTrackQueryRepository.CurrentNoticeVersion;

import tools.jackson.databind.JsonNode;

/**
 * 추가 질문 목록(A22)과 답 저장(A23)(-309, 명세 「추가 질문」). 질문을 고르는 규칙은 {@link QuestionResolver}다.
 *
 * <ul>
 *     <li>A22: 지금 기준 판정 기록의 물을 칸을 질문으로 바꾼다. 판정을 새로 실행하지 않는다</li>
 *     <li>A23: 공통 답은 프로필({@link ProfileAnswerWriter}), 공고 전용 답은 그 공고 버전({@link NoticeAnswerDao})에
 *     저장한다. 저장한 뒤 A2와 같은 판정을 돌려 남은 질문을 알려 준다(-309 D1). 판정이 실패해도 저장은 성공이다</li>
 *     <li>로그에는 질문 ID·칼럼 키만 남긴다. 답 값은 남기지 않는다(민감한 답, 18번)</li>
 * </ul>
 * 판정 API 호출 동안 DB 트랜잭션을 잡지 않는다(저장은 각 쓰기의 트랜잭션에서 끝난다).
 */
@Service
public class AdditionalQuestionService {

    private static final Logger log = LoggerFactory.getLogger(AdditionalQuestionService.class);

    private static final String HOUSEHOLD_MEMBERS = "household_members";

    private final NoticeAssessmentService assessmentService;
    private final QuestionResolverFactory resolverFactory;
    private final QuestionCatalog questionCatalog;
    private final QuestionAnswerConverter answerConverter;
    private final ProfileAnswerWriter profileAnswerWriter;
    private final NoticeAnswerDao noticeAnswerRepository;
    private final NoticeTrackQueryRepository trackQueryRepository;
    private final HouseholdMemberService householdMemberService;
    private final Clock clock;

    public AdditionalQuestionService(NoticeAssessmentService assessmentService, QuestionResolverFactory resolverFactory,
        QuestionCatalog questionCatalog, QuestionAnswerConverter answerConverter,
        ProfileAnswerWriter profileAnswerWriter, NoticeAnswerDao noticeAnswerRepository,
        NoticeTrackQueryRepository trackQueryRepository, HouseholdMemberService householdMemberService, Clock clock) {
        this.assessmentService = assessmentService;
        this.resolverFactory = resolverFactory;
        this.questionCatalog = questionCatalog;
        this.answerConverter = answerConverter;
        this.profileAnswerWriter = profileAnswerWriter;
        this.noticeAnswerRepository = noticeAnswerRepository;
        this.trackQueryRepository = trackQueryRepository;
        this.householdMemberService = householdMemberService;
        this.clock = clock;
    }

    /**
     * A22. {@code questionIds}를 주면 그 질문만(모름으로 답한 질문 포함) 준다. 사라진 질문은 빠질 뿐 오류가 아니다.
     *
     * @throws NoticeNotFoundException 없는 공고
     * @throws AssessmentNotFoundException 지금 기준 판정 기록이 없다(A2 뒤 다시 부른다)
     */
    public AdditionalQuestionsResponse getQuestions(long memberId, String noticeId, List<String> questionIds) {
        return switch (assessmentService.findCurrentAssessment(memberId, noticeId)) {
            case CurrentAssessment.Unavailable unavailable -> AdditionalQuestionsResponse.empty(unavailable.state());
            case CurrentAssessment.NotFound _ -> throw new AssessmentNotFoundException(noticeId);
            case CurrentAssessment.Found found -> resolverFactory.createResolver(memberId, found.noticeId(),
                    found.noticeVersionId(), found.ruleRevision(), found.response())
                .map(resolver -> listQuestions(memberId, resolver, questionIds))
                .orElseGet(() -> AdditionalQuestionsResponse.empty(JudgmentStatus.NOT_EVALUATED));
        };
    }

    private AdditionalQuestionsResponse listQuestions(long memberId, QuestionResolver resolver,
        List<String> questionIds) {
        List<QuestionInstance> defaults = resolver.listQuestions(false);
        List<QuestionInstance> chosen = questionIds.isEmpty()
            ? defaults
            : resolver.listQuestions(true).stream()
                .filter(instance -> questionIds.contains(instance.questionId()))
                .toList();
        return new AdditionalQuestionsResponse(JudgmentStatus.JUDGED, Freshness.CURRENT, defaults.size(),
            chosen.stream().map(instance -> toView(memberId, resolver, instance)).toList());
    }

    /**
     * A23. 같은 답을 다시 보내도 결과가 같다.
     *
     * @throws NoticeNotFoundException 없는 공고
     * @throws QuestionNotFoundException 없는 질문·대상, 온보딩 전
     * @throws QuestionNotAvailableException 공고 전용 질문인데 지금 판정이 그 칸을 묻지 않는다
     * @throws GateNotAnsweredException 칼럼 있는 선행에 여는 답이 없다
     * @throws InvalidQuestionAnswerException 칸·대상·값·상태가 맞지 않는다
     */
    public AnswerSaveResponse saveAnswer(long memberId, String noticeId, String questionId,
        List<AnswerInput> answers) {
        CurrentNoticeVersion version = trackQueryRepository.findCurrentVersion(noticeId)
            .orElseThrow(() -> new NoticeNotFoundException(noticeId));
        CurrentAssessment current = assessmentService.findCurrentAssessment(memberId, noticeId);
        if (current instanceof CurrentAssessment.Unavailable) {
            throw new QuestionNotFoundException(questionId);
        }
        QuestionResolver resolver = createResolver(memberId, version, current)
            .orElseThrow(() -> new QuestionNotFoundException(questionId));
        QuestionInstance instance = resolver.findInstance(questionId)
            .orElseThrow(() -> new QuestionNotFoundException(questionId));
        QuestionDefinition question = instance.question();
        List<ConvertedAnswer> converted = convertAnswers(instance, answers);
        requireGateOpen(resolver, instance);

        if (question.saveScope() == SaveScope.NOTICE_ONLY) {
            saveNoticeAnswers(memberId, resolver, instance, current, converted);
        } else {
            List<AnswerWrite> writes = converted.stream()
                .map(answer -> new AnswerWrite(toPersonId(instance, answer.subjectId()), answer.fieldKey(),
                    answer.answer()))
                .toList();
            profileAnswerWriter.saveQuestionAnswers(memberId, question, instance.kind() == Kind.TOGETHER, writes);
        }
        log.info("추가 질문 답 저장. questionId={}, fieldKeys={}", questionId,
            converted.stream().map(ConvertedAnswer::fieldKey).distinct().toList());

        CurrentAssessment afterSave = assessmentService.findCurrentAssessment(memberId, noticeId);
        AdditionalQuestion followUp = createResolver(memberId, version, afterSave)
            .flatMap(fresh -> findFollowUp(memberId, fresh, instance, converted))
            .orElse(null);
        return new AnswerSaveResponse(questionId, followUp, findRemainingQuestionIds(memberId, noticeId, questionId));
    }

    private Optional<QuestionResolver> createResolver(long memberId, CurrentNoticeVersion version,
        CurrentAssessment current) {
        if (current instanceof CurrentAssessment.Found(long foundNoticeId, long foundVersionId,
            int foundRevision, JudgmentDetailResponse response)) {
            return resolverFactory.createResolver(memberId, foundNoticeId, foundVersionId, foundRevision, response);
        }
        // 지금 기준 판정이 없어도 공통 답은 저장할 수 있다. 질문 정의와 대상만 쓴다
        return resolverFactory.createResolver(memberId, version.noticeId(), version.noticeVersionId(), 0,
            emptyResponse());
    }

    // 칸·대상이 그 질문의 것인지 보고 값을 바꾼다
    private List<ConvertedAnswer> convertAnswers(QuestionInstance instance, List<AnswerInput> answers) {
        QuestionDefinition question = instance.question();
        if (HOUSEHOLD_MEMBERS.equals(question.fieldKeys().stream().findFirst().orElse(null))) {
            throw InvalidQuestionAnswerException.invalid(null, "세대원 목록은 세대원 카드 API로 저장합니다.");
        }
        if (answers.isEmpty()) {
            throw InvalidQuestionAnswerException.invalid("answers", "답이 없습니다.");
        }
        List<String> fieldKeys = question.isGateWithoutColumn()
            ? List.of(question.code())
            : QuestionResolver.listFieldKeys(instance);
        Set<String> subjectIds = new HashSet<>();
        instance.subjects().forEach(subject -> subjectIds.add(subject.subjectId()));
        LocalDate today = LocalDate.now(clock);
        Set<String> seen = new HashSet<>();
        List<ConvertedAnswer> converted = new ArrayList<>();
        for (int i = 0; i < answers.size(); i++) {
            AnswerInput input = answers.get(i);
            if (!fieldKeys.contains(input.fieldKey())) {
                throw InvalidQuestionAnswerException.invalid("answers[" + i + "].fieldKey", "이 질문의 칸이 아닙니다.");
            }
            if (!subjectIds.contains(input.subjectId())) {
                throw InvalidQuestionAnswerException.invalid("answers[" + i + "].subjectId", "이 질문의 대상이 아닙니다.");
            }
            if (!seen.add(input.fieldKey() + "/" + input.subjectId())) {
                throw InvalidQuestionAnswerException.invalid("answers[" + i + "]", "같은 칸을 두 번 보냈습니다.");
            }
            ProfileAnswer answer = answerConverter.convert(question, i, input.fieldKey(), input.answerState(),
                input.value(), today);
            converted.add(new ConvertedAnswer(input.fieldKey(), input.subjectId(), answer));
        }
        return converted;
    }

    // 칼럼 있는 선행의 뒤 질문은 선행이 여는 답일 때만 저장한다
    private void requireGateOpen(QuestionResolver resolver, QuestionInstance instance) {
        String gateCode = instance.question().gateOf();
        if (gateCode == null) {
            return;
        }
        QuestionDefinition gate = questionCatalog.findQuestion(gateCode).orElseThrow();
        if (gate.isGateWithoutColumn()) {
            return;
        }
        QuestionInstance gateInstance = resolver.findInstance(gate.code() + suffixOf(instance.questionId()))
            .orElseThrow(() -> new GateNotAnsweredException(instance.questionId()));
        for (AdditionalQuestion.Subject subject : toSubjects(instance)) {
            String personId = toPersonId(instance, subject.subjectId()) == null ? null : subject.subjectId();
            boolean open = QuestionResolver.listFieldKeys(gateInstance).stream()
                .allMatch(key -> opens(gate, resolver.findAnswer(gateInstance, key, personId)));
            if (!open) {
                throw new GateNotAnsweredException(instance.questionId());
            }
        }
    }

    private void saveNoticeAnswers(long memberId, QuestionResolver resolver, QuestionInstance instance,
        CurrentAssessment current, List<ConvertedAnswer> answers) {
        if (!(current instanceof CurrentAssessment.Found found)) {
            throw new QuestionNotAvailableException(instance.questionId());
        }
        List<String> ruleIds = resolver.listQuestions(true).stream()
            .filter(asked -> asked.questionId().equals(instance.questionId()))
            .findFirst()
            .map(QuestionInstance::ruleIds)
            .orElseThrow(() -> new QuestionNotAvailableException(instance.questionId()));
        List<NoticeAnswerItem> items = new ArrayList<>(
            noticeAnswerRepository.findAnswers(memberId, found.noticeId(), found.noticeVersionId()));
        String answeredAt = OffsetDateTime.now(clock).toString();
        for (ConvertedAnswer answer : answers) {
            String personId = toPersonId(instance, answer.subjectId()) == null ? null : answer.subjectId();
            items.removeIf(item -> item.isSameField(answer.fieldKey(), personId));
            items.add(new NoticeAnswerItem(answer.fieldKey(), personId, ruleIds, answer.answer().state().name(),
                toJsonValue(answer.answer().value()), answeredAt));
        }
        noticeAnswerRepository.saveAnswers(memberId, found.noticeId(), found.noticeVersionId(), items);
    }

    /**
     * 방금 답으로 열린 뒤 질문. 선행이면 첫 뒤 질문, 뒤 질문이면 아직 답 없는 다음 뒤 질문이다(-309 D6).
     */
    private Optional<AdditionalQuestion> findFollowUp(long memberId, QuestionResolver resolver,
        QuestionInstance saved, List<ConvertedAnswer> answers) {
        QuestionDefinition question = saved.question();
        String suffix = suffixOf(saved.questionId());
        List<String> candidates;
        if (question.gate() != null) {
            boolean opened = answers.stream().anyMatch(answer -> opens(question, answer.answer()));
            candidates = opened ? question.gate().dependents() : List.of();
        } else if (question.gateOf() != null) {
            QuestionDefinition.Gate gate = questionCatalog.findQuestion(question.gateOf()).orElseThrow().gate();
            List<String> siblings = gate == null ? List.of() : gate.dependents();
            int index = siblings.indexOf(question.code());
            candidates = index < 0 ? List.of() : siblings.subList(index + 1, siblings.size());
        } else {
            candidates = List.of();
        }
        for (String code : candidates) {
            Optional<QuestionInstance> dependent = resolver.findInstance(code + suffix)
                .map(found -> keepOpenedSubjects(resolver, found, question.gate() != null ? question : null));
            if (dependent.isPresent() && !dependent.get().subjects().isEmpty() && isUnanswered(resolver,
                dependent.get())) {
                return Optional.of(toView(memberId, resolver, dependent.get()));
            }
        }
        return Optional.empty();
    }

    // 자녀별 선행(Q19-1)은 여는 답을 한 자녀만 뒤 질문 대상이다
    private QuestionInstance keepOpenedSubjects(QuestionResolver resolver, QuestionInstance dependent,
        @Nullable QuestionDefinition gate) {
        if (gate == null || dependent.kind() != Kind.CHILDREN || gate.isGateWithoutColumn()) {
            return dependent;
        }
        QuestionInstance gateInstance = resolver.findInstance(gate.code()).orElse(dependent);
        List<QuestionResolver.Subject> opened = dependent.subjects().stream()
            .filter(subject -> QuestionResolver.listFieldKeys(gateInstance).stream()
                .allMatch(key -> opens(gate, resolver.findAnswer(gateInstance, key, subject.subjectId()))))
            .toList();
        return new QuestionInstance(dependent.questionId(), dependent.question(), dependent.kind(), opened,
            dependent.order(), dependent.purpose(), dependent.applyTrackIds(), dependent.ruleIds());
    }

    private boolean isUnanswered(QuestionResolver resolver, QuestionInstance instance) {
        for (QuestionResolver.Subject subject : instance.subjects()) {
            String personId = toPersonId(instance, subject.subjectId()) == null ? null : subject.subjectId();
            for (String key : QuestionResolver.listFieldKeys(instance)) {
                if (resolver.findAnswer(instance, key, personId).state() == AnswerState.NOT_ANSWERED) {
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * 저장 뒤 다시 판정해 남은 질문(-309 D1). 판정하지 못하면 null이다.
     */
    private @Nullable List<String> findRemainingQuestionIds(long memberId, String noticeId, String savedQuestionId) {
        try {
            AssessmentResponse judged = assessmentService.createAssessment(memberId, noticeId);
            if (judged.assessmentState() != JudgmentStatus.JUDGED || judged.freshness() != Freshness.CURRENT) {
                return null;
            }
            if (!(assessmentService.findCurrentAssessment(memberId, noticeId)
                instanceof CurrentAssessment.Found(long foundNoticeId, long foundVersionId, int foundRevision,
                    JudgmentDetailResponse response))) {
                return null;
            }
            return resolverFactory.createResolver(memberId, foundNoticeId, foundVersionId, foundRevision, response)
                .map(resolver -> resolver.listQuestions(false).stream()
                    .map(QuestionInstance::questionId)
                    .filter(id -> !id.equals(savedQuestionId))
                    .toList())
                .orElse(null);
        } catch (RuntimeException exception) {
            log.warn("추가 질문 저장 뒤 재판정 실패. noticeId={}, questionId={}", noticeId, savedQuestionId, exception);
            return null;
        }
    }

    private AdditionalQuestion toView(long memberId, QuestionResolver resolver, QuestionInstance instance) {
        QuestionDefinition question = instance.question();
        String suffix = suffixOf(instance.questionId());
        return new AdditionalQuestion(
            instance.questionId(),
            question.code(),
            question.label(),
            resolver.fillTitle(instance),
            resolver.fillReason(instance),
            question.termHelp(),
            instance.purpose(),
            instance.order(),
            instance.applyTrackIds(),
            question.target(),
            question.saveScope().name(),
            question.allowUnknown(),
            question.checkGuide() == null ? null : new AssessmentCondition.CheckGuide(question.checkGuide(), null),
            question.inputType(),
            toFields(instance),
            toSubjects(instance),
            toList(memberId, resolver, instance),
            toFlow(question, suffix),
            toCurrentAnswers(resolver, instance));
    }

    private List<AdditionalQuestion.Field> toFields(QuestionInstance instance) {
        QuestionDefinition question = instance.question();
        if (question.isGateWithoutColumn()) {
            return List.of(new AdditionalQuestion.Field(question.code(), null, null, null, null, List.of(), List.of()));
        }
        List<String> keys = QuestionResolver.listFieldKeys(instance);
        List<AdditionalQuestion.Field> fields = new ArrayList<>();
        for (int i = 0; i < keys.size(); i++) {
            String key = keys.get(i);
            // 묶음 칼럼은 카탈로그 칸 표시 정보(세대원 칸 기준)를 같은 자리에서 가져온다
            QuestionDefinition.Field display = question.fields().stream()
                .filter(field -> field.key().equals(key))
                .findFirst()
                .orElse(i < question.fields().size() ? question.fields().get(i) : null);
            QuestionColumn column = questionCatalog.getColumn(key);
            fields.add(new AdditionalQuestion.Field(
                key,
                display == null ? null : display.label(),
                display == null ? null : display.unit(),
                "AMOUNT".equals(question.inputType()) || "NUMBER".equals(question.inputType()) ? "0" : null,
                display == null ? null : display.regionLevel(),
                toOptions(column),
                display == null ? List.of() : display.quickValues().stream()
                    .map(quick -> new AdditionalQuestion.QuickValue(quick.label(), quick.value()))
                    .toList()));
        }
        return fields;
    }

    private static List<AdditionalQuestion.Option> toOptions(QuestionColumn column) {
        if (!"ENUM".equals(column.valueType()) && !"ENUM_LIST".equals(column.valueType())) {
            return List.of();
        }
        List<AdditionalQuestion.Option> options = new ArrayList<>();
        column.options().forEach(code -> options.add(new AdditionalQuestion.Option(code,
            column.optionLabels().getOrDefault(code, code), AnswerState.ANSWERED.name(), false)));
        column.specialAnswers().forEach(special -> options.add(new AdditionalQuestion.Option(
            QuestionColumn.SPECIAL_ANSWER_CODE, special.label(), special.state().name(), true)));
        return options;
    }

    private static List<AdditionalQuestion.Subject> toSubjects(QuestionInstance instance) {
        return instance.subjects().stream()
            .map(subject -> new AdditionalQuestion.Subject(subject.subjectId(), subject.relation(), subject.label(),
                subject.child() == null ? null
                    : new AdditionalQuestion.Child(subject.child().birthDate(), subject.child().isResidentTogether())))
            .toList();
    }

    private AdditionalQuestion.@Nullable ListSpec toList(long memberId, QuestionResolver resolver,
        QuestionInstance instance) {
        QuestionDefinition question = instance.question();
        if (!"LIST".equals(question.inputType()) || question.fieldKeys().isEmpty()) {
            return null;
        }
        String key = question.fieldKeys().getFirst();
        if (HOUSEHOLD_MEMBERS.equals(key)) {
            return new AdditionalQuestion.ListSpec("HOUSEHOLD_MEMBER", null,
                householdMemberService.findHouseholdMembers(memberId).members());
        }
        QuestionColumn column = questionCatalog.getColumn(key);
        List<AdditionalQuestion.ItemField> itemFields = column.itemFields().entrySet().stream()
            .map(entry -> new AdditionalQuestion.ItemField(entry.getKey(), itemLabel(entry.getKey()), entry.getValue()))
            .toList();
        Object value = resolver.findAnswer(instance, key, null).value();
        List<?> items = value instanceof List<?> list ? list : List.of();
        return new AdditionalQuestion.ListSpec("PERIOD", itemFields, items);
    }

    private static String itemLabel(String name) {
        return switch (name) {
            case "start_date" -> "시작일";
            case "end_date" -> "종료일";
            default -> name;
        };
    }

    private static AdditionalQuestion.@Nullable Flow toFlow(QuestionDefinition question, String suffix) {
        if (question.gate() != null) {
            return new AdditionalQuestion.Flow("GATE", question.gate().opensOn(),
                question.gate().dependents().stream().map(code -> code + suffix).toList(), null);
        }
        if (question.gateOf() != null) {
            return new AdditionalQuestion.Flow("DEPENDENT", null, null, question.gateOf() + suffix);
        }
        return null;
    }

    private List<AdditionalQuestion.Answer> toCurrentAnswers(QuestionResolver resolver, QuestionInstance instance) {
        List<AdditionalQuestion.Answer> answers = new ArrayList<>();
        for (QuestionResolver.Subject subject : instance.subjects()) {
            String personId = toPersonId(instance, subject.subjectId()) == null ? null : subject.subjectId();
            for (String key : QuestionResolver.listFieldKeys(instance)) {
                ProfileAnswer answer = resolver.findAnswer(instance, key, personId);
                if (answer.state() != AnswerState.NOT_ANSWERED) {
                    answers.add(new AdditionalQuestion.Answer(key, subject.subjectId(), answer.state().name(),
                        toJsonValue(answer.value())));
                }
            }
        }
        return answers;
    }

    // 선행 답이 뒤 질문을 여는지(예/아니오는 true, 선택은 코드)
    private static boolean opens(QuestionDefinition gate, ProfileAnswer answer) {
        if (!answer.isAnswered() || gate.gate() == null) {
            return false;
        }
        List<Object> opensOn = gate.gate().opensOn();
        Object value = answer.value();
        if (value instanceof Collection<?> codes) {
            return codes.stream().anyMatch(opensOn::contains);
        }
        return opensOn.contains(value);
    }

    // 자녀·따로 사는 가족 대상이면 행 id
    private static @Nullable Long toPersonId(QuestionInstance instance, String subjectId) {
        return instance.kind() == Kind.CHILDREN || instance.kind() == Kind.PERSON ? Long.valueOf(subjectId) : null;
    }

    private static String suffixOf(String questionId) {
        int colon = questionId.indexOf(':');
        return colon < 0 ? "" : questionId.substring(colon);
    }

    private static @Nullable Object toJsonValue(@Nullable Object value) {
        return value instanceof LocalDate date ? date.toString() : value;
    }

    private static JudgmentDetailResponse emptyResponse() {
        return new JudgmentDetailResponse(null, null, null, List.of(), List.of(), List.of(), null);
    }

    /**
     * 요청 답 한 칸(명세 A23 {@code answers[]}).
     *
     * @param answerState ANSWERED·UNKNOWN·NOT_APPLICABLE
     * @param value ANSWERED일 때 값. 그 밖은 null
     */
    public record AnswerInput(String fieldKey, String subjectId, String answerState, @Nullable JsonNode value) {
    }

    private record ConvertedAnswer(String fieldKey, String subjectId, ProfileAnswer answer) {
    }
}
