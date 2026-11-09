package com.oinkoink.domain.preparation.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository.RecordSummary;
import com.oinkoink.domain.housingapplication.application.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.DocumentCheckQueryRepository.Requirement;
import com.oinkoink.domain.preparation.application.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.preparation.application.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.preparation.application.exception.ApplicationClosedException;
import com.oinkoink.domain.preparation.application.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.preparation.application.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.preparation.application.exception.DocumentStageSubmittedException;
import com.oinkoink.domain.preparation.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.preparation.domain.DocumentCheckState;
import com.oinkoink.domain.preparation.domain.DocumentStage;
import com.oinkoink.domain.preparation.domain.DocumentTargetKey;
import com.oinkoink.domain.preparation.infrastructure.DocumentCheckRepository;

/**
 * 서류 체크 저장. 진행률은 -382가 맡는다.
 *
 * <p>지금 서류 단계의 체크만 저장한다(-378). 지난 단계의 체크는 지우지 않고 읽기 전용으로 남고, 다음 단계는 그 단계가 되어야
 * 체크한다. 지금 단계는 서류 목록(B20)과 같은 {@link DocumentStageFinder}로 정한다.
 */
@Service
@Transactional
public class DocumentCheckService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");

    private final DocumentCheckRepository checks;
    private final DocumentCheckQueryRepository queries;
    private final ApplicationRecordQueryRepository applications;
    private final DocumentSubmissionQueryRepository submissions;
    private final DocumentStageFinder stages;
    private final Clock clock;

    public DocumentCheckService(DocumentCheckRepository checks, DocumentCheckQueryRepository queries,
        ApplicationRecordQueryRepository applications, DocumentSubmissionQueryRepository submissions,
        DocumentStageFinder stages, Clock clock) {
        this.checks = checks;
        this.queries = queries;
        this.applications = applications;
        this.submissions = submissions;
        this.stages = stages;
        this.clock = clock;
    }

    /**
     * 순서: 기록 소유·종료 → 대상자 → 요건 → 지금 단계 → 제출 → MyMy → 저장.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     * @throws DocumentStageNotCurrentException 요청 단계가 지금 서류 단계가 아님
     */
    public DocumentCheckResponse saveCheck(long memberId, String applicationId, DocumentCheckServiceRequest request) {
        RecordSummary record = getOpenRecord(memberId, applicationId);
        long application = record.id();
        verifyTarget(memberId, request.targetKey());
        Requirement requirement = queries.findRequirement(application, request.requirementId(), request.stage())
            .orElseThrow(DocumentRequirementNotFoundException::new);
        verifyCurrentStage(record, request.stage());
        verifyNotSubmitted(application, request.stage());
        verifyMyMy(requirement, request.state());
        checks.saveCheck(application, requirement.docRequirementId(), request);
        return DocumentCheckResponse.of(request,
            requirement.issueCriteria().findWarnings(request.issuedOn(), LocalDate.now(clock)));
    }

    private RecordSummary getOpenRecord(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        var application = applications.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
        if (application.completed()) {
            throw new ApplicationClosedException();
        }
        return application.summary();
    }

    private void verifyCurrentStage(RecordSummary record, DocumentStage stage) {
        if (stage != stages.findCurrentStage(record, stages.findLinkedNotice(record))) {
            throw new DocumentStageNotCurrentException();
        }
    }

    private void verifyTarget(long memberId, DocumentTargetKey target) {
        Long personId = target.personId();
        if (personId != null && !queries.existsHouseholdPerson(memberId, personId)) {
            throw new IllegalArgumentException("본인의 세대원이 아닙니다.");
        }
    }

    private void verifyNotSubmitted(long applicationId, DocumentStage stage) {
        boolean submitted = submissions.findSubmissions(applicationId).stream()
            .anyMatch(submission -> stage.name().equals(submission.stage()));
        if (submitted) {
            throw new DocumentStageSubmittedException();
        }
    }

    private static void verifyMyMy(Requirement requirement, DocumentCheckState state) {
        if (state == DocumentCheckState.REPLACED_BY_MYMY && !requirement.myMyAvailable()) {
            throw new MyMyNotAvailableException();
        }
    }
}
