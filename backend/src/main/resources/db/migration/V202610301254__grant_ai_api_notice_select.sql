-- ai-api 판정 DB 로더가 공고 규칙을 읽는다 (S15P31A303-276)
--
-- V202610301100__create_db_roles.sql 표의 ai_api 칸을 바꾼다. 나머지 계정은 그대로다.
--
-- | 계정   | 회원 테이블 7개 | 공고 테이블 17개 | batch_job     | supply_type_mapping |
-- | ai_api | 없음            | SELECT           | SELECT·INSERT | SELECT              |
--
-- 회원 테이블은 계속 주지 않는다. 판정에 쓰는 사람 정보는 backend가 요청에 담아 보낸다.

GRANT SELECT ON
    housing.notice,
    housing.notice_version,
    housing.notice_revision,
    housing.notice_document,
    housing.source_evidence,
    housing.recruitment_unit,
    housing.housing_application_category,
    housing.supply_allocation,
    housing.assessment_rule,
    housing.document_requirement,
    housing.notice_schedule,
    housing.rental_terms,
    housing.procedure_guidance,
    housing.multiple_housing_applications_restriction,
    housing.evidence_link,
    housing.collect_attempt,
    housing.change_summary
    TO ai_api;

-- 판정 사용 여부(judgment_enabled)를 읽는다
GRANT SELECT ON housing.supply_type_mapping TO ai_api;
