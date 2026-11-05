ALTER TABLE housing.preparation_item ADD COLUMN member_id bigint;
COMMENT ON COLUMN housing.preparation_item.member_id IS 'CUSTOM 소유 회원. 다른 종류는 신청에서 소유권을 읽는다.';
ALTER TABLE housing.preparation_item DISABLE TRIGGER tr_preparation_item_readonly;
UPDATE housing.preparation_item p SET member_id=a.member_id FROM housing.housing_application_record a
WHERE p.item_kind='CUSTOM' AND a.housing_application_record_id=p.housing_application_record_id;
ALTER TABLE housing.preparation_item ENABLE TRIGGER tr_preparation_item_readonly;
ALTER TABLE housing.preparation_item ALTER COLUMN housing_application_record_id DROP NOT NULL;
ALTER TABLE housing.preparation_item ADD CONSTRAINT ck_preparation_owner CHECK
 ((item_kind='CUSTOM' AND member_id IS NOT NULL) OR
 (item_kind<>'CUSTOM' AND member_id IS NULL AND housing_application_record_id IS NOT NULL));
ALTER TABLE housing.preparation_item ADD CONSTRAINT fk_preparation_member FOREIGN KEY(member_id)
 REFERENCES housing.member(member_id) ON DELETE CASCADE;
ALTER TABLE housing.housing_application_record ADD CONSTRAINT uq_application_owner UNIQUE(housing_application_record_id,member_id);
ALTER TABLE housing.preparation_item ADD CONSTRAINT fk_custom_application_owner
 FOREIGN KEY(housing_application_record_id,member_id)
 REFERENCES housing.housing_application_record(housing_application_record_id,member_id) ON DELETE CASCADE;
CREATE INDEX ix_custom_task_member_date ON housing.preparation_item(member_id,due_date) WHERE item_kind='CUSTOM';
CREATE OR REPLACE FUNCTION housing.guard_prepared_state() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF (NEW.preparation_item_id,CASE WHEN NEW.item_kind='CUSTOM' THEN NULL ELSE NEW.housing_application_record_id END,NEW.item_kind,NEW.notice_id,NEW.notice_version_id,NEW.rule_revision,NEW.doc_requirement_id,NEW.notice_action_id,NEW.stage,NEW.target_key)
    IS DISTINCT FROM (OLD.preparation_item_id,CASE WHEN OLD.item_kind='CUSTOM' THEN NULL ELSE OLD.housing_application_record_id END,OLD.item_kind,OLD.notice_id,OLD.notice_version_id,OLD.rule_revision,OLD.doc_requirement_id,OLD.notice_action_id,OLD.stage,OLD.target_key) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='준비사항의 소속·종류·출처는 바꾸지 않고 새 항목으로 보존합니다';
 END IF;
 IF OLD.item_kind='DOCUMENT' AND (NEW.preparation_state,NEW.issued_on,NEW.needs_reconfirmation) IS DISTINCT FROM (OLD.preparation_state,OLD.issued_on,OLD.needs_reconfirmation) AND
    EXISTS(SELECT 1 FROM housing.document_submission_fact WHERE housing_application_record_id=OLD.housing_application_record_id AND stage=OLD.stage) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='제출한 단계의 준비 체크와 발급일은 읽기 전용입니다';
 END IF;
 RETURN NEW;
END $$;


CREATE FUNCTION housing.guard_custom_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.member_id IS DISTINCT FROM OLD.member_id THEN
 RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='할 일 소유 회원은 변경할 수 없습니다';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER tr_custom_owner BEFORE UPDATE ON housing.preparation_item
 FOR EACH ROW EXECUTE FUNCTION housing.guard_custom_owner();
