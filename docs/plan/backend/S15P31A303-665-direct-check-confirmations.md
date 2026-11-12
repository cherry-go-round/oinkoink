# S15P31A303-665 — 직접 확인 조건 「해당 없음」 체크 저장·조회 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-665 (11/11 「진행 중」으로 바꿈)
- 브랜치: `feat/S15P31A303-665-direct-check-confirmations` (develop `316f7675`에서 땀, 워크트리 `.claude/worktrees/S15P31A303-665-direct-check-confirmations`)
- 크기: 큼. DB 표·공개 API·명세를 바꾼다.
- 완료 기준(Jira 그대로):
  - [ ] 직접 확인 줄의 「해당 없음」 체크·해제를 회원·공고 버전·조건별로 저장한다. 같은 요청을 다시 보내도 결과가 같다
  - [ ] 줄별 체크 여부를 A3 조건 응답으로 내려 준다. 목록 상태(확인 전·확인 중·확인 완료)와 체크 수·전체 수는 FE가 센다(11/11 D1·D4로 고침)
  - [ ] 체크는 판정 결과(A1·A3 결과, 판정 기록)를 바꾸지 않는다(테스트)
  - [ ] 공고 버전이 바뀌거나 규칙을 다시 뽑아 조건이 사라지면 그 체크는 쓰지 않는다
  - [ ] DB 마이그레이션을 더한다(DB 담당 가은님 승인)
  - [ ] FE-BE API 명세를 갱신하고 FE S15P31A303-485와 칸 이름·모양을 맞춘다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, 결과 문서 작성

## 왜 필요한가

공고 상세 1단계 「신청 전에 직접 확인하세요」 목록에는 결격 직접 확인 줄(A3 `reasonCode` `DIRECT_CHECK`)이 모인다. 앱이 판정하지 않고 사용자가 공고문을 읽고 스스로 확인하는 줄이다. 11/11 지영 결정(S15P31A303-484)은 다음과 같다.

- 줄마다 「해당 없음」 체크박스를 둔다. 목록 전체에 확인 상태(확인 전·확인 중·확인 완료)를 보인다.
- 체크는 서버에 저장한다. 다른 기기에서도 보인다.
- 체크해도 판정 결과는 바뀌지 않는다. 직접 확인 줄은 원래 판정 종합에서 빠져 있다.
- 해당하는 사람은 체크하지 않는다. 화면은 「해당하면 이 공고에 신청할 수 없어요」를 목록에 한 번 보인다(FE S15P31A303-485).

지금은 체크를 저장할 곳도, 내려 줄 칸도 없다.

## 지금 코드에서 확인한 것

- A3(`AssessmentConditionService`, `ConditionAssembler`)는 판정 기록 JSON만 읽어 조건을 만든다. `conditionId`는 규칙의 `source_rule_id`, `reasonCode`는 판정 응답의 `main_reason`이다.
- A3는 신청 구분 하나(`assessmentId` = `"{기록 id}:{trackId}"`)의 조건만 준다. 같은 결격 규칙이 여러 신청 구분에 같이 나올 수 있다.
- 공고별 응답 표 `notice_specific_response.answers_json`은 판정 요청에 실리고 재사용 키에 들어간다(-309). 여기에 체크를 넣으면 체크할 때마다 다시 판정된다. 그래서 체크는 이 칸에 넣지 않는다.
- 개발 DB에서 같은 공고 버전의 규칙을 다시 뽑아도 `source_rule_id`는 그대로였다(버전 36의 차수 0~4가 모두 `R-b4fd83a5-B13-03` 등). 공고 버전이 바뀌면 id 앞부분(공고문 해시)이 바뀐다. 규칙의 `natural_key`는 신청 구분·항목 단위(`GENERAL|GENERAL|DEFAULT|-|APPLY|OTHER_DUPLICATE`)라 규칙 하나를 가리키지 못한다.
- 팀 API 모양: 켜기는 `PUT`, 끄기는 `DELETE`(찜 F2·F3, 저장 F4·F5).

## 결정 — 하나씩 확인받는다

### D1. 체크를 어느 API로 주고받나 — A로 정함(11/11)

