package com.oinkoink.domain.preparation.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordDetail;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlow;
import com.oinkoink.domain.housingapplication.domain.ApplicationFlowRule;
import com.oinkoink.domain.housingapplication.domain.ApplicationStatus;
import com.oinkoink.domain.housingapplication.domain.ScheduleEntry;
import com.oinkoink.domain.member.application.HouseholdMemberService;
import com.oinkoink.domain.notice.application.NoticeFileService;
import com.oinkoink.domain.notice.application.NoticeQueryRepository;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.NoticeVersion;
import com.oinkoink.domain.notice.application.NoticeQueryRepository.ScheduleItem;
import com.oinkoink.domain.preparation.application.DocumentCheckQueryRepository.Check;
import com.oinkoink.domain.preparation.application.DocumentListQueryRepository.FormRef;
import com.oinkoink.domain.preparation.application.DocumentListQueryRepository.JudgedDocument;
import com.oinkoink.domain.preparation.application.DocumentListQueryRepository.Requirement;
import com.oinkoink.domain.preparation.application.dto.response.DocumentDetailResponse;
import com.oinkoink.domain.preparation.application.dto.response.DocumentDetailResponse.FormFile;
import com.oinkoink.domain.preparation.application.dto.response.DocumentDetailResponse.IssueCriteriaView;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.DocumentInfo;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.Group;
import com.oinkoink.domain.preparation.application.dto.response.DocumentListResponse.Target;
import com.oinkoink.domain.preparation.application.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.preparation.domain.DocumentCheckState;
import com.oinkoink.domain.preparation.domain.DocumentDecision;
import com.oinkoink.domain.preparation.domain.DocumentListRule;
import com.oinkoink.domain.preparation.domain.DocumentStage;
import com.oinkoink.domain.preparation.domain.DocumentStageRule;
import com.oinkoink.domain.preparation.domain.DocumentTargetKey;
import com.oinkoink.domain.preparation.domain.IssueCriteria;
import com.oinkoink.domain.preparation.domain.IssueCriteria.IssueGuide;

/**
 * 신청 기록의 서류 목록(B20)과 서류 하나의 발급 기준(B21, -187). 읽기만 한다.
 *
 * <p>어떤 서류가 필요한지는 저장된 판정 기록의 서류 결정을 읽는다. 판정은 다시 하지 않는다. 단계는 신청 상태로 정하고
 * ({@link DocumentStageRule}), 판정 엔진이 매긴 단계·미리 보기 표시는 쓰지 않는다. 체크 값은 서류 체크(B16)가 저장한 값이다.
 */
