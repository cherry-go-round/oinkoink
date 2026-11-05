-- 어디살까 housing 스키마 첫 마이그레이션 · PostgreSQL 18.x / 검증 기준 18.6
-- 기준: ERD v0.1(석호, 23개 테이블) + AI 적재·수집·배치 추가분(S15P31A303-228, 테이블 3개·컬럼 추가).
-- AI 추가분은 '-- [AI]' 주석으로 표시한다. Flyway가 이 파일 전체를 트랜잭션 하나로 실행하므로 BEGIN/COMMIT을 쓰지 않는다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md). 바꿀 것은 새 파일로 추가한다.

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

DO $$ BEGIN IF current_setting('server_version_num')::integer < 180000 THEN RAISE EXCEPTION 'PostgreSQL 18+ required'; END IF; END $$;

CREATE SCHEMA housing;

COMMENT ON SCHEMA housing IS '공공임대 공고·회원 조건·청약 검토·신청 및 준비 관리를 저장하는 업무 스키마';

REVOKE ALL ON SCHEMA housing FROM PUBLIC;

CREATE TABLE housing."member" (
    "member_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_member__id NOT NULL,
    "kakao_subject" varchar(128) CONSTRAINT nn_member__kakao_subject NOT NULL,
    "input_version" bigint DEFAULT 0 CONSTRAINT nn_member__input_version NOT NULL,
    "sensitive_consent_version" varchar(64) CONSTRAINT nn_member__sensitive_consent_version NOT NULL,
    "sensitive_consented_at" timestamptz(6) CONSTRAINT nn_member__sensitive_consented_at NOT NULL,
    "history_awareness" varchar(64) DEFAULT 'NOT_SET' CONSTRAINT nn_member__history_awareness NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_member__created_at NOT NULL,
    "profile_json" jsonb DEFAULT '{"schema_version":1,"subjects":[],"facts":[]}'::jsonb CONSTRAINT nn_member__profile_json NOT NULL,
    "profile_updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_member__profile_updated_at NOT NULL,
    "profile_completed_at" timestamptz(6),
    CONSTRAINT pk_member PRIMARY KEY ("member_id"),
    CONSTRAINT uq_member__kakao_subject UNIQUE ("kakao_subject"),
    CONSTRAINT ck_member__kakao_subject_nonblank CHECK (btrim("kakao_subject") <> ''),
    CONSTRAINT ck_member__input_version_range CHECK ("input_version" >= 0),
    CONSTRAINT ck_member__profile_object CHECK (jsonb_typeof("profile_json") = 'object'),
    CONSTRAINT ck_member__history_awareness_values CHECK (history_awareness IN ('NOT_SET','NONE','UNKNOWN','HAS_HISTORY')),
    CONSTRAINT ck_member__subjects_array CHECK (jsonb_typeof(profile_json->'subjects') = 'array'),
    CONSTRAINT ck_member__fact_items_array CHECK (jsonb_typeof(profile_json->'facts') = 'array'),
    CONSTRAINT ck_member__facts_required_keys CHECK (profile_json ? 'subjects' AND profile_json ? 'facts' AND profile_json ? 'schema_version')
);

COMMENT ON TABLE housing."member" IS '회원 — 회원 계정·동의·입력 버전·신청 이력 인지 상태와 현재 공통 프로필을 한 행에 저장한다. 프로필은 도메인 VO로 다루되 별도 테이블로 나누지 않는다. 회원 삭제가 개인 데이터 삭제의 기준이며 공용 공고에는 영향을 주지 않는다.';

COMMENT ON CONSTRAINT pk_member ON housing."member" IS '회원의 저장 행을 내부 BIGINT member_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_member__kakao_subject ON housing."member" IS 'kakao_subject 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_member__kakao_subject_nonblank ON housing."member" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_member__input_version_range ON housing."member" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_member__profile_object ON housing."member" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_member__history_awareness_values ON housing."member" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_member__subjects_array ON housing."member" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_member__fact_items_array ON housing."member" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_member__facts_required_keys ON housing."member" IS '제안 프로필 루트의 필수 키를 확인한다. 개인 사실의 상세 스키마 확정은 별도다.';

COMMENT ON COLUMN housing."member"."member_id" IS '회원의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."member"."kakao_subject" IS '카카오 로그인으로 받은 사용자 고유 식별값. 비밀번호나 액세스 토큰이 아니며 같은 카카오 계정의 중복 회원 생성을 유일키로 방지한다.';

COMMENT ON COLUMN housing."member"."input_version" IS '판정에 사용하는 회원 입력의 변경 버전. 프로필·공고별 응답·관련 신청 사실의 의미 값이 바뀐 한 저장 트랜잭션에 한 번 증가시키며 변경 없는 저장은 증가시키지 않는다.';

COMMENT ON COLUMN housing."member"."sensitive_consent_version" IS '회원이 동의한 민감정보 수집 안내문의 버전. 동의 내용이 바뀌면 별도 재동의 정책에 따라 갱신하며 단순 로그인 시각으로 덮어쓰지 않는다.';

COMMENT ON COLUMN housing."member"."sensitive_consented_at" IS '해당 민감정보 수집 안내문에 동의한 실제 시각. 회원 생성 시각과 다를 수 있으며 동의 사실 없이 임의의 현재 시각을 채우지 않는다.';

COMMENT ON COLUMN housing."member"."history_awareness" IS '기존 신청 이력에 대한 응답 상태. NOT_SET 미선택, NONE 없음, UNKNOWN 모름, HAS_HISTORY 있음으로 구별한다. 신청 기록이 0건이라는 이유로 NONE을 자동 확정하지 않는다.';

COMMENT ON COLUMN housing."member"."created_at" IS '서비스가 해당 행을 최초 저장한 시각. 실제 신청일·사실 발생일·공고일을 이 시각으로 대신하지 않는다.';

COMMENT ON COLUMN housing."member"."profile_json" IS '여러 공고에서 재사용하는 현재 개인·세대원 조건. schema_version·subjects·facts를 갖는 객체이며 없음·모름·미입력과 사실의 적용 시점을 구분한다. 빈 기본 구조는 온보딩 완료를 의미하지 않는다. 판정 당시 입력 사본은 판정 기록에 별도 보존한다.';

COMMENT ON COLUMN housing."member"."profile_updated_at" IS '현재 프로필의 마지막 변경 시각. 프로필 내용 또는 온보딩 완료 시각이 실제 달라질 때만 DB 트리거가 갱신한다. 계정·동의·입력 버전만 바뀌면 유지하며 클라이언트가 임의로 바꾸지 않는다.';

COMMENT ON COLUMN housing."member"."profile_completed_at" IS '프로필 온보딩을 완료한 시각. NULL은 미완료이며 빈 프로필 구조나 일부 조건 입력만으로 완료 처리하지 않는다.';

CREATE TABLE housing."supply_type_mapping" (
    "supply_type_mapping_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_supply_type_mapping__id NOT NULL,
    "supply_type_key" varchar(256) CONSTRAINT nn_supply_type_mapping__supply_type_key NOT NULL,
    "agency" varchar(64) CONSTRAINT nn_supply_type_mapping__agency NOT NULL,
    "legal_type" varchar(64) CONSTRAINT nn_supply_type_mapping__legal_type NOT NULL,
    "supply_type_name" varchar(256) CONSTRAINT nn_supply_type_mapping__supply_type_name NOT NULL,
    "source_codes_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_supply_type_mapping__source_codes_json NOT NULL,
    "display_type" varchar(64) CONSTRAINT nn_supply_type_mapping__display_type NOT NULL,
    "supply_frame" varchar(64) CONSTRAINT nn_supply_type_mapping__supply_frame NOT NULL,
    "judgment_enabled" boolean DEFAULT false CONSTRAINT nn_supply_type_mapping__judgment_enabled NOT NULL,
    "judgment_enabled_at" timestamptz(6),
    CONSTRAINT pk_supply_type_mapping PRIMARY KEY ("supply_type_mapping_id"),
    CONSTRAINT uq_supply_type_mapping__provider_type_name UNIQUE ("agency", "legal_type", "supply_type_name"),
    CONSTRAINT uq_supply_type_mapping__supply_type_key UNIQUE ("supply_type_key"),
    CONSTRAINT ck_supply_type_mapping__supply_type_key_nonblank CHECK (btrim("supply_type_key") <> ''),
    CONSTRAINT ck_supply_type_mapping__source_codes_array CHECK (jsonb_typeof("source_codes_json") = 'array')
);

COMMENT ON TABLE housing."supply_type_mapping" IS '공급유형 매핑·판정 설정 — 공급기관의 원천 분류를 법정 유형·공급유형명·표시 유형·구조 분류에 대응시키고 해당 공급 유형의 자격 판정 제공 여부를 관리한다. 공고를 분류하는 공용 설정이다. 외부 계약의 product_key/product_name은 공급 유형 키/공급유형명으로 매핑한다.';

COMMENT ON CONSTRAINT pk_supply_type_mapping ON housing."supply_type_mapping" IS '공급유형 매핑·판정 설정의 저장 행을 내부 BIGINT supply_type_mapping_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_supply_type_mapping__provider_type_name ON housing."supply_type_mapping" IS 'agency, legal_type, supply_type_name 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_supply_type_mapping__supply_type_key ON housing."supply_type_mapping" IS 'supply_type_key 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_supply_type_mapping__supply_type_key_nonblank ON housing."supply_type_mapping" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_supply_type_mapping__source_codes_array ON housing."supply_type_mapping" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON COLUMN housing."supply_type_mapping"."supply_type_mapping_id" IS '공급유형 매핑·판정 설정의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."supply_type_mapping"."supply_type_key" IS '공급기관·법정 유형·정규화한 공급유형명의 조합을 구별하는 공급 유형 키. 외부 추출 계약의 product_key에 대응한다.';

COMMENT ON COLUMN housing."supply_type_mapping"."agency" IS '공고를 내는 공급기관 식별 코드. LH·SH·GH 등을 구별하며 기관이 안내한 공급 유형과 별도로 저장한다.';

COMMENT ON COLUMN housing."supply_type_mapping"."legal_type" IS '법령상 임대 유형을 기준으로 정규화한 분류 코드. 미매핑 등 서비스 확장값도 있을 수 있으므로 모든 값을 법정 유형의 실재 명칭으로 해석하지 않는다.';

COMMENT ON COLUMN housing."supply_type_mapping"."supply_type_name" IS '기관이 사용하는 구체적인 공급유형명. 예: 청년 매입임대. 외부 계약의 product_name을 이 이름에 대응시키며 표시 유형·공급구분과 구별한다.';

COMMENT ON COLUMN housing."supply_type_mapping"."source_codes_json" IS '기관 원천 분류 코드의 배열. 원래 값을 보존해 매핑 근거를 추적하며 원천 코드 하나를 공급 유형의 유일한 식별 기준으로 삼지 않는다.';

COMMENT ON COLUMN housing."supply_type_mapping"."display_type" IS '목록·검색 필터에서 사용할 표시 유형 코드. 법정 유형 또는 공급유형명과 반드시 일대일 관계가 되는 것은 아니다.';

COMMENT ON COLUMN housing."supply_type_mapping"."supply_frame" IS '단지형·호별형·물색형 등의 구조 분류 코드. 주택을 언제 정하고 무엇을 신청 단위로 삼는지 설명하며 법정 유형과 구별한다.';

COMMENT ON COLUMN housing."supply_type_mapping"."judgment_enabled" IS '해당 공급 유형에서 자격 판정을 제공할지 나타낸다. 기본 false이며 검증 기준을 충족한 경우에만 적재·운영 정책에 따라 연다. false가 회원의 지원 불가를 뜻하지 않는다.';

COMMENT ON COLUMN housing."supply_type_mapping"."judgment_enabled_at" IS '현재 판정 제공 설정이 적용된 시각. NULL은 적용 시각을 아직 기록하지 않았음을 뜻한다. 판정 제공이 바뀌면 재사용 검증 맥락에도 반영한다.';

CREATE TABLE housing."notice" (
    "notice_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice__id NOT NULL,
    "agency" varchar(64) CONSTRAINT nn_notice__agency NOT NULL,
    "original_source_notice_id" varchar(128) CONSTRAINT nn_notice__original_source_notice_id NOT NULL,
    "title" text CONSTRAINT nn_notice__title NOT NULL,
    "source_url" text CONSTRAINT nn_notice__source_url NOT NULL,
    "supply_type_mapping_id" bigint,
    "current_notice_version_id" bigint,
    -- [AI] 추출 계약의 notice_id(N-…). 정정 요약·판정 엔진 로더가 문자열 식별값으로 쓴다
    "service_notice_id" varchar(128) CONSTRAINT nn_notice__service_notice_id NOT NULL,
    CONSTRAINT pk_notice PRIMARY KEY ("notice_id"),
    CONSTRAINT uq_notice__provider_source_notice UNIQUE ("agency", "original_source_notice_id"),
    CONSTRAINT uq_notice__service_notice_id UNIQUE ("service_notice_id"),
    CONSTRAINT ck_notice__service_notice_id_nonblank CHECK (btrim("service_notice_id") <> ''),
    CONSTRAINT ck_notice__original_source_notice_id_nonblank CHECK (btrim("original_source_notice_id") <> '')
);

COMMENT ON TABLE housing."notice" IS '공고 — 같은 모집에 속하는 최초 공고와 정정공고를 하나의 공고로 묶는 식별 정보를 저장한다. 현재 버전 포인터는 목록·상세에서 읽을 판본을 선택한다. 기관의 원천 식별값과 서비스 공고 식별값을 구별하며 제목 유사성만으로 서로 다른 모집을 합치지 않는다.';

COMMENT ON CONSTRAINT pk_notice ON housing."notice" IS '공고의 저장 행을 내부 BIGINT notice_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice__provider_source_notice ON housing."notice" IS 'agency, original_source_notice_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice__original_source_notice_id_nonblank ON housing."notice" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON COLUMN housing."notice"."notice_id" IS '공고의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice"."agency" IS '공고를 내는 공급기관 식별 코드. LH·SH·GH 등을 구별하며 기관이 안내한 공급 유형과 별도로 저장한다.';

COMMENT ON COLUMN housing."notice"."original_source_notice_id" IS '최초 공고의 공급기관 원천 식별값. 공급기관과의 복합 유일키로 같은 최초 공고를 중복 등록하지 않도록 한다.';

COMMENT ON COLUMN housing."notice"."title" IS '해당 행을 화면에서 구별할 제목. 제목이 같다는 이유만으로 동일한 공고나 준비사항으로 합치지 않는다.';

COMMENT ON COLUMN housing."notice"."source_url" IS '공급기관의 게시글 또는 파일에 접근하는 원천 URL. 회원이 발급한 증빙서류의 업로드 주소가 아니다.';

COMMENT ON COLUMN housing."notice"."supply_type_mapping_id" IS '공고의 공급 유형 키. NULL은 분류를 아직 매핑하지 못한 상태로 공고 수집·원문 제공은 가능하지만 판정 개방 여부를 확인해야 한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice"."current_notice_version_id" IS '현재 표시할 공고 버전 식별값. 같은 공고에 속한 버전만 연결할 수 있다. NULL은 아직 현재 판본을 연결하지 않은 적재 단계이며 수집 실패를 별도 모집으로 만들지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON CONSTRAINT uq_notice__service_notice_id ON housing."notice" IS 'service_notice_id 조합의 중복을 방지한다. 추출 계약의 공고 식별값은 전체 공고 범위에서 유일하다.';

COMMENT ON CONSTRAINT ck_notice__service_notice_id_nonblank ON housing."notice" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON COLUMN housing."notice"."service_notice_id" IS '추출 계약의 공고 식별값(N-…). 수집기가 공고를 처음 등록할 때 발급하며 기관 원천 식별값(original_source_notice_id)·내부 notice_id와 구별한다. 공개·참조 후 다른 공고로 재지정하지 않는다.';

CREATE TABLE housing."notice_version" (
    "notice_version_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_version__id NOT NULL,
    "notice_id" bigint CONSTRAINT nn_notice_version__notice_id NOT NULL,
    "version_no" integer CONSTRAINT nn_notice_version__version_no NOT NULL,
    "previous_version_id" bigint,
    "source_notice_id" varchar(128) CONSTRAINT nn_notice_version__source_notice_id NOT NULL,
    "notice_date" date,
    "notice_date_certainty" varchar(64) CONSTRAINT nn_notice_version__notice_date_certainty NOT NULL,
    "schema_version" varchar(64) CONSTRAINT nn_notice_version__schema_version NOT NULL,
    "rule_revision" integer,
    "source_notice_version_id" varchar(128) CONSTRAINT nn_notice_version__source_id NOT NULL,
    -- [AI] 수집 상태·게시 상태·게시 페이지 지문과 나머지 계약 칸
    "collect_status" varchar(64) CONSTRAINT nn_notice_version__collect_status NOT NULL,
    "post_status" varchar(64) CONSTRAINT nn_notice_version__post_status NOT NULL,
    "post_snapshot_hash" varchar(64),
    "payload_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_notice_version__payload_json NOT NULL,
    CONSTRAINT pk_notice_version PRIMARY KEY ("notice_version_id"),
    CONSTRAINT uq_notice_version__notice_version_no UNIQUE ("notice_id", "version_no"),
    CONSTRAINT uq_notice_version__notice_version_scope UNIQUE ("notice_id", "notice_version_id"),
    CONSTRAINT uq_notice_version__source_id UNIQUE ("source_notice_version_id"),
    CONSTRAINT ck_notice_version__version_no_positive CHECK (version_no > 0),
    CONSTRAINT ck_notice_version__source_notice_id_nonblank CHECK (btrim("source_notice_id") <> ''),
    CONSTRAINT ck_notice_version__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_notice_version__source_nonblank CHECK (btrim("source_notice_version_id") <> ''),
    CONSTRAINT ck_notice_version__previous_version_not_self CHECK (previous_version_id IS NULL OR previous_version_id <> notice_version_id),
    CONSTRAINT ck_notice_version__notice_date_certainty_values CHECK (notice_date_certainty IN ('CONFIRMED','NEEDS_REVIEW')),
    CONSTRAINT ck_notice_version__collect_status_values CHECK (collect_status IN ('COMPLETE','ATTACHMENT_MISSING','DETAIL_FAILED')),
    CONSTRAINT ck_notice_version__post_status_values CHECK (post_status IN ('ACTIVE','SUPERSEDED','CANCELLED')),
    CONSTRAINT ck_notice_version__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_notice_version__payload_remainder CHECK (NOT (payload_json ?| ARRAY['agency','collect_status','is_current','notice_date','notice_date_certainty','notice_id','notice_version_id','post_snapshot_hash','post_status','previous_version_id','processing_failure_detail','processing_status','rule_revision','schema_version','source_post_key','version_no']::text[]))
);

COMMENT ON TABLE housing."notice_version" IS '공고 버전 — 최초 공고와 기관의 정정·게시 내용 또는 첨부 교체로 생긴 판본을 보관한다. 내부 notice_version_id는 DB 발급 BIGINT이며 외부 NV- 식별값은 source_notice_version_id에 보존한다. version_no는 같은 모집 안의 판본 순서, rule_revision은 같은 원문에서 활성화한 규칙 재생성 차수다. 수집 재시도만으로 새 정정 판본을 만들지 않는다.';

COMMENT ON CONSTRAINT pk_notice_version ON housing."notice_version" IS '공고 버전의 저장 행을 내부 BIGINT notice_version_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice_version__notice_version_no ON housing."notice_version" IS 'notice_id, version_no 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_notice_version__notice_version_scope ON housing."notice_version" IS 'notice_id, notice_version_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_notice_version__source_id ON housing."notice_version" IS 'source_notice_version_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice_version__version_no_positive ON housing."notice_version" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_notice_version__source_notice_id_nonblank ON housing."notice_version" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_notice_version__revision_range ON housing."notice_version" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_notice_version__source_nonblank ON housing."notice_version" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_notice_version__previous_version_not_self ON housing."notice_version" IS '공고 버전이 자기 자신을 이전 버전으로 가리키지 못하게 한다. 같은 공고·판본 순서는 FK·트리거에서도 검사한다.';

COMMENT ON CONSTRAINT ck_notice_version__notice_date_certainty_values ON housing."notice_version" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON COLUMN housing."notice_version"."notice_version_id" IS '공고 버전의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_version"."notice_id" IS '같은 모집의 최초·정정공고를 묶는 공고 식별값. 원천 기관 게시글 식별값이나 공고 버전 식별값와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_version"."version_no" IS '같은 공고 안의 판본 순서. 최초 1이며 기관의 정정·파일 교체에 증가한다. 내부 PK와 별개이며 UNIQUE(notice_id, version_no)로 중복을 방지한다.';

COMMENT ON COLUMN housing."notice_version"."previous_version_id" IS '같은 공고에 속한 직전 공고 버전 식별값. 최초 버전이면 NULL이다. 자기 자신이나 더 큰 판본 번호를 이전 버전으로 연결하지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_version"."source_notice_id" IS '이 판본의 기관 게시글 식별값. 기관이 같은 게시글에서 파일만 교체했다면 다른 공고 버전에서도 같은 값일 수 있다.';

COMMENT ON COLUMN housing."notice_version"."notice_date" IS '원문에서 확인한 해당 판본의 공고일. NULL은 날짜 미확인으로 수집일을 대입하지 않는다. 정정 기준일은 별도 조항이 있으면 그 조항을 먼저 적용한다.';

COMMENT ON COLUMN housing."notice_version"."notice_date_certainty" IS '공고일의 확정도. CONFIRMED 확정과 NEEDS_REVIEW 확인 필요를 구별하며 날짜 미확인·충돌을 임의로 해결하지 않는다.';

COMMENT ON COLUMN housing."notice_version"."schema_version" IS '공고 분석 결과가 따르는 추출 스키마 버전. 현재 참조 계약은 1.5이며 엔진이 지원하지 않는 버전은 판정 제공에서 확인 필요로 처리한다.';

COMMENT ON COLUMN housing."notice_version"."rule_revision" IS '현재 활성화한 규칙 재생성 차수. NULL은 아직 공개한 공고 분석 결과가 없는 상태다. 같은 원문을 재추출하면 새 차수를 공개하고 이 포인터를 갱신한다.';

COMMENT ON COLUMN housing."notice_version"."source_notice_version_id" IS '공고 버전의 외부 추출 계약 식별값. 외부 JSON의 notice_version_id를 문자열 그대로 보존한다. 내부 notice_version_id와 별개이며 전체 판본 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_version__collect_status_values ON housing."notice_version" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_version__post_status_values ON housing."notice_version" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_version__payload_object ON housing."notice_version" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_version__payload_remainder ON housing."notice_version" IS '일반 컬럼·공고·분석 차수로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. is_current는 notice.current_notice_version_id에서, 처리 결과는 notice_revision에서 읽는다.';

COMMENT ON COLUMN housing."notice_version"."collect_status" IS '이 판본의 수집 상태. COMPLETE 완료, ATTACHMENT_MISSING 일부 첨부 미확보, DETAIL_FAILED 상세 수집 실패. 다음 배치가 다시 받을 판본을 찾는 데 쓰며 공고 처리 결과(notice_revision.processing_status)와 별개다.';

COMMENT ON COLUMN housing."notice_version"."post_status" IS '기관 게시 상태. ACTIVE 게시 중, SUPERSEDED 이전 정정 판본, CANCELLED 취소공고. 접수 상태(접수 예정·접수 중·마감)와 별개이며 일정에서 계산한다.';

