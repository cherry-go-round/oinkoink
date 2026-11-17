# db/migration

Flyway 마이그레이션 SQL을 두는 곳이다(S15P31A303-55). 백엔드가 시작할 때 아직 적용하지 않은 파일을 버전 순서대로 적용하고, 적용 기록을 DB의 `flyway_schema_history` 테이블에 남긴다.

## 파일 이름

```
V<yyyyMMddHHmm>__<설명>.sql
예: V202610301500__create_ai_schema.sql
```

- 버전은 파일을 만든 시각(한국 시간, 분 단위)이다. 여러 티켓이 동시에 파일을 추가해도 `V1`·`V2` 순번처럼 번호가 겹치지 않는다.
- `V`는 대문자, 버전과 설명 사이는 밑줄 **두 개**(`__`)다. 설명은 영문 소문자·숫자·밑줄로 쓴다.
- 이름 규칙이 틀린 `.sql` 파일이 있으면 앱 시작에 실패한다(`spring.flyway.validate-migration-naming: true`). 이 README처럼 `.sql`이 아닌 파일은 무시된다.

## 규칙

- **develop에 머지된 파일은 고치지 않는다.** 이미 적용된 파일의 내용이 바뀌면 Flyway가 체크섬 불일치로 시작을 거부한다. 바꿀 것이 있으면 새 파일을 추가한다.
- 내 브랜치의 파일보다 늦은 버전이 develop에 먼저 머지됐다면, rebase 후 내 파일의 버전을 지금 시각으로 올린다. 개발 서버는 이미 적용된 버전보다 이른 파일을 적용하지 않는다(`outOfOrder` 꺼짐).
- 테이블은 마이그레이션으로만 만든다. Hibernate는 `ddl-auto: validate`라 엔티티와 테이블이 어긋나면 앱 시작에 실패한다. 엔티티를 추가·변경하는 MR에는 대응하는 마이그레이션을 함께 넣는다.
- `public`이 아닌 스키마(예: ai)를 쓰는 티켓은 해당 마이그레이션에서 `create schema`와 권한을 직접 다룬다.

## 공급 유형 매핑 (S15P31A303-297)

`supply_type_mapping`의 행은 마이그레이션으로 넣는다. 첫 데이터는 `V202611011900__seed_supply_type_mapping.sql`이다.

- `supply_type_key`는 AI 추출 계약의 `product_key`와 같게 쓴다. AI 저장 코드는 공고를 저장할 때만 같은 키의 매핑에 연결하므로, 매핑을 추가하는 파일에서 이미 저장된 공고도 함께 연결한다(첫 파일의 `UPDATE` 참고).
- `judgment_enabled`는 기본 `false`로 넣는다. 판정을 여는 유형은 실제 추출 규칙으로 판정을 대조한 결과(S15P31A303-283 등)를 근거로 새 파일에서 켠다. 개발 서버에서 확인용으로 켤 때는 소유자 계정으로 바꾸고 해당 티켓의 결과 문서에 남긴다.
- SH(295): `V202611012300__set_sh_supply_type_codes.sql`이 SH 행의 `source_codes_json`(게시판 주택임대 종류 코드 `splyTy`)을 채우고 신혼·신생아 매입임대Ⅰ·Ⅱ·영구임대 3행을 더한다. `V202611070720__add_sh_supply_types.sql`(S15P31A303-307)이 전세임대 2·매입임대 4·청년안심주택·재개발임대 8행을 더하고 매입임대 행에 13 코드를 더한다. `V202611111451__add_sh_held_supply_types.sql`(S15P31A303-541)이 307에서 보류한 보증금지원형 장기안심주택(05)·희망하우징(06, 둘 다 `LOCAL_PROGRAM`)·공공·주거환경임대(02, `LEGACY_PUBLIC`) 3행을 더한다. 공공원룸·두레주택·협동조합주택 등은 미분류로 남는다.
- GH(296): `V202611021800__set_gh_supply_type_codes.sql`이 GH 행의 `source_codes_json`(목록 유형 이름 `bizTyNm`)을 채운다. 공공임대는 행을 더하지 않아 미분류로 남는다.

## 계정과 권한 (S15P31A303-158)