| 안 | 조회 | 저장 | 장점 | 단점 |
| --- | --- | --- | --- | --- |
| **A. A3 조건에 칸을 더하고, 저장 API만 새로 (추천)** | A3 `conditions[]`의 직접 확인 줄에 `checked` | `PUT`·`DELETE /me/assessments/{assessmentId}/direct-checks/{conditionId}`(새 A31·A32) | FE가 이미 A3로 목록을 그리므로 부를 API가 늘지 않는다. 체크와 줄이 같은 응답에 있어 어긋나지 않는다 | A3가 판정 기록 밖의 표를 한 번 더 읽는다 |
| B. 조회·저장 API를 모두 새로 | 새 `GET …/direct-checks` | A와 같음 | A3는 판정 기록만 읽는 그대로다 | FE가 A3와 새 API를 둘 다 부르고 둘을 `conditionId`로 맞춰야 한다 |

- 저장 경로를 공고 id(`/me/notices/{noticeId}/…`)가 아니라 `assessmentId`로 두는 이유: A3는 이전 기준 결과(`freshness: PREVIOUS`)처럼 지금 버전이 아닌 기록을 보여 줄 때가 있다. 화면에 보이는 줄과 같은 공고 버전에 체크해야 한다.
- 같은 요청을 다시 보내도 결과가 같다(멱등): `PUT`을 두 번 보내도 체크 한 줄, `DELETE`를 두 번 보내도 체크 없음이다.

### D2. 체크를 무엇에 묶나 — A로 정함(11/11)

| 안 | 키 | 공고 정정(새 버전) | 규칙 다시 뽑기(같은 버전, 새 차수) |
| --- | --- | --- | --- |
| **A. 회원 + 공고 버전 + 규칙 id (추천)** | `member_id`, `notice_version_id`, `source_rule_id` | 새 버전은 규칙 id가 달라 체크가 넘어가지 않는다 | 같은 규칙이 남아 있으면 체크도 남는다. 사라진 규칙의 체크는 A3에 줄이 없어 쓰이지 않는다 |
| B. A + 규칙 차수 | 위 + `rule_revision` | A와 같다 | 다시 뽑을 때마다 모든 체크가 사라진다 |
| C. 회원 + 공고 + `natural_key` | | 정정 뒤에도 남는다 | 규칙 하나를 가리키지 못한다(위 확인) |

티켓 기준 「공고 버전이 바뀌거나 규칙을 다시 뽑아 조건이 사라지면 쓰지 않는다」에 A가 그대로 맞는다.

### D3. 어디에 저장하나 — A로 정함(11/11)

| 안 | 장점 | 단점 |
| --- | --- | --- |
| **A. 새 표 `direct_check_confirmation`(회원·버전·규칙 id 한 줄, 체크 시각) (추천)** | 키 유일 제약으로 중복이 DB에서 막힌다. 판정 요청과 섞이지 않는다. 찜 표(ADR 0021)와 같은 모양이다 | 표가 하나 늘고 가은님 승인이 필요하다 |
| B. `notice_specific_response`에 JSON 칸 하나 더 | 표가 늘지 않는다 | 회원·공고당 한 행이라 버전이 섞인다. JSON 안의 중복·형식은 앱이 지켜야 한다 |

### D4. 확인 상태·개수를 누가 계산하나 — B로 정함(11/11, Jira 완료 기준 2를 같이 고침)

| 안 | 장점 | 단점 |
| --- | --- | --- |
| A. BE가 A3에 `directCheckSummary {state, checkedCount, totalCount}`를 더 준다(티켓 문구) | FE가 계산하지 않는다 | FE가 줄 `checked`로 바로 셀 수 있는 값을 한 번 더 준다. 체크할 때마다 FE가 줄과 요약을 같이 고쳐야 한다 |
| **B. BE는 줄마다 `checked`만, 상태는 FE가 센다 (추천)** | 값이 한 곳이라 어긋나지 않는다. 화면 문구처럼 FE가 정한다 | Jira 완료 기준 문구를 고쳐야 한다 |

### D5. 직접 확인 줄이 아닌 조건에 체크하면 — A로 정함(11/11)