COMMENT ON COLUMN housing."notice_version"."post_snapshot_hash" IS '기관 게시 페이지 본문을 정규화한 SHA-256 해시. NULL은 아직 계산하지 않음. 정정·첨부 교체 감지에서 직전 판본과 비교한다.';

COMMENT ON COLUMN housing."notice_version"."payload_json" IS '일반 컬럼으로 분리하지 않은 notice_version 계약 필드. 게시 URL·제목·기관 공고 번호 목록·묶음 근거·정정 여부와 사유·공급틀·주택 확정 시점·법정 유형·공급 유형 키·일정 패턴·서류표 상태·예비자 승계 등 판본 당시 값을 보존한다.';

CREATE TABLE housing."notice_revision" (
    "notice_revision_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_revision__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_notice_revision__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_notice_revision__rule_revision NOT NULL,
    "processing_status" varchar(64) CONSTRAINT nn_notice_revision__processing_status NOT NULL,
    "extracted_at" timestamptz(6) CONSTRAINT nn_notice_revision__extracted_at NOT NULL,
    "supporting_objects_json" jsonb CONSTRAINT nn_notice_revision__supporting_objects_json NOT NULL,
    "published_at" timestamptz(6),
    -- [AI] processing_status = FAILED의 실패 단계(계약의 processing_failure_detail)
    "processing_failure_detail" varchar(64),
    CONSTRAINT pk_notice_revision PRIMARY KEY ("notice_revision_id"),
    CONSTRAINT uq_notice_revision__version_revision UNIQUE ("notice_version_id", "rule_revision"),
    CONSTRAINT ck_notice_revision__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_notice_revision__supporting_objects_object CHECK (jsonb_typeof("supporting_objects_json") = 'object'),
    CONSTRAINT ck_notice_revision__supporting_scope CHECK (supporting_objects_json - ARRAY['recruit_group','selection_method','household_scope','lookup_table','conversion_rule','dependency_index']::text[] = '{}'::jsonb),
    CONSTRAINT ck_notice_revision__processing_status_values CHECK (processing_status IN ('COMPLETE','PARTIALLY_UNRESOLVED','FAILED')),
    CONSTRAINT ck_notice_revision__published_result_status CHECK (published_at IS NULL OR processing_status IN ('COMPLETE','PARTIALLY_UNRESOLVED')),
    CONSTRAINT ck_notice_revision__failure_detail_values CHECK (processing_failure_detail IN ('ENCRYPTED_PDF','CONVERSION_FAILED','PARSE_FAILED','EXTRACT_FAILED')),
    CONSTRAINT ck_notice_revision__failed_requires_detail CHECK (processing_status <> 'FAILED' OR processing_failure_detail IS NOT NULL)
);

COMMENT ON TABLE housing."notice_revision" IS '공고 분석 결과 — 한 공고 버전의 한 규칙 재생성 차수에서 생성한 공고 분석 결과를 저장한다. 내부 notice_revision_id는 BIGINT이며 (notice_version_id, rule_revision)은 업무 유일키다. 같은 원문의 재추출은 새 행으로 추가하고 공개한 차수의 내용은 보존한다.';

COMMENT ON CONSTRAINT pk_notice_revision ON housing."notice_revision" IS '공고 분석 결과의 저장 행을 내부 BIGINT notice_revision_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice_revision__version_revision ON housing."notice_revision" IS 'notice_version_id, rule_revision 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice_revision__revision_range ON housing."notice_revision" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_notice_revision__supporting_objects_object ON housing."notice_revision" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_revision__supporting_scope ON housing."notice_revision" IS '보조 JSON은 별도 테이블이 없는 여섯 종류만 허용한다. 전체 추출 결과를 중복 보관하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_revision__processing_status_values ON housing."notice_revision" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_revision__published_result_status ON housing."notice_revision" IS '실패한 공고 분석 결과는 공개 상태로 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."notice_revision"."notice_revision_id" IS '공고 분석 결과의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_revision"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_revision"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."notice_revision"."processing_status" IS '이 차수의 공고 처리 결과. COMPLETE 완료, PARTIALLY_UNRESOLVED 일부 판정불가, FAILED 실패를 구별한다. 개인의 종합 자격 결과가 아니다.';

COMMENT ON COLUMN housing."notice_revision"."extracted_at" IS '해당 차수의 추출 결과를 생성한 시각. 기관이 원문을 정정한 시각이나 공개 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_revision"."supporting_objects_json" IS '모집 구분·선정방식·세대범위·값참조표·전환 기준·의존 인덱스 등 보조 추출 객체를 보관하는 객체. 내부 식별자 참조는 같은 공고 버전·차수 안에서 적재 계층이 검증한다.';

COMMENT ON COLUMN housing."notice_revision"."published_at" IS '의미 검증을 마치고 해당 차수를 읽기 대상으로 공개한 시각. NULL이면 미공개 적재 중이다. 공개 뒤 메타데이터나 추출 행을 덮어쓰지 않는다.';

COMMENT ON CONSTRAINT ck_notice_revision__failure_detail_values ON housing."notice_revision" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_revision__failed_requires_detail ON housing."notice_revision" IS '실패한 차수는 어느 단계에서 실패했는지 함께 남긴다. 실패를 회원의 자격 미충족으로 해석하지 않는다.';

COMMENT ON COLUMN housing."notice_revision"."processing_failure_detail" IS '공고 처리에 실패한 단계(계약의 processing_failure_detail). ENCRYPTED_PDF 열람 암호 PDF, CONVERSION_FAILED 변환 실패, PARSE_FAILED 파싱 실패, EXTRACT_FAILED 추출 실패. FAILED면 필수이고 그 밖에는 NULL이다. 차수와 함께 추가 전용으로 보존한다.';

CREATE TABLE housing."notice_document" (
    "document_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_document__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_notice_document__notice_version_id NOT NULL,
    "document_kind" varchar(64) CONSTRAINT nn_notice_document__document_kind NOT NULL,
    "file_format" varchar(64) CONSTRAINT nn_notice_document__file_format NOT NULL,
    "source_url" text CONSTRAINT nn_notice_document__source_url NOT NULL,
    "s3_key" text,
    "content_hash" varchar(64),
    "processing_status" varchar(64) CONSTRAINT nn_notice_document__processing_status NOT NULL,
    "source_document_id" varchar(128) CONSTRAINT nn_notice_document__source_id NOT NULL,
    -- [AI] 나머지 문서 계약 칸(파일명·기관 분류 라벨·쪽 수·파싱 결과 키·수집 시각·재시도 여부)
    "payload_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_notice_document__payload_json NOT NULL,
    CONSTRAINT pk_notice_document PRIMARY KEY ("document_id"),
    CONSTRAINT uq_notice_document__document_version_scope UNIQUE ("notice_version_id", "document_id"),
    CONSTRAINT uq_notice_document__source_version UNIQUE ("notice_version_id", "source_document_id"),
    CONSTRAINT ck_notice_document__source_nonblank CHECK (btrim("source_document_id") <> ''),
    CONSTRAINT ck_notice_document__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_notice_document__payload_remainder CHECK (NOT (payload_json ?| ARRAY['content_hash','document_id','document_kind','file_format','notice_version_id','processing_status','s3_key','source_url']::text[]))
);

COMMENT ON TABLE housing."notice_document" IS '문서 — 공고 버전에 연결되는 공고문·별표·Q&A·주택목록·양식 등 문서의 원천 위치, 실제 형식, 보관 위치와 해시를 저장한다. 회원이 발급한 제출서류 원본은 저장 대상이 아니다. 수집 재시도로 기존 버전에 문서를 추가할 수 있지만 이미 확인한 파일 바이트를 다른 내용으로 덮어쓰지 않는다.';

COMMENT ON CONSTRAINT pk_notice_document ON housing."notice_document" IS '문서의 저장 행을 내부 BIGINT document_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice_document__document_version_scope ON housing."notice_document" IS 'notice_version_id, document_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_notice_document__source_version ON housing."notice_document" IS 'notice_version_id, source_document_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice_document__source_nonblank ON housing."notice_document" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON COLUMN housing."notice_document"."document_id" IS '문서의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_document"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_document"."document_kind" IS '공고문·별표·Q&A·주택목록·양식 등 문서 종류. 파일 확장자와 별도이며 미정 종류 코드는 확정 계약에 맞춰 검증한다.';

COMMENT ON COLUMN housing."notice_document"."file_format" IS '실제 파일 내용을 확인한 형식 코드. PDF·HWPX·XLSX 등이며 파일명 확장자만 보고 확정하지 않는다.';

COMMENT ON COLUMN housing."notice_document"."source_url" IS '공급기관의 게시글 또는 파일에 접근하는 원천 URL. 회원이 발급한 증빙서류의 업로드 주소가 아니다.';

COMMENT ON COLUMN housing."notice_document"."s3_key" IS '수집한 원문 파일을 보관하는 객체 저장소 키. NULL은 아직 파일 보관을 완료하지 못했음을 뜻한다. 기존 값이 생긴 뒤 다른 파일 키로 교체하지 않는다.';

COMMENT ON COLUMN housing."notice_document"."content_hash" IS '보관한 원문 파일 바이트의 SHA-256 해시. NULL은 아직 계산할 파일을 확보하지 못한 상태다. 같은 이름의 파일 교체 여부를 비교하며 확인된 해시는 덮어쓰지 않는다.';

COMMENT ON COLUMN housing."notice_document"."processing_status" IS '해당 문서의 수집·변환·분석 처리 상태. 공고 전체의 처리 결과 및 회원 자격 결과와 별개이며 구체적인 허용 코드는 문서 처리 계약에서 검증한다.';

COMMENT ON COLUMN housing."notice_document"."source_document_id" IS '문서의 외부 추출 계약 식별값. 외부 JSON의 document_id를 문자열 그대로 보존한다. 내부 document_id와 별개이며 같은 notice_version_id 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_document__payload_object ON housing."notice_document" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_document__payload_remainder ON housing."notice_document" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."notice_document"."payload_json" IS '일반 컬럼으로 분리하지 않은 document 계약 필드. 원문 파일명(source_label), 기관 첨부 분류 라벨, 쪽 수, 파싱 결과 객체 저장소 키, 수집 시각, 수집 재시도로 받은 문서 여부. 파싱 결과 키는 파싱 뒤 채울 수 있다.';

CREATE TABLE housing."source_evidence" (
    "clause_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_source_evidence__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_source_evidence__notice_version_id NOT NULL,
    "document_id" bigint CONSTRAINT nn_source_evidence__document_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_source_evidence__rule_revision NOT NULL,
    "locator_json" jsonb CONSTRAINT nn_source_evidence__locator_json NOT NULL,
    "source_text" text CONSTRAINT nn_source_evidence__source_text NOT NULL,
    "source_clause_id" varchar(128) CONSTRAINT nn_source_evidence__source_id NOT NULL,
    -- [AI] 정정 비교용 원문 해시, 조항 종류, 나머지 조항 계약 칸
    "text_hash" varchar(64) CONSTRAINT nn_source_evidence__text_hash NOT NULL,
    "clause_kind" varchar(64) CONSTRAINT nn_source_evidence__clause_kind NOT NULL,
    "payload_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_source_evidence__payload_json NOT NULL,
    CONSTRAINT pk_source_evidence PRIMARY KEY ("clause_id"),
    CONSTRAINT uq_source_evidence__clause_version_scope UNIQUE ("notice_version_id", "clause_id"),
    CONSTRAINT uq_source_evidence__source_version UNIQUE ("notice_version_id", "source_clause_id"),
    CONSTRAINT ck_source_evidence__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_source_evidence__locator_object CHECK (jsonb_typeof("locator_json") = 'object'),
    CONSTRAINT ck_source_evidence__source_nonblank CHECK (btrim("source_clause_id") <> ''),
    CONSTRAINT ck_source_evidence__clause_kind_values CHECK (clause_kind IN ('CONDITION','DATA','GUIDE')),
    CONSTRAINT ck_source_evidence__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_source_evidence__payload_remainder CHECK (NOT (payload_json ?| ARRAY['bbox','clause_id','clause_kind','document_id','locator_kind','notice_version_id','page_index','printed_page','row_coord_source','row_index','rule_revision','sheet_name','table_index','text','text_hash']::text[]))
);

COMMENT ON TABLE housing."source_evidence" IS '원문 근거 — 원문 근거로 사용할 조항의 내용과 문서 안 위치를 저장한다. 조항은 문단·표 행·각주·첨부 시트 행 등을 포함한다. rule_revision은 조항이 처음 생긴 차수이며 재추출 때 동일 조항을 복사하지 않는다. 새 규칙 차수의 근거 연결은 같은 공고 버전의 이전 조항을 참조할 수 있다.';

COMMENT ON CONSTRAINT pk_source_evidence ON housing."source_evidence" IS '원문 근거의 저장 행을 내부 BIGINT clause_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_source_evidence__clause_version_scope ON housing."source_evidence" IS 'notice_version_id, clause_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_source_evidence__source_version ON housing."source_evidence" IS 'notice_version_id, source_clause_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_source_evidence__revision_range ON housing."source_evidence" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_source_evidence__locator_object ON housing."source_evidence" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_source_evidence__source_nonblank ON housing."source_evidence" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON COLUMN housing."source_evidence"."clause_id" IS '원문 근거의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."source_evidence"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."source_evidence"."document_id" IS '이 조항이 실제로 존재하는 문서 식별값. 복합 FK로 같은 공고 버전의 문서만 연결한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."source_evidence"."rule_revision" IS '조항이 처음 생성된 규칙 재생성 차수. 재추출 때마다 조항을 복사하지 않으며 이 값이 현재 활성 차수와 같아야 하는 것은 아니다.';

COMMENT ON COLUMN housing."source_evidence"."locator_json" IS 'PDF 쪽·좌표·표 번호·행 번호 또는 첨부 시트·행 등 위치 정보 객체. 위치 종류별 필수 필드는 추출 계약으로 검증하며 단순 링크만으로 검증 완료로 보지 않는다.';

COMMENT ON COLUMN housing."source_evidence"."source_text" IS '해당 위치에서 확인한 원문 내용. 판정 사유처럼 생성한 해설과 구별하며 원문의 표·각주 문맥을 연결할 수 있게 보존한다.';

COMMENT ON COLUMN housing."source_evidence"."source_clause_id" IS '원문 근거의 외부 추출 계약 식별값. 외부 JSON의 clause_id를 문자열 그대로 보존한다. 내부 clause_id와 별개이며 같은 notice_version_id 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

COMMENT ON CONSTRAINT ck_source_evidence__clause_kind_values ON housing."source_evidence" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_source_evidence__payload_object ON housing."source_evidence" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_source_evidence__payload_remainder ON housing."source_evidence" IS '일반 컬럼·위치 객체(locator_json)로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."source_evidence"."text_hash" IS '공백·쪽 번호 등을 정규화한 원문 SHA-256 해시. 정정 요약에서 바뀐 조항을 세고, 같은 조항 식별값의 재적재가 같은 원문인지 확인한다.';

COMMENT ON COLUMN housing."source_evidence"."clause_kind" IS '조항 종류. CONDITION 조건 조항, DATA 데이터 조항, GUIDE 안내 조항. 판정 규칙은 조건 조항에서 만든다.';

COMMENT ON COLUMN housing."source_evidence"."payload_json" IS '일반 컬럼·locator_json으로 분리하지 않은 clause 계약 필드. 섹션 경로, 상위 조항, 추출 주제 등.';

CREATE TABLE housing."recruitment_unit" (
    "notice_version_id" bigint CONSTRAINT nn_recruitment_unit__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_recruitment_unit__rule_revision NOT NULL,
    "recruit_unit_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_recruitment_unit__id NOT NULL,
    "natural_key" text CONSTRAINT nn_recruitment_unit__natural_key NOT NULL,
    "name" varchar(256) CONSTRAINT nn_recruitment_unit__name NOT NULL,
    "unit_kind" varchar(64) CONSTRAINT nn_recruitment_unit__unit_kind NOT NULL,
    "criteria_group" varchar(64) CONSTRAINT nn_recruitment_unit__criteria_group NOT NULL,
    "houses_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_recruitment_unit__houses_json NOT NULL,
    "payload_json" jsonb CONSTRAINT nn_recruitment_unit__payload_json NOT NULL,
    "source_recruit_unit_id" varchar(128) CONSTRAINT nn_recruitment_unit__source_id NOT NULL,
    CONSTRAINT pk_recruitment_unit PRIMARY KEY ("recruit_unit_id"),
    CONSTRAINT uq_recruitment_unit__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_recruit_unit_id"),
    CONSTRAINT uq_recruitment_unit__revision_scope UNIQUE ("notice_version_id", "rule_revision", "recruit_unit_id"),
    CONSTRAINT ck_recruitment_unit__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_recruitment_unit__houses_array CHECK (jsonb_typeof("houses_json") = 'array'),
    CONSTRAINT ck_recruitment_unit__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_recruitment_unit__source_nonblank CHECK (btrim("source_recruit_unit_id") <> ''),
    CONSTRAINT ck_recruitment_unit__payload_remainder CHECK (NOT (payload_json ?| ARRAY['criteria_group','houses','name','natural_key','notice_version_id','recruit_unit_id','rule_revision','unit_kind']::text[]))
);

COMMENT ON TABLE housing."recruitment_unit" IS '모집단위 — 단지·주택군·지역 등 신청 시 선택하는 모집단위와 그 안의 개별 주택을 보관한다. 주택형과 개별 주택을 구분하며 아직 주택을 정하지 않는 물색형에 가상의 주소를 만들지 않는다. 모집 구분과 기준 그룹의 상세 참조는 같은 규칙 재생성 차수 안에서 해석한다.';

COMMENT ON CONSTRAINT pk_recruitment_unit ON housing."recruitment_unit" IS '모집단위의 저장 행을 내부 BIGINT recruit_unit_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_recruitment_unit__source_revision ON housing."recruitment_unit" IS 'notice_version_id, rule_revision, source_recruit_unit_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_recruitment_unit__revision_scope ON housing."recruitment_unit" IS 'notice_version_id, rule_revision, recruit_unit_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_recruitment_unit__revision_range ON housing."recruitment_unit" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_recruitment_unit__houses_array ON housing."recruitment_unit" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_recruitment_unit__payload_object ON housing."recruitment_unit" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_recruitment_unit__source_nonblank ON housing."recruitment_unit" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_recruitment_unit__payload_remainder ON housing."recruitment_unit" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."recruitment_unit"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."recruitment_unit"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."recruitment_unit"."recruit_unit_id" IS '모집단위의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."recruitment_unit"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."recruitment_unit"."name" IS '기관이 안내한 모집단위 이름. 단지·주택군·지역 등의 표기이며 공급유형명이나 개별 동·호와 혼용하지 않는다.';

COMMENT ON COLUMN housing."recruitment_unit"."unit_kind" IS '모집단위를 단지·주택군·지역 등으로 구별하는 구조 코드. 원문에 없는 단지나 개별 주택을 만들어 채우지 않는다.';

COMMENT ON COLUMN housing."recruitment_unit"."criteria_group" IS '같은 자격·선정 기준을 적용받는 기준 그룹. 임대료만 다르다는 이유로 다른 그룹을 만들지 않으며 같은 추출 차수의 정의를 따른다.';

COMMENT ON COLUMN housing."recruitment_unit"."houses_json" IS '모집단위에 속한 개별 주택 객체의 배열. 주소·동·호·면적 등은 원 계약과 값 상태를 유지한다. 빈 배열이 곧 실제 공급 주택이 없다는 뜻은 아니다.';

COMMENT ON COLUMN housing."recruitment_unit"."payload_json" IS '모집 구분 참조·주소·구조 속성 등 별도 컬럼으로 분리하지 않은 recruitment_unit 계약 필드. 모집단위의 나머지 의미를 원 계약 이름으로 보존한다.';

COMMENT ON COLUMN housing."recruitment_unit"."source_recruit_unit_id" IS '모집단위의 외부 추출 계약 식별값. 외부 JSON의 recruit_unit_id를 문자열 그대로 보존한다. 내부 recruit_unit_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."housing_application_category" (
    "notice_version_id" bigint CONSTRAINT nn_housing_application_category__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_housing_application_category__rule_revision NOT NULL,
    "apply_track_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_housing_application_category__id NOT NULL,
    "natural_key" text CONSTRAINT nn_housing_application_category__natural_key NOT NULL,
    "source_label" varchar(256) CONSTRAINT nn_housing_application_category__source_label NOT NULL,
    "applicant_type" varchar(64) CONSTRAINT nn_housing_application_category__applicant_type NOT NULL,
    "supply_class" varchar(64) CONSTRAINT nn_housing_application_category__supply_class NOT NULL,
    "criteria_group" varchar(64) CONSTRAINT nn_housing_application_category__criteria_group NOT NULL,
    "apply_unit" varchar(64) CONSTRAINT nn_housing_application_category__apply_unit NOT NULL,
    "payload_json" jsonb CONSTRAINT nn_housing_application_category__payload_json NOT NULL,
    "source_apply_track_id" varchar(128) CONSTRAINT nn_housing_application_category__source_id NOT NULL,
    CONSTRAINT pk_housing_application_category PRIMARY KEY ("apply_track_id"),
    CONSTRAINT uq_housing_application_category__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_apply_track_id"),
    CONSTRAINT uq_housing_application_category__revision_scope UNIQUE ("notice_version_id", "rule_revision", "apply_track_id"),
    CONSTRAINT ck_housing_application_category__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_housing_application_category__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_housing_application_category__source_nonblank CHECK (btrim("source_apply_track_id") <> ''),
    CONSTRAINT ck_housing_application_category__payload_remainder CHECK (NOT (payload_json ?| ARRAY['applicant_type','apply_track_id','apply_unit','criteria_group','natural_key','notice_version_id','rule_revision','source_label','supply_class']::text[]))
);

COMMENT ON TABLE housing."housing_application_category" IS '신청 구분 — 한 공고 안에서 다른 자격·선정 기준을 적용하는 신청 구분을 저장한다. 신청자 유형·공급구분·기준 그룹·신청 단위를 보관하며 온라인·방문 같은 접수 방식과 구분한다. 테이블명은 용어사전의 Housing Application Category를 따르고 외부 계약 식별자 apply_track_id는 그대로 보존한다.';

COMMENT ON CONSTRAINT pk_housing_application_category ON housing."housing_application_category" IS '신청 구분의 저장 행을 내부 BIGINT apply_track_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_housing_application_category__source_revision ON housing."housing_application_category" IS 'notice_version_id, rule_revision, source_apply_track_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_housing_application_category__revision_scope ON housing."housing_application_category" IS 'notice_version_id, rule_revision, apply_track_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_housing_application_category__revision_range ON housing."housing_application_category" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_housing_application_category__payload_object ON housing."housing_application_category" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_housing_application_category__source_nonblank ON housing."housing_application_category" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_housing_application_category__payload_remainder ON housing."housing_application_category" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."housing_application_category"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."housing_application_category"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."housing_application_category"."apply_track_id" IS '신청 구분의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."housing_application_category"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."housing_application_category"."source_label" IS '공급기관 원문에 적힌 표시 명칭. 정규화한 코드와 함께 보존해 원문 표현을 확인할 수 있게 한다.';

COMMENT ON COLUMN housing."housing_application_category"."applicant_type" IS '청년·대학생·신혼부부·고령자 등 신청자 유형 코드. 용어사전의 Applicant Category이며 외부 계약 필드명 applicant_type을 보존한다.';

