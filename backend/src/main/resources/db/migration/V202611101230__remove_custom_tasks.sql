-- 직접 추가 할 일(CUSTOM, -379) 삭제(-635). V202611051100이 더한 소유 구조를 지우고 신청 FK를 다시 필수로 둔다.
DELETE FROM housing.preparation_item WHERE item_kind='CUSTOM';

DROP TRIGGER tr_custom_owner ON housing.preparation_item;
DROP FUNCTION housing.guard_custom_owner();
DROP INDEX housing.ix_custom_task_member_date;
ALTER TABLE housing.preparation_item DROP CONSTRAINT fk_custom_application_owner;
ALTER TABLE housing.preparation_item DROP CONSTRAINT fk_preparation_member;
ALTER TABLE housing.preparation_item DROP CONSTRAINT ck_preparation_owner;
ALTER TABLE housing.preparation_item DROP COLUMN member_id;
ALTER TABLE housing.housing_application_record DROP CONSTRAINT uq_application_owner;
ALTER TABLE housing.preparation_item ADD CONSTRAINT nn_preparation_item__housing_application_record_id
 NOT NULL housing_application_record_id;

CREATE OR REPLACE FUNCTION housing.guard_prepared_state() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF (NEW.preparation_item_id,NEW.housing_application_record_id,NEW.item_kind,NEW.notice_id,NEW.notice_version_id,NEW.rule_revision,NEW.doc_requirement_id,NEW.notice_action_id,NEW.stage,NEW.target_key)
    IS DISTINCT FROM (OLD.preparation_item_id,OLD.housing_application_record_id,OLD.item_kind,OLD.notice_id,OLD.notice_version_id,OLD.rule_revision,OLD.doc_requirement_id,OLD.notice_action_id,OLD.stage,OLD.target_key) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='준비사항의 소속·종류·출처는 바꾸지 않고 새 항목으로 보존합니다';
 END IF;
 IF OLD.item_kind='DOCUMENT' AND (NEW.preparation_state,NEW.issued_on,NEW.needs_reconfirmation) IS DISTINCT FROM (OLD.preparation_state,OLD.issued_on,OLD.needs_reconfirmation) AND
    EXISTS(SELECT 1 FROM housing.document_submission_fact WHERE housing_application_record_id=OLD.housing_application_record_id AND stage=OLD.stage) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='제출한 단계의 준비 체크와 발급일은 읽기 전용입니다';
 END IF;
 RETURN NEW;
END $$;

ALTER TABLE housing.preparation_item DROP CONSTRAINT ck_preparation_item__item_kind_values;
ALTER TABLE housing.preparation_item ADD CONSTRAINT ck_preparation_item__item_kind_values
 CHECK (item_kind IN ('DOCUMENT','PROCEDURE'));
COMMENT ON CONSTRAINT ck_preparation_item__item_kind_values ON housing.preparation_item IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

ALTER TABLE housing.preparation_item DROP CONSTRAINT ck_preparation_item__item_fields;
ALTER TABLE housing.preparation_item ADD CONSTRAINT ck_preparation_item__item_fields CHECK ((item_kind = 'DOCUMENT' AND notice_id IS NOT NULL AND notice_version_id IS NOT NULL AND rule_revision IS NOT NULL AND doc_requirement_id IS NOT NULL AND stage IS NOT NULL AND target_key IS NOT NULL AND btrim(target_key) <> '' AND preparation_state IS NOT NULL AND requirement_source_key IS NOT NULL AND notice_action_id IS NULL AND guidance_source_key IS NULL AND title IS NULL AND due_date IS NULL AND due_time IS NULL AND memo IS NULL AND is_completed IS NULL) OR (item_kind = 'PROCEDURE' AND notice_id IS NOT NULL AND notice_version_id IS NOT NULL AND rule_revision IS NOT NULL AND notice_action_id IS NOT NULL AND guidance_source_key IS NOT NULL AND doc_requirement_id IS NULL AND target_key IS NULL AND preparation_state IS NULL AND issued_on IS NULL AND NOT needs_reconfirmation AND requirement_source_key IS NULL AND title IS NULL AND due_date IS NULL AND due_time IS NULL AND memo IS NULL));
COMMENT ON CONSTRAINT ck_preparation_item__item_fields ON housing.preparation_item IS '종류별 필수·금지 컬럼을 제한한다. 서류·절차의 상태를 섞거나 공고 제목·기한을 개인 행에 복사하지 못하게 한다.';

COMMENT ON TABLE housing.preparation_item IS '준비사항 — 신청에 속한 서류 준비·공고 절차 진행을 종류별로 한 테이블에 저장한다. 공용 요건·절차의 제목과 공통 기한은 복사하지 않고 참조한다. 서류 준비와 실제 제출은 별개이며 실제 제출은 document_submission_fact만 기준으로 삼는다. 이전 차수와 단계의 항목은 보존한다.';
COMMENT ON COLUMN housing.preparation_item.item_kind IS '준비사항의 종류. DOCUMENT 서류 준비, PROCEDURE 공고 절차 진행. 물리 저장의 구분이며 서로 다른 업무 의미를 같은 완료 사실로 취급하지 않는다. 직접 추가 CUSTOM은 -635에서 삭제했다.';
COMMENT ON COLUMN housing.preparation_item.title IS '사용하지 않는다(직접 추가 CUSTOM 삭제, -635). 항상 NULL이며 표시 제목은 요건 이름 또는 절차 원문 명칭에서 읽는다.';
COMMENT ON COLUMN housing.preparation_item.due_date IS '사용하지 않는다(직접 추가 CUSTOM 삭제, -635). 항상 NULL이며 공고의 공통 기한을 회원마다 복사하지 않는다.';
COMMENT ON COLUMN housing.preparation_item.due_time IS '사용하지 않는다(직접 추가 CUSTOM 삭제, -635). 항상 NULL이다.';
COMMENT ON COLUMN housing.preparation_item.memo IS '사용하지 않는다(직접 추가 CUSTOM 삭제, -635). 항상 NULL이다.';
COMMENT ON COLUMN housing.preparation_item.is_completed IS '일반 PROCEDURE의 진행 완료 여부. INSERT에서 미지정 시 false로 초기화한다. DOCUMENT는 준비 상태, DOC_SUBMIT 절차는 실제 제출 사실에서 계산하므로 이 컬럼은 NULL이다.';