@Service
@Transactional(readOnly = true)
public class DocumentListService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");
    private static final String HOUSEHOLD = "HOUSEHOLD";
    private static final String UNRESOLVED_REASON = "EXPR_ERROR";

    private final ApplicationRecordQueryRepository applications;
    private final NoticeQueryRepository notices;
    private final DocumentListQueryRepository queries;
    private final DocumentCheckQueryRepository checks;
    private final HouseholdMemberService householdMembers;
    private final NoticeFileService noticeFiles;

    public DocumentListService(ApplicationRecordQueryRepository applications, NoticeQueryRepository notices,
        DocumentListQueryRepository queries, DocumentCheckQueryRepository checks,
        HouseholdMemberService householdMembers, NoticeFileService noticeFiles) {
        this.applications = applications;
        this.notices = notices;
        this.queries = queries;
        this.checks = checks;
        this.householdMembers = householdMembers;
        this.noticeFiles = noticeFiles;
    }

    /**
     * 순서: 기록 확인 → 지금 단계 → 공고 요건 → 판정 결정·체크 값 합치기 → 출처별 묶음.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     * @param stage 보여 줄 단계. 없으면 지금 단계, 미리 보기는 응답의 {@code nextStage}를 넣는다
     * @param includeNotRequired 「공고 전체 서류 보기」. 불필요 서류와 불필요한 사람도 담는다
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     */
    public DocumentListResponse findDocuments(long memberId, String applicationId, @Nullable DocumentStage stage,
        boolean includeNotRequired) {
        RecordDetail recorded = getRecord(memberId, applicationId);
        RecordSummary summary = recorded.summary();
        ApplicationStatus status = ApplicationStatus.valueOf(summary.status());
        LinkedNotice notice = findLinkedNotice(summary);
        if (notice == null) {
            DocumentStage current = DocumentStageRule.findCurrentStage(status, null);
            return missing(applicationId, recorded.manualUrl(), current, stage);
        }

        DocumentStage current = DocumentStageRule.findCurrentStage(status, findFlow(notice));
        String trackId = summary.trackId();
        List<Requirement> requirements = queries.findRequirements(notice.versionId(), notice.ruleRevision(),
            trackId);
        boolean trackNeeded = trackId == null
            && queries.existsTrackRequirement(notice.versionId(), notice.ruleRevision());
        if (requirements.isEmpty() && !trackNeeded) {
            return missing(applicationId, notice.version().sourceUrl(), current, stage);
        }

        DocumentStage shown = stage == null ? current : stage;
        Set<DocumentStage> stagesWithDocuments = requirements.stream()
            .map(Requirement::stage)
            .collect(Collectors.toSet());
        Map<String, List<JudgedDocument>> judged = trackId == null ? Map.of()
            : queries.findJudgedDocuments(memberId, notice.versionId(), notice.ruleRevision(), trackId).stream()
                .collect(Collectors.groupingBy(JudgedDocument::requirementId));
        DocumentTargets targets = new DocumentTargets(findSavedChecks(summary.id()), findPersonLabels(memberId),
            includeNotRequired);
        List<Group> groups = arrangeGroups(requirements.stream()
            .filter(requirement -> requirement.stage() == shown)
            .map(requirement -> targets.toDocument(requirement, judged.getOrDefault(requirement.requirementId(),
                List.of())))
            .filter(placed -> !placed.document().targets().isEmpty())
            .toList());
        return new DocumentListResponse(
            applicationId,
            DocumentInfo.AVAILABLE,
            notice.version().sourceUrl(),
            current,
            DocumentStageRule.findNextStage(current, stagesWithDocuments),
            shown,
            shown != current,
            !judged.isEmpty(),
            trackNeeded,
            groups.stream().mapToInt(Group::count).sum(),
            groups);
    }

    /**
     * 서류 하나의 발급 기준 상세. 요건은 기록이 연결한 공고의 현재 버전에서 찾는다.
     *
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws DocumentRequirementNotFoundException 직접 입력 기록이거나 현재 공고에 없는 요건
     */
    public DocumentDetailResponse getDocument(long memberId, String applicationId, String requirementId) {
        LinkedNotice notice = findLinkedNotice(getRecord(memberId, applicationId).summary());
        if (notice == null) {
            throw new DocumentRequirementNotFoundException();
        }
        Requirement requirement = queries.findRequirement(notice.versionId(), notice.ruleRevision(), requirementId)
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
            shown != current, false, false, 0, List.of());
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

    private Map<CheckKey, Check> findSavedChecks(long applicationId) {
        return checks.findChecks(applicationId).stream().collect(Collectors.toMap(
            check -> new CheckKey(check.requirementId(), check.stage(), check.targetKey().value()),
            Function.identity(), (first, second) -> first));
    }

    /** 세대원은 세대원 카드와 같은 「부모 1」, 자녀는 등록 순서의 「자녀 1」. 키는 대상 키 값이다. */
    private Map<String, String> findPersonLabels(long memberId) {
        Map<String, String> labels = new HashMap<>();
        householdMembers.findHouseholdMembers(memberId).members()
            .forEach(card -> labels.put("PERSON:" + card.memberId(), card.label()));
        List<Long> children = queries.findChildIds(memberId);
        for (int i = 0; i < children.size(); i++) {
            labels.put("PERSON:" + children.get(i), "자녀 " + (i + 1));
        }
        return labels;
    }

    private @Nullable ApplicationFlow findFlow(LinkedNotice notice) {
        List<ScheduleEntry> schedule = notices.findSchedule(notice.versionId(), notice.ruleRevision()).stream()
            .map(DocumentListService::toEntry)
            .toList();
        return ApplicationFlowRule.decide(notice.version().supplyFrame(), schedule);
    }

    /** 연결한 공고의 현재 버전. 직접 입력 기록이거나 공개한 분석(규칙 차수)이 없으면 null이다. */
    private @Nullable LinkedNotice findLinkedNotice(RecordSummary summary) {
        String noticeId = summary.noticeId();
        NoticeVersion version = noticeId == null ? null : notices.findCurrentVersion(noticeId).orElse(null);
        Integer revision = version == null ? null : version.ruleRevision();
        return version == null || revision == null ? null : new LinkedNotice(version, revision);
    }

    private static IssueCriteriaView toView(IssueCriteria criteria) {
        IssueGuide guide = criteria.describe();
        return new IssueCriteriaView(criteria.anchor(), criteria.windowKind(), criteria.days(), guide.issuedFrom(),
            guide.text(), guide.missing());
    }

    private static ScheduleEntry toEntry(ScheduleItem item) {
        return new ScheduleEntry(item.event(), item.trackId(), item.dateStatus(), item.startDate(), item.startTime(),
            item.endDate(), item.endTime(), item.sourceLabel());
    }

    /** 숫자가 아닌 id도 없는 기록으로 답한다(B3과 같음). */
    private RecordDetail getRecord(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return applications.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
    }

    private record LinkedNotice(NoticeVersion version, int ruleRevision) {
        long versionId() {
            return version.noticeVersionId();
        }
    }

    private record CheckKey(String requirementId, DocumentStage stage, String targetKey) {
    }

    /**
     * @param group 들어갈 출처 묶음
     * @param requirement 정렬에 쓰는 요건(발급 소요 기간)
     */
    private record PlacedDocument(String group, Requirement requirement, DocumentListResponse.Document document) {
    }

    /**
     * 요건 하나를 사람별 체크 항목으로 펼친다. 판정 결정이 있으면 그 줄마다 한 항목, 없으면 확인 필요 한 항목이다.
     *
     * @param saved 저장한 체크 값
     * @param labels 세대원·자녀의 대상 키 → 표시 이름
     * @param includeNotRequired 불필요한 사람도 담을지
     */
    private record DocumentTargets(Map<CheckKey, Check> saved, Map<String, String> labels,
        boolean includeNotRequired) {

        PlacedDocument toDocument(Requirement requirement, List<JudgedDocument> judged) {
            Map<String, Target> targets = new LinkedHashMap<>();
            boolean wholeHousehold = isWholeHousehold(requirement, judged);
            for (JudgedDocument line : judged) {
                DocumentTargetKey key = wholeHousehold
                    ? new DocumentTargetKey(HOUSEHOLD) : DocumentListRule.toTargetKey(line.memberId());
                targets.putIfAbsent(key.value(), toTarget(requirement, key, line.decision(), line.reason(),
                    line.missingFields()));
            }
            if (judged.isEmpty()) {
                DocumentTargetKey key = new DocumentTargetKey(requirement.perMember() ? HOUSEHOLD : "SELF");
                targets.put(key.value(), toTarget(requirement, key, DocumentDecision.CHECK_NEEDED,
                    DocumentListRule.NOT_JUDGED, List.of()));
            }
            List<Target> shown = targets.values().stream()
                .filter(target -> includeNotRequired || target.decision() != DocumentDecision.NOT_REQUIRED)
                .toList();
            DocumentDecision decision = DocumentListRule.mergeDecisions(shown.stream().map(Target::decision).toList());
            String reason = shown.stream().map(Target::reason).filter(code -> code != null).findFirst().orElse(null);
            DocumentListQueryRepository.Guidance guidance = requirement.guidance();
            DocumentListResponse.Document document = new DocumentListResponse.Document(
                requirement.requirementId(),
                requirement.stage(),
                requirement.name(),
                decision,
                DocumentListRule.describeReason(guidance.reasonText(), decision, reason),
                decision == DocumentDecision.CHECK_NEEDED ? guidance.selfCheckQuestion() : null,
                requirement.acquireTypes(),
                requirement.myMyAvailable(),
                requirement.copies(),
                guidance.disqualifyNotes(),
                requirement.evidenceClauseIds(),
                shown);
            return new PlacedDocument(DocumentListRule.findGroup(requirement.acquireTypes()), requirement, document);
        }

        /** 사람마다 펼치는 서류인데 세대범위를 판정하지 못해 엔진이 사람 없이 한 줄만 냈으면 「세대원 수만큼」이다. */
        private static boolean isWholeHousehold(Requirement requirement, List<JudgedDocument> judged) {
            return requirement.perMember() && judged.size() == 1 && judged.get(0).memberId() == null
                && UNRESOLVED_REASON.equals(judged.get(0).reason());
        }

        private Target toTarget(Requirement requirement, DocumentTargetKey key, DocumentDecision decision,
            @Nullable String reason, List<String> missingFields) {
            Check check = saved.get(new CheckKey(requirement.requirementId(), requirement.stage(), key.value()));
            return new Target(
                key.value(),
                findLabel(key),
                decision,
                reason,
                missingFields,
                check == null ? DocumentCheckState.UNPREPARED : check.state(),
                check == null ? null : check.issuedOn(),
                check != null && check.needsReconfirmation());
        }

        private String findLabel(DocumentTargetKey key) {
            return switch (key.value()) {
                case "SELF" -> "본인";
                case "SPOUSE" -> "배우자";
                case HOUSEHOLD -> "세대원 수만큼";
                default -> labels.getOrDefault(key.value(), "세대원");
            };
        }
    }
}
