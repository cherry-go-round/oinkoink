package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationAnswers;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository.Check;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListQueryRepository.FormRef;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentListQueryRepository.Requirement;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentStageFinder.LinkedNotice;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse.FormFile;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentDetailResponse.IssueCriteriaView;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Group;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentListResponse.Target;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.answer.RecordAnswerState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.choice.PrioritySubjectRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentDecision;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentListRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentStageRule;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.IssueCriteria.IssueGuide;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.detail.application.NoticeQueryRepository.RankRule;
import com.oinkoink.domain.notice.document.application.NoticeFileService;

/**
 * 신청 기록의 서류 목록(B20)과 서류 하나의 발급 기준(B21, -187). 읽기만 한다.
 *
 * <p>필수인지 해당자 서류인지는 추출의 서류 묶음으로 정하고 판정 기록은 읽지 않는다(-638). 그래서 판정을 했는지·언제 했는지와
 * 상관없이 같은 목록이다. 단계는 신청 상태로 정한다({@link DocumentStageRule}). 체크 값은 서류 체크(B16)가 저장한 값이다.
 */
@Service
@Transactional(readOnly = true)
public class DocumentListService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");
    private static final DocumentTargetKey SELF = new DocumentTargetKey("SELF");
    private static final DocumentTargetKey HOUSEHOLD = new DocumentTargetKey("HOUSEHOLD");

    private final ApplicationRecordQueryRepository recordQueryRepository;
    private final DocumentStageFinder stages;
    private final DocumentListQueryRepository documentListQueryRepository;
    private final DocumentCheckQueryRepository documentCheckQueryRepository;
    private final NoticeFileService noticeFiles;
    private final NoticeQueryRepository noticeQueryRepository;

    public DocumentListService(ApplicationRecordQueryRepository recordQueryRepository, DocumentStageFinder stages,
        DocumentListQueryRepository documentListQueryRepository,
        DocumentCheckQueryRepository documentCheckQueryRepository, NoticeFileService noticeFiles,
        NoticeQueryRepository noticeQueryRepository) {
        this.recordQueryRepository = recordQueryRepository;
        this.stages = stages;
        this.documentListQueryRepository = documentListQueryRepository;
        this.documentCheckQueryRepository = documentCheckQueryRepository;
        this.noticeFiles = noticeFiles;
        this.noticeQueryRepository = noticeQueryRepository;
    }

    /**
     * 순서: 기록 확인 → 지금 단계 → 공고 요건 → 묶음으로 결정·체크 값 붙이기 → 출처별 묶음.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     * @param stage 보여 줄 단계. 없으면 지금 단계, 미리 보기는 응답의 {@code nextStage}를 넣는다
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     */
    public DocumentListResponse findDocuments(long memberId, String applicationId, @Nullable DocumentStage stage) {
        RecordDetail recorded = getRecord(memberId, applicationId);
        RecordSummary summary = recorded.summary();
        LinkedNotice notice = stages.findLinkedNotice(summary.noticeId());
        DocumentStage current = stages.findCurrentStage(ApplicationStatus.valueOf(summary.status()), notice);
        if (notice == null) {
            return missing(applicationId, recorded.manualUrl(), current, stage);
        }

        String trackId = summary.trackId();
        List<Requirement> requirements = documentListQueryRepository.findRequirements(notice.versionId(),
            notice.ruleRevision(), trackId);
        boolean trackNeeded = trackId == null
            && documentListQueryRepository.existsTrackRequirement(notice.versionId(), notice.ruleRevision());
        if (requirements.isEmpty() && !trackNeeded) {
            return missing(applicationId, notice.version().sourceUrl(), current, stage);
        }

        DocumentStage shown = stage == null ? current : stage;
        Set<DocumentStage> stagesWithDocuments = requirements.stream()
            .map(Requirement::stage)
            .collect(Collectors.toSet());
        SavedDocumentChecks saved = new SavedDocumentChecks(documentCheckQueryRepository.findChecks(summary.id()),
            notice.ruleRevision());
        RankRule priority = findPriorityRule(recorded.answers(), notice);
        // 내 유형을 먼저 정한다. 대상자별 자격 증빙은 내 유형일 때만 필수다(-680)
        List<String> myGroups = DocumentListRule.findMyConditionGroups(findApplicantType(recorded),
            priority == null ? null : priority.itemCode(), priority == null ? null : findPriorityName(priority));
        List<Group> groups = arrangeGroups(requirements.stream()
            .filter(requirement -> requirement.stage() == shown)
            .map(requirement -> toDocument(requirement, saved, myGroups))
            .toList());
        return new DocumentListResponse(
            applicationId,
            DocumentInfo.AVAILABLE,
            notice.version().sourceUrl(),
            current,
            DocumentStageRule.findNextStage(current, stagesWithDocuments),
            shown,
            shown != current,
            trackNeeded,
            myGroups,
            groups.stream().mapToInt(Group::count).sum(),
            groups);
    }

    /**
     * 신청 기록 등록 때 회원이 고른 신청자 유형. 답하지 않았으면 기록의 신청 구분이 가진 유형이다. 유형은 골랐지만 공급구분을
     * 몰라 신청 구분이 정해지지 않은 기록도 고른 유형을 쓰려고 답을 먼저 본다.
     */
    private static @Nullable String findApplicantType(RecordDetail recorded) {
        ApplicationAnswers answers = recorded.answers();
        ApplicationAnswers.Answer answer = answers == null ? null : answers.applicantType();
        if (answer != null && answer.answerState() == RecordAnswerState.ANSWERED && answer.value() != null) {
            return answer.value();
        }
        return recorded.summary().applicantType();
    }

    /**
     * 「내 신청 유형」 묶음을 찾을 순위 이름. 원문 표기가 「일반공급 1순위 나.」처럼 번호뿐인 공고도, 대상 이름이 「2순위 신청자」처럼
     * 뜻 없는 공고도 있어 대상 이름과 원문 표기를 이어 단어를 찾는다(-672). 대상 이름은 B9 선택지와 같이 다듬어, 괄호 설명의
     * 단어(「수급자 선정기준」 등)로 다른 묶음이 잡히지 않게 한다.
     */
    private static String findPriorityName(RankRule priority) {
        return Stream.of(PrioritySubjectRule.shorten(priority.subjectLabel()), priority.sourceLabel())
            .filter(Objects::nonNull)
            .collect(Collectors.joining(" "));
    }

    /**
     * 신청 기록에 고른 선정순위 규칙(B9 선택지와 같은 항목 코드·원문 이름). 고르지 않았거나 지금 공고 차수에 그 규칙이
     * 없으면(정정 등) null이다.
     */
    private @Nullable RankRule findPriorityRule(@Nullable ApplicationAnswers answers, LinkedNotice notice) {
        ApplicationAnswers.Answer answer = answers == null ? null : answers.priorityCategory();
        String conditionId = answer == null ? null : answer.conditionId();
        if (conditionId == null) {
            return null;
        }
        return noticeQueryRepository.findRankRules(notice.versionId(), notice.ruleRevision()).stream()
            .filter(rule -> rule.conditionId().equals(conditionId))
            .findFirst()
            .orElse(null);
    }

    /**
     * 서류 하나의 발급 기준 상세. 요건은 기록이 연결한 공고의 현재 버전에서 찾는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws DocumentRequirementNotFoundException 직접 입력 기록이거나 현재 공고에 없는 요건
     */
    public DocumentDetailResponse getDocument(long memberId, String applicationId, String requirementId) {
        LinkedNotice notice = stages.findLinkedNotice(getRecord(memberId, applicationId).summary().noticeId());
        if (notice == null) {
            throw new DocumentRequirementNotFoundException();
        }
        Requirement requirement = documentListQueryRepository
            .findRequirement(notice.versionId(), notice.ruleRevision(), requirementId)
            .orElseThrow(DocumentRequirementNotFoundException::new);
        DocumentListQueryRepository.Guidance guidance = requirement.guidance();
        return new DocumentDetailResponse(
            requirement.requirementId(),
            requirement.stage(),
            requirement.name(),
            requirement.acquireTypes(),
            requirement.myMyAvailable(),
            notice.version().sourceUrl(),
            guidance.issuer(),
            toView(requirement.issueCriteria()),
            guidance.onlineIssue(),
            guidance.fillRules(),
            guidance.submitMethods(),
            guidance.issueNotes(),
            guidance.leadTimeNote(),
            guidance.disqualifyNotes(),
            requirement.evidenceClauseIds(),
            findFormFile(notice.versionId(), requirement.formRef()));
    }

    /** 양식이 기록의 공고 버전에 있는 문서일 때만 A10 한 줄로 내린다. */
    private @Nullable FormFile findFormFile(long noticeVersionId, @Nullable FormRef formRef) {
        if (formRef == null) {
            return null;
        }
        return noticeFiles.findFile(noticeVersionId, formRef.documentId())
            .map(file -> FormFile.of(file, formRef.pageFrom()))
            .orElse(null);
    }

    private static DocumentListResponse missing(String applicationId, @Nullable String sourceUrl,
        DocumentStage current, @Nullable DocumentStage stage) {
        DocumentStage shown = stage == null ? current : stage;
        return new DocumentListResponse(applicationId, DocumentInfo.MISSING, sourceUrl, current, null, shown,
            shown != current, false, List.of(), 0, List.of());
    }

    /**
     * 요건 하나를 서류 한 건으로 만든다. 체크 항목은 세대원별 서류면 「세대원 수만큼」, 아니면 본인 한 항목이다.
     *
     * @param saved 저장한 체크 값. 다시 분석한 공고에서도 같은 서류에 붙인다
     * @param myGroups 신청 기록에 맞는 대상 유형. 대상자별 자격 증빙의 필수 여부를 정한다
     */
    private static PlacedDocument toDocument(Requirement requirement, SavedDocumentChecks saved,
        List<String> myGroups) {
        DocumentListQueryRepository.Guidance guidance = requirement.guidance();
        String conditionGroup = DocumentListRule.findConditionGroup(requirement.name(), guidance.reasonText());
        DocumentDecision decision = DocumentListRule.decide(requirement.requirementGroup(), conditionGroup,
            DocumentListRule.namesTarget(guidance.reasonText()), myGroups);
        DocumentTargetKey key = requirement.perMember() ? HOUSEHOLD : SELF;
        Check check = saved.find(requirement, key);
        Target target = new Target(
            key.value(),
            requirement.perMember() ? "세대원 수만큼" : "본인",
            check == null ? DocumentCheckState.UNPREPARED : check.state(),
            check == null ? null : check.issuedOn(),
            check != null && check.needsReconfirmation());
        DocumentListResponse.Document document = new DocumentListResponse.Document(
            requirement.requirementId(),
            requirement.stage(),
            requirement.name(),
            decision,
            decision == DocumentDecision.CONDITIONAL ? conditionGroup : null,
            DocumentListRule.describeReason(guidance.reasonText(), decision),
            decision == DocumentDecision.CONDITIONAL ? guidance.selfCheckQuestion() : null,
            requirement.acquireTypes(),
            requirement.myMyAvailable(),
            requirement.copies(),
            guidance.disqualifyNotes(),
            requirement.evidenceClauseIds(),
            List.of(target));
        return new PlacedDocument(DocumentListRule.findGroup(requirement.acquireTypes()), requirement, document);
    }

    /** 출처 순서 → 발급 소요 기간이 긴 순(모르면 뒤) → 이름순으로 줄 세운 뒤 출처별로 묶는다. */
    private static List<Group> arrangeGroups(List<PlacedDocument> documents) {
        Comparator<PlacedDocument> order = Comparator
            .comparingInt((PlacedDocument placed) -> DocumentListRule.findGroupOrder(placed.group()))
            .thenComparing(placed -> placed.requirement().leadTimeDays(),
                Comparator.nullsLast(Comparator.<Integer>reverseOrder()))
            .thenComparing(placed -> placed.requirement().name());
        Map<String, List<DocumentListResponse.Document>> grouped = new LinkedHashMap<>();
        documents.stream().sorted(order).forEach(placed ->
            grouped.computeIfAbsent(placed.group(), group -> new ArrayList<>()).add(placed.document()));
        return grouped.entrySet().stream()
            .map(entry -> new Group(entry.getKey(), entry.getValue().size(), List.copyOf(entry.getValue())))
            .toList();
    }

    private static IssueCriteriaView toView(IssueCriteria criteria) {
        IssueGuide guide = criteria.describe();
        return new IssueCriteriaView(criteria.anchor(), criteria.windowKind(), criteria.days(), guide.issuedFrom(),
            guide.text(), guide.missing());
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음). */
    private RecordDetail getRecord(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return recordQueryRepository.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    /**
     * @param group 들어갈 출처 묶음
     * @param requirement 정렬에 쓰는 요건(발급 소요 기간)
     */
    private record PlacedDocument(String group, Requirement requirement, DocumentListResponse.Document document) {
    }
}