지역 테이블의 추가 권한은 아래 「지역 사전·공고 지역 연결」을 함께 따른다.

마이그레이션은 소유자 계정(개발 서버 `oinkoink`)으로 돌고, 앱은 권한이 좁은 계정으로 붙는다. 권한은 `V202610301100__create_db_roles.sql`에 있고, `ai_api`의 공고 테이블·매핑표 SELECT는 `V202610301254__grant_ai_api_notice_select.sql`(-276 판정 DB 로더)이 더했다.

| 계정 | 쓰는 곳 | 회원 테이블 7개 | 공고 테이블 17개 | `batch_job` | `supply_type_mapping` |
| --- | --- | --- | --- | --- | --- |
| `oinkoink` | Flyway, 사람의 관리 작업 | 소유자 | 소유자 | 소유자 | 소유자 |
| `backend` | backend 앱 | SELECT·INSERT·UPDATE·DELETE | SELECT | SELECT | SELECT |
| `ai_worker` | ai-worker | 없음 | SELECT·INSERT, 5개만 UPDATE | SELECT·UPDATE | SELECT |
| `ai_api` | ai-api | 없음 | SELECT | SELECT·INSERT | SELECT |

- AI 계정에는 DELETE가 없다. 옛 공고 버전·판정 근거를 지우지 않는다.
- 회원 업무가 더한 `refresh_token`(-166)·`member_term_agreement`(-167, 약관 동의 내역)는 회원 테이블과 같이 `backend`만 SELECT·INSERT·UPDATE·DELETE를 갖는다. 둘 다 회원 삭제 시 함께 삭제된다(ON DELETE CASCADE).
- 회원 프로필 표 `member_profile_basic`·`member_profile_extra`·`member_profile_checklist`·`member_household_person`(-281, ADR 0009)도 `backend`만 SELECT·INSERT·UPDATE·DELETE를 갖고 회원 삭제 시 함께 삭제된다. 칼럼 이름은 컬럼 카탈로그 컬럼명과 같고 `MemberProfileMigrationTest`가 `ProfileCatalog`와 대조한다. 칼럼 이름이 길어 제약 이름은 `ck_mpb__`·`ck_mpe__`·`ck_mpc__`·`ck_mhp__`로 줄였다(63자 제한). 세대원 행의 출처(`origin`: 온보딩 인원으로 만듦·따로 사는 가족)와 순서(`ordinal`)는 `V202611051542__add_household_person_origin.sql`(-455, ADR 0012)이 더했다. 카탈로그 항목을 더하거나 타입을 바꾸면 새 마이그레이션과 `ProfileCatalog`를 한 MR에 고친다. 프로필 시점별 값 `member_profile_fact_history`(-578, ADR 0020)도 같은 권한이며, `V202611091420__create_member_profile_fact_history.sql`이 기존 회원의 대상 칸 값을 첫 행으로 채웠다.
- 공고 단지 위치 `notice_complex`(-505)는 `ai_worker`가 SELECT·INSERT·UPDATE(다시 구할 때 덮어씀), `backend`가 SELECT를 갖는다. `ai_api`에는 주지 않는다. 기관 API의 수집 값이라 규칙 차수와 무관하다.
- 단지 주택형 `notice_complex_house_type`과 기관 API 응답 원본 `notice_source_response`(-783)도 `notice_complex`와 같은 권한이다. LH는 한 공고 안에서 단지명을 단지·이미지·일정·공급 블록에 같은 글자로 주므로, ai_worker가 단지명으로 주택형(공급정보)과 일정(`notice_complex.schedule_json`)을 단지에 붙인다. 단지 이미지 문서 행은 `notice_document.payload_json.complex_name`에 단지명을 둔다.
- 모집단위·주택형 → 공고 단지 연결 `recruitment_unit_complex_link`·`house_type_complex_link`(-784)도 `notice_complex`와 같은 권한이다. 추출 모집단위 이름과 기관 단지 이름, 추출 주택형과 기관 공급 주택형은 표기가 달라, ai_worker가 적재할 때 규칙으로 맞춰 저장한다. 추출 표는 고치지 않고 차수마다 행 id로 가리킨다. 같은 주택형을 묶는 키는 `notice_complex_house_type.house_type_key`다. 못 맞춘 행은 연결 행이 없다.
- 공고별 주택 찜 `notice_house_like`(-533, ADR 0021)는 회원 테이블과 같이 `backend`만 SELECT·INSERT·UPDATE·DELETE를 갖고 회원 삭제 시 함께 삭제된다. 저장한 주택은 같은 표의 `saved_at`이고 회원·공고마다 하나다(부분 유일 인덱스). 주택은 모집단위 행 id가 아니라 `natural_key`·주택형으로 가리켜 모집단위 FK가 없다.
- 공고 북마크 `notice_bookmark`(-738, ADR 0029)는 `backend`만 SELECT·INSERT·DELETE 권한을 갖고 회원 삭제 시 함께 삭제된다. 회원·공고 복합 기본키가 중복 저장을 막는다.
- 직접 확인 조건 「해당 없음」 체크 `direct_check_confirmation`(-665, ADR 0026)도 회원 테이블과 같이 `backend`만 SELECT·INSERT·UPDATE·DELETE를 갖고 회원 삭제 시 함께 삭제된다. 규칙은 공고 버전과 `source_rule_id`로 가리켜 규칙 차수 칸과 규칙 행 FK가 없다. 판정 요청에 실리지 않는다.
- **새 테이블을 만드는 마이그레이션은 같은 파일에 GRANT를 함께 쓴다.** 소유자만 쓸 수 있는 테이블이 생기면 앱이 그 테이블을 못 읽는다. `DbRolePermissionTest`가 housing의 모든 테이블이 권한 표에 있는지 확인하므로, 새 테이블을 테스트의 분류에도 추가한다.
- 권한을 바꿀 때도 새 파일로 GRANT·REVOKE를 추가한다. 머지된 파일은 고치지 않는다.
- 테스트는 계정 하나(`oinkoink_test`)로 돌지만, 같은 계정과 권한이 만들어지고 `DbRolePermissionTest`가 계정별 권한을 확인한다.

