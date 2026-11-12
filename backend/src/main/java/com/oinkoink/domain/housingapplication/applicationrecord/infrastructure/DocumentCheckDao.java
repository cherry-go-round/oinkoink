package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import java.sql.Types;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.document.dto.request.DocumentCheckServiceRequest;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.DocumentStageSubmittedException;

@Repository
public class DocumentCheckDao {
    /** {@code guard_prepared_state} 트리거가 제출한 단계의 변경을 막을 때 내는 문구. */
    private static final String SUBMITTED_STAGE_GUARD = "제출한 단계의 준비 체크";

    private final JdbcClient jdbc;

    public DocumentCheckDao(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * 항목을 처음 저장하면 행을 만들고, 다시 저장하면 상태·발급일을 바꾼다.
     *
     * <p>준비했다고 다시 체크하면 재확인 표시를 내린다. 재확인은 미준비 상태에서만 유지할 수 있다.
     *
     * <p>같은 공고를 다시 분석하면 요건 id가 다른 서류로 옮겨 갈 수 있다(-378). 그래서 같은 판본의 다른 규칙 차수에서 같은 id로
     * 저장한 행은 고치지 않는다. 그 행은 현재 항목 자리({@code is_current})만 내려놓고 값은 이력으로 남는다. 서류 목록은 그 행을
     * {@code natural_key}로 원래 서류에 계속 붙인다.
     *
     * @throws DocumentStageSubmittedException 확인 뒤 제출 기록이 먼저 저장되어 트리거가 변경을 막았을 때
     */
    public void saveCheck(long applicationId, long docRequirementId, DocumentCheckServiceRequest check) {
        try {
            jdbc.sql("""
                update housing.preparation_item p set is_current = false
                from housing.document_requirement r
                where r.doc_requirement_id = :requirement
                  and p.housing_application_record_id = :application and p.item_kind = 'DOCUMENT' and p.is_current
                  and p.notice_version_id = r.notice_version_id and p.rule_revision <> r.rule_revision
                  and p.requirement_source_key = r.source_doc_requirement_id and p.stage = r.stage
                  and p.target_key = :target
                """).param("application", applicationId).param("requirement", docRequirementId)
                .param("target", check.targetKey().value()).update();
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