COMMENT ON COLUMN housing."housing_application_category"."supply_class" IS '일반공급·우선공급 등 공급구분 코드. 용어사전의 Supply Category이며 외부 계약 필드명 supply_class를 보존한다. 우선공급을 선정순위 1순위로 바꾸지 않는다.';

COMMENT ON COLUMN housing."housing_application_category"."criteria_group" IS '같은 자격·선정 기준을 적용받는 기준 그룹. 임대료만 다르다는 이유로 다른 그룹을 만들지 않으며 같은 추출 차수의 정의를 따른다.';

COMMENT ON COLUMN housing."housing_application_category"."apply_unit" IS '해당 신청 구분에서 선택하는 신청 단위의 구조 코드. 주택형·모집단위·개별 주택 등 원 계약 의미를 따르며 접수 방식이 아니다.';

COMMENT ON COLUMN housing."housing_application_category"."payload_json" IS '순위·선정방식 참조와 신청 가능 범위 등 apply_track 계약의 나머지 필드. 모든 참조는 같은 공고 버전·규칙 재생성 차수에서 해석한다.';

COMMENT ON COLUMN housing."housing_application_category"."source_apply_track_id" IS '신청 구분의 외부 추출 계약 식별값. 외부 JSON의 apply_track_id를 문자열 그대로 보존한다. 내부 apply_track_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."supply_allocation" (
    "notice_version_id" bigint CONSTRAINT nn_supply_allocation__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_supply_allocation__rule_revision NOT NULL,
    "supply_allocation_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_supply_allocation__id NOT NULL,
    "natural_key" text CONSTRAINT nn_supply_allocation__natural_key NOT NULL,
    "apply_track_id" bigint CONSTRAINT nn_supply_allocation__apply_track_id NOT NULL,
    "recruit_unit_id" bigint,
    "house_type" varchar(64) CONSTRAINT nn_supply_allocation__house_type NOT NULL,
    "units" integer CONSTRAINT nn_supply_allocation__units NOT NULL,
    "waitlist_units" integer,
    "payload_json" jsonb CONSTRAINT nn_supply_allocation__payload_json NOT NULL,
    "source_supply_allocation_id" varchar(128) CONSTRAINT nn_supply_allocation__source_id NOT NULL,
    CONSTRAINT pk_supply_allocation PRIMARY KEY ("supply_allocation_id"),
    CONSTRAINT uq_supply_allocation__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_supply_allocation_id"),
    CONSTRAINT ck_supply_allocation__units_positive CHECK (units > 0),
    CONSTRAINT ck_supply_allocation__waitlist_nonnegative CHECK (waitlist_units IS NULL OR waitlist_units >= 0),
    CONSTRAINT ck_supply_allocation__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_supply_allocation__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_supply_allocation__source_nonblank CHECK (btrim("source_supply_allocation_id") <> ''),
    CONSTRAINT ck_supply_allocation__payload_remainder CHECK (NOT (payload_json ?| ARRAY['apply_track_id','house_type','natural_key','notice_version_id','recruit_unit_id','rule_revision','supply_allocation_id','units','waitlist_units']::text[]))
);

COMMENT ON TABLE housing."supply_allocation" IS '공급 배정 — 신청 구분별로 모집단위·주택형 등에 배정된 공급 호수와 예비자 모집인원을 보관한다. 실제 신청할 수 있는 신청 대상을 판단할 때 사용한다. 원문의 0·대시는 계약 정책에 따라 행을 만들지 않으며 예비자 모집인원을 당장 공급할 주택 수로 합산하지 않는다.';

COMMENT ON CONSTRAINT pk_supply_allocation ON housing."supply_allocation" IS '공급 배정의 저장 행을 내부 BIGINT supply_allocation_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_supply_allocation__source_revision ON housing."supply_allocation" IS 'notice_version_id, rule_revision, source_supply_allocation_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_supply_allocation__units_positive ON housing."supply_allocation" IS '공급 호수·예비자 모집인원의 허용 수량 범위를 제한한다. 원문의 값 상태 해석은 적재 계층에서 수행한다.';

COMMENT ON CONSTRAINT ck_supply_allocation__waitlist_nonnegative ON housing."supply_allocation" IS '공급 호수·예비자 모집인원의 허용 수량 범위를 제한한다. 원문의 값 상태 해석은 적재 계층에서 수행한다.';

COMMENT ON CONSTRAINT ck_supply_allocation__revision_range ON housing."supply_allocation" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_supply_allocation__payload_object ON housing."supply_allocation" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_supply_allocation__source_nonblank ON housing."supply_allocation" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_supply_allocation__payload_remainder ON housing."supply_allocation" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."supply_allocation"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."supply_allocation"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."supply_allocation"."supply_allocation_id" IS '공급 배정의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."supply_allocation"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."supply_allocation"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."supply_allocation"."recruit_unit_id" IS '모집단위의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 단지·주택군·지역 등 모집단위를 참조한다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."supply_allocation"."house_type" IS '배정 대상 주택형의 원문 값. 예: 36A. 용어사전의 Unit Type이며 외부 필드명 house_type은 보존한다. 개별 주택 주소·동·호가 아니다.';

COMMENT ON COLUMN housing."supply_allocation"."units" IS '해당 공급 배정의 공급 호수. 양수만 저장하며 0·대시로 표시된 미공급 조합은 행을 만들지 않는다. 외부 계약 필드명 units를 보존한다.';

COMMENT ON COLUMN housing."supply_allocation"."waitlist_units" IS '해당 공급 배정의 예비자 모집인원. NULL은 원문 미확인 또는 해당 값 미제공이며 0명과 구별한다. 공급 호수에 더하지 않는다.';

COMMENT ON COLUMN housing."supply_allocation"."payload_json" IS '배정 범위·원문 표기·선정 관련 정보 등 supply_allocation 계약의 나머지 필드. 공급 호수와 예비자 모집인원의 해석 근거를 유지한다.';

COMMENT ON COLUMN housing."supply_allocation"."source_supply_allocation_id" IS '공급 배정의 외부 추출 계약 식별값. 외부 JSON의 supply_allocation_id를 문자열 그대로 보존한다. 내부 supply_allocation_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."assessment_rule" (
    "notice_version_id" bigint CONSTRAINT nn_assessment_rule__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_assessment_rule__rule_revision NOT NULL,
    "rule_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_assessment_rule__id NOT NULL,
    "natural_key" text CONSTRAINT nn_assessment_rule__natural_key NOT NULL,
    "apply_track_id" bigint,
    "validation_status" varchar(64) CONSTRAINT nn_assessment_rule__validation_status NOT NULL,
    "certainty" varchar(64) CONSTRAINT nn_assessment_rule__certainty NOT NULL,
    "condition_json" jsonb,
    "payload_json" jsonb CONSTRAINT nn_assessment_rule__payload_json NOT NULL,
    "source_rule_id" varchar(128) CONSTRAINT nn_assessment_rule__source_id NOT NULL,
    CONSTRAINT pk_assessment_rule PRIMARY KEY ("rule_id"),
    CONSTRAINT uq_assessment_rule__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_rule_id"),
    CONSTRAINT ck_assessment_rule__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_assessment_rule__condition_object CHECK (jsonb_typeof("condition_json") = 'object'),
    CONSTRAINT ck_assessment_rule__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_assessment_rule__source_nonblank CHECK (btrim("source_rule_id") <> ''),
    CONSTRAINT ck_assessment_rule__payload_remainder CHECK (NOT (payload_json ?| ARRAY['apply_track_id','certainty','condition','natural_key','notice_version_id','rule_id','rule_revision','validation_status']::text[])),
    CONSTRAINT ck_assessment_rule__validation_status_values CHECK (validation_status IN ('PASSED','UNRESOLVED')),
    CONSTRAINT ck_assessment_rule__certainty_values CHECK (certainty IN ('CONFIRMED','NEEDS_REVIEW'))
);

COMMENT ON TABLE housing."assessment_rule" IS '판정 규칙 — 자격 요건·선정순위·배점 항목 등 공고 조항을 엔진이 실행할 수 있도록 표현한 판정 규칙을 저장한다. 조건식, 규칙 확정도와 규칙 검증상태는 별개의 정보다. 확인이 필요한 조항을 회원의 입력 부족으로 바꾸지 않고 사유를 보존한다.';

COMMENT ON CONSTRAINT pk_assessment_rule ON housing."assessment_rule" IS '판정 규칙의 저장 행을 내부 BIGINT rule_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_assessment_rule__source_revision ON housing."assessment_rule" IS 'notice_version_id, rule_revision, source_rule_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_assessment_rule__revision_range ON housing."assessment_rule" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_assessment_rule__condition_object ON housing."assessment_rule" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_rule__payload_object ON housing."assessment_rule" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_rule__source_nonblank ON housing."assessment_rule" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_assessment_rule__payload_remainder ON housing."assessment_rule" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON CONSTRAINT ck_assessment_rule__validation_status_values ON housing."assessment_rule" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_assessment_rule__certainty_values ON housing."assessment_rule" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON COLUMN housing."assessment_rule"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."assessment_rule"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."assessment_rule"."rule_id" IS '판정 규칙의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."assessment_rule"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."assessment_rule"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."assessment_rule"."validation_status" IS '규칙 검증상태. PASSED 통과 또는 UNRESOLVED 판정불가이며 미해결 참조·원문 불확실 등 실제 사유는 payload_json에 보존한다.';

COMMENT ON COLUMN housing."assessment_rule"."certainty" IS '규칙 내용의 확정도. CONFIRMED 확정 또는 NEEDS_REVIEW 확인 필요이며 구조 검증 통과 여부와 별개의 축이다.';

COMMENT ON COLUMN housing."assessment_rule"."condition_json" IS '규칙 실행용 조건식 객체. NULL은 SELF_CHECK 등 원 계약에서 조건식을 두지 않는 표현을 사용한 경우로 한정하고 무조건 충족으로 해석하지 않는다.';

COMMENT ON COLUMN housing."assessment_rule"."payload_json" IS '규칙 종류·적용 범위·기준일·사유·값참조표·세대범위 참조 등 rule 계약의 나머지 필드. 미해결 이유를 일반 입력 부족으로 치환하지 않는다.';

COMMENT ON COLUMN housing."assessment_rule"."source_rule_id" IS '판정 규칙의 외부 추출 계약 식별값. 외부 JSON의 rule_id를 문자열 그대로 보존한다. 내부 rule_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."document_requirement" (
    "notice_version_id" bigint CONSTRAINT nn_document_requirement__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_document_requirement__rule_revision NOT NULL,
    "doc_requirement_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_document_requirement__id NOT NULL,
    "natural_key" text CONSTRAINT nn_document_requirement__natural_key NOT NULL,
    "apply_track_id" bigint,
    "name" varchar(256) CONSTRAINT nn_document_requirement__name NOT NULL,
    "stage" varchar(64) CONSTRAINT nn_document_requirement__stage NOT NULL,
    "required_if_json" jsonb,
    "supports_rule_ids_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_document_requirement__supports_rule_ids_json NOT NULL,
    "payload_json" jsonb CONSTRAINT nn_document_requirement__payload_json NOT NULL,
    "source_doc_requirement_id" varchar(128) CONSTRAINT nn_document_requirement__source_id NOT NULL,
    CONSTRAINT pk_document_requirement PRIMARY KEY ("doc_requirement_id"),
    CONSTRAINT uq_document_requirement__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_doc_requirement_id"),
    CONSTRAINT uq_document_requirement__revision_stage_scope UNIQUE ("notice_version_id", "rule_revision", "doc_requirement_id", "stage"),
    CONSTRAINT ck_document_requirement__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_document_requirement__stage_values CHECK (stage IN ('APPLY','REVIEW','CONTRACT','AFTER_HOUSING')),
    CONSTRAINT ck_document_requirement__required_if_object CHECK (jsonb_typeof("required_if_json") = 'object'),
    CONSTRAINT ck_document_requirement__supports_rule_ids_array CHECK (jsonb_typeof("supports_rule_ids_json") = 'array'),
    CONSTRAINT ck_document_requirement__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_document_requirement__source_nonblank CHECK (btrim("source_doc_requirement_id") <> ''),
    CONSTRAINT ck_document_requirement__payload_remainder CHECK (NOT (payload_json ?| ARRAY['apply_track_id','doc_requirement_id','name','natural_key','notice_version_id','required_if','rule_revision','stage','supports_rule_ids']::text[]))
);

COMMENT ON TABLE housing."document_requirement" IS '서류 요건 — 공고가 정한 서류 요건을 제출 단계·신청 구분·적용 대상 조건·발급 기준·획득 방법 및 증빙 대상 규칙과 함께 저장한다. 회원별 필요 서류는 이 요건을 선별해 만든다. 같은 서류명이라도 대상자·단계·발급 기준이 다르면 같은 준비 항목으로 간주하지 않는다.';

COMMENT ON CONSTRAINT pk_document_requirement ON housing."document_requirement" IS '서류 요건의 저장 행을 내부 BIGINT doc_requirement_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_document_requirement__source_revision ON housing."document_requirement" IS 'notice_version_id, rule_revision, source_doc_requirement_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_document_requirement__revision_stage_scope ON housing."document_requirement" IS 'notice_version_id, rule_revision, doc_requirement_id, stage 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_document_requirement__revision_range ON housing."document_requirement" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_document_requirement__stage_values ON housing."document_requirement" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_document_requirement__required_if_object ON housing."document_requirement" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_document_requirement__supports_rule_ids_array ON housing."document_requirement" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_document_requirement__payload_object ON housing."document_requirement" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_document_requirement__source_nonblank ON housing."document_requirement" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_document_requirement__payload_remainder ON housing."document_requirement" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."document_requirement"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."document_requirement"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."document_requirement"."doc_requirement_id" IS '서류 요건의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."document_requirement"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."document_requirement"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."document_requirement"."name" IS '서류 요건의 정규화 이름. 원문 표시명·공사 양식 정보는 payload_json에서 보존한다. 이름이 같은 요건을 단계·대상과 무관하게 합치지 않는다.';

COMMENT ON COLUMN housing."document_requirement"."stage" IS '서류 제출 단계. APPLY 신청, REVIEW 심사, CONTRACT 계약, AFTER_HOUSING 주택 확보 후를 구별한다. 실제 신청 상태와 동일한 축이 아니다.';

COMMENT ON COLUMN housing."document_requirement"."required_if_json" IS '해당 서류가 필요한지 선별하는 조건식 객체. NULL의 의미는 원 계약을 따르며 적재 검증 없이 모든 사람에게 필요하거나 불필요하다고 단정하지 않는다.';

COMMENT ON COLUMN housing."document_requirement"."supports_rule_ids_json" IS '이 서류가 증빙하는 판정 규칙 식별값의 배열. 같은 공고 버전·차수의 규칙을 참조하며 빈 배열이라고 모든 규칙을 증빙하는 것은 아니다. 이 배열의 값은 원 계약의 문자열 규칙 식별값이며 source_rule_id에 대응한다. 내부 BIGINT rule_id 배열로 혼용하지 않고 같은 버전·차수 안에서 검증한다.';

COMMENT ON COLUMN housing."document_requirement"."payload_json" IS '증빙 대상자·발급 기준·획득 방법·제출 방법·원문 표시명 등 document_requirement 계약의 나머지 필드. 발급 기준 사건과 기간을 함께 유지한다.';

COMMENT ON COLUMN housing."document_requirement"."source_doc_requirement_id" IS '서류 요건의 외부 추출 계약 식별값. 외부 JSON의 doc_requirement_id를 문자열 그대로 보존한다. 내부 doc_requirement_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."notice_schedule" (
    "notice_version_id" bigint CONSTRAINT nn_notice_schedule__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_notice_schedule__rule_revision NOT NULL,
    "schedule_item_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_schedule__id NOT NULL,
    "natural_key" text CONSTRAINT nn_notice_schedule__natural_key NOT NULL,
    "apply_track_id" bigint,
    "event" varchar(64) CONSTRAINT nn_notice_schedule__event NOT NULL,
    "date_status" varchar(64) CONSTRAINT nn_notice_schedule__date_status NOT NULL,
    "date_value" date,
    "time_value" time(0) without time zone,
    -- [AI] 기간의 끝. 접수 상태(접수 중·마감) 계산과 마감일 정렬·필터에 쓴다
    "end_date_value" date,
    "end_time_value" time(0) without time zone,
    "payload_json" jsonb CONSTRAINT nn_notice_schedule__payload_json NOT NULL,
    "source_schedule_item_id" varchar(128) CONSTRAINT nn_notice_schedule__source_id NOT NULL,
    CONSTRAINT pk_notice_schedule PRIMARY KEY ("schedule_item_id"),
    CONSTRAINT uq_notice_schedule__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_schedule_item_id"),
    CONSTRAINT uq_notice_schedule__revision_scope UNIQUE ("notice_version_id", "rule_revision", "schedule_item_id"),
    CONSTRAINT ck_notice_schedule__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_notice_schedule__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_notice_schedule__source_nonblank CHECK (btrim("source_schedule_item_id") <> ''),
    CONSTRAINT ck_notice_schedule__payload_remainder CHECK (NOT (payload_json ?| ARRAY['apply_track_id','date_status','date_value','end_date_value','end_time_value','ends_at','event','natural_key','notice_version_id','rule_revision','schedule_item_id','starts_at','time_value']::text[])),
    CONSTRAINT ck_notice_schedule__date_status_values CHECK (date_status IN ('FIXED','TBD','INDIVIDUAL_NOTICE')),
    CONSTRAINT ck_notice_schedule__uncertain_date_empty CHECK (date_status = 'FIXED' OR (date_value IS NULL AND time_value IS NULL AND end_date_value IS NULL AND end_time_value IS NULL)),
    CONSTRAINT ck_notice_schedule__time_requires_date CHECK (time_value IS NULL OR date_value IS NOT NULL),
    CONSTRAINT ck_notice_schedule__end_time_requires_date CHECK (end_time_value IS NULL OR end_date_value IS NOT NULL),
    CONSTRAINT ck_notice_schedule__end_not_before_start CHECK (date_value IS NULL OR end_date_value IS NULL OR end_date_value >= date_value)
);

COMMENT ON TABLE housing."notice_schedule" IS '공고 일정 — 공고가 안내한 접수·서류 제출·선정 발표·계약 등의 일정과 날짜 상태를 저장한다. 확정 날짜, 추후 공지와 개별 안내를 구별한다. 기간의 시작은 date_value·time_value, 끝은 end_date_value·end_time_value에 두고 상대 기한·원문 표현은 payload_json에 보존하며 예상 일정이 지났다고 회원의 실제 신청 상태를 바꾸지 않는다.';

COMMENT ON CONSTRAINT pk_notice_schedule ON housing."notice_schedule" IS '공고 일정의 저장 행을 내부 BIGINT schedule_item_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice_schedule__source_revision ON housing."notice_schedule" IS 'notice_version_id, rule_revision, source_schedule_item_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_notice_schedule__revision_scope ON housing."notice_schedule" IS 'notice_version_id, rule_revision, schedule_item_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice_schedule__revision_range ON housing."notice_schedule" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__payload_object ON housing."notice_schedule" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_schedule__source_nonblank ON housing."notice_schedule" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__payload_remainder ON housing."notice_schedule" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__date_status_values ON housing."notice_schedule" IS '미정 날짜에 임의의 확정 날짜·시각을 저장하거나 날짜 없이 시각만 저장하는 조합을 방지한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__uncertain_date_empty ON housing."notice_schedule" IS '미정 날짜에 임의의 확정 날짜·시각을 저장하거나 날짜 없이 시각만 저장하는 조합을 방지한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__time_requires_date ON housing."notice_schedule" IS '미정 날짜에 임의의 확정 날짜·시각을 저장하거나 날짜 없이 시각만 저장하는 조합을 방지한다.';

COMMENT ON COLUMN housing."notice_schedule"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_schedule"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."notice_schedule"."schedule_item_id" IS '공고 일정의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_schedule"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."notice_schedule"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_schedule"."event" IS '접수·서류 제출·선정 발표·계약 등 일정의 업무 사건 코드. 예정 사건과 회원이 실제 확인한 결과를 구별한다.';

COMMENT ON COLUMN housing."notice_schedule"."date_status" IS '날짜 상태. FIXED 확정, TBD 추후 공지, INDIVIDUAL_NOTICE 개별 안내를 구별한다. 미정 상태에는 임의의 날짜·시간을 저장하지 않는다.';

COMMENT ON COLUMN housing."notice_schedule"."date_value" IS '확정 날짜 또는 기간의 시작 날짜(계약의 starts_at). 끝만 있는 기간·상대 기한 등은 NULL일 수 있으므로 NULL을 곧 일정 부재로 해석하지 않는다.';

COMMENT ON COLUMN housing."notice_schedule"."time_value" IS '원문에 명시된 시각. NULL이면 시각 미기재이며 자정으로 보완하지 않는다. 시각이 있으면 date_value도 있어야 하며 기관 일정의 해석 타임존은 적재 정책에서 명시한다.';

COMMENT ON COLUMN housing."notice_schedule"."payload_json" IS '상대 기한, 적용 조건, 모집 구분, 원문 안내 등 schedule_item 계약의 나머지 필드. 날짜 상태와 모순되지 않도록 적재 계층에서 검증한다.';

COMMENT ON COLUMN housing."notice_schedule"."source_schedule_item_id" IS '공고 일정의 외부 추출 계약 식별값. 외부 JSON의 schedule_item_id를 문자열 그대로 보존한다. 내부 schedule_item_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

COMMENT ON CONSTRAINT ck_notice_schedule__end_time_requires_date ON housing."notice_schedule" IS '미정 날짜에 임의의 확정 날짜·시각을 저장하거나 날짜 없이 시각만 저장하는 조합을 방지한다.';

COMMENT ON CONSTRAINT ck_notice_schedule__end_not_before_start ON housing."notice_schedule" IS '기간의 끝 날짜가 시작 날짜보다 앞서지 않게 한다. 시각이 같은 날 역전되는 경우는 적재 계층에서 검증한다.';

COMMENT ON COLUMN housing."notice_schedule"."end_date_value" IS '기간의 끝 날짜(계약의 ends_at). 단일 날짜 일정이면 NULL이다. 접수 마감·서류 제출 마감 등 기한 표시와 접수 상태 계산에 쓴다.';

COMMENT ON COLUMN housing."notice_schedule"."end_time_value" IS '원문에 명시된 기간의 끝 시각. NULL이면 시각 미기재이며 자정이나 업무 종료 시각으로 보완하지 않는다. 시각이 있으면 end_date_value도 있어야 한다.';