## 지역 사전·공고 지역 연결 (S15P31A303-353)

`V202611021250__create_regions_and_notice_region_links.sql`은 공통 지역 사전과 모집단위의 다지역 연결을 만든다.
초기 데이터는 [행정표준코드 법정동 전체자료](https://www.code.go.kr/stdcode/regCodeL.do)의
2026-11-02 다운로드에서 `존재`이며 코드가 `00000`으로 끝나는 시·도/시·군·구 284개를 가져왔다.
일반구의 소속 시도 보존하며 세종의 실제 시·도 코드는 36110이다.
다운로드 ZIP SHA-256: `44A3FE4CACF88CE98E35FB883807D2725B589F427FF4D73EE40B914D1286BACD`.

- `region`: backend·ai_worker SELECT. 이름·별칭이 아닌 `region_code`를 외래키로 사용한다.
- `recruitment_unit_region`: backend SELECT, ai_worker SELECT·INSERT. REGIONAL/NATIONWIDE/UNKNOWN을 구별한다.
- `link_recruitment_unit_regions(version, revision)`: 새 적재의 같은 트랜잭션에서 호출한다. ai_worker만 실행 권한을 갖는다.
  기존 데이터는 마이그레이션이 채운다. backend의 읽기 요청에서는 호출하지 않는다.
- 단지 주소 대체(S15P31A303-629, `V202611111500__link_unit_regions_from_complexes.sql`): 한 차수의 모집단위가 모두
  UNKNOWN이면 `link_unit_regions_from_complexes`가 그 버전 `notice_complex` 주소(도로명 → 지번 → 원문)의 시·군·구로
  UNKNOWN 행을 바꾼다. 단지가 여럿이면 단지들의 지역을 모든 모집단위에 잇는다(모집단위와 단지를 짝짓지 않는다).
  연결 함수 끝에서 부르고, 단지가 차수 저장 뒤 들어오면 `notice_complex` 트리거가 그 버전의 차수를 다시 연결한다.
  ai_worker에 DELETE가 없어 `SECURITY DEFINER`로 돌고 ai_worker만 실행 권한을 갖는다. 모집단위 중 하나라도 스스로
  지역·전국을 잡으면 그대로 둔다.
- 데이터에 실제 포함된 새 지역명은 그대로 사용한다. 현재 코드에 대응하는 이전 주소의 광주·전남·강원·전북 명칭은
  지역별 별칭으로 처리한다. 근거가 없는 포괄 범위나 주소 없는 공고를 전국으로 바꾸지 않는다.
- 전남광주통합특별시는 상위 코드 `12000`으로 묶고, 옛 시·군·구 명칭의 정식명과 약칭을 각각 별칭으로 보존한다.
  예: `전라남도 목포시`·`전남 목포시` → `12110`, `광주광역시 동구`·`광주 동구` → `12210`.
  옛 광역명만으로 통합 지역 전체를 연결하지 않는다. 수집 원본 주소는 유지한다.
- 배포 순서는 **backend 마이그레이션 → 새 AI 적재 코드**다. AI 코드를 먼저 배포하면 함수가 없어 적재가 실패한다.
- 지역 개편·별칭 수정은 새 마이그레이션으로 사전과 기존 연결을 함께 점검한다. 머지된 파일은 수정하지 않는다.

## 시연용 테스트 계정 (S15P31A303-399)

`V202611040840__add_member_login_credentials.sql`이 `member`에 `login_id`·`password_hash`를 더하고, 시작 화면의 아이디·비밀번호 로그인(`POST /api/auth/login`)에 쓸 테스트 계정을 넣는다. QA용 계정 10개는 `V202611041030__seed_qa_test_accounts.sql`이, qx16(최종 시연)·qx10~qx24(11/12 팀 QA)은 `V202611111751__seed_qx16_to_qx24_accounts.sql`(S15P31A303-677)이 더한다. qx08~qx26(11/18 시연 연습용 QA)은 `V202611161130__seed_qx08_to_qx26_accounts.sql`(S15P31A303-838)이 더한다. 아이디·비밀번호 회원가입은 없다.

모든 계정은 필수 약관 3종에 동의했고 온보딩 미완료로 시작한다.

| 아이디 | 비밀번호 | 용도 |
| --- | --- | --- |
| `qx001` | `REDACTED_PASSWORD` | 시연 |
| `qx15` | `REDACTED_PASSWORD` | QA |
| `qx06` | `REDACTED_PASSWORD` | QA |
| `qx17` | `REDACTED_PASSWORD` | QA |
| `qx02` | `REDACTED_PASSWORD` | QA |
| `qx03` | `REDACTED_PASSWORD` | QA |
| `qx04` | `REDACTED_PASSWORD` | QA |
| `qx05` | `REDACTED_PASSWORD` | QA |
| `qx14` | `REDACTED_PASSWORD` | QA |
| `qx09` | `REDACTED_PASSWORD` | QA |
| `qx12` | `REDACTED_PASSWORD` | QA |
| `qx16` | `REDACTED_PASSWORD` | 시연 |
| `qx10` | `REDACTED_PASSWORD` | QA |
| `qx13` | `REDACTED_PASSWORD` | QA |
| `qx21` | `REDACTED_PASSWORD` | QA |
| `qx11` | `REDACTED_PASSWORD` | QA |
| `qx23` | `REDACTED_PASSWORD` | QA |
| `qx24` | `REDACTED_PASSWORD` | QA |
| `qx08` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx19` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx25` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx20` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx18` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx22` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx07` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx27` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx30` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx32` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx31` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx33` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx34` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx35` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx36` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx37` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx38` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx39` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx40` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx41` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx29` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx28` | `REDACTED_PASSWORD` | QA(시연 연습) |
| `qx26` | `REDACTED_PASSWORD` | QA(시연 연습) |

- 개발 서버 DB에도 들어가는 시연용 계정이다. 개인정보를 넣지 않는다.
- DB에는 BCrypt 해시만 있다. 계정을 더하거나 비밀번호를 바꿀 때는 새 마이그레이션으로 하고 이 표를 고친다.

## 검사 실행

`./gradlew test`가 빈 테스트용 PostgreSQL에 모든 마이그레이션을 적용하고 엔티티와 비교한다(`FlywayMigrationTest`, CI `be-check`의 test 구역). 머지된 파일을 고친 경우(체크섬 불일치)는 테스트 DB가 매번 새로 만들어져 테스트에서는 잡히지 않고 개발 서버 배포에서 실패한다.