| 안 | 동작 |
| --- | --- |
| **A. 404 `SUBJECT_NOT_FOUND`로 거절 (추천)** | 그 판정 기록·신청 구분에 없는 조건이거나 `DIRECT_CHECK`가 아니면 저장하지 않는다. A7이 같은 코드를 쓴다 |
| B. 그냥 저장 | 쓰이지 않는 줄이 쌓인다 |

## 할 일 — 파일 단위 (D1~D5 추천안 기준, 결정에 따라 고친다)

- `backend/src/main/resources/db/migration/V<만들 때 시각>__create_direct_check_confirmation.sql`: 표·유일 제약·FK(회원 삭제 시 함께 삭제, 공고 버전 참조)·COMMENT·`backend` 권한.
- `backend/src/main/java/com/oinkoink/domain/judgment/`
  - `application/DirectCheckService`: 저장·삭제. `AssessmentRecordLookup`으로 본인 기록·신청 구분을 찾고, 그 조건이 `DIRECT_CHECK`인지 본다.
  - `application/DirectCheckQueryRepository`(interface) + `infrastructure/persistence/JdbcDirectCheckQueryRepository`: 회원·버전의 체크한 규칙 id 읽기.
  - `infrastructure/persistence/DirectCheckWriter`: 넣기(이미 있으면 그대로)·지우기. `MyTrackWriter`와 같은 모양이다.
  - `application/AssessmentConditionService`·`ConditionAssembler`: 직접 확인 줄에 `checked`를 채운다. 다른 줄은 `null`.
  - `application/dto/response/AssessmentCondition`: `checked` 칸.
  - `presentation/api/AssessmentApi`·`AssessmentExamples`·`presentation/AssessmentController`: A31·A32.
  - `README.md`: A31·A32 절.
- `backend/src/test/...`: 서비스(저장·멱등·직접 확인이 아닌 조건 거절·남의 기록), A3 `checked`, 체크 전후 판정 기록·A3 결과가 같은지, 마이그레이션(`FlywayMigrationTest`), 권한(`DbRolePermissionTest` 분류에 새 표), API 문서.
- `backend/docs/adr/0026-…md`: D2·D3 저장 결정(찜 ADR 0021처럼). `backend/docs/adr/README.md` 목록.
- `backend/src/main/resources/db/migration/README.md`: 권한 표에 새 표.
- `docs/api/notice-analysis-api.md`: 엔드포인트 표 A31·A32, A3 `checked` 칸, A31·A32 절, 변경 이력 11/11.
- `docs/result/backend/S15P31A303-665-direct-check-confirmations.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 단위·통합 테스트 → `backend/`에서 README의 검사 명령(`./gradlew` 빌드·테스트, NullAway 포함)을 실행한다.
- 판정 결과가 바뀌지 않음 → 체크 전후 A3 `result`·경로 결과와 판정 기록 행 수가 같다는 테스트.
- 로컬 API → `bootTestRun`(8080)과 qx15로 A3 → A31 → A3 → A32 → A3를 curl로 부른다.
- 명세 → diff로 표·용어를 검토한다.

## 하지 않을 것

- FE 화면(체크박스·펼치기·확인 상태·안내 문구)은 S15P31A303-485에서 한다.
- 체크로 판정 결과·할 일 수·1단계 문구를 바꾸지 않는다.
- 결격이 아닌 「확인 필요」 줄(공고 해석·시스템 사유)의 체크.
- 노션 FE-BE API 명세 수정(지영이 고친다).

## 명세 재점검 (노션 FE-BE API 명세서, Drive 사본 「Notion 최종 수정 2026. 11. 9. 11:12」)

| 항목 | 노션 | 저장소 명세 | 이 티켓 |
| --- | --- | --- | --- |
| 직접 확인 체크 저장·조회 | 없음 | 없음 | A31·A32를 더하고 A3에 `checked`를 더한다 |
| A3 직접 확인 줄 | `checkGuide` 출처만 적혀 있음 | -661에서 줄 이름 규칙을 더함 | 그대로 둔다 |

## 열린 질문

- 결정은 모두 닫혔다(11/11: D1·D2·D3·D5 A, D4 B).
- 마이그레이션 승인(가은님): 표 모양이 정해지면 지영이 받는다. 머지 전 조건이다.
