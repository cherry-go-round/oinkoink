-- DB 계정 분리와 housing 스키마 권한 (S15P31A303-158)
--
-- 이 마이그레이션을 실행하는 계정(개발 서버는 소유자 oinkoink, 테스트는 oinkoink_test)이 모든 테이블의 소유자다.
-- Flyway만 소유자 계정으로 돌고, 앱은 아래 계정으로 붙는다. 회원·공고 테이블은 모두 housing 스키마에 있다(S15P31A303-228).
--
-- | 계정      | 회원 테이블 7개          | 공고 테이블 17개                        | batch_job       | supply_type_mapping |
-- | backend   | SELECT·INSERT·UPDATE·DELETE | SELECT                               | SELECT          | SELECT              |
-- | ai_worker | 없음                     | SELECT·INSERT (+ 5개 UPDATE)            | SELECT·UPDATE   | SELECT              |
-- | ai_api    | 없음                     | 없음(판정 DB 로더 -276에서 SELECT 추가) | SELECT·INSERT   | 없음                |
--
-- AI 계정에는 DELETE를 주지 않는다(옛 공고 버전·판정 근거를 지우지 않음).
-- 새 테이블을 만드는 마이그레이션은 그 파일에서 이 표대로 GRANT를 함께 쓴다. 빠뜨리면 DbRolePermissionTest가 실패한다.

-- ===== 계정 =====
-- 비밀번호 없이 만든다. 비밀번호가 없으면 로그인할 수 없고, 개발 서버에서 사람이 넣는다(infra/db/README.md "계정").
-- 계정은 DB가 아니라 서버 전체에 속해서, 이미 있으면 건너뛴다
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'backend') THEN
        CREATE ROLE backend LOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ai_worker') THEN
        CREATE ROLE ai_worker LOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ai_api') THEN
        CREATE ROLE ai_api LOGIN;
    END IF;
END
$$;

-- ===== public =====
-- 마이그레이션 기록(flyway_schema_history)만 있다. 앱 계정은 쓸 일이 없어 모든 계정(PUBLIC)의 접근을 막는다
REVOKE ALL ON SCHEMA public FROM PUBLIC;

-- ===== housing =====
GRANT USAGE ON SCHEMA housing TO backend, ai_worker, ai_api;

-- 회원 테이블: backend만
GRANT SELECT, INSERT, UPDATE, DELETE ON
    housing.member,
    housing.notice_specific_response,
    housing.assessment_record,
    housing.housing_application_record,
    housing.preparation_item,
    housing.document_submission_fact,
    housing.confirmation_preference
    TO backend;
GRANT SELECT ON housing.preparation_item_detail TO backend;

-- 공고 테이블: backend는 읽기만, ai_worker는 읽기·추가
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
    TO backend, ai_worker;
GRANT INSERT ON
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
    TO ai_worker;
-- 상태·현재 차수를 바꾸는 테이블만 UPDATE. notice_revision은 트리거가 FOR SHARE로 읽어서 UPDATE 권한이 필요하다
GRANT UPDATE ON
    housing.notice,
    housing.notice_version,
    housing.notice_revision,
    housing.notice_document,
    housing.change_summary
    TO ai_worker;
-- 검증을 마친 차수를 공개한다. PUBLIC 실행 권한을 빼 둔 함수다(-228)
GRANT EXECUTE ON FUNCTION housing.activate_notice_revision(bigint, integer) TO ai_worker;

-- 배치 작업: backend가 ai-api에 트리거를 보내면 ai-api가 작업 행을 넣고, ai-worker가 가져가 상태를 바꾼다
GRANT SELECT ON housing.batch_job TO backend;
GRANT SELECT, INSERT ON housing.batch_job TO ai_api;
GRANT SELECT, UPDATE ON housing.batch_job TO ai_worker;

-- 공급유형 매핑표: 판정 사용 여부(judgment_enabled)를 읽는다
GRANT SELECT ON housing.supply_type_mapping TO backend, ai_worker;
