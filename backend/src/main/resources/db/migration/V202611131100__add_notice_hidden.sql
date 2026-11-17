SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 잘못 적재한 공고를 지우지 않고 서비스 조회에서 뺀다(S15P31A303-762).
-- 공개한 차수·판정 기록이 공고를 RESTRICT로 참조해 행을 지울 수 없기 때문이다.
ALTER TABLE housing."notice"
    ADD COLUMN "hidden_at" timestamptz(6),
    ADD COLUMN "hidden_reason" text;

COMMENT ON COLUMN housing."notice"."hidden_at" IS '운영자가 공고를 서비스에서 내린 시각. NULL이면 보인다. 값이 있으면 공고 목록·검색·상세와 회원의 신청 기록·북마크·좋아요·마감 알림·판정 입력에서 뺀다. 행과 연결 기록은 지우지 않으며 NULL로 되돌리면 다시 보인다.';

COMMENT ON COLUMN housing."notice"."hidden_reason" IS '공고를 내린 이유를 남기는 운영 메모. 화면에 보이지 않는다.';