CREATE TABLE housing."rental_terms" (
    "notice_version_id" bigint CONSTRAINT nn_rental_terms__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_rental_terms__rule_revision NOT NULL,
    "rent_condition_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_rental_terms__id NOT NULL,
    "natural_key" text CONSTRAINT nn_rental_terms__natural_key NOT NULL,
    "recruit_unit_id" bigint,
    "apply_track_id" bigint,
    "source_house_id" varchar(128),
    "applies_if_json" jsonb,
    "payload_json" jsonb CONSTRAINT nn_rental_terms__payload_json NOT NULL,
    "source_rent_condition_id" varchar(128) CONSTRAINT nn_rental_terms__source_id NOT NULL,
    CONSTRAINT pk_rental_terms PRIMARY KEY ("rent_condition_id"),
    CONSTRAINT uq_rental_terms__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_rent_condition_id"),
    CONSTRAINT ck_rental_terms__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_rental_terms__source_house_id_nonblank CHECK (btrim("source_house_id") <> ''),
    CONSTRAINT ck_rental_terms__applies_if_object CHECK (jsonb_typeof("applies_if_json") = 'object'),
    CONSTRAINT ck_rental_terms__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_rental_terms__source_nonblank CHECK (btrim("source_rent_condition_id") <> ''),
    CONSTRAINT ck_rental_terms__payload_remainder CHECK (NOT (payload_json ?| ARRAY['applies_if','apply_track_id','house_id','natural_key','notice_version_id','recruit_unit_id','rent_condition_id','rule_revision']::text[]))
);

COMMENT ON TABLE housing."rental_terms" IS '임대조건 — 모집단위·개별 주택·신청 구분 등에 적용되는 임대조건과 적용 대상 조건을 저장한다. 임대보증금·월임대료·전세지원 한도·입주자 부담금 및 보증금·임대료 전환의 의미와 값 상태를 외부 계약 구조대로 유지한다. 금액 미확인을 0원으로 대체하지 않는다.';

COMMENT ON CONSTRAINT pk_rental_terms ON housing."rental_terms" IS '임대조건의 저장 행을 내부 BIGINT rent_condition_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_rental_terms__source_revision ON housing."rental_terms" IS 'notice_version_id, rule_revision, source_rent_condition_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_rental_terms__revision_range ON housing."rental_terms" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_rental_terms__source_house_id_nonblank ON housing."rental_terms" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_rental_terms__applies_if_object ON housing."rental_terms" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_rental_terms__payload_object ON housing."rental_terms" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_rental_terms__source_nonblank ON housing."rental_terms" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_rental_terms__payload_remainder ON housing."rental_terms" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."rental_terms"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."rental_terms"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."rental_terms"."rent_condition_id" IS '임대조건의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."rental_terms"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."rental_terms"."recruit_unit_id" IS '모집단위의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 단지·주택군·지역 등 모집단위를 참조한다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."rental_terms"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."rental_terms"."source_house_id" IS '임대조건이 적용되는 개별 주택의 외부 식별값. NULL이면 개별 주택 한 곳으로 한정하지 않은 조건이다. 참조 대상은 같은 모집단위의 houses_json에 있어 앱·적재 계층에서 확인한다.';

COMMENT ON COLUMN housing."rental_terms"."applies_if_json" IS '이 임대조건 행의 적용 대상 조건식. NULL이면 조건식 미제공 의미를 원 계약으로 확인하며 다른 임대조건과 무조건 합산하지 않는다.';

COMMENT ON COLUMN housing."rental_terms"."payload_json" IS '임대보증금·월임대료·전세지원 한도·입주자 부담금·전환 기준 등 rent_condition 계약의 나머지 필드. 금액의 단위와 값 상태를 유지한다.';

COMMENT ON COLUMN housing."rental_terms"."source_rent_condition_id" IS '임대조건의 외부 추출 계약 식별값. 외부 JSON의 rent_condition_id를 문자열 그대로 보존한다. 내부 rent_condition_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."procedure_guidance" (
    "notice_version_id" bigint CONSTRAINT nn_procedure_guidance__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_procedure_guidance__rule_revision NOT NULL,
    "notice_action_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_procedure_guidance__id NOT NULL,
    "natural_key" text CONSTRAINT nn_procedure_guidance__natural_key NOT NULL,
    "apply_track_id" bigint,
    "apply_status" varchar(64) CONSTRAINT nn_procedure_guidance__apply_status NOT NULL,
    "deadline_schedule_item_id" bigint,
    "method_text" text,
    "payload_json" jsonb CONSTRAINT nn_procedure_guidance__payload_json NOT NULL,
    "source_notice_action_id" varchar(128) CONSTRAINT nn_procedure_guidance__source_id NOT NULL,
    "action_kind" varchar(64) CONSTRAINT nn_procedure_guidance__action_kind NOT NULL,
    "source_label" text CONSTRAINT nn_procedure_guidance__source_label NOT NULL,
    CONSTRAINT pk_procedure_guidance PRIMARY KEY ("notice_action_id"),
    CONSTRAINT uq_procedure_guidance__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_notice_action_id"),
    CONSTRAINT uq_procedure_guidance__revision_scope UNIQUE ("notice_version_id", "rule_revision", "notice_action_id"),
    CONSTRAINT ck_procedure_guidance__action_kind_values CHECK (action_kind IN ('DOC_SUBMIT','HOUSE_SELECT','CONTRACT_NOTICE','HOUSE_SEARCH','RIGHTS_ANALYSIS_REQUEST','MOVE_IN_WAIT_NOTICE','OTHER')),
    CONSTRAINT ck_procedure_guidance__source_label_nonblank CHECK (btrim(source_label) <> ''),
    CONSTRAINT ck_procedure_guidance__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_procedure_guidance__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_procedure_guidance__source_nonblank CHECK (btrim("source_notice_action_id") <> ''),
    CONSTRAINT ck_procedure_guidance__payload_remainder CHECK (NOT (payload_json ?| ARRAY['action_kind','apply_status','apply_track_id','deadline_schedule_item_id','method_text','natural_key','notice_action_id','notice_version_id','rule_revision','source_label']::text[]))
);

COMMENT ON TABLE housing."procedure_guidance" IS '절차 안내 — 공고가 정한 단계별 수행 사항의 적용 상태·기한·방법을 저장한다. 심사서류 제출, 주택 물색, 권리분석 요청, 계약 체결 등을 해당 회원의 준비사항으로 제공하는 출처다. 안내 자체와 회원이 완료한 사실은 구별한다.';

COMMENT ON CONSTRAINT pk_procedure_guidance ON housing."procedure_guidance" IS '절차 안내의 저장 행을 내부 BIGINT notice_action_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_procedure_guidance__source_revision ON housing."procedure_guidance" IS 'notice_version_id, rule_revision, source_notice_action_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT uq_procedure_guidance__revision_scope ON housing."procedure_guidance" IS 'notice_version_id, rule_revision, notice_action_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__action_kind_values ON housing."procedure_guidance" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__source_label_nonblank ON housing."procedure_guidance" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__revision_range ON housing."procedure_guidance" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__payload_object ON housing."procedure_guidance" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__source_nonblank ON housing."procedure_guidance" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_procedure_guidance__payload_remainder ON housing."procedure_guidance" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."procedure_guidance"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."procedure_guidance"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."procedure_guidance"."notice_action_id" IS '절차 안내의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."procedure_guidance"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."procedure_guidance"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."procedure_guidance"."apply_status" IS '이 안내가 적용되는 신청 상태 또는 진행 맥락의 원 계약 값. 회원의 실제 현재 신청 상태를 이 컬럼으로 갱신하지 않는다.';

COMMENT ON COLUMN housing."procedure_guidance"."deadline_schedule_item_id" IS '기한 근거가 되는 같은 차수의 공고 일정 식별값. NULL은 연결할 일정 객체가 없거나 원문 방식으로 안내하는 경우이며 가상의 기한을 만들지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."procedure_guidance"."method_text" IS '기관이 안내한 수행·제출 방법의 원문 또는 확인된 설명. NULL은 방법 미확인이며 앱이 기관 업무를 대신 수행한다는 의미가 아니다.';

COMMENT ON COLUMN housing."procedure_guidance"."payload_json" IS '수행 내용·적용 대상 조건·필요 서류·기한 표현 등 notice_action 계약의 나머지 필드. 회원별 완료 여부는 준비사항에서 관리한다.';

COMMENT ON COLUMN housing."procedure_guidance"."source_notice_action_id" IS '절차 안내의 외부 추출 계약 식별값. 외부 JSON의 notice_action_id를 문자열 그대로 보존한다. 내부 notice_action_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

COMMENT ON COLUMN housing."procedure_guidance"."action_kind" IS '절차 안내 종류. 외부 notice_action_kind 코드를 유지한다. DOC_SUBMIT의 완료는 준비 체크가 아니라 단계별 실제 제출 사실에서 계산한다.';

COMMENT ON COLUMN housing."procedure_guidance"."source_label" IS '공급기관 원문의 절차 표시 명칭. 개인 준비사항에 복사하지 않으며 공고 출처 항목의 표시 제목으로 읽는다.';

CREATE TABLE housing."multiple_housing_applications_restriction" (
    "notice_version_id" bigint CONSTRAINT nn_multiple_housing_applications_restriction__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_multiple_housing_applications_restriction__rule_revision NOT NULL,
    "duplicate_restriction_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_multiple_housing_applications_restriction__id NOT NULL,
    "natural_key" text CONSTRAINT nn_multiple_housing_applications_restriction__natural_key NOT NULL,
    "restriction_codes_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_multiple_housing_applications_restriction__restriction_codes NOT NULL,
    "same_type_supply_keys_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_multiple_housing_applications_restriction__same_type_keys NOT NULL,
    "compare_basis" varchar(64) CONSTRAINT nn_multiple_housing_applications_restriction__compare_basis NOT NULL,
    "payload_json" jsonb CONSTRAINT nn_multiple_housing_applications_restriction__payload_json NOT NULL,
    "source_duplicate_restriction_id" varchar(128) CONSTRAINT nn_multiple_housing_applications_restriction__source_id NOT NULL,
    CONSTRAINT pk_multiple_housing_applications_restriction PRIMARY KEY ("duplicate_restriction_id"),
    CONSTRAINT uq_multiple_housing_applications_restriction__source_revision UNIQUE ("notice_version_id", "rule_revision", "source_duplicate_restriction_id"),
    CONSTRAINT ck_multiple_housing_applications_restriction__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_multiple_housing_applications_restriction__codes_array CHECK (jsonb_typeof("restriction_codes_json") = 'array'),
    CONSTRAINT ck_multiple_housing_applications_restriction__same_types_array CHECK (jsonb_typeof("same_type_supply_keys_json") = 'array'),
    CONSTRAINT ck_multiple_housing_applications_restriction__payload_object CHECK (jsonb_typeof("payload_json") = 'object'),
    CONSTRAINT ck_multiple_housing_applications_restriction__source_nonblank CHECK (btrim("source_duplicate_restriction_id") <> ''),
    CONSTRAINT ck_multiple_housing_applications_restriction__payload_remainder CHECK (NOT (payload_json ?| ARRAY['compare_basis','duplicate_restriction_id','natural_key','notice_version_id','restriction_codes','rule_revision','same_type_supply_keys']::text[]))
);

COMMENT ON TABLE housing."multiple_housing_applications_restriction" IS '중복신청 제한 — 공고의 중복신청 제한 및 기존 지위에 영향을 주는 규정을 저장한다. 현재 신청 제한과 향후 선정·계약 지위 영향을 대조할 때 사용하며 자격 판정의 종합 결과와 합치지 않는다. 동일 유형의 범위는 해당 조항을 따르고 공급유형명 하나가 같다는 이유로 확대하지 않는다.';

COMMENT ON CONSTRAINT pk_multiple_housing_applications_restriction ON housing."multiple_housing_applications_restriction" IS '중복신청 제한의 저장 행을 내부 BIGINT duplicate_restriction_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_multiple_housing_applications_restriction__source_revision ON housing."multiple_housing_applications_restriction" IS 'notice_version_id, rule_revision, source_duplicate_restriction_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__revision_range ON housing."multiple_housing_applications_restriction" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__codes_array ON housing."multiple_housing_applications_restriction" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__same_types_array ON housing."multiple_housing_applications_restriction" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__payload_object ON housing."multiple_housing_applications_restriction" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__source_nonblank ON housing."multiple_housing_applications_restriction" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_multiple_housing_applications_restriction__payload_remainder ON housing."multiple_housing_applications_restriction" IS '일반 컬럼으로 분리한 계약 필드를 payload_json에 다시 저장하지 못하게 한다. 나머지 계약 필드만 보존한다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."duplicate_restriction_id" IS '중복신청 제한의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."natural_key" IS '원문이 바뀌거나 규칙을 다시 추출해도 같은 업무 대상을 비교할 때 사용하는 정규화 키. 객체 식별자와 다르며 이 키만으로 서류 준비 완료를 승계하지 않는다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."restriction_codes_json" IS '신청·서류 제출·예비입주자·계약 등 제한 조항이 대조하는 사실 코드의 배열. 서로 다른 제한을 하나의 자격 미충족 값으로 합치지 않는다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."same_type_supply_keys_json" IS '해당 제한 조항이 동일 유형으로 다루는 공급 유형 키 배열. 외부 계약의 same_type_product_keys에 대응하며 조항이 정한 비교 범위를 유지한다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."compare_basis" IS '중복신청 대조의 기준·범위를 나타내는 원 계약 코드. 법정 유형·공급 유형·세대 등 다른 비교 축을 임의로 동일하게 취급하지 않는다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."payload_json" IS '제한 범위·기간·기존 지위 영향·원문 문구 등 duplicate_restriction 계약의 나머지 필드. 실제 신청 사실과 함께 읽어 안내한다.';

COMMENT ON COLUMN housing."multiple_housing_applications_restriction"."source_duplicate_restriction_id" IS '중복신청 제한의 외부 추출 계약 식별값. 외부 JSON의 duplicate_restriction_id를 문자열 그대로 보존한다. 내부 duplicate_restriction_id와 별개이며 같은 notice_version_id, rule_revision 범위에서 유일하다. 공개·참조 후 다른 객체로 재지정하지 않는다.';

CREATE TABLE housing."evidence_link" (
    "evidence_link_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_evidence_link__id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_evidence_link__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_evidence_link__rule_revision NOT NULL,
    "owner_kind" varchar(64) CONSTRAINT nn_evidence_link__owner_kind NOT NULL,
    "source_owner_id" varchar(128) CONSTRAINT nn_evidence_link__source_owner_id NOT NULL,
    "clause_id" bigint CONSTRAINT nn_evidence_link__clause_id NOT NULL,
    "role" varchar(64) CONSTRAINT nn_evidence_link__role NOT NULL,
    CONSTRAINT pk_evidence_link PRIMARY KEY ("evidence_link_id"),
    CONSTRAINT uq_evidence_link__owner_clause_role UNIQUE ("notice_version_id", "rule_revision", "owner_kind", "source_owner_id", "clause_id", "role"),
    CONSTRAINT ck_evidence_link__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_evidence_link__source_owner_id_nonblank CHECK (btrim("source_owner_id") <> '')
);

COMMENT ON TABLE housing."evidence_link" IS '추출 객체와 원문 근거 연결 — 추출 객체와 원문 근거의 연결을 보관한다. evidence_link_id는 내부 BIGINT PK이며 중복 연결은 버전·차수·객체 종류·외부 객체 식별값·조항·역할의 업무 UNIQUE로 막는다. source_owner_id는 다형 추출 객체의 원 계약 식별값으로 관계형 FK가 아니다. 공개 전에 같은 차수의 해당 객체 존재를 검증한다.';

COMMENT ON CONSTRAINT pk_evidence_link ON housing."evidence_link" IS '추출 객체와 원문 근거 연결의 저장 행을 내부 BIGINT evidence_link_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_evidence_link__owner_clause_role ON housing."evidence_link" IS 'notice_version_id, rule_revision, owner_kind, source_owner_id, clause_id, role 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_evidence_link__revision_range ON housing."evidence_link" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_evidence_link__source_owner_id_nonblank ON housing."evidence_link" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON COLUMN housing."evidence_link"."evidence_link_id" IS '추출 객체와 원문 근거 연결의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."evidence_link"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."evidence_link"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."evidence_link"."owner_kind" IS '근거를 사용하는 추출 객체의 종류. 규칙·서류 요건·임대조건 등 외부 계약의 분류를 사용하며 종류별 존재 검증은 적재 계층의 책임이다.';

COMMENT ON COLUMN housing."evidence_link"."source_owner_id" IS '근거를 사용하는 추출 객체의 원 계약 문자열 식별값. owner_kind와 내부 공고 버전·차수로 해당 객체의 source_ 컬럼을 조회해 존재를 확인한다. 여러 객체 종류를 가리키므로 단일 관계형 FK가 아니며 evidence_link_id BIGINT PK와 구별한다.';

COMMENT ON COLUMN housing."evidence_link"."clause_id" IS '연결할 원문 근거의 조항 식별값. 같은 공고 버전에 속해야 하지만 조항의 최초 생성 차수는 연결 차수보다 이전일 수 있다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."evidence_link"."role" IS '근거 연결 역할. CONDITION 조건, THRESHOLD 기준값, EXCEPTION 예외, REFERENCE 참조 등 원 계약의 값을 사용한다.';

CREATE TABLE housing."notice_specific_response" (
    "notice_specific_response_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_notice_specific_response__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_notice_specific_response__member_id NOT NULL,
    "notice_id" bigint CONSTRAINT nn_notice_specific_response__notice_id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_notice_specific_response__notice_version_id NOT NULL,
    "rule_revision" integer,
    "apply_track_id" bigint,
    "selected_target_json" jsonb,
    "selected_score_rule_ids_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_notice_specific_response__selected_score_rule_ids_json NOT NULL,
    "answers_json" jsonb CONSTRAINT nn_notice_specific_response__answers_json NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_notice_specific_response__updated_at NOT NULL,
    CONSTRAINT pk_notice_specific_response PRIMARY KEY ("notice_specific_response_id"),
    CONSTRAINT uq_notice_specific_response__member_notice UNIQUE ("member_id", "notice_id"),
    CONSTRAINT ck_notice_specific_response__category_requires_revision CHECK (apply_track_id IS NULL OR rule_revision IS NOT NULL),
    CONSTRAINT ck_notice_specific_response__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_notice_specific_response__selected_target_object CHECK (jsonb_typeof("selected_target_json") = 'object'),
    CONSTRAINT ck_notice_specific_response__selected_score_rule_ids_array CHECK (jsonb_typeof("selected_score_rule_ids_json") = 'array'),
    CONSTRAINT ck_notice_specific_response__answers_object CHECK (jsonb_typeof("answers_json") = 'object'),
    CONSTRAINT ck_notice_specific_response__revision_requires_version CHECK (rule_revision IS NULL OR notice_version_id IS NOT NULL)
);

COMMENT ON TABLE housing."notice_specific_response" IS '공고별 응답 — 회원이 해당 공고에서 검토하려고 선택한 신청 구분·신청 대상·배점 항목과 공고 한정 질문의 답변을 하나의 현재 응답 묶음으로 저장한다. 여러 공고에서 재사용할 개인 조건은 프로필에 저장한다. 실제 신청 구분은 신청 기록에 따로 남기므로 현재 응답을 바꿔도 과거 실제 신청 내용을 자동 변경하지 않는다.';

COMMENT ON CONSTRAINT pk_notice_specific_response ON housing."notice_specific_response" IS '공고별 응답의 저장 행을 내부 BIGINT notice_specific_response_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_notice_specific_response__member_notice ON housing."notice_specific_response" IS 'member_id, notice_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__category_requires_revision ON housing."notice_specific_response" IS '규칙 재생성 차수·신청 구분 참조를 사용할 때 필요한 상위 공고 버전·차수도 함께 지정하도록 한다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__revision_range ON housing."notice_specific_response" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__selected_target_object ON housing."notice_specific_response" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__selected_score_rule_ids_array ON housing."notice_specific_response" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__answers_object ON housing."notice_specific_response" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_notice_specific_response__revision_requires_version ON housing."notice_specific_response" IS '규칙 재생성 차수·신청 구분 참조를 사용할 때 필요한 상위 공고 버전·차수도 함께 지정하도록 한다.';

COMMENT ON COLUMN housing."notice_specific_response"."notice_specific_response_id" IS '공고별 응답의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."notice_specific_response"."member_id" IS '소유 회원의 BIGINT 식별자. 회원 계정과 개인 데이터를 연결하는 참조이며 로그인 공급자의 사용자 번호와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_specific_response"."notice_id" IS '같은 모집의 최초·정정공고를 묶는 공고 식별값. 원천 기관 게시글 식별값이나 공고 버전 식별값와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_specific_response"."notice_version_id" IS '현재 응답을 입력·확인한 기준 공고 버전 식별값. 공고 정정 뒤 선택값이 여전히 유효한지는 새 버전 기준으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_specific_response"."rule_revision" IS '현재 응답이 참조하는 규칙 재생성 차수. NULL은 분석 결과와 연결하지 않은 상태다. 신청 구분 식별값을 넣었다면 같은 차수의 존재를 확인해야 한다.';

COMMENT ON COLUMN housing."notice_specific_response"."apply_track_id" IS '신청 구분의 내부 BIGINT 식별자. 같은 공고 버전·규칙 재생성 차수의 신청 구분을 참조한다. 신청 경로나 앱의 화면 이동 경로를 뜻하지 않는다. NULL이면 이 객체를 특정 신청 구분·모집단위 하나로 한정하지 않은 경우이며 적용 범위는 원 계약으로 확인한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."notice_specific_response"."selected_target_json" IS '현재 검토하려고 선택한 신청 대상의 객체. 주택형·모집단위·개별 주택 등을 원 계약 구조로 표현한다. NULL은 아직 대상을 선택하지 않았음을 뜻한다.';

COMMENT ON COLUMN housing."notice_specific_response"."selected_score_rule_ids_json" IS '회원이 받을 것으로 선택한 배점 항목의 규칙 식별값 배열. 자동 확정한 가점이나 실제 신청 시 제출한 가점으로 간주하지 않는다. 이 배열의 값은 원 계약의 문자열 규칙 식별값이며 source_rule_id에 대응한다. 내부 BIGINT rule_id 배열로 혼용하지 않고 같은 버전·차수 안에서 검증한다.';

COMMENT ON COLUMN housing."notice_specific_response"."answers_json" IS '해당 공고 한정 질문과 본인확인 질문의 응답 객체. 질문 식별값·응답 상태·값을 구별하며 공통 재사용 사실은 프로필에 저장한다.';

COMMENT ON COLUMN housing."notice_specific_response"."updated_at" IS '서비스가 해당 행을 마지막으로 수정한 시각. UPDATE 트리거가 갱신하며 개인 사실의 정보 적용 시점과 구별한다.';

