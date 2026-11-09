package com.oinkoink.domain.preparation.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.application.ApplicationRecordQueryRepository;
import com.oinkoink.domain.housingapplication.application.DocumentSubmissionQueryRepository;
import com.oinkoink.domain.housingapplication.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.preparation.application.DocumentCheckQueryRepository.Requirement;
import com.oinkoink.domain.preparation.application.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.preparation.application.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.preparation.application.exception.ApplicationClosedException;
import com.oinkoink.domain.preparation.application.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.preparation.application.exception.DocumentStageSubmittedException;
import com.oinkoink.domain.preparation.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.preparation.domain.DocumentCheckState;
import com.oinkoink.domain.preparation.domain.DocumentStage;
import com.oinkoink.domain.preparation.domain.DocumentTargetKey;
import com.oinkoink.domain.preparation.infrastructure.DocumentCheckRepository;

/** 서류 체크 저장. 진행률은 -382, 단계·경로·정정에 따른 재조정은 -378이 맡는다. */
@Service
@Transactional
public class DocumentCheckService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");

    private final DocumentCheckRepository checks;
    private final DocumentCheckQueryRepository queries;
    private final ApplicationRecordQueryRepository applications;
    private final DocumentSubmissionQueryRepository submissions;
    private final Clock clock;

    public DocumentCheckService(DocumentCheckRepository checks, DocumentCheckQueryRepository queries,
        ApplicationRecordQueryRepository applications, DocumentSubmissionQueryRepository submissions, Clock clock) {
        this.checks = checks;
        this.queries = queries;
        this.applications = applications;
        this.submissions = submissions;
        this.clock = clock;
    }

    /**
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     */
    public DocumentCheckResponse saveCheck(long memberId, String applicationId, DocumentCheckServiceRequest request) {
        long application = getOpenApplicationId(memberId, applicationId);
        verifyTarget(memberId, request.targetKey());
        Requirement requirement = queries.findRequirement(application, request.requirementId(), request.stage())
            .orElseThrow(DocumentRequirementNotFoundException::new);
        verifyNotSubmitted(application, request.stage());
        verifyMyMy(requirement, request.state());
        checks.saveCheck(application, requirement.docRequirementId(), request);
        return DocumentCheckResponse.of(request,
            requirement.issueCriteria().findWarnings(request.issuedOn(), LocalDate.now(clock)));
    }

    private long getOpenApplicationId(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        long id = Long.parseLong(applicationId);
        var application = applications.findRecord(memberId, id)
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
        if (application.completed()) {
            throw new ApplicationClosedException();
        }
        return id;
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
