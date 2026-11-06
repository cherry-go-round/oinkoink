-- 신청 기록의 칸별 답(S15P31A303-310 B10) · PostgreSQL 18.x
-- 공고 연결 기록에 신청자 유형·공급구분·선정순위의 입력 상태와 값을 등록 당시 그대로 남긴다.
-- 직접 입력 기록과 이 칼럼 전에 만든 기록은 NULL이다. 기존 행은 바꾸지 않는다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."housing_application_record"
    ADD COLUMN "answers_json" jsonb;

ALTER TABLE housing."housing_application_record"
    ADD CONSTRAINT ck_housing_application_record__answers_object
        CHECK ("answers_json" IS NULL OR jsonb_typeof("answers_json") = 'object');

COMMENT ON COLUMN housing."housing_application_record"."answers_json" IS
    '등록 때 칸별 답. 키 applicantType·supplyClass·priorityCategory마다 answerState(ANSWERED·UNKNOWN·NOT_PROVIDED)와 값·출처를 둔다. 선정순위는 rank·conditionId로 푼다. 프로필이 바뀌어도 고치지 않는다.';
COMMENT ON CONSTRAINT ck_housing_application_record__answers_object ON housing."housing_application_record" IS
    '칸별 답은 칸 이름을 키로 하는 객체로만 저장한다.';
