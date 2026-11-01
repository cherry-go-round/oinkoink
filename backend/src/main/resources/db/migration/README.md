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
- SH(295): `V202611012300__set_sh_supply_type_codes.sql`이 SH 행의 `source_codes_json`(게시판 주택임대 종류 코드 `splyTy`)을 채우고 신혼·신생아 매입임대Ⅰ·Ⅱ·영구임대 3행을 더한다. 나머지 SH 유형은 S15P31A303-307.

## 계정과 권한 (S15P31A303-158)

마이그레이션은 소유자 계정(개발 서버 `oinkoink`)으로 돌고, 앱은 권한이 좁은 계정으로 붙는다. 권한은 `V202610301100__create_db_roles.sql`에 있고, `ai_api`의 공고 테이블·매핑표 SELECT는 `V202610301254__grant_ai_api_notice_select.sql`(-276 판정 DB 로더)이 더했다.

| 계정 | 쓰는 곳 | 회원 테이블 7개 | 공고 테이블 17개 | `batch_job` | `supply_type_mapping` |
| --- | --- | --- | --- | --- | --- |
| `oinkoink` | Flyway, 사람의 관리 작업 | 소유자 | 소유자 | 소유자 | 소유자 |
| `backend` | backend 앱 | SELECT·INSERT·UPDATE·DELETE | SELECT | SELECT | SELECT |
| `ai_worker` | ai-worker | 없음 | SELECT·INSERT, 5개만 UPDATE | SELECT·UPDATE | SELECT |
| `ai_api` | ai-api | 없음 | SELECT | SELECT·INSERT | SELECT |

- AI 계정에는 DELETE가 없다. 옛 공고 버전·판정 근거를 지우지 않는다.
- **새 테이블을 만드는 마이그레이션은 같은 파일에 GRANT를 함께 쓴다.** 소유자만 쓸 수 있는 테이블이 생기면 앱이 그 테이블을 못 읽는다. `DbRolePermissionTest`가 housing의 모든 테이블이 권한 표에 있는지 확인하므로, 새 테이블을 테스트의 분류에도 추가한다.
- 권한을 바꿀 때도 새 파일로 GRANT·REVOKE를 추가한다. 머지된 파일은 고치지 않는다.
- 테스트는 계정 하나(`oinkoink_test`)로 돌지만, 같은 계정과 권한이 만들어지고 `DbRolePermissionTest`가 계정별 권한을 확인한다.

## 확인

`./gradlew test`가 빈 테스트용 PostgreSQL에 모든 마이그레이션을 적용하고 엔티티와 비교한다(`FlywayMigrationTest`, CI `be-test`). 머지된 파일을 고친 경우(체크섬 불일치)는 테스트 DB가 매번 새로 만들어져 테스트에서는 잡히지 않고 개발 서버 배포에서 실패한다.