CREATE TABLE housing."assessment_record" (
    "assessment_record_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_assessment_record__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_assessment_record__member_id NOT NULL,
    "notice_id" bigint CONSTRAINT nn_assessment_record__notice_id NOT NULL,
    "notice_version_id" bigint CONSTRAINT nn_assessment_record__notice_version_id NOT NULL,
    "rule_revision" integer CONSTRAINT nn_assessment_record__rule_revision NOT NULL,
    "input_version" bigint DEFAULT 0 CONSTRAINT nn_assessment_record__input_version NOT NULL,
    "assessment_context_json" jsonb CONSTRAINT nn_assessment_record__assessment_context_json NOT NULL,
    "assessment_input_json" jsonb CONSTRAINT nn_assessment_record__assessment_input_json NOT NULL,
    "condition_assessment_results_json" jsonb CONSTRAINT nn_assessment_record__condition_assessment_results_json NOT NULL,
    "overall_result" varchar(64) CONSTRAINT nn_assessment_record__overall_result NOT NULL,
    "rank_results_json" jsonb CONSTRAINT nn_assessment_record__rank_results_json NOT NULL,
    "score_results_json" jsonb CONSTRAINT nn_assessment_record__score_results_json NOT NULL,
    "engine_version" varchar(64) CONSTRAINT nn_assessment_record__engine_version NOT NULL,
    "engine_schema_version" varchar(64) CONSTRAINT nn_assessment_record__engine_schema_version NOT NULL,
    "reuse_key" varchar(64) CONSTRAINT nn_assessment_record__reuse_key NOT NULL,
    "assessed_at" timestamptz(6) CONSTRAINT nn_assessment_record__assessed_at NOT NULL,
    "assessed_on_kst" date GENERATED ALWAYS AS (((assessed_at AT TIME ZONE 'Asia/Seoul')::date)) STORED CONSTRAINT nn_assessment_record__assessed_on_kst NOT NULL,
    CONSTRAINT pk_assessment_record PRIMARY KEY ("assessment_record_id"),
    CONSTRAINT ck_assessment_record__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_assessment_record__input_version_range CHECK ("input_version" >= 0),
    CONSTRAINT ck_assessment_record__assessment_context_object CHECK (jsonb_typeof("assessment_context_json") = 'object'),
    CONSTRAINT ck_assessment_record__assessment_input_object CHECK (jsonb_typeof("assessment_input_json") = 'object'),
    CONSTRAINT ck_assessment_record__condition_assessment_results_array CHECK (jsonb_typeof("condition_assessment_results_json") = 'array'),
    CONSTRAINT ck_assessment_record__rank_results_array CHECK (jsonb_typeof("rank_results_json") = 'array'),
    CONSTRAINT ck_assessment_record__score_results_array CHECK (jsonb_typeof("score_results_json") = 'array'),
    CONSTRAINT ck_assessment_record__overall_result_values CHECK (overall_result IN ('ELIGIBLE','INELIGIBLE','NEEDS_INPUT','NEEDS_REVIEW')),
    CONSTRAINT ck_assessment_record__reuse_key_sha256 CHECK (reuse_key ~ '^[0-9a-f]{64}$')
);

COMMENT ON TABLE housing."assessment_record" IS '판정 기록 — 특정 실행의 판정 입력 정보, 조건 판정 결과, 종합 결과와 예상 순위·예상 가점을 적용 공고 버전·규칙 재생성 차수·입력 버전·엔진 버전과 함께 보존한다. 저장 후 UPDATE를 막고 새 실행은 새 기록으로 추가한다. 실행 시 소비한 신청 사실은 입력 JSON에 포함하되 신청 기록의 현재 값으로 과거 결과를 재구성하지 않는다.';

COMMENT ON CONSTRAINT pk_assessment_record ON housing."assessment_record" IS '판정 기록의 저장 행을 내부 BIGINT assessment_record_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT ck_assessment_record__revision_range ON housing."assessment_record" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_assessment_record__input_version_range ON housing."assessment_record" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_assessment_record__assessment_context_object ON housing."assessment_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_record__assessment_input_object ON housing."assessment_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_record__condition_assessment_results_array ON housing."assessment_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_record__rank_results_array ON housing."assessment_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_record__score_results_array ON housing."assessment_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_assessment_record__overall_result_values ON housing."assessment_record" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_assessment_record__reuse_key_sha256 ON housing."assessment_record" IS '재사용 키를 제안한 SHA-256 소문자 64자리 형식으로 제한한다. 내용의 정규화 정확성까지 보장하지는 않는다.';

COMMENT ON COLUMN housing."assessment_record"."assessment_record_id" IS '판정 기록의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."assessment_record"."member_id" IS '소유 회원의 BIGINT 식별자. 회원 계정과 개인 데이터를 연결하는 참조이며 로그인 공급자의 사용자 번호와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."assessment_record"."notice_id" IS '같은 모집의 최초·정정공고를 묶는 공고 식별값. 원천 기관 게시글 식별값이나 공고 버전 식별값와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."assessment_record"."notice_version_id" IS '적용 공고 버전 식별값. 이 값과 규칙 재생성 차수를 함께 사용해 해당 판정·안내에 적용한 원문과 규칙을 특정한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."assessment_record"."rule_revision" IS '해당 공고 버전에서 규칙을 재생성한 차수. 최초는 0이며 같은 원문을 재추출할 때 증가한다. 정정 순서인 version_no와 다르다.';

COMMENT ON COLUMN housing."assessment_record"."input_version" IS '판정에 실제 사용한 회원 입력 버전. 현재 회원 버전과 다르면 최신 결과로 재사용하지 않으며 과거 기록의 값은 유지한다.';

COMMENT ON COLUMN housing."assessment_record"."assessment_context_json" IS '선택한 신청 구분·신청 대상·판정 기준일·대상 기간 등 실행 맥락의 객체. 규칙별 기준일이 다를 수 있으므로 하나의 실행일로 대체하지 않는다.';

COMMENT ON COLUMN housing."assessment_record"."assessment_input_json" IS '판정에 실제 소비한 개인 조건·공고별 응답·신청 사실과 값 상태의 객체. 현재 프로필 링크만 저장하지 않고 당시 사용한 값을 별도로 보존한다.';

COMMENT ON COLUMN housing."assessment_record"."condition_assessment_results_json" IS '조건 판정 결과의 배열. 각 규칙의 충족·미충족·정보 입력 필요·확인 필요·해당 없음과 판정 사유·적용 값을 보존한다. 종합 결과와 구별한다.';

COMMENT ON COLUMN housing."assessment_record"."overall_result" IS '신청 구분의 종합 결과. ELIGIBLE 지원 가능, INELIGIBLE 지원 불가, NEEDS_INPUT 정보 입력 필요, NEEDS_REVIEW 확인 필요를 사용한다. 실제 선정이나 당첨 확률이 아니다.';

COMMENT ON COLUMN housing."assessment_record"."rank_results_json" IS '신청 구분별 예상 순위와 산정 사유의 배열. 1순위·2순위 등의 우선 구분이며 예비입주자 대기 명단의 예비순번이 아니다.';

COMMENT ON COLUMN housing."assessment_record"."score_results_json" IS '배점 항목별 예상 가점과 산정 사유의 배열. 회원의 선택과 증빙 조건을 반영하며 기관이 확정한 심사 점수로 표시하지 않는다.';

COMMENT ON COLUMN housing."assessment_record"."engine_version" IS '이 판정을 계산한 엔진 구현 버전. 엔진 변경으로 계산 의미가 달라지면 과거 결과의 재사용 가능성을 다시 검증한다.';

COMMENT ON COLUMN housing."assessment_record"."engine_schema_version" IS '이 실행의 입력·결과 및 규칙 해석에 사용한 엔진 스키마 버전. 공고의 추출 스키마 버전과 각각 기록해 호환성을 확인한다.';

COMMENT ON COLUMN housing."assessment_record"."reuse_key" IS '입력 버전·공고 버전·규칙 재생성 차수·선택 맥락·엔진 등 정규화한 재사용 맥락의 SHA-256 소문자 64자리 제안값. 유일키가 아니며 원래 비교 항목과 시간 유효성도 함께 확인한다.';

COMMENT ON COLUMN housing."assessment_record"."assessed_at" IS '엔진이 실제 판정을 실행한 판정 시각. 과거 소득이나 과거 기준일을 오늘 판정할 수 있으므로 판정 기준일·대상 기간과 구별한다.';

COMMENT ON COLUMN housing."assessment_record"."assessed_on_kst" IS '판정 시각을 Asia/Seoul 기준 날짜로 변환한 생성 컬럼. 직접 입력하지 않는다. 신청일 기준 규칙의 당일 재사용 확인에 쓰며 공고 기준일을 대신하지 않는다.';

CREATE TABLE housing."housing_application_record" (
    "housing_application_record_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_housing_application_record__id NOT NULL,
    "member_id" bigint CONSTRAINT nn_housing_application_record__member_id NOT NULL,
    "registration_kind" varchar(64) CONSTRAINT nn_housing_application_record__registration_kind NOT NULL,
    "notice_id" bigint,
    "notice_version_id" bigint,
    "rule_revision" integer,
    "apply_track_id" bigint,
    "actual_target_json" jsonb,
    "manual_notice_name" text,
    "manual_metadata_json" jsonb,
    "current_status" varchar(64) CONSTRAINT nn_housing_application_record__current_status NOT NULL,
    "termination_reason" varchar(64),
    "selection_facts_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_housing_application_record__selection_facts_json NOT NULL,
    "contract_facts_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_housing_application_record__contract_facts_json NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_housing_application_record__created_at NOT NULL,
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_housing_application_record__updated_at NOT NULL,
    CONSTRAINT pk_housing_application_record PRIMARY KEY ("housing_application_record_id"),
    CONSTRAINT uq_housing_application_record__application_notice_scope UNIQUE ("housing_application_record_id", "notice_id"),
    CONSTRAINT ck_housing_application_record__registration_fields CHECK ((registration_kind = 'LINKED' AND notice_id IS NOT NULL AND notice_version_id IS NOT NULL) OR (registration_kind = 'MANUAL' AND notice_id IS NULL AND notice_version_id IS NULL AND rule_revision IS NULL AND apply_track_id IS NULL AND manual_notice_name IS NOT NULL)),
    CONSTRAINT ck_housing_application_record__category_requires_revision CHECK (apply_track_id IS NULL OR rule_revision IS NOT NULL),
    CONSTRAINT ck_housing_application_record__revision_range CHECK ("rule_revision" >= 0),
    CONSTRAINT ck_housing_application_record__actual_target_object CHECK (jsonb_typeof("actual_target_json") = 'object'),
    CONSTRAINT ck_housing_application_record__manual_metadata_object CHECK (jsonb_typeof("manual_metadata_json") = 'object'),
    CONSTRAINT ck_housing_application_record__selection_facts_array CHECK (jsonb_typeof("selection_facts_json") = 'array'),
    CONSTRAINT ck_housing_application_record__contract_facts_array CHECK (jsonb_typeof("contract_facts_json") = 'array'),
    CONSTRAINT ck_housing_application_record__current_status_values CHECK (current_status IN ('SUBMITTED','DOCUMENT_TARGET','SELECTED','RESERVE','HOUSING_SELECTED','AWAITING_OCCUPANCY','CONTRACTED','CLOSED','UNKNOWN')),
    CONSTRAINT ck_housing_application_record__closed_reason CHECK ((current_status = 'CLOSED' AND termination_reason IS NOT NULL AND termination_reason IN ('NOT_SELECTED','WITHDRAWN','OTHER')) OR (current_status <> 'CLOSED' AND termination_reason IS NULL)),
    CONSTRAINT ck_housing_application_record__manual_name_nonblank CHECK (registration_kind <> 'MANUAL' OR btrim(manual_notice_name) <> ''),
    CONSTRAINT ck_housing_application_record__revision_requires_version CHECK (rule_revision IS NULL OR notice_version_id IS NOT NULL)
);

COMMENT ON TABLE housing."housing_application_record" IS '신청 기록 — 회원이 실제 공급기관에 신청했다고 기록한 신청 구분·신청 대상·진행 상태와 선정·계약 사실을 저장한다. 앱 공고를 선택해 등록하는 방식과 앱에 없는 공고를 직접 입력하는 방식을 구별한다. 공급기관 접수와 자동 동기화되지 않으며 동일 공고의 여러 실제 신청 기록을 허용한다.';

COMMENT ON CONSTRAINT pk_housing_application_record ON housing."housing_application_record" IS '신청 기록의 저장 행을 내부 BIGINT housing_application_record_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_housing_application_record__application_notice_scope ON housing."housing_application_record" IS 'housing_application_record_id, notice_id 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_housing_application_record__registration_fields ON housing."housing_application_record" IS '앱 공고 선택과 직접 입력의 필수 값·공고 참조 조합이 섞이지 않도록 제한한다.';

COMMENT ON CONSTRAINT ck_housing_application_record__category_requires_revision ON housing."housing_application_record" IS '규칙 재생성 차수·신청 구분 참조를 사용할 때 필요한 상위 공고 버전·차수도 함께 지정하도록 한다.';

COMMENT ON CONSTRAINT ck_housing_application_record__revision_range ON housing."housing_application_record" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_housing_application_record__actual_target_object ON housing."housing_application_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_housing_application_record__manual_metadata_object ON housing."housing_application_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_housing_application_record__selection_facts_array ON housing."housing_application_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_housing_application_record__contract_facts_array ON housing."housing_application_record" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_housing_application_record__current_status_values ON housing."housing_application_record" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_housing_application_record__closed_reason ON housing."housing_application_record" IS '종료 상태에는 종료 사유를 필수로 두고 다른 상태에는 종료 사유를 두지 않는다.';

COMMENT ON CONSTRAINT ck_housing_application_record__manual_name_nonblank ON housing."housing_application_record" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_housing_application_record__revision_requires_version ON housing."housing_application_record" IS '규칙 재생성 차수·신청 구분 참조를 사용할 때 필요한 상위 공고 버전·차수도 함께 지정하도록 한다.';

COMMENT ON COLUMN housing."housing_application_record"."housing_application_record_id" IS '신청 기록의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."housing_application_record"."member_id" IS '소유 회원의 BIGINT 식별자. 회원 계정과 개인 데이터를 연결하는 참조이며 로그인 공급자의 사용자 번호와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."housing_application_record"."registration_kind" IS '신청 기록 등록 방식의 제안 코드. LINKED는 앱 공고 선택, MANUAL은 앱에 없는 공고 직접 입력이다. 실제 기관의 접수 방식과 구별한다.';

COMMENT ON COLUMN housing."housing_application_record"."notice_id" IS '앱 공고를 선택한 신청이면 연결할 공고 식별값. 직접 입력 신청이면 NULL이며 향후 수집된 유사 공고와 자동 연결하지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."housing_application_record"."notice_version_id" IS '신청을 등록할 때 기준으로 삼은 공고 버전 식별값. 직접 입력이면 NULL이다. 최신 정정 버전이 생겨도 이 기준을 임의로 덮어쓰지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."housing_application_record"."rule_revision" IS '등록 기준 규칙 재생성 차수. 직접 입력 또는 아직 공고 분석 전이면 NULL일 수 있다. 실제 신청 구분을 연결하면 같은 버전·차수를 따른다.';

COMMENT ON COLUMN housing."housing_application_record"."apply_track_id" IS '회원이 실제 사용했다고 기록한 실제 신청 구분의 내부 BIGINT 식별자. 아직 확인하지 않았거나 직접 입력인 경우 NULL이다. 현재 검토용 선택한 신청 구분과 달라도 자동 교체하지 않는다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."housing_application_record"."actual_target_json" IS '회원이 실제 신청했다고 기록한 신청 대상의 객체. NULL은 실제 신청 대상을 확인·기록하지 않은 상태다. 현재 공고별 응답의 선택값을 계속 참조하지 않는다.';

COMMENT ON COLUMN housing."housing_application_record"."manual_notice_name" IS '직접 입력 신청의 필수 공고명. 앱 공고를 선택한 기록은 NULL이며 제목만 같다는 이유로 자동 연결하지 않는다.';

COMMENT ON COLUMN housing."housing_application_record"."manual_metadata_json" IS '직접 입력 신청의 선택 정보 객체. 공급기관·원문 링크·기획에서 허용한 첨부 메타데이터 등을 저장할 수 있다. NULL은 추가 정보 미입력이며 제출서류 원본 수집 기능을 추가하는 의미가 아니다.';

COMMENT ON COLUMN housing."housing_application_record"."current_status" IS '회원이 확인·기록한 현재 신청 상태. 날짜 경과나 준비 완료만으로 바꾸지 않으며 UNKNOWN은 현재 상태 모름을 뜻한다. 선정 사실과 계약 사실은 별도 배열에도 보존한다.';

COMMENT ON COLUMN housing."housing_application_record"."termination_reason" IS '종료 사유의 제안 코드. CLOSED이면 필수, 그 외 상태에서는 NULL이다. 미선정·취소 또는 포기·그 외 종료를 구별하며 과거 선정·계약 사실을 지우지 않는다.';

COMMENT ON COLUMN housing."housing_application_record"."selection_facts_json" IS '회원이 기록한 선정·예비입주자·입주대상자 등 사실의 배열. 현재 상태가 종료되어도 과거 사실을 보존하며 오입력 정정과 실제 지위 변동을 구별해야 한다.';

COMMENT ON COLUMN housing."housing_application_record"."contract_facts_json" IS '회원이 기록한 계약 관련 사실의 배열. 실제 계약 여부와 확인한 날짜·맥락을 보존하며 계약 체결기간이 지났다는 이유로 자동 추가하지 않는다.';

COMMENT ON COLUMN housing."housing_application_record"."created_at" IS '서비스가 해당 행을 최초 저장한 시각. 실제 신청일·사실 발생일·공고일을 이 시각으로 대신하지 않는다.';

COMMENT ON COLUMN housing."housing_application_record"."updated_at" IS '서비스가 해당 행을 마지막으로 수정한 시각. UPDATE 트리거가 갱신하며 개인 사실의 정보 적용 시점과 구별한다.';

CREATE TABLE housing."preparation_item" (
    "preparation_item_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_preparation_item__id NOT NULL,
    "housing_application_record_id" bigint CONSTRAINT nn_preparation_item__housing_application_record_id NOT NULL,
    "item_kind" varchar(64) CONSTRAINT nn_preparation_item__item_kind NOT NULL,
    "notice_id" bigint,
    "notice_version_id" bigint,
    "rule_revision" integer,
    "doc_requirement_id" bigint,
    "notice_action_id" bigint,
    "stage" varchar(64),
    "target_key" varchar(256),
    "preparation_state" varchar(64),
    "issued_on" date,
    "needs_reconfirmation" boolean DEFAULT false CONSTRAINT nn_preparation_item__needs_reconfirmation NOT NULL,
    "title" text,
    "due_date" date,
    "due_time" time(0) without time zone,
    "is_completed" boolean,
    "is_current" boolean DEFAULT true CONSTRAINT nn_preparation_item__is_current NOT NULL,
    "requirement_source_key" varchar(128),
    "guidance_source_key" varchar(128),
    "memo" text,
    CONSTRAINT pk_preparation_item PRIMARY KEY ("preparation_item_id"),
    CONSTRAINT uq_preparation_item__requirement_stage_target UNIQUE ("housing_application_record_id", "notice_version_id", "rule_revision", "doc_requirement_id", "stage", "target_key"),
    CONSTRAINT ck_preparation_item__item_kind_values CHECK (item_kind IN ('DOCUMENT','PROCEDURE','CUSTOM')),
    CONSTRAINT ck_preparation_item__item_fields CHECK ((item_kind = 'DOCUMENT' AND notice_id IS NOT NULL AND notice_version_id IS NOT NULL AND rule_revision IS NOT NULL AND doc_requirement_id IS NOT NULL AND stage IS NOT NULL AND target_key IS NOT NULL AND btrim(target_key) <> '' AND preparation_state IS NOT NULL AND requirement_source_key IS NOT NULL AND notice_action_id IS NULL AND guidance_source_key IS NULL AND title IS NULL AND due_date IS NULL AND due_time IS NULL AND memo IS NULL AND is_completed IS NULL) OR (item_kind = 'PROCEDURE' AND notice_id IS NOT NULL AND notice_version_id IS NOT NULL AND rule_revision IS NOT NULL AND notice_action_id IS NOT NULL AND guidance_source_key IS NOT NULL AND doc_requirement_id IS NULL AND target_key IS NULL AND preparation_state IS NULL AND issued_on IS NULL AND NOT needs_reconfirmation AND requirement_source_key IS NULL AND title IS NULL AND due_date IS NULL AND due_time IS NULL AND memo IS NULL) OR (item_kind = 'CUSTOM' AND notice_id IS NULL AND notice_version_id IS NULL AND rule_revision IS NULL AND notice_action_id IS NULL AND guidance_source_key IS NULL AND doc_requirement_id IS NULL AND stage IS NULL AND target_key IS NULL AND preparation_state IS NULL AND issued_on IS NULL AND NOT needs_reconfirmation AND requirement_source_key IS NULL AND title IS NOT NULL AND btrim(title) <> '' AND is_completed IS NOT NULL)),
    CONSTRAINT ck_preparation_item__preparation_state_values CHECK (preparation_state IS NULL OR preparation_state IN ('UNPREPARED','PREPARED','REPLACED_BY_MYMY')),
    CONSTRAINT ck_preparation_item__reconfirmation_state CHECK (NOT needs_reconfirmation OR preparation_state = 'UNPREPARED'),
    CONSTRAINT ck_preparation_item__stage_values CHECK (stage IS NULL OR stage IN ('APPLY','REVIEW','CONTRACT','AFTER_HOUSING')),
    CONSTRAINT ck_preparation_item__due_time_requires_date CHECK (due_time IS NULL OR due_date IS NOT NULL),
    CONSTRAINT ck_preparation_item__revision_range CHECK ("rule_revision" >= 0)
);

COMMENT ON TABLE housing."preparation_item" IS '준비사항 — 신청에 속한 서류 준비·공고 절차 진행·직접 추가 준비사항을 종류별로 한 테이블에 저장한다. 공용 요건·절차의 제목과 공통 기한은 복사하지 않고 참조한다. 서류 준비와 실제 제출은 별개이며 실제 제출은 document_submission_fact만 기준으로 삼는다. 이전 차수와 단계의 항목은 보존한다.';

COMMENT ON CONSTRAINT pk_preparation_item ON housing."preparation_item" IS '준비사항의 저장 행을 내부 BIGINT preparation_item_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_preparation_item__requirement_stage_target ON housing."preparation_item" IS 'housing_application_record_id, notice_version_id, rule_revision, doc_requirement_id, stage, target_key 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_preparation_item__item_kind_values ON housing."preparation_item" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_preparation_item__item_fields ON housing."preparation_item" IS '종류별 필수·금지 컬럼을 제한한다. 서류·절차·직접 추가의 상태를 섞거나 공고 제목·기한을 개인 행에 복사하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_preparation_item__preparation_state_values ON housing."preparation_item" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_preparation_item__reconfirmation_state ON housing."preparation_item" IS '서류 요건 재확인이 필요하면 기존 준비 완료 상태를 그대로 유효하다고 기록하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_preparation_item__stage_values ON housing."preparation_item" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_preparation_item__due_time_requires_date ON housing."preparation_item" IS '미정 날짜에 임의의 확정 날짜·시각을 저장하거나 날짜 없이 시각만 저장하는 조합을 방지한다.';

COMMENT ON CONSTRAINT ck_preparation_item__revision_range ON housing."preparation_item" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON COLUMN housing."preparation_item"."preparation_item_id" IS '준비사항의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다.';

COMMENT ON COLUMN housing."preparation_item"."housing_application_record_id" IS '준비사항을 소유하는 신청 기록의 내부 BIGINT 키. 회원의 실제 신청 한 건에 종속되며 소유 신청 삭제 시 함께 삭제한다.';

COMMENT ON COLUMN housing."preparation_item"."item_kind" IS '준비사항의 종류. DOCUMENT 서류 준비, PROCEDURE 공고 절차 진행, CUSTOM 직접 추가. 물리 저장의 구분이며 서로 다른 업무 의미를 같은 완료 사실로 취급하지 않는다.';

COMMENT ON COLUMN housing."preparation_item"."notice_id" IS '공고 출처 항목의 공고 내부 BIGINT 키. DOCUMENT·PROCEDURE는 필수이며 소유 신청과 같은 공고여야 한다. CUSTOM은 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."notice_version_id" IS '준비사항이 참조하는 공고 판본의 내부 BIGINT 키. DOCUMENT·PROCEDURE는 필수, CUSTOM은 NULL. 소유 신청의 최초 등록 판본과 달라도 같은 공고의 최신 판본을 참조할 수 있다.';

