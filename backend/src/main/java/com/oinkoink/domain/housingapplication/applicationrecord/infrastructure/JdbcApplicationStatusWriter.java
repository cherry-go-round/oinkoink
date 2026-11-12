package com.oinkoink.domain.housingapplication.applicationrecord.infrastructure;

import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.oinkoink.domain.housingapplication.applicationrecord.application.status.ApplicationStatusWriter;
import com.oinkoink.domain.housingapplication.applicationrecord.domain.SubmissionStage;

import tools.jackson.databind.json.JsonMapper;

/**
 * 신청 상태 변경(B4)과 제출 기록(B5·B6)의 저장. 상태·완료 여부·종료 사유는 {@code housing_application_record}를
 * UPDATE하고, 선정·계약 사실은 jsonb 배열에 덧붙인다. 제출 사실은 {@code document_submission_fact}에 1건을 둔다.
 * {@code recorded_at}은 DB 기본값({@code clock_timestamp()})이 남긴다.
 */
@Repository
public class JdbcApplicationStatusWriter implements ApplicationStatusWriter {

    private final JdbcClient jdbc;
    private final JsonMapper mapper;

    public JdbcApplicationStatusWriter(JdbcClient jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Override
    public void updateStatus(long applicationId, StatusUpdate update) {
        jdbc.sql("""
                update housing.housing_application_record
                set current_status = :status, is_completed = :completed, termination_reason = :reason,
                    selection_facts_json = selection_facts_json || cast(:selectionFact as jsonb),
                    contract_facts_json = contract_facts_json || cast(:contractFact as jsonb)
                where housing_application_record_id = :id
                """)
            .param("id", applicationId)
            .param("status", update.status())
            .param("completed", update.completed())
            .param("reason", update.terminationReason())
            .param("selectionFact", toFactArray(update.selectionFact()))
            .param("contractFact", toFactArray(update.contractFact()))
            .update();
    }

    @Override
    public boolean insertSubmission(long applicationId, SubmissionStage stage) {
        return jdbc.sql("""
                insert into housing.document_submission_fact (housing_application_record_id, stage)
                values (:id, :stage)
                on conflict (housing_application_record_id, stage) do nothing
                """)
            .param("id", applicationId)
            .param("stage", stage.name())
            .update() > 0;
    }

    @Override
    public boolean deleteSubmission(long applicationId, SubmissionStage stage) {
        return jdbc.sql("""
                delete from housing.document_submission_fact
                where housing_application_record_id = :id and stage = :stage
                """)
            .param("id", applicationId)
            .param("stage", stage.name())
            .update() > 0;
    }

    /** jsonb 배열에 이어 붙일 JSON 배열 문자열. 더할 사실이 없으면 빈 배열이라 아무것도 바꾸지 않는다. */
    private String toFactArray(@Nullable StatusFact fact) {
        if (fact == null) {
            return "[]";
        }
        return mapper.writeValueAsString(new StatusFact[] {fact});
    }
}
