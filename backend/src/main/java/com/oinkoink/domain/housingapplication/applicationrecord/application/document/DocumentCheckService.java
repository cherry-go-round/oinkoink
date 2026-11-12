package com.oinkoink.domain.housingapplication.applicationrecord.application.document;

import java.time.Clock;
import java.time.LocalDate;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.oinkoink.domain.housingapplication.applicationrecord.application.ApplicationRecordWriter;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.DocumentCheckQueryRepository.Requirement;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.response.DocumentCheckResponse;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentRequirementNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.document.exception.DocumentStageNotCurrentException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.ApplicationNotFoundException;
import com.oinkoink.domain.housingapplication.applicationrecord.application.exception.MyMyNotAvailableException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.ApplicationClosedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStage;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStageSubmittedException;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.HousingApplicationRecord;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentCheckState;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.document.DocumentTargetKey;
import com.oinkoink.domain.housingapplication.applicationrecord.infrastructure.DocumentCheckDao;

/**
 * 서류 체크 저장. 진행률은 -382가 맡는다. 서류 체크는 신청 기록 애그리거트의 자식이라, 종료 기록인지와 제출한 단계인지는
 * 신청 기록 루트({@link HousingApplicationRecord})가 정한다(ADR 0024).
 *
 * <p>지금 서류 단계의 체크만 저장한다(-378). 지난 단계의 체크는 지우지 않고 읽기 전용으로 남고, 다음 단계는 그 단계가 되어야
 * 체크한다. 지금 단계는 서류 목록(B20)과 같은 {@link DocumentStageFinder}로 정한다.
 */
@Service
@Transactional
public class DocumentCheckService {
    private static final Pattern APPLICATION_ID = Pattern.compile("[0-9]{1,18}");

    private final DocumentCheckDao checks;
    private final DocumentCheckQueryRepository documentCheckQueryRepository;
    private final ApplicationRecordWriter records;
    private final DocumentStageFinder stages;
    private final Clock clock;

    public DocumentCheckService(DocumentCheckDao checks,
        DocumentCheckQueryRepository documentCheckQueryRepository, ApplicationRecordWriter records,
        DocumentStageFinder stages, Clock clock) {
        this.checks = checks;
        this.documentCheckQueryRepository = documentCheckQueryRepository;
        this.records = records;
        this.stages = stages;
        this.clock = clock;
    }

    /**
     * 순서: 기록 소유·종료 → 대상자 → 요건 → 지금 단계 → 제출 → MyMy → 저장.
     *
     * @param applicationId 경로 값 그대로. 숫자가 아니면 없는 기록과 같다
     * @throws ApplicationNotFoundException 없는 기록이거나 본인 기록이 아님
     * @throws ApplicationClosedException 종료 목록 기록
     * @throws DocumentStageNotCurrentException 요청 단계가 지금 서류 단계가 아님
     * @throws DocumentStageSubmittedException 그 단계에 제출 기록이 있음
     */
    public DocumentCheckResponse saveCheck(long memberId, String applicationId, DocumentCheckServiceRequest request) {
        HousingApplicationRecord record = getRecord(memberId, applicationId);
        record.verifyOpen();
        verifyTarget(memberId, request.targetKey());
        Requirement requirement = documentCheckQueryRepository
            .findRequirement(record.id(), request.requirementId(), request.stage())
            .orElseThrow(DocumentRequirementNotFoundException::new);
        verifyCurrentStage(record, request.stage());
        record.verifyStageNotSubmitted(request.stage());
        verifyMyMy(requirement, request.state());
        checks.saveCheck(record.id(), requirement.docRequirementId(), request);
        return DocumentCheckResponse.of(request,
            requirement.issueCriteria().findWarnings(request.issuedOn(), LocalDate.now(clock)));
    }

    private HousingApplicationRecord getRecord(long memberId, String applicationId) {
        if (!APPLICATION_ID.matcher(applicationId).matches()) {
            throw new ApplicationNotFoundException(applicationId);
        }
        return records.findRecord(memberId, Long.parseLong(applicationId))
            .orElseThrow(() -> new ApplicationNotFoundException(applicationId))
            .record();
    }

    private void verifyCurrentStage(HousingApplicationRecord record, DocumentStage stage) {
        DocumentStage current = stages.findCurrentStage(record.status(), stages.findLinkedNotice(record.noticeId()));
        if (stage != current) {
            throw new DocumentStageNotCurrentException();
        }
    }

    private void verifyTarget(long memberId, DocumentTargetKey target) {
        Long personId = target.personId();
        if (personId != null && !documentCheckQueryRepository.existsHouseholdPerson(memberId, personId)) {
            throw new IllegalArgumentException("본인의 세대원이 아닙니다.");
        }
    }

    private static void verifyMyMy(Requirement requirement, DocumentCheckState state) {
        if (state == DocumentCheckState.REPLACED_BY_MYMY && !requirement.myMyAvailable()) {
            throw new MyMyNotAvailableException();
        }
    }
}