COMMENT ON COLUMN housing."preparation_item"."rule_revision" IS '서류 요건·절차 안내를 추출한 차수. DOCUMENT·PROCEDURE는 필수이며 참조 객체와 일치한다. CUSTOM은 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."doc_requirement_id" IS 'DOCUMENT 항목이 참조하는 서류 요건의 내부 BIGINT 키. 판본·차수·제출 단계까지 복합 FK로 검사한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."notice_action_id" IS 'PROCEDURE 항목이 참조하는 절차 안내의 내부 BIGINT 키. 판본·차수와 함께 FK로 검사한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."stage" IS 'DOCUMENT의 서류 제출 단계. DOC_SUBMIT 절차도 실제 제출 사실을 읽을 단계가 필수다. 그 밖의 절차와 CUSTOM은 NULL이며 신청 상태 코드와 구별한다.';

COMMENT ON COLUMN housing."preparation_item"."target_key" IS 'DOCUMENT의 대상자 구분 키. 동일 서류도 본인·세대원별로 준비 상태가 다르므로 필수로 저장한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."preparation_state" IS 'DOCUMENT 전용 서류 준비 상태. UNPREPARED·PREPARED·REPLACED_BY_MYMY. INSERT에서 미지정 시 UNPREPARED로 초기화한다. 다른 종류는 NULL이며 별도 is_completed를 함께 저장하지 않는다.';

COMMENT ON COLUMN housing."preparation_item"."issued_on" IS 'DOCUMENT 전용 실제 서류 발급일. 모르면 NULL이며 저장 시각을 대신 채우지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."needs_reconfirmation" IS '서류 요건 변경으로 재확인이 필요한지. DOCUMENT에서 true이면 준비 상태는 UNPREPARED여야 한다. 다른 종류는 false다.';

COMMENT ON COLUMN housing."preparation_item"."title" IS 'CUSTOM 전용 사용자가 입력한 제목. 공백 아닌 값이 필수다. 공고 출처 항목은 NULL이며 표시 제목은 요건 이름 또는 절차 원문 명칭에서 읽는다.';

COMMENT ON COLUMN housing."preparation_item"."due_date" IS 'CUSTOM 전용 선택 기한 날짜. 날짜가 없으면 NULL. 공고의 공통 기한을 회원마다 복사하지 않으며 DOCUMENT·PROCEDURE는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."due_time" IS 'CUSTOM 전용 선택 기한 시각. due_date가 있을 때만 허용한다. 날짜만 입력한 기한에 임의 시각을 붙이지 않는다.';

COMMENT ON COLUMN housing."preparation_item"."is_completed" IS 'CUSTOM과 일반 PROCEDURE의 진행 완료 여부. INSERT에서 미지정 시 false로 초기화한다. DOCUMENT는 준비 상태, DOC_SUBMIT 절차는 실제 제출 사실에서 계산하므로 이 컬럼은 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."is_current" IS '현재 준비 화면에서 사용하는 항목인지 나타내는 값. false인 과거 항목도 이력으로 보존하며 완료 여부와 별개로 관리한다.';

COMMENT ON COLUMN housing."preparation_item"."requirement_source_key" IS 'DOCUMENT가 참조한 source_doc_requirement_id를 DB가 복사하는 파생 업무 키. 재추출로 내부 PK가 달라져도 같은 판본·신청·단계·대상자의 현재 요건 중복을 막는다. 직접 입력한 값은 신뢰하지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."guidance_source_key" IS 'PROCEDURE가 참조한 source_notice_action_id를 DB가 복사하는 파생 업무 키. 같은 판본의 차수 간 현재 절차 중복을 막는다. 직접 입력한 값은 신뢰하지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing."preparation_item"."memo" IS '회원이 직접 추가한 CUSTOM 준비사항의 선택 메모. 공고 원문이나 제출 사실을 대신하지 않으며 다른 종류에는 저장하지 않는다.';

CREATE TABLE housing."document_submission_fact" (
    "document_submission_fact_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_document_submission_fact__id NOT NULL,
    "housing_application_record_id" bigint CONSTRAINT nn_document_submission_fact__housing_application_record_id NOT NULL,
    "stage" varchar(64) CONSTRAINT nn_document_submission_fact__stage NOT NULL,
    "submitted_on" date,
    "recorded_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_document_submission_fact__recorded_at NOT NULL,
    CONSTRAINT pk_document_submission_fact PRIMARY KEY ("document_submission_fact_id"),
    CONSTRAINT uq_document_submission_fact__application_stage UNIQUE ("housing_application_record_id", "stage"),
    CONSTRAINT ck_document_submission_fact__stage_values CHECK (stage IN ('APPLY','REVIEW','CONTRACT','AFTER_HOUSING'))
);

COMMENT ON TABLE housing."document_submission_fact" IS '서류 제출 사실 — 회원이 해당 신청의 서류 단계를 실제 제출했다고 기록한 사실과 확인한 실제 제출일을 저장한다. 한 신청·단계에 한 건이며 준비 체크 완료와 별개다. 제출 기록을 되돌리는 것은 앱 안의 기록 수정이며 기관에 제출한 서류의 취소 요청이 아니다.';

COMMENT ON CONSTRAINT pk_document_submission_fact ON housing."document_submission_fact" IS '서류 제출 사실의 저장 행을 내부 BIGINT document_submission_fact_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_document_submission_fact__application_stage ON housing."document_submission_fact" IS 'housing_application_record_id, stage 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON CONSTRAINT ck_document_submission_fact__stage_values ON housing."document_submission_fact" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON COLUMN housing."document_submission_fact"."document_submission_fact_id" IS '서류 제출 사실의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."document_submission_fact"."housing_application_record_id" IS '실제 서류 제출을 기록한 신청 기록의 BIGINT 식별자. 단계와 함께 기본키를 이루며 신청별로 제출 사실을 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."document_submission_fact"."stage" IS '서류 제출 단계. APPLY 신청, REVIEW 심사, CONTRACT 계약, AFTER_HOUSING 주택 확보 후를 구별한다. 실제 신청 상태와 동일한 축이 아니다.';

COMMENT ON COLUMN housing."document_submission_fact"."submitted_on" IS '회원이 확인한 실제 서류 제출일. 제출 사실은 알지만 날짜를 모르면 NULL을 유지한다. 앱에 기록한 날짜를 대신 넣지 않는다.';

COMMENT ON COLUMN housing."document_submission_fact"."recorded_at" IS '회원이 앱에 제출 사실을 기록한 입력 시각. 기본값은 저장 시각이며 실제 제출일과 다를 수 있다.';

CREATE TABLE housing."confirmation_preference" (
    "confirmation_preference_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_confirmation_preference__id NOT NULL,
    "housing_application_record_id" bigint CONSTRAINT nn_confirmation_preference__housing_application_record_id NOT NULL,
    "confirmation_key" varchar(256) CONSTRAINT nn_confirmation_preference__confirmation_key NOT NULL,
    "hidden_until_kst_date" date,
    "hidden_permanently" boolean DEFAULT false CONSTRAINT nn_confirmation_preference__hidden_permanently NOT NULL,
    "resolved_at" timestamptz(6),
    "updated_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_confirmation_preference__updated_at NOT NULL,
    CONSTRAINT pk_confirmation_preference PRIMARY KEY ("confirmation_preference_id"),
    CONSTRAINT uq_confirmation_preference__application_confirmation UNIQUE ("housing_application_record_id", "confirmation_key")
);

COMMENT ON TABLE housing."confirmation_preference" IS '상태 확인 안내 설정 — 상태 확인 안내에서 회원이 특정 확인 건을 오늘 숨기거나 계속 숨긴 설정과 해소 시각을 저장한다. 확인 건은 신청 기록 안에서 구별하며 일정 날짜 하나만으로 동일성을 판단하지 않는다. 안내 숨김은 실제 신청 상태나 기관 발표 내용을 바꾸지 않는다.';

COMMENT ON CONSTRAINT pk_confirmation_preference ON housing."confirmation_preference" IS '상태 확인 안내 설정의 저장 행을 내부 BIGINT confirmation_preference_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_confirmation_preference__application_confirmation ON housing."confirmation_preference" IS 'housing_application_record_id, confirmation_key 조합의 중복을 방지한다. 일부 유일키는 같은 소속을 보장하는 복합 FK의 참조 대상으로도 사용한다. NULL이 포함된 유일키는 PostgreSQL 기본 NULL 구별 정책을 따른다.';

COMMENT ON COLUMN housing."confirmation_preference"."confirmation_preference_id" IS '상태 확인 안내 설정의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다. 외부 계약 식별값·판본 순서·사건 발생 시각과 구별한다.';

COMMENT ON COLUMN housing."confirmation_preference"."housing_application_record_id" IS '이 상태 확인 안내 설정을 소유한 신청 기록의 BIGINT 식별자. 다른 신청의 같은 종류 안내와 구별한다. 관계형 참조에는 내부 BIGINT 키를 사용한다. 외부 계약 문자열은 대상 행의 source_ 컬럼으로 조회한다.';

COMMENT ON COLUMN housing."confirmation_preference"."confirmation_key" IS '해당 신청 안의 상태 확인 안내 건을 구별하는 안정적인 키. 단계·확인 대상 사건 등의 맥락을 반영해야 하며 일정 날짜만 사용하지 않는다. 구체적인 생성 규칙은 별도 확정 대상이다.';

COMMENT ON COLUMN housing."confirmation_preference"."hidden_until_kst_date" IS '오늘 숨김을 적용한 KST 날짜. NULL은 날짜 단위 숨김 설정이 없음을 뜻한다. 해당 날짜가 지나면 오늘 숨김 효력이 끝나며 무기한 숨김과 구별한다.';

COMMENT ON COLUMN housing."confirmation_preference"."hidden_permanently" IS '해당 확인 건을 계속 숨기도록 회원이 선택했는지 나타낸다. 다른 확인 건이나 실제 신청 상태를 숨김·완료 처리하는 값이 아니다.';

COMMENT ON COLUMN housing."confirmation_preference"."resolved_at" IS '확인 대상이 해소된 시각. NULL은 아직 해소를 기록하지 않은 상태다. 안내를 숨겼다는 사실만으로 해소 시각을 채우지 않는다.';

COMMENT ON COLUMN housing."confirmation_preference"."updated_at" IS '서비스가 해당 행을 마지막으로 수정한 시각. UPDATE 트리거가 갱신하며 개인 사실의 정보 적용 시점과 구별한다.';

-- [AI] 배치 작업 · 수집시도 · 정정 요약

CREATE TABLE housing."batch_job" (
    "batch_job_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_batch_job__id NOT NULL,
    "kind" varchar(64) CONSTRAINT nn_batch_job__kind NOT NULL,
    "slot_key" varchar(128) CONSTRAINT nn_batch_job__slot_key NOT NULL,
    "status" varchar(64) DEFAULT 'QUEUED' CONSTRAINT nn_batch_job__status NOT NULL,
    "requested_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_batch_job__requested_at NOT NULL,
    "started_at" timestamptz(6),
    "finished_at" timestamptz(6),
    "summary_json" jsonb DEFAULT '{}'::jsonb CONSTRAINT nn_batch_job__summary_json NOT NULL,
    "error" text,
    CONSTRAINT pk_batch_job PRIMARY KEY ("batch_job_id"),
    CONSTRAINT uq_batch_job__slot_key UNIQUE ("slot_key"),
    CONSTRAINT ck_batch_job__slot_key_nonblank CHECK (btrim("slot_key") <> ''),
    CONSTRAINT ck_batch_job__kind_values CHECK (kind IN ('DAILY','NEAR_DEADLINE','REPROCESS')),
    CONSTRAINT ck_batch_job__status_values CHECK (status IN ('QUEUED','RUNNING','DONE','FAILED')),
    CONSTRAINT ck_batch_job__summary_object CHECK (jsonb_typeof("summary_json") = 'object'),
    CONSTRAINT ck_batch_job__status_times CHECK ((status = 'QUEUED' AND started_at IS NULL AND finished_at IS NULL) OR (status = 'RUNNING' AND started_at IS NOT NULL AND finished_at IS NULL) OR (status IN ('DONE','FAILED') AND started_at IS NOT NULL AND finished_at IS NOT NULL AND finished_at >= started_at)),
    CONSTRAINT ck_batch_job__failed_requires_error CHECK (status <> 'FAILED' OR error IS NOT NULL)
);

COMMENT ON TABLE housing."batch_job" IS '배치 작업 — 공고 수집·처리 배치 한 번의 요청과 진행 상태를 저장한다. 실행 시각은 backend 스케줄러가 정하고 ai-api가 행을 추가하며, 계속 떠 있는 ai-worker가 QUEUED 행을 FOR UPDATE SKIP LOCKED로 하나씩 가져가 처리한다. 공고별 처리 결과는 notice_revision에 남긴다.';

COMMENT ON CONSTRAINT pk_batch_job ON housing."batch_job" IS '배치 작업의 저장 행을 내부 BIGINT batch_job_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_batch_job__slot_key ON housing."batch_job" IS 'slot_key 조합의 중복을 방지한다. 같은 실행 슬롯의 트리거가 두 번 와도 배치를 한 번만 만든다.';

COMMENT ON CONSTRAINT ck_batch_job__slot_key_nonblank ON housing."batch_job" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_batch_job__kind_values ON housing."batch_job" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_batch_job__status_values ON housing."batch_job" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_batch_job__summary_object ON housing."batch_job" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_batch_job__status_times ON housing."batch_job" IS '상태와 시작·종료 시각의 조합을 맞춘다. 대기 중이면 시각이 없고, 실행 중이면 시작 시각만, 끝났으면 둘 다 있다. 중단된 실행을 다시 대기로 돌릴 때는 시작 시각도 비운다.';

COMMENT ON CONSTRAINT ck_batch_job__failed_requires_error ON housing."batch_job" IS '배치 자체가 실패하면 사유를 남긴다. 공고 일부의 처리 실패는 배치 실패가 아니며 summary_json과 notice_revision에 남긴다.';

COMMENT ON COLUMN housing."batch_job"."batch_job_id" IS '배치 작업의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."batch_job"."kind" IS '배치 종류. DAILY 정기 배치, NEAR_DEADLINE 접수 임박 공고 추가 배치, REPROCESS 재처리. 실행 시각 자체는 backend 설정이 정한다.';

COMMENT ON COLUMN housing."batch_job"."slot_key" IS '같은 실행을 두 번 넣지 않게 하는 키. 예: DAILY:2026-10-30. 재처리는 요청마다 다른 키를 쓴다.';

COMMENT ON COLUMN housing."batch_job"."status" IS '배치 진행 상태. QUEUED 대기, RUNNING 실행 중, DONE 완료, FAILED 배치 자체 실패.';

COMMENT ON COLUMN housing."batch_job"."requested_at" IS '트리거를 받아 행을 추가한 시각.';

COMMENT ON COLUMN housing."batch_job"."started_at" IS 'ai-worker가 행을 가져가 실행을 시작한 시각. 대기 중이면 NULL이다.';

COMMENT ON COLUMN housing."batch_job"."finished_at" IS '실행이 끝난 시각. 대기·실행 중이면 NULL이다.';

COMMENT ON COLUMN housing."batch_job"."summary_json" IS '처리 요약 객체. 대상·성공·실패 공고 수 등 운영 지표. 공고별 상세 결과를 대신하지 않는다.';

COMMENT ON COLUMN housing."batch_job"."error" IS '배치 자체가 실패한 이유. 비밀값·개인정보를 넣지 않는다.';

CREATE TABLE housing."collect_attempt" (
    "collect_attempt_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_collect_attempt__id NOT NULL,
    "attempted_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_collect_attempt__attempted_at NOT NULL,
    "batch_job_id" bigint,
    "agency" varchar(64) CONSTRAINT nn_collect_attempt__agency NOT NULL,
    "target" varchar(64) CONSTRAINT nn_collect_attempt__target NOT NULL,
    "source_notice_id" varchar(128),
    "notice_version_id" bigint,
    "source_url" text,
    "result" varchar(64) CONSTRAINT nn_collect_attempt__result NOT NULL,
    "reason" text,
    "attempt_count" integer DEFAULT 1 CONSTRAINT nn_collect_attempt__attempt_count NOT NULL,
    CONSTRAINT pk_collect_attempt PRIMARY KEY ("collect_attempt_id"),
    CONSTRAINT ck_collect_attempt__target_values CHECK (target IN ('LIST','DETAIL','ATTACHMENT')),
    CONSTRAINT ck_collect_attempt__result_values CHECK (result IN ('SUCCESS','FAILED','LABEL_MISMATCH')),
    CONSTRAINT ck_collect_attempt__attempt_count_positive CHECK (attempt_count > 0),
    CONSTRAINT ck_collect_attempt__source_notice_id_nonblank CHECK (btrim("source_notice_id") <> ''),
    CONSTRAINT ck_collect_attempt__notice_target CHECK (target = 'LIST' OR source_notice_id IS NOT NULL),
    CONSTRAINT ck_collect_attempt__failed_requires_reason CHECK (result <> 'FAILED' OR reason IS NOT NULL)
);

COMMENT ON TABLE housing."collect_attempt" IS '수집시도 — 공급기관 목록·상세·첨부를 받을 때마다 한 행을 추가한다. 실패도 남겨 다음 배치가 다시 시도하고 운영 지표로 본다. 서비스의 수집 재시도는 기관의 정정이 아니므로 새 공고 버전을 만들지 않는다.';

COMMENT ON CONSTRAINT pk_collect_attempt ON housing."collect_attempt" IS '수집시도의 저장 행을 내부 BIGINT collect_attempt_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT ck_collect_attempt__target_values ON housing."collect_attempt" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_collect_attempt__result_values ON housing."collect_attempt" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_collect_attempt__attempt_count_positive ON housing."collect_attempt" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_collect_attempt__source_notice_id_nonblank ON housing."collect_attempt" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_collect_attempt__notice_target ON housing."collect_attempt" IS '상세·첨부 수집은 어느 기관 공고를 받았는지 남긴다. 목록 수집은 공고 번호가 없을 수 있다.';

COMMENT ON CONSTRAINT ck_collect_attempt__failed_requires_reason ON housing."collect_attempt" IS '실패한 시도는 사유를 남긴다. 비밀값·개인정보를 사유에 넣지 않는다.';

COMMENT ON COLUMN housing."collect_attempt"."collect_attempt_id" IS '수집시도의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급한다.';

COMMENT ON COLUMN housing."collect_attempt"."attempted_at" IS '요청을 보낸 시각.';

COMMENT ON COLUMN housing."collect_attempt"."batch_job_id" IS '이 시도를 실행한 배치 작업. 수동 실행이면 NULL이다.';

COMMENT ON COLUMN housing."collect_attempt"."agency" IS '공고를 내는 공급기관 식별 코드. LH·SH·GH 등을 구별한다.';

COMMENT ON COLUMN housing."collect_attempt"."target" IS '수집 대상. LIST 목록, DETAIL 게시글 상세, ATTACHMENT 첨부 파일.';

COMMENT ON COLUMN housing."collect_attempt"."source_notice_id" IS '기관 게시글 식별값(notice_version.source_notice_id와 같은 체계). 목록 수집이면 NULL일 수 있다.';

COMMENT ON COLUMN housing."collect_attempt"."notice_version_id" IS '시도와 연결된 공고 버전. 판본이 생기기 전 실패(목록·상세)면 NULL이다. 관계형 참조에는 내부 BIGINT 키를 사용한다.';

COMMENT ON COLUMN housing."collect_attempt"."source_url" IS '요청한 공급기관 주소. 인증키 등 쿼리의 비밀값은 지우고 저장한다.';

COMMENT ON COLUMN housing."collect_attempt"."result" IS '시도 결과. SUCCESS 성공, FAILED 실패, LABEL_MISMATCH 받았지만 기관 라벨과 실제 파일 형식이 다름(실패 아님).';

COMMENT ON COLUMN housing."collect_attempt"."reason" IS '실패·불일치 사유. 비밀값·개인정보를 넣지 않는다.';

COMMENT ON COLUMN housing."collect_attempt"."attempt_count" IS '같은 대상에 대한 몇 번째 시도인지. 1부터 센다.';

CREATE TABLE housing."change_summary" (
    "change_summary_id" bigint GENERATED ALWAYS AS IDENTITY CONSTRAINT nn_change_summary__id NOT NULL,
    "source_change_summary_id" varchar(128) CONSTRAINT nn_change_summary__source_id NOT NULL,
    "notice_id" bigint CONSTRAINT nn_change_summary__notice_id NOT NULL,
    "from_notice_version_id" bigint CONSTRAINT nn_change_summary__from_notice_version_id NOT NULL,
    "from_rule_revision" integer CONSTRAINT nn_change_summary__from_rule_revision NOT NULL,
    "to_notice_version_id" bigint CONSTRAINT nn_change_summary__to_notice_version_id NOT NULL,
    "to_rule_revision" integer CONSTRAINT nn_change_summary__to_rule_revision NOT NULL,
    "status" varchar(64) CONSTRAINT nn_change_summary__status NOT NULL,
    "changed_clause_count" integer,
    "counts_json" jsonb,
    "items_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_change_summary__items_json NOT NULL,
    "excluded_noise_json" jsonb DEFAULT '[]'::jsonb CONSTRAINT nn_change_summary__excluded_noise_json NOT NULL,
    "created_at" timestamptz(6) DEFAULT clock_timestamp() CONSTRAINT nn_change_summary__created_at NOT NULL,
    CONSTRAINT pk_change_summary PRIMARY KEY ("change_summary_id"),
    CONSTRAINT uq_change_summary__source_id UNIQUE ("source_change_summary_id"),
    CONSTRAINT uq_change_summary__version_pair UNIQUE ("from_notice_version_id", "from_rule_revision", "to_notice_version_id", "to_rule_revision"),
    CONSTRAINT ck_change_summary__source_nonblank CHECK (btrim("source_change_summary_id") <> ''),
    CONSTRAINT ck_change_summary__revision_range CHECK ("from_rule_revision" >= 0 AND "to_rule_revision" >= 0),
    CONSTRAINT ck_change_summary__different_versions CHECK (from_notice_version_id <> to_notice_version_id),
    CONSTRAINT ck_change_summary__status_values CHECK (status IN ('NOT_COMPUTED','COMPUTED','NO_DIFF','FAILED')),
    CONSTRAINT ck_change_summary__changed_clause_count_range CHECK (changed_clause_count >= 0),
    CONSTRAINT ck_change_summary__counts_object CHECK (jsonb_typeof("counts_json") = 'object'),
    CONSTRAINT ck_change_summary__items_array CHECK (jsonb_typeof("items_json") = 'array'),
    CONSTRAINT ck_change_summary__excluded_noise_array CHECK (jsonb_typeof("excluded_noise_json") = 'array'),
    CONSTRAINT ck_change_summary__items_require_computed CHECK (status = 'COMPUTED' OR items_json = '[]'::jsonb)
);

COMMENT ON TABLE housing."change_summary" IS '정정 요약 — 같은 공고의 직전 버전과 정정 버전의 공고 분석 결과를 비교한 결과를 버전·차수 쌍마다 한 행으로 저장한다. 정정 배지·정정 요약 화면이 읽는다. 일정·임대조건·공급·전환 기준은 전후 값을, 자격·서류는 변경 항목과 원문 근거를 담는다. 확정한 요약은 수정하지 않는다.';

