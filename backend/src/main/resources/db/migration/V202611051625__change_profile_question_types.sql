-- 추가 질문 형식에 맞춘 프로필 칼럼 타입 (S15P31A303-454 D5) · PostgreSQL 18.x
-- 추가 질문은 국가보훈부 통보 순위를 숫자로(Q12-4), 재당첨 감점 예외를 예/아니오로(Q11-6) 받는다.
-- -281은 두 칼럼을 「허용 값 확정 전 코드」(varchar)로 만들었고, 카탈로그 1.1.0이 INT·BOOL로 정했다.
-- 값이 아직 없다(개발 DB 11/05 확인: 두 칼럼 모두 0행). 값이 있으면 형 변환이 실패해 이 파일이 멈춘다.
-- develop에 머지한 뒤에는 이 파일을 고치지 않는다(db/migration/README.md).

SET LOCAL lock_timeout = '5s';

SET LOCAL statement_timeout = '60s';

ALTER TABLE housing."member_profile_checklist"
    ALTER COLUMN "national_merit_mpva_rank" TYPE integer USING "national_merit_mpva_rank"::integer;

ALTER TABLE housing."member_profile_checklist"
    ADD CONSTRAINT ck_mpc__national_merit_mpva_rank_range CHECK ("national_merit_mpva_rank" >= 1);

ALTER TABLE housing."member_profile_extra"
    ALTER COLUMN "long_jeonse_minus_exception" TYPE boolean USING "long_jeonse_minus_exception"::boolean;

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_mpva_rank" IS '보훈: 국가보훈부 통보 순위(1 이상). 추가 질문 Q12-4';

COMMENT ON COLUMN housing."member_profile_checklist"."national_merit_mpva_rank_state" IS '보훈: 국가보훈부 통보 순위의 응답 상태. ANSWERED 답함, NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';

COMMENT ON CONSTRAINT ck_mpc__national_merit_mpva_rank_range ON housing."member_profile_checklist" IS '통보 순위는 1부터 센다.';

COMMENT ON COLUMN housing."member_profile_extra"."long_jeonse_minus_exception" IS '(2-3) 재당첨 감점 예외(결혼·출산·부모 부양·사망으로 가족 수가 바뀌어 다른 면적으로 옮김)에 해당하는지. 추가 질문 Q11-6';

COMMENT ON COLUMN housing."member_profile_extra"."long_jeonse_minus_exception_state" IS '(2-3) 재당첨 감점 예외 해당 여부의 응답 상태. ANSWERED 답함(아니요는 false), NOT_APPLICABLE 앞 질문의 답 때문에 묻지 않음, UNKNOWN 잘 모르겠어요(넘어가기), NOT_ANSWERED 아직 묻지 않음.';
