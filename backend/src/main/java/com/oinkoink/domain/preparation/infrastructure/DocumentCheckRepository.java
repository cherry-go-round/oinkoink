package com.oinkoink.domain.preparation.infrastructure;

import java.sql.Types;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.preparation.application.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.preparation.application.exception.DocumentStageSubmittedException;

@Repository
public class DocumentCheckRepository {
    /** {@code guard_prepared_state} 트리거가 제출한 단계의 변경을 막을 때 내는 문구. */
    private static final String SUBMITTED_STAGE_GUARD = "제출한 단계의 준비 체크";

    private final JdbcClient jdbc;

    public DocumentCheckRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 항목을 처음 저장하면 행을 만들고, 다시 저장하면 상태·발급일을 바꾼다.
     *
     * <p>준비했다고 다시 체크하면 재확인 표시를 내린다. 재확인은 미준비 상태에서만 유지할 수 있다.
     *
     * @throws DocumentStageSubmittedException 확인 뒤 제출 기록이 먼저 저장되어 트리거가 변경을 막았을 때
     */
    public void saveCheck(long applicationId, long docRequirementId, DocumentCheckServiceRequest check) {
        try {
            jdbc.sql("""
                insert into housing.preparation_item(housing_application_record_id, item_kind, notice_id,
                    notice_version_id, rule_revision, doc_requirement_id, stage, target_key, preparation_state,
                    issued_on)
                select :application, 'DOCUMENT', v.notice_id, r.notice_version_id, r.rule_revision,
                       r.doc_requirement_id, r.stage, :target, :state, :issuedOn
                from housing.document_requirement r
                join housing.notice_version v on v.notice_version_id = r.notice_version_id
                where r.doc_requirement_id = :requirement
                on conflict (housing_application_record_id, stage, target_key, notice_version_id,
                    requirement_source_key) where is_current and item_kind = 'DOCUMENT'
                do update set preparation_state = excluded.preparation_state, issued_on = excluded.issued_on,
                    needs_reconfirmation = excluded.preparation_state = 'UNPREPARED'
                        and housing.preparation_item.needs_reconfirmation
                """).param("application", applicationId).param("requirement", docRequirementId)
                .param("target", check.targetKey().value()).param("state", check.state().name())
                .param("issuedOn", check.issuedOn(), Types.DATE).update();
        } catch (DataIntegrityViolationException exception) {
            if (isSubmittedStageGuard(exception)) {
                throw new DocumentStageSubmittedException();
            }
            throw exception;
        }
    }

    private static boolean isSubmittedStageGuard(DataIntegrityViolationException exception) {
        return String.valueOf(exception.getMostSpecificCause().getMessage()).contains(SUBMITTED_STAGE_GUARD);
    }
}