COMMENT ON CONSTRAINT pk_change_summary ON housing."change_summary" IS '정정 요약의 저장 행을 내부 BIGINT change_summary_id로 유일하게 식별한다. 외부 식별자·차수·소유 범위 등의 업무 중복은 별도 UNIQUE로 구별한다.';

COMMENT ON CONSTRAINT uq_change_summary__source_id ON housing."change_summary" IS 'source_change_summary_id 조합의 중복을 방지한다. 외부 계약 식별값은 전체 범위에서 유일하다.';

COMMENT ON CONSTRAINT uq_change_summary__version_pair ON housing."change_summary" IS '같은 버전·차수 쌍의 정정 요약을 하나만 둔다.';

COMMENT ON CONSTRAINT ck_change_summary__source_nonblank ON housing."change_summary" IS '식별값 또는 필수 표시명에 빈 문자열·공백만 저장하는 것을 막는다. NULL 허용 여부는 컬럼 정의에서 별도로 결정한다.';

COMMENT ON CONSTRAINT ck_change_summary__revision_range ON housing."change_summary" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_change_summary__different_versions ON housing."change_summary" IS '정정 요약은 서로 다른 두 공고 버전을 비교한다. 같은 원문의 재추출 차수 비교는 정정 요약이 아니다.';

COMMENT ON CONSTRAINT ck_change_summary__status_values ON housing."change_summary" IS '해당 상태 축에 정의한 코드만 저장한다. 다른 처리 상태나 자격 결과를 혼용하지 않는다.';

COMMENT ON CONSTRAINT ck_change_summary__changed_clause_count_range ON housing."change_summary" IS '버전·차수·개수 등의 업무 값에 음수 또는 허용하지 않는 0을 저장하지 못하게 한다.';

COMMENT ON CONSTRAINT ck_change_summary__counts_object ON housing."change_summary" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_change_summary__items_array ON housing."change_summary" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_change_summary__excluded_noise_array ON housing."change_summary" IS 'JSON 루트 또는 지정 필드의 객체·배열 외형을 제한한다. 내부 업무 필드·참조·허용 값은 적재 또는 앱 스키마 검증이 필요하다.';

COMMENT ON CONSTRAINT ck_change_summary__items_require_computed ON housing."change_summary" IS '비교를 마친 COMPUTED 요약만 변경 항목을 가진다. 미계산·차이 없음·실패를 변경 없음과 같은 뜻으로 섞지 않는다.';

COMMENT ON COLUMN housing."change_summary"."change_summary_id" IS '정정 요약의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다.';

COMMENT ON COLUMN housing."change_summary"."source_change_summary_id" IS '정정 요약의 외부 추출 계약 식별값(CS-…). 외부 JSON의 change_summary_id를 문자열 그대로 보존한다.';

COMMENT ON COLUMN housing."change_summary"."notice_id" IS '비교한 두 버전이 속한 공고의 내부 BIGINT 키. 두 버전은 같은 공고여야 하며 복합 FK로 검사한다.';

COMMENT ON COLUMN housing."change_summary"."from_notice_version_id" IS '비교 기준인 직전 공고 버전의 내부 BIGINT 키.';

COMMENT ON COLUMN housing."change_summary"."from_rule_revision" IS '직전 버전에서 비교에 쓴 규칙 재생성 차수.';

COMMENT ON COLUMN housing."change_summary"."to_notice_version_id" IS '정정으로 생긴 현재 공고 버전의 내부 BIGINT 키.';

COMMENT ON COLUMN housing."change_summary"."to_rule_revision" IS '현재 버전에서 비교에 쓴 규칙 재생성 차수.';

COMMENT ON COLUMN housing."change_summary"."status" IS '요약 상태. NOT_COMPUTED 미계산, COMPUTED 비교 완료, NO_DIFF 차이 없음, FAILED 비교 실패. 미계산·실패여도 정정 사실은 숨기지 않고 정정 사유와 원문으로 안내한다.';

COMMENT ON COLUMN housing."change_summary"."changed_clause_count" IS '원문 해시가 달라진 조항 수. 계산하지 못했으면 NULL이다.';

COMMENT ON COLUMN housing."change_summary"."counts_json" IS '자격 변경 수, 서류 추가·삭제·변경 수 객체. 계산하지 못했으면 NULL이다.';

COMMENT ON COLUMN housing."change_summary"."items_json" IS '바뀐 항목 배열. 항목 종류·변경 종류·전후 값·다시 확인할 규칙·전후 원문 근거를 담으며 근거의 버전·조항은 외부 계약 식별값이다.';

COMMENT ON COLUMN housing."change_summary"."excluded_noise_json" IS '차이로 세지 않은 노이즈(쪽 번호·공백 등) 배열. 비교 결과를 설명하기 위해 보존한다.';

COMMENT ON COLUMN housing."change_summary"."created_at" IS '서비스가 정정 요약 행을 최초 저장한 시각. 정정 공고일과 구별한다.';

DO $$
DECLARE r record;
BEGIN
 FOR r IN SELECT co.conname,cl.relname,a.attname,col_description(cl.oid,a.attnum) AS column_comment
 FROM pg_constraint co JOIN pg_class cl ON cl.oid=co.conrelid
 JOIN pg_namespace n ON n.oid=cl.relnamespace
 JOIN pg_attribute a ON a.attrelid=cl.oid AND a.attnum=co.conkey[1]
 WHERE n.nspname='housing' AND co.contype='n'
 LOOP
  EXECUTE format('COMMENT ON CONSTRAINT %I ON housing.%I IS %L',r.conname,r.relname,
    r.column_comment || ' 필수 컬럼이므로 SQL NULL을 허용하지 않는다. 기본값 유무는 컬럼 명세를 따른다.');
 END LOOP;
END $$;

