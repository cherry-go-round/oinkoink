-- 직접 확인 조건 「해당 없음」 체크 (S15P31A303-665, ADR 0026) · PostgreSQL 18.x
-- 공고 상세 「신청 전에 직접 확인하세요」 목록(A3 reasonCode DIRECT_CHECK)에서 회원이 「해당 없음」으로 체크한 규칙이다.
-- 판정 요청·판정 기록과 섞지 않는다. 체크해도 판정 결과는 바뀌지 않는다.
-- 규칙은 공고 버전과 원천 규칙 id(source_rule_id)로 가리킨다. 같은 버전에서 규칙을 다시 뽑아도 id가 같으면 체크가 남고,
-- 정정공고(새 버전)에는 넘어가지 않는다. 그래서 규칙 차수 칸과 규칙 행 FK가 없다.
-- backend만 쓴다(A3 checked, A31 체크, A32 체크 풀기). develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

CREATE TABLE housing."direct_check_confirmation" (
    "direct_check_confirmation_id" bigint GENERATED ALWAYS AS IDENTITY
        CONSTRAINT nn_direct_check_confirmation__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_direct_check_confirmation__member_id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_direct_check_confirmation__notice_version_id NOT NULL,
    "source_rule_id" varchar(128) CONSTRAINT nn_direct_check_confirmation__source_rule_id NOT NULL,
    "checked_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_direct_check_confirmation__checked_at NOT NULL,
    CONSTRAINT pk_direct_check_confirmation PRIMARY KEY ("direct_check_confirmation_id"),
    CONSTRAINT fk_direct_check_confirmation__member FOREIGN KEY ("member_id")
        REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE,
    CONSTRAINT fk_direct_check_confirmation__notice_version FOREIGN KEY ("notice_version_id")
        REFERENCES housing."notice_version" ("notice_version_id"),
    CONSTRAINT uq_direct_check_confirmation__member_rule
        UNIQUE ("member_id", "notice_version_id", "source_rule_id"),
    CONSTRAINT ck_direct_check_confirmation__source_rule_id_nonblank CHECK (btrim("source_rule_id") <> '')
);

COMMENT ON TABLE housing."direct_check_confirmation" IS '직접 확인 조건 「해당 없음」 체크 — 회원이 공고 상세의 직접 확인 목록(결격 직접 확인 줄)에서 「해당 없음」으로 체크한 규칙. 행이 있으면 체크, 없으면 체크 안 함이다. 판정 요청·판정 기록에 넣지 않아 체크해도 판정 결과가 바뀌지 않는다.';

COMMENT ON CONSTRAINT pk_direct_check_confirmation ON housing."direct_check_confirmation" IS '체크 행을 내부 BIGINT direct_check_confirmation_id로 식별한다.';

COMMENT ON CONSTRAINT fk_direct_check_confirmation__member ON housing."direct_check_confirmation" IS '체크한 회원. 회원을 지우면 체크도 함께 지운다.';

COMMENT ON CONSTRAINT fk_direct_check_confirmation__notice_version ON housing."direct_check_confirmation" IS '체크한 규칙이 속한 공고 버전. 정정공고(새 버전)의 규칙에는 이 체크가 쓰이지 않는다.';

COMMENT ON CONSTRAINT uq_direct_check_confirmation__member_rule ON housing."direct_check_confirmation" IS '한 회원은 한 공고 버전의 같은 규칙을 한 번만 체크한다. 같은 체크를 다시 보내도 행이 늘지 않는다. 회원·버전별 체크 목록 조회에도 앞 두 칸을 쓴다.';

COMMENT ON CONSTRAINT ck_direct_check_confirmation__source_rule_id_nonblank ON housing."direct_check_confirmation" IS '규칙 id에 빈 문자열·공백만 저장하는 것을 막는다.';

COMMENT ON COLUMN housing."direct_check_confirmation"."direct_check_confirmation_id" IS '체크 행의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."direct_check_confirmation"."member_id" IS '체크한 회원의 내부 키. housing.member를 참조한다.';

COMMENT ON COLUMN housing."direct_check_confirmation"."notice_version_id" IS '체크한 규칙이 속한 공고 버전의 내부 키. 체크할 때 화면에 보인 판정 기록의 공고 버전이다. 규칙 차수는 저장하지 않는다.';

COMMENT ON COLUMN housing."direct_check_confirmation"."source_rule_id" IS '체크한 규칙의 원천 규칙 id. assessment_rule.source_rule_id·A3 conditionId와 같은 값이다. 같은 공고 버전에서 규칙을 다시 뽑아도 유지되는 id라 규칙 차수가 바뀌어도 체크가 남는다. 그 차수에 규칙이 없으면 A3에 줄이 없어 체크가 쓰이지 않는다.';

COMMENT ON COLUMN housing."direct_check_confirmation"."checked_at" IS '「해당 없음」으로 체크한 시각. DB의 clock_timestamp()로 채운다. 이미 체크한 규칙을 다시 체크해도 바뀌지 않는다.';

-- 회원 데이터다. backend만 쓰고 AI 계정은 쓰지 않는다
GRANT SELECT, INSERT, UPDATE, DELETE ON housing."direct_check_confirmation" TO backend;