ALTER TABLE housing."notice" ADD CONSTRAINT fk_notice__supply_type FOREIGN KEY ("supply_type_mapping_id") REFERENCES housing."supply_type_mapping" ("supply_type_mapping_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice__supply_type ON housing."notice" IS '공급유형 매핑·판정 설정의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."notice" ADD CONSTRAINT fk_notice__current_version FOREIGN KEY ("notice_id", "current_notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED;

COMMENT ON CONSTRAINT fk_notice__current_version ON housing."notice" IS '현재 공고 버전 포인터가 같은 소속의 실제 행을 가리키도록 한다. 순환 연결을 구성할 수 있게 커밋 시 검사한다.';

ALTER TABLE housing."notice_version" ADD CONSTRAINT fk_notice_version__notice FOREIGN KEY ("notice_id") REFERENCES housing."notice" ("notice_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_version__notice ON housing."notice_version" IS '공고의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."notice_version" ADD CONSTRAINT fk_notice_version__previous_version FOREIGN KEY ("notice_id", "previous_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_version__previous_version ON housing."notice_version" IS '공고 버전의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."notice_version" ADD CONSTRAINT fk_notice_version__active_analysis FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED;

COMMENT ON CONSTRAINT fk_notice_version__active_analysis ON housing."notice_version" IS '현재 공고 분석 결과 포인터가 같은 소속의 실제 행을 가리키도록 한다. 순환 연결을 구성할 수 있게 커밋 시 검사한다.';

ALTER TABLE housing."notice_revision" ADD CONSTRAINT fk_notice_revision__notice_version FOREIGN KEY ("notice_version_id") REFERENCES housing."notice_version" ("notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_revision__notice_version ON housing."notice_revision" IS '공고 버전의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."notice_document" ADD CONSTRAINT fk_notice_document__notice_version FOREIGN KEY ("notice_version_id") REFERENCES housing."notice_version" ("notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_document__notice_version ON housing."notice_document" IS '공고 버전의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."source_evidence" ADD CONSTRAINT fk_source_evidence__document FOREIGN KEY ("notice_version_id", "document_id") REFERENCES housing."notice_document" ("notice_version_id", "document_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_source_evidence__document ON housing."source_evidence" IS '문서의 존재와 소속을 확인한다. 참조 중인 공유 원문·공고 이력의 삭제를 막아 과거 설명의 출처를 보존한다.';

ALTER TABLE housing."source_evidence" ADD CONSTRAINT fk_source_evidence__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_source_evidence__analysis_revision ON housing."source_evidence" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."recruitment_unit" ADD CONSTRAINT fk_recruitment_unit__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_recruitment_unit__analysis_revision ON housing."recruitment_unit" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."housing_application_category" ADD CONSTRAINT fk_housing_application_category__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_housing_application_category__analysis_revision ON housing."housing_application_category" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."supply_allocation" ADD CONSTRAINT fk_supply_allocation__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_supply_allocation__analysis_revision ON housing."supply_allocation" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."supply_allocation" ADD CONSTRAINT fk_supply_allocation__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_supply_allocation__application_category ON housing."supply_allocation" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."supply_allocation" ADD CONSTRAINT fk_supply_allocation__recruitment_unit FOREIGN KEY ("notice_version_id", "rule_revision", "recruit_unit_id") REFERENCES housing."recruitment_unit" ("notice_version_id", "rule_revision", "recruit_unit_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_supply_allocation__recruitment_unit ON housing."supply_allocation" IS '같은 공고 버전·규칙 재생성 차수의 모집단위만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."assessment_rule" ADD CONSTRAINT fk_assessment_rule__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_assessment_rule__analysis_revision ON housing."assessment_rule" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."assessment_rule" ADD CONSTRAINT fk_assessment_rule__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_assessment_rule__application_category ON housing."assessment_rule" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."document_requirement" ADD CONSTRAINT fk_document_requirement__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_document_requirement__analysis_revision ON housing."document_requirement" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."document_requirement" ADD CONSTRAINT fk_document_requirement__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_document_requirement__application_category ON housing."document_requirement" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."notice_schedule" ADD CONSTRAINT fk_notice_schedule__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_schedule__analysis_revision ON housing."notice_schedule" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."notice_schedule" ADD CONSTRAINT fk_notice_schedule__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_schedule__application_category ON housing."notice_schedule" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."rental_terms" ADD CONSTRAINT fk_rental_terms__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_rental_terms__analysis_revision ON housing."rental_terms" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."rental_terms" ADD CONSTRAINT fk_rental_terms__recruitment_unit FOREIGN KEY ("notice_version_id", "rule_revision", "recruit_unit_id") REFERENCES housing."recruitment_unit" ("notice_version_id", "rule_revision", "recruit_unit_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_rental_terms__recruitment_unit ON housing."rental_terms" IS '같은 공고 버전·규칙 재생성 차수의 모집단위만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."rental_terms" ADD CONSTRAINT fk_rental_terms__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_rental_terms__application_category ON housing."rental_terms" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."procedure_guidance" ADD CONSTRAINT fk_procedure_guidance__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_procedure_guidance__analysis_revision ON housing."procedure_guidance" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."procedure_guidance" ADD CONSTRAINT fk_procedure_guidance__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_procedure_guidance__application_category ON housing."procedure_guidance" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."procedure_guidance" ADD CONSTRAINT fk_procedure_guidance__deadline_schedule FOREIGN KEY ("notice_version_id", "rule_revision", "deadline_schedule_item_id") REFERENCES housing."notice_schedule" ("notice_version_id", "rule_revision", "schedule_item_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_procedure_guidance__deadline_schedule ON housing."procedure_guidance" IS '같은 공고 버전·규칙 재생성 차수의 공고 일정만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."multiple_housing_applications_restriction" ADD CONSTRAINT fk_multiple_housing_applications_restriction__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_multiple_housing_applications_restriction__analysis_revision ON housing."multiple_housing_applications_restriction" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."evidence_link" ADD CONSTRAINT fk_evidence_link__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_evidence_link__analysis_revision ON housing."evidence_link" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."evidence_link" ADD CONSTRAINT fk_evidence_link__clause FOREIGN KEY ("notice_version_id", "clause_id") REFERENCES housing."source_evidence" ("notice_version_id", "clause_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_evidence_link__clause ON housing."evidence_link" IS '같은 공고 버전의 원문 근거만 연결한다. 조항의 최초 생성 차수는 이전일 수 있다.';

ALTER TABLE housing."notice_specific_response" ADD CONSTRAINT fk_notice_specific_response__member FOREIGN KEY ("member_id") REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_specific_response__member ON housing."notice_specific_response" IS '소유 회원에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."notice_specific_response" ADD CONSTRAINT fk_notice_specific_response__notice_version FOREIGN KEY ("notice_id", "notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_specific_response__notice_version ON housing."notice_specific_response" IS '다른 모집의 공고 버전을 섞어 연결하지 못하도록 공고 소속까지 일치시킨다.';

ALTER TABLE housing."notice_specific_response" ADD CONSTRAINT fk_notice_specific_response__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_specific_response__analysis_revision ON housing."notice_specific_response" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."notice_specific_response" ADD CONSTRAINT fk_notice_specific_response__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_notice_specific_response__application_category ON housing."notice_specific_response" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."assessment_record" ADD CONSTRAINT fk_assessment_record__member FOREIGN KEY ("member_id") REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_assessment_record__member ON housing."assessment_record" IS '소유 회원에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."assessment_record" ADD CONSTRAINT fk_assessment_record__notice_version FOREIGN KEY ("notice_id", "notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_assessment_record__notice_version ON housing."assessment_record" IS '다른 모집의 공고 버전을 섞어 연결하지 못하도록 공고 소속까지 일치시킨다.';

ALTER TABLE housing."assessment_record" ADD CONSTRAINT fk_assessment_record__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_assessment_record__analysis_revision ON housing."assessment_record" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."housing_application_record" ADD CONSTRAINT fk_housing_application_record__member FOREIGN KEY ("member_id") REFERENCES housing."member" ("member_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_housing_application_record__member ON housing."housing_application_record" IS '소유 회원에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."housing_application_record" ADD CONSTRAINT fk_housing_application_record__notice_version FOREIGN KEY ("notice_id", "notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_housing_application_record__notice_version ON housing."housing_application_record" IS '다른 모집의 공고 버전을 섞어 연결하지 못하도록 공고 소속까지 일치시킨다.';

ALTER TABLE housing."housing_application_record" ADD CONSTRAINT fk_housing_application_record__analysis_revision FOREIGN KEY ("notice_version_id", "rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_housing_application_record__analysis_revision ON housing."housing_application_record" IS '같은 공고 버전·규칙 재생성 차수의 공고 분석 결과만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."housing_application_record" ADD CONSTRAINT fk_housing_application_record__application_category FOREIGN KEY ("notice_version_id", "rule_revision", "apply_track_id") REFERENCES housing."housing_application_category" ("notice_version_id", "rule_revision", "apply_track_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_housing_application_record__application_category ON housing."housing_application_record" IS '같은 공고 버전·규칙 재생성 차수의 신청 구분만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."preparation_item" ADD CONSTRAINT fk_preparation_item__application FOREIGN KEY ("housing_application_record_id") REFERENCES housing."housing_application_record" ("housing_application_record_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_preparation_item__application ON housing."preparation_item" IS '소유 신청 기록에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."preparation_item" ADD CONSTRAINT fk_preparation_item__application_notice FOREIGN KEY ("housing_application_record_id", "notice_id") REFERENCES housing."housing_application_record" ("housing_application_record_id", "notice_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_preparation_item__application_notice ON housing."preparation_item" IS '소유 신청 기록에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."preparation_item" ADD CONSTRAINT fk_preparation_item__notice_version FOREIGN KEY ("notice_id", "notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_preparation_item__notice_version ON housing."preparation_item" IS '다른 모집의 공고 버전을 섞어 연결하지 못하도록 공고 소속까지 일치시킨다.';

ALTER TABLE housing."preparation_item" ADD CONSTRAINT fk_preparation_item__procedure_guidance FOREIGN KEY ("notice_version_id", "rule_revision", "notice_action_id") REFERENCES housing."procedure_guidance" ("notice_version_id", "rule_revision", "notice_action_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_preparation_item__procedure_guidance ON housing."preparation_item" IS '같은 공고 버전·규칙 재생성 차수의 절차 안내만 참조하게 한다. 참조 중인 과거 행의 삭제를 막는다.';

ALTER TABLE housing."preparation_item" ADD CONSTRAINT fk_preparation_item__requirement_stage FOREIGN KEY ("notice_version_id", "rule_revision", "doc_requirement_id", "stage") REFERENCES housing."document_requirement" ("notice_version_id", "rule_revision", "doc_requirement_id", "stage") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_preparation_item__requirement_stage ON housing."preparation_item" IS '서류 요건의 공고 버전·규칙 재생성 차수·제출 단계가 준비 항목의 기준과 일치하도록 한다.';

ALTER TABLE housing."document_submission_fact" ADD CONSTRAINT fk_document_submission_fact__application FOREIGN KEY ("housing_application_record_id") REFERENCES housing."housing_application_record" ("housing_application_record_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_document_submission_fact__application ON housing."document_submission_fact" IS '소유 신청 기록에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

ALTER TABLE housing."confirmation_preference" ADD CONSTRAINT fk_confirmation_preference__application FOREIGN KEY ("housing_application_record_id") REFERENCES housing."housing_application_record" ("housing_application_record_id") ON DELETE CASCADE NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_confirmation_preference__application ON housing."confirmation_preference" IS '소유 신청 기록에 종속된 개인 데이터를 연결한다. 소유 행 삭제 시 함께 삭제하며 공용 공고 이력에는 전파하지 않는다.';

-- [AI] 수집시도·정정 요약의 FK

ALTER TABLE housing."collect_attempt" ADD CONSTRAINT fk_collect_attempt__batch_job FOREIGN KEY ("batch_job_id") REFERENCES housing."batch_job" ("batch_job_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_collect_attempt__batch_job ON housing."collect_attempt" IS '수집시도를 실행한 배치 작업을 가리킨다. 기록이 남은 배치 작업은 삭제하지 않는다.';

ALTER TABLE housing."collect_attempt" ADD CONSTRAINT fk_collect_attempt__notice_version FOREIGN KEY ("notice_version_id") REFERENCES housing."notice_version" ("notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_collect_attempt__notice_version ON housing."collect_attempt" IS '수집시도와 연결된 공고 버전을 가리킨다. 판본이 생기기 전 실패는 NULL로 둔다.';

ALTER TABLE housing."change_summary" ADD CONSTRAINT fk_change_summary__from_version FOREIGN KEY ("notice_id", "from_notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_change_summary__from_version ON housing."change_summary" IS '직전 버전이 같은 공고에 속하는지 복합 FK로 검사한다.';

ALTER TABLE housing."change_summary" ADD CONSTRAINT fk_change_summary__to_version FOREIGN KEY ("notice_id", "to_notice_version_id") REFERENCES housing."notice_version" ("notice_id", "notice_version_id") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_change_summary__to_version ON housing."change_summary" IS '현재 버전이 같은 공고에 속하는지 복합 FK로 검사한다.';

ALTER TABLE housing."change_summary" ADD CONSTRAINT fk_change_summary__from_revision FOREIGN KEY ("from_notice_version_id", "from_rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_change_summary__from_revision ON housing."change_summary" IS '비교에 쓴 직전 버전의 분석 차수가 존재하는지 검사한다.';

ALTER TABLE housing."change_summary" ADD CONSTRAINT fk_change_summary__to_revision FOREIGN KEY ("to_notice_version_id", "to_rule_revision") REFERENCES housing."notice_revision" ("notice_version_id", "rule_revision") ON DELETE RESTRICT NOT DEFERRABLE;

COMMENT ON CONSTRAINT fk_change_summary__to_revision ON housing."change_summary" IS '비교에 쓴 현재 버전의 분석 차수가 존재하는지 검사한다.';

CREATE UNIQUE INDEX ux_preparation_item_one_current_requirement ON housing."preparation_item" USING btree ("housing_application_record_id", "stage", "target_key", "notice_version_id", "requirement_source_key") WHERE is_current AND item_kind = 'DOCUMENT';

COMMENT ON INDEX housing."ux_preparation_item_one_current_requirement" IS '현재 서류 준비 항목을 신청·단계·대상자·요건별 한 건으로 제한한다. 과거 차수 행은 보존한다.';

CREATE UNIQUE INDEX ux_preparation_item_one_current_action ON housing."preparation_item" USING btree ("housing_application_record_id", "notice_version_id", "guidance_source_key") WHERE is_current AND item_kind = 'PROCEDURE';

COMMENT ON INDEX housing."ux_preparation_item_one_current_action" IS '동일 신청·절차 안내에서 현재 사용 중인 공고 출처 준비사항의 중복 생성을 막는다.';

-- [AI] 조회 인덱스

CREATE INDEX ix_batch_job_queued ON housing."batch_job" USING btree ("requested_at") WHERE status = 'QUEUED';

COMMENT ON INDEX housing.ix_batch_job_queued IS 'ai-worker가 가장 오래된 대기 배치를 가져갈 때 쓴다.';

CREATE INDEX ix_collect_attempt_source_notice ON housing."collect_attempt" USING btree ("agency", "source_notice_id", "attempted_at");

COMMENT ON INDEX housing.ix_collect_attempt_source_notice IS '같은 기관 공고의 최근 수집시도와 시도 횟수를 찾을 때 쓴다.';

CREATE INDEX ix_change_summary_to_version ON housing."change_summary" USING btree ("to_notice_version_id", "to_rule_revision");

COMMENT ON INDEX housing.ix_change_summary_to_version IS '현재 버전의 정정 요약을 찾을 때 쓴다.';

CREATE FUNCTION housing.touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN NEW.updated_at := clock_timestamp(); RETURN NEW; END $$;

COMMENT ON FUNCTION housing.touch_updated_at() IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다. 실제 사실 발생일·정보 적용 시점·신청일을 바꾸지 않는다.';

CREATE TRIGGER tr_notice_specific_response_touch BEFORE UPDATE ON housing."notice_specific_response" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_notice_specific_response_touch ON housing."notice_specific_response" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다. 실제 사실 발생일·정보 적용 시점·신청일을 바꾸지 않는다.';

CREATE TRIGGER tr_housing_application_record_touch BEFORE UPDATE ON housing."housing_application_record" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_housing_application_record_touch ON housing."housing_application_record" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다. 실제 사실 발생일·정보 적용 시점·신청일을 바꾸지 않는다.';

CREATE TRIGGER tr_confirmation_preference_touch BEFORE UPDATE ON housing."confirmation_preference" FOR EACH ROW EXECUTE FUNCTION housing.touch_updated_at();

COMMENT ON TRIGGER tr_confirmation_preference_touch ON housing."confirmation_preference" IS '수정 시각 자동 기록. UPDATE 시 updated_at을 현재 저장 시각으로 바꾼다. 실제 사실 발생일·정보 적용 시점·신청일을 바꾸지 않는다.';

CREATE FUNCTION housing.touch_profile_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF (NEW.profile_json,NEW.profile_completed_at) IS DISTINCT FROM (OLD.profile_json,OLD.profile_completed_at) THEN
   NEW.profile_updated_at:=clock_timestamp();
 ELSE NEW.profile_updated_at:=OLD.profile_updated_at;
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.touch_profile_updated_at() IS '프로필 JSON 또는 온보딩 완료 시각이 실제 변경된 경우에만 profile_updated_at을 갱신한다. 다른 회원 필드 변경과 임의 시각 재지정은 프로필 변경으로 취급하지 않는다.';

CREATE TRIGGER tr_member_profile_touch BEFORE UPDATE ON housing."member" FOR EACH ROW EXECUTE FUNCTION housing.touch_profile_updated_at();

COMMENT ON TRIGGER tr_member_profile_touch ON housing."member" IS '프로필 JSON 또는 온보딩 완료 시각이 실제 변경된 경우에만 profile_updated_at을 갱신한다. 다른 회원 필드 변경과 임의 시각 재지정은 프로필 변경으로 취급하지 않는다.';

CREATE FUNCTION housing.guard_assessment_record() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='판정 기록은 변경하지 않고 새 판정을 추가합니다'; END $$;

COMMENT ON FUNCTION housing.guard_assessment_record() IS '저장한 판정 기록의 UPDATE를 거부해 판정 입력 정보와 결과를 보존한다. 새 계산은 INSERT하며 회원 삭제에 따른 CASCADE DELETE는 허용한다.';

CREATE TRIGGER tr_assessment_record_immutable BEFORE UPDATE ON housing."assessment_record" FOR EACH ROW EXECUTE FUNCTION housing.guard_assessment_record();

COMMENT ON TRIGGER tr_assessment_record_immutable ON housing."assessment_record" IS '저장한 판정 기록의 UPDATE를 거부해 판정 입력 정보와 결과를 보존한다. 새 계산은 INSERT하며 회원 삭제에 따른 CASCADE DELETE는 허용한다.';

CREATE FUNCTION housing.guard_notice_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.published_at IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='공개한 규칙 개정은 삭제할 수 없습니다'; END IF;
   RETURN OLD;
 END IF;
 IF OLD.published_at IS NOT NULL OR
    (to_jsonb(NEW)-'published_at') IS DISTINCT FROM (to_jsonb(OLD)-'published_at') OR NEW.published_at IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='규칙 개정은 추가 전용이며 최초 공개 처리만 허용합니다';
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.guard_notice_revision() IS '공개한 공고 분석 결과의 수정·삭제를 거부한다. 미공개 행도 다른 메타데이터 변경 없이 최초 published_at을 설정하는 UPDATE만 허용한다.';

CREATE TRIGGER tr_notice_revision_guard BEFORE UPDATE OR DELETE ON housing."notice_revision" FOR EACH ROW EXECUTE FUNCTION housing.guard_notice_revision();

COMMENT ON TRIGGER tr_notice_revision_guard ON housing."notice_revision" IS '공개한 공고 분석 결과의 수정·삭제를 거부한다. 미공개 행도 다른 메타데이터 변경 없이 최초 published_at을 설정하는 UPDATE만 허용한다.';

CREATE FUNCTION housing.guard_extracted_row() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
DECLARE v_id bigint; v_rev integer; v_published timestamptz;
BEGIN
 IF TG_OP='UPDATE' THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='추출 행은 덮어쓰지 않고 새 개정에 추가합니다'; END IF;
 IF TG_OP='DELETE' THEN v_id:=OLD.notice_version_id; v_rev:=OLD.rule_revision;
 ELSE v_id:=NEW.notice_version_id; v_rev:=NEW.rule_revision; END IF;
 SELECT published_at INTO v_published FROM housing.notice_revision
 WHERE notice_version_id=v_id AND rule_revision=v_rev FOR SHARE;
 IF FOUND AND v_published IS NOT NULL THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='공개한 개정의 추출 행을 추가하거나 삭제할 수 없습니다';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

COMMENT ON FUNCTION housing.guard_extracted_row() IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_source_evidence_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."source_evidence" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_source_evidence_immutable ON housing."source_evidence" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_recruitment_unit_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."recruitment_unit" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_recruitment_unit_immutable ON housing."recruitment_unit" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_housing_application_category_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."housing_application_category" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_housing_application_category_immutable ON housing."housing_application_category" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_supply_allocation_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."supply_allocation" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_supply_allocation_immutable ON housing."supply_allocation" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_assessment_rule_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."assessment_rule" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_assessment_rule_immutable ON housing."assessment_rule" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_document_requirement_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."document_requirement" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_document_requirement_immutable ON housing."document_requirement" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_notice_schedule_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."notice_schedule" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_notice_schedule_immutable ON housing."notice_schedule" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_rental_terms_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."rental_terms" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_rental_terms_immutable ON housing."rental_terms" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_procedure_guidance_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."procedure_guidance" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_procedure_guidance_immutable ON housing."procedure_guidance" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_multiple_housing_applications_restriction_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."multiple_housing_applications_restriction" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_multiple_housing_applications_restriction_immutable ON housing."multiple_housing_applications_restriction" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE TRIGGER tr_evidence_link_immutable BEFORE INSERT OR UPDATE OR DELETE ON housing."evidence_link" FOR EACH ROW EXECUTE FUNCTION housing.guard_extracted_row();

COMMENT ON TRIGGER tr_evidence_link_immutable ON housing."evidence_link" IS '추출 행의 UPDATE를 거부하고 공개한 차수의 INSERT·DELETE도 차단한다. 부모 분석 결과 행을 잠가 공개와 행 추가의 경합을 제어하며 미공개 적재 실패의 정리는 구별한다.';

CREATE FUNCTION housing.guard_notice_version() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
DECLARE v_previous integer;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.notice_version_id,NEW.source_notice_version_id,NEW.notice_id,NEW.version_no,NEW.previous_version_id)
      IS DISTINCT FROM (OLD.notice_version_id,OLD.source_notice_version_id,OLD.notice_id,OLD.version_no,OLD.previous_version_id) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='공고 버전의 소속과 순서는 변경하지 않습니다';
 END IF;
 IF TG_OP='UPDATE' AND OLD.rule_revision IS NOT NULL AND NEW.rule_revision IS NULL THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='활성 분석 차수는 비우지 않고 새 차수로 갱신합니다';
 END IF;
 IF NEW.previous_version_id IS NOT NULL THEN
   SELECT version_no INTO v_previous FROM housing.notice_version
   WHERE notice_id=NEW.notice_id AND notice_version_id=NEW.previous_version_id;
   IF FOUND AND v_previous>=NEW.version_no THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='이전 공고 버전은 더 작은 버전 번호여야 합니다'; END IF;
 END IF;
 IF NEW.rule_revision IS NOT NULL AND (TG_OP='INSERT' OR NEW.rule_revision IS DISTINCT FROM OLD.rule_revision) THEN
   IF NOT EXISTS (SELECT 1 FROM housing.notice_revision WHERE notice_version_id=NEW.notice_version_id
         AND rule_revision=NEW.rule_revision AND published_at IS NOT NULL) THEN
     RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='공개 검증을 마친 규칙 개정만 현재 개정으로 지정할 수 있습니다';
   END IF;
   IF TG_OP='UPDATE' AND OLD.rule_revision IS NOT NULL AND NEW.rule_revision<OLD.rule_revision THEN
     RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='규칙 개정은 이전 차수로 되돌리지 않고 새 차수를 추가합니다';
   END IF;
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.guard_notice_version() IS '공고 버전 식별값·소속·판본 번호·이전 버전 재지정을 거부한다. 이전 판본 순서, 현재 규칙 차수의 공개 여부와 차수 후퇴 금지를 확인한다.';

CREATE TRIGGER tr_notice_version_guard BEFORE INSERT OR UPDATE ON housing."notice_version" FOR EACH ROW EXECUTE FUNCTION housing.guard_notice_version();

COMMENT ON TRIGGER tr_notice_version_guard ON housing."notice_version" IS '공고 버전 식별값·소속·판본 번호·이전 버전 재지정을 거부한다. 이전 판본 순서, 현재 규칙 차수의 공개 여부와 차수 후퇴 금지를 확인한다.';

CREATE FUNCTION housing.guard_notice_document() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF (NEW.document_id,NEW.source_document_id,NEW.notice_version_id,NEW.source_url) IS DISTINCT FROM (OLD.document_id,OLD.source_document_id,OLD.notice_version_id,OLD.source_url) OR
    (OLD.content_hash IS NOT NULL AND NEW.content_hash IS DISTINCT FROM OLD.content_hash) OR
    (OLD.s3_key IS NOT NULL AND NEW.s3_key IS DISTINCT FROM OLD.s3_key) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='원문 식별·기존 해시·저장 키를 교체하지 않고 새 문서로 보존합니다';
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.guard_notice_document() IS '문서 식별값·소속 버전·원천 URL과 이미 확인한 원문 해시·보관 키를 바꾸지 못하게 한다. 아직 NULL인 파일 해시·키는 수집 완료 시 최초로 채울 수 있다.';

CREATE TRIGGER tr_notice_document_source_guard BEFORE UPDATE ON housing."notice_document" FOR EACH ROW EXECUTE FUNCTION housing.guard_notice_document();

COMMENT ON TRIGGER tr_notice_document_source_guard ON housing."notice_document" IS '문서 식별값·소속 버전·원천 URL과 이미 확인한 원문 해시·보관 키를 바꾸지 못하게 한다. 아직 NULL인 파일 해시·키는 수집 완료 시 최초로 채울 수 있다.';

-- [AI] 정정 요약은 확정하면 고치지 않는다. 미계산·실패 요약만 다시 계산해 갱신할 수 있다

CREATE FUNCTION housing.guard_change_summary() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='정정 요약은 삭제하지 않습니다'; END IF;
 IF OLD.status NOT IN ('NOT_COMPUTED','FAILED') OR
    (NEW.change_summary_id,NEW.source_change_summary_id,NEW.notice_id,NEW.from_notice_version_id,NEW.from_rule_revision,NEW.to_notice_version_id,NEW.to_rule_revision,NEW.created_at)
    IS DISTINCT FROM (OLD.change_summary_id,OLD.source_change_summary_id,OLD.notice_id,OLD.from_notice_version_id,OLD.from_rule_revision,OLD.to_notice_version_id,OLD.to_rule_revision,OLD.created_at) THEN
   RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='확정한 정정 요약과 비교 대상은 바꾸지 않습니다';
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.guard_change_summary() IS '정정 요약의 비교 대상·식별값을 고정하고, 미계산·실패 상태의 요약만 재계산 결과로 갱신하게 한다.';

CREATE TRIGGER tr_change_summary_guard BEFORE UPDATE OR DELETE ON housing."change_summary" FOR EACH ROW EXECUTE FUNCTION housing.guard_change_summary();

COMMENT ON TRIGGER tr_change_summary_guard ON housing."change_summary" IS '확정한 정정 요약의 수정·삭제를 막는다.';

CREATE FUNCTION housing.activate_notice_revision(p_notice_version_id bigint,p_rule_revision integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,housing AS $$
DECLARE v_current integer; v_published timestamptz; v_status text;
BEGIN
 SELECT rule_revision INTO v_current FROM housing.notice_version WHERE notice_version_id=p_notice_version_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='공고 버전이 없습니다'; END IF;
 IF v_current IS NOT NULL AND p_rule_revision<v_current THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='이전 개정으로 되돌릴 수 없습니다'; END IF;
 SELECT published_at,processing_status INTO v_published,v_status FROM housing.notice_revision
 WHERE notice_version_id=p_notice_version_id AND rule_revision=p_rule_revision FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='규칙 개정이 없습니다'; END IF;
 IF v_status NOT IN ('COMPLETE','PARTIALLY_UNRESOLVED') THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='실패한 개정은 활성화하지 않습니다'; END IF;
 -- 스키마·조건식·동일 차수 참조·근거의 의미 검증은 호출 전에 완료해야 한다.
 IF v_published IS NULL THEN
   UPDATE housing.notice_revision SET published_at=clock_timestamp()
   WHERE notice_version_id=p_notice_version_id AND rule_revision=p_rule_revision;
 END IF;
 UPDATE housing.notice_version SET rule_revision=p_rule_revision WHERE notice_version_id=p_notice_version_id;
END $$;

COMMENT ON FUNCTION housing.activate_notice_revision(bigint,integer) IS '공고 버전과 해당 차수를 잠근 뒤 완료 또는 일부 판정불가인 분석 결과를 공개하고 현재 규칙 차수를 갱신한다. 실패한 결과와 과거 차수로의 후퇴는 거부한다. 스키마·원문·참조의 의미 검증을 완료한 적재 역할만 호출한다.';

CREATE FUNCTION housing.guard_prepared_state() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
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

COMMENT ON FUNCTION housing.guard_prepared_state() IS '통합 준비사항의 소유·종류·출처·단계를 변경하지 못하게 한다. DOCUMENT의 준비 상태·발급일·재확인 값은 실제 제출 후 읽기 전용이다. 다른 종류에는 서류 전용 수정 제한을 적용하지 않는다.';

CREATE TRIGGER tr_preparation_item_readonly BEFORE UPDATE ON housing."preparation_item" FOR EACH ROW EXECUTE FUNCTION housing.guard_prepared_state();

COMMENT ON TRIGGER tr_preparation_item_readonly ON housing."preparation_item" IS '통합 준비사항의 소유·종류·출처·단계를 변경하지 못하게 한다. DOCUMENT의 준비 상태·발급일·재확인 값은 실제 제출 후 읽기 전용이다. 다른 종류에는 서류 전용 수정 제한을 적용하지 않는다.';

CREATE FUNCTION housing.fill_preparation_source_key() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,housing AS $$
DECLARE v_kind text;
BEGIN
 IF NEW.item_kind='DOCUMENT' THEN
   SELECT source_doc_requirement_id INTO NEW.requirement_source_key FROM housing.document_requirement
   WHERE doc_requirement_id=NEW.doc_requirement_id;
   IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='서류 요건이 없습니다'; END IF;
   NEW.guidance_source_key:=NULL;
   IF TG_OP='INSERT' AND NEW.preparation_state IS NULL THEN NEW.preparation_state:='UNPREPARED'; END IF;
 ELSIF NEW.item_kind='PROCEDURE' THEN
     SELECT source_notice_action_id INTO NEW.guidance_source_key FROM housing.procedure_guidance
     WHERE notice_action_id=NEW.notice_action_id;
     IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='23503', MESSAGE='절차 안내가 없습니다'; END IF;
   NEW.requirement_source_key:=NULL;
   SELECT action_kind INTO v_kind FROM housing.procedure_guidance WHERE notice_action_id=NEW.notice_action_id;
   IF v_kind='DOC_SUBMIT' THEN
     IF NEW.stage IS NULL OR NEW.is_completed IS NOT NULL THEN
       RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='서류 제출 절차는 단계가 필수이며 완료는 실제 제출 사실에서 읽습니다';
     END IF;
   ELSE
     IF NEW.stage IS NOT NULL THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='일반 절차는 서류 제출 단계를 갖지 않습니다'; END IF;
     IF TG_OP='INSERT' AND NEW.is_completed IS NULL THEN NEW.is_completed:=false; END IF;
     IF NEW.is_completed IS NULL THEN RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='일반 절차의 진행 여부는 필수입니다'; END IF;
   END IF;
 ELSE
   NEW.requirement_source_key:=NULL; NEW.guidance_source_key:=NULL;
   IF TG_OP='INSERT' AND NEW.is_completed IS NULL THEN NEW.is_completed:=false; END IF;
 END IF;
 RETURN NEW;
END $$;

COMMENT ON FUNCTION housing.fill_preparation_source_key() IS '종류별로 원 요건·절차 키를 계산하고 최초 준비 상태를 초기화한다. DOC_SUBMIT은 단계 필수·직접 완료 저장 금지이며 실제 제출 사실에서 완료를 읽는다. 같은 판본의 차수 간 중복 방지 키는 클라이언트 입력으로 우회하지 못한다.';

CREATE TRIGGER tr_preparation_item_source_key BEFORE INSERT OR UPDATE ON housing."preparation_item" FOR EACH ROW EXECUTE FUNCTION housing.fill_preparation_source_key();

COMMENT ON TRIGGER tr_preparation_item_source_key ON housing."preparation_item" IS '종류별로 원 요건·절차 키를 계산하고 최초 준비 상태를 초기화한다. DOC_SUBMIT은 단계 필수·직접 완료 저장 금지이며 실제 제출 사실에서 완료를 읽는다. 같은 판본의 차수 간 중복 방지 키는 클라이언트 입력으로 우회하지 못한다.';


CREATE VIEW housing.preparation_item_detail AS
SELECT p.*,
 CASE p.item_kind WHEN 'DOCUMENT' THEN d.name WHEN 'PROCEDURE' THEN g.source_label ELSE p.title END AS display_title,
 CASE WHEN p.item_kind='PROCEDURE' THEN COALESCE(s.end_date_value, s.date_value) ELSE p.due_date END AS display_due_date,
 CASE WHEN p.item_kind='PROCEDURE' THEN CASE WHEN s.end_date_value IS NOT NULL THEN s.end_time_value ELSE s.time_value END ELSE p.due_time END AS display_due_time,
 CASE WHEN p.item_kind='DOCUMENT' THEN p.preparation_state IN ('PREPARED','REPLACED_BY_MYMY')
      WHEN p.item_kind='PROCEDURE' AND g.action_kind='DOC_SUBMIT' THEN EXISTS
        (SELECT 1 FROM housing.document_submission_fact f WHERE f.housing_application_record_id=p.housing_application_record_id AND f.stage=p.stage)
      ELSE p.is_completed END AS completion_state
FROM housing.preparation_item p
LEFT JOIN housing.document_requirement d ON d.doc_requirement_id=p.doc_requirement_id
LEFT JOIN housing.procedure_guidance g ON g.notice_action_id=p.notice_action_id
LEFT JOIN housing.notice_schedule s ON s.schedule_item_id=g.deadline_schedule_item_id;
COMMENT ON VIEW housing.preparation_item_detail IS '저장 행을 추가하지 않는 준비사항 조회 뷰. 공고 출처 제목·공통 기한과 종류별 완료 표시를 원본·실제 제출 사실에서 읽는다. 서류별 상대 기한 계산을 대신하지 않는다.';


COMMENT ON COLUMN housing.preparation_item_detail."preparation_item_id" IS '준비사항의 내부 BIGINT 기본키. DB의 GENERATED ALWAYS AS IDENTITY로 발급하고 Java Long에 대응한다.';

COMMENT ON COLUMN housing.preparation_item_detail."housing_application_record_id" IS '준비사항을 소유하는 신청 기록의 내부 BIGINT 키. 회원의 실제 신청 한 건에 종속되며 소유 신청 삭제 시 함께 삭제한다.';

COMMENT ON COLUMN housing.preparation_item_detail."item_kind" IS '준비사항의 종류. DOCUMENT 서류 준비, PROCEDURE 공고 절차 진행, CUSTOM 직접 추가. 물리 저장의 구분이며 서로 다른 업무 의미를 같은 완료 사실로 취급하지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."notice_id" IS '공고 출처 항목의 공고 내부 BIGINT 키. DOCUMENT·PROCEDURE는 필수이며 소유 신청과 같은 공고여야 한다. CUSTOM은 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."notice_version_id" IS '준비사항이 참조하는 공고 판본의 내부 BIGINT 키. DOCUMENT·PROCEDURE는 필수, CUSTOM은 NULL. 소유 신청의 최초 등록 판본과 달라도 같은 공고의 최신 판본을 참조할 수 있다.';

COMMENT ON COLUMN housing.preparation_item_detail."rule_revision" IS '서류 요건·절차 안내를 추출한 차수. DOCUMENT·PROCEDURE는 필수이며 참조 객체와 일치한다. CUSTOM은 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."doc_requirement_id" IS 'DOCUMENT 항목이 참조하는 서류 요건의 내부 BIGINT 키. 판본·차수·제출 단계까지 복합 FK로 검사한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."notice_action_id" IS 'PROCEDURE 항목이 참조하는 절차 안내의 내부 BIGINT 키. 판본·차수와 함께 FK로 검사한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."stage" IS 'DOCUMENT의 서류 제출 단계. DOC_SUBMIT 절차도 실제 제출 사실을 읽을 단계가 필수다. 그 밖의 절차와 CUSTOM은 NULL이며 신청 상태 코드와 구별한다.';

COMMENT ON COLUMN housing.preparation_item_detail."target_key" IS 'DOCUMENT의 대상자 구분 키. 동일 서류도 본인·세대원별로 준비 상태가 다르므로 필수로 저장한다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."preparation_state" IS 'DOCUMENT 전용 서류 준비 상태. UNPREPARED·PREPARED·REPLACED_BY_MYMY. INSERT에서 미지정 시 UNPREPARED로 초기화한다. 다른 종류는 NULL이며 별도 is_completed를 함께 저장하지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."issued_on" IS 'DOCUMENT 전용 실제 서류 발급일. 모르면 NULL이며 저장 시각을 대신 채우지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."needs_reconfirmation" IS '서류 요건 변경으로 재확인이 필요한지. DOCUMENT에서 true이면 준비 상태는 UNPREPARED여야 한다. 다른 종류는 false다.';

COMMENT ON COLUMN housing.preparation_item_detail."title" IS 'CUSTOM 전용 사용자가 입력한 제목. 공백 아닌 값이 필수다. 공고 출처 항목은 NULL이며 표시 제목은 요건 이름 또는 절차 원문 명칭에서 읽는다.';

COMMENT ON COLUMN housing.preparation_item_detail."due_date" IS 'CUSTOM 전용 선택 기한 날짜. 날짜가 없으면 NULL. 공고의 공통 기한을 회원마다 복사하지 않으며 DOCUMENT·PROCEDURE는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."due_time" IS 'CUSTOM 전용 선택 기한 시각. due_date가 있을 때만 허용한다. 날짜만 입력한 기한에 임의 시각을 붙이지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."is_completed" IS 'CUSTOM과 일반 PROCEDURE의 진행 완료 여부. INSERT에서 미지정 시 false로 초기화한다. DOCUMENT는 준비 상태, DOC_SUBMIT 절차는 실제 제출 사실에서 계산하므로 이 컬럼은 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."is_current" IS '현재 준비 화면에서 사용하는 항목인지 나타내는 값. false인 과거 항목도 이력으로 보존하며 완료 여부와 별개로 관리한다.';

COMMENT ON COLUMN housing.preparation_item_detail."requirement_source_key" IS 'DOCUMENT가 참조한 source_doc_requirement_id를 DB가 복사하는 파생 업무 키. 재추출로 내부 PK가 달라져도 같은 판본·신청·단계·대상자의 현재 요건 중복을 막는다. 직접 입력한 값은 신뢰하지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."guidance_source_key" IS 'PROCEDURE가 참조한 source_notice_action_id를 DB가 복사하는 파생 업무 키. 같은 판본의 차수 간 현재 절차 중복을 막는다. 직접 입력한 값은 신뢰하지 않는다. 다른 종류는 NULL이다.';

COMMENT ON COLUMN housing.preparation_item_detail."memo" IS '회원이 직접 추가한 CUSTOM 준비사항의 선택 메모. 공고 원문이나 제출 사실을 대신하지 않으며 다른 종류에는 저장하지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."display_title" IS '공고 요건·절차의 원문 표시명 또는 직접 추가 제목. 개인 행에 공고 문구를 복사하지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."display_due_date" IS '절차에 연결된 공고 일정의 기한(기간 일정이면 끝 날짜, 단일 일정이면 그 날짜) 또는 직접 추가 기한. 추후 공지·개별 안내는 날짜를 만들지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."display_due_time" IS '공고에 명시된 절차 시각 또는 직접 입력한 기한 시각. 날짜만 있는 일정에 임의 시각을 만들지 않는다.';

COMMENT ON COLUMN housing.preparation_item_detail."completion_state" IS '서류는 준비 상태, DOC_SUBMIT 절차는 단계별 실제 제출 사실, 그 밖의 항목은 진행 체크에서 계산한 표시 값.';

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA housing FROM PUBLIC;
