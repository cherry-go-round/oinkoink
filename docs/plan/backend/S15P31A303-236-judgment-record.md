# S15P31A303-236 — 판정 기록 저장·재사용 판단·판정 개방 여부 반영

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-236
- 브랜치: `feat/S15P31A303-236-judgment-record` (develop `aaaa652`, -176·-228 머지 뒤)
- 크기: 큼(DB 쓰기·재사용 정책·화면 응답 칸 추가)
- 완료 기준:
  - [ ] 판정 기록 저장 (재현에 필요한 값, 기존 기록 불변)
  - [ ] 재사용 조건 판단·재판정·시간 범위
  - [ ] judgment_enabled 반영
  - [ ] 이전 기준 결과·판정 상태 반환
  - [ ] 테스트 작성·통과

## 왜 필요한가

-176의 `GET /api/notices/{noticeVersionId}/judgment`는 열 때마다 판정 API를 새로 부르고 아무것도 남기지 않는다. "재판정은 읽을 때" 정책대로 입력·공고·규칙·엔진이 그대로면 저장한 결과를 쓰고, 하나라도 바뀌었으면 다시 판정해 새 기록을 남긴다. 판정을 열지 않은 상품은 부르지 않고, 분석 중·실패일 때는 이전 결과를 "이전 기준"으로 보여 준다.

## 전제 — 이미 있는 것

-228 마이그레이션(`V202610301025__create_housing_schema.sql`)에 필요한 테이블이 모두 있다. **새 마이그레이션은 만들지 않는다.**

| 테이블 | 이 티켓에서 쓰는 칸 |
| --- | --- |
| `housing.assessment_record` | 판정 기록. UPDATE 금지 트리거, `reuse_key`(SHA-256), `assessed_on_kst`(생성 칼럼) |
| `housing.member` | `member_id`, `kakao_subject`, `input_version` |
| `housing.notice_version` | `source_notice_version_id`(NV-…), `notice_id`, `rule_revision`, `schema_version` |
| `housing.notice` → `supply_type_mapping` | `judgment_enabled` |
| `housing.notice_revision` | `assessment_record`의 FK 대상(`notice_version_id`, `rule_revision`) |

-233(ai 스키마 조회 계층)·-168(프로필·입력 버전)은 아직 '해야 할 일'이다. 이 티켓은 위 칸만 직접 읽는 작은 조회기를 두고, 두 티켓이 끝나면 그쪽으로 바꾼다.

## 판정 흐름 (서비스)

1. 개발용 프로필(`DevProfileStore`)이 없거나 `member.kakao_subject = X-User-Id`인 회원이 없으면 `NOT_EVALUATED`.
2. `source_notice_version_id`로 공고 버전을 찾는다. 없으면 404(열린 질문 2).
3. `judgment_enabled = false`(매핑 없음 포함)면 판정 API를 부르지 않고, 기록도 읽지 않고 `NOT_SUPPORTED`.
4. 판정 요청을 만든다. `person.profile_version`은 `member.input_version`으로 채운다.
5. 재사용 키를 계산해 같은 키의 최신 기록을 찾는다. 있고 시간 범위 안이면 그 기록으로 `JUDGED`를 돌려준다(판정 API 호출 없음).
6. 없으면 판정 API를 부른다.
   - `JUDGED` → 새 기록 저장 후 `JUDGED`
   - `NOT_SUPPORTED` → `NOT_SUPPORTED`(이전 결과 없음)
   - `NOT_READY` → `UPDATING` + 이전 결과
   - `ERROR`·요청 실패 → `FAILED` + 이전 결과. 기록에 넣지 않는다(-249)
   - 이전 결과 = 같은 회원·같은 `notice_id`(버전 무관)의 가장 최근 기록

### 재사용 키

SHA-256(소문자 hex) of 정규화한 문자열:

- `member_id`, `input_version`
- 공고 버전 id(NV-…), `rule_revision`, `schema_version`
- 엔진 버전(열린 질문 1)
- 판정 요청 본문에서 `request_id`·`judge_date`를 뺀 나머지(사람 스냅샷·신청 경로·선택값·자가 확인 답·공고별 답). 키를 정렬한 JSON으로 만든다.

조회 전 키는 DB 값(공고 버전·`rule_revision`·`schema_version`)과 설정의 엔진 버전으로, 저장 키는 응답 `judged`의 값으로 계산한다. 두 값이 다르면 다음 조회에서도 키가 맞지 않아 다시 판정한다(안전한 쪽으로 틀린다).

### 시간 범위

- 기록의 `judged.uses_apply_date = true`(신청일 기준 규칙)이면 `assessed_on_kst`가 오늘(서울)일 때만 재사용한다. 응답에 `usesApplyDate: true`로 "오늘 신청 기준"을 표시할 수 있게 한다.
- 그 밖(공고일·고정 날짜 기준)은 제한 없음.
- 매핑의 `judgment_enabled_at`이 있으면 그 시각 이후 기록만 재사용한다. 판정을 닫았다 다시 열면 다음 조회에서 새로 판정한다(DDL 주석 "판정 제공이 바뀌면 재사용 검증 맥락에도 반영").

### 기록 칸 채우기

| 칼럼 | 값 |
| --- | --- |
| `member_id`·`notice_id`·`notice_version_id` | 조회한 내부 BIGINT |
| `rule_revision` | `judged.rule_revision` |
| `input_version` | `member.input_version` |
| `assessment_context_json` | `judged` 전체, `notice`(공고 대표 결과), 공고 단위 `fields_to_ask`, `applies` |
| `assessment_input_json` | 판정 API에 보낸 요청 그대로(-270 D32) |
| `condition_assessment_results_json` | `tracks` 전체(조건·사유 코드·근거 조항 id·표기 태그 포함) |
| `overall_result` | `notice.result` |
| `rank_results_json` / `score_results_json` | 경로별 `{apply_track_id, rank}` / `{apply_track_id, points}` |
| `engine_version`·`engine_schema_version` | `judged.engine_version`·`judged.schema_version` |
| `assessed_at` | 판정 API 응답을 받은 시각 |

재사용·이전 결과 응답은 `condition_assessment_results_json`의 `tracks`와 context의 `notice`·`fields_to_ask`로 다시 만든다. 따라서 화면 응답은 새로 판정했을 때와 같은 모양이다.

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/` 아래.

- `domain/judgment/entity/AssessmentRecord.java`: `housing.assessment_record` 엔티티. `@Immutable`, JSON 칼럼은 `@JdbcTypeCode(SqlTypes.JSON)` 문자열, `assessed_on_kst`는 읽기 전용.
- `domain/judgment/repository/AssessmentRecordRepository.java`: 재사용 키로 최신 1건, 회원·공고로 최신 1건.
- `domain/judgment/repository/JudgmentTargetReader.java`: `JdbcClient`로 회원(`member_id`·`input_version`)과 공고 버전(내부 id·`notice_id`·`rule_revision`·`schema_version`·`judgment_enabled`)을 읽는다. 임시(-233·-168 대체 예정) 주석.
- `domain/judgment/service/ReuseKeyCalculator.java`: 위 재사용 키 계산.
- `domain/judgment/service/AssessmentRecordMapper.java`: 판정 응답 ↔ 기록 칼럼 변환(`JudgmentJsonMapper` 재사용).
- `domain/judgment/service/NoticeJudgmentService.java`: 위 흐름. 저장은 트랜잭션 안에서.
- `domain/judgment/controller/NoticeJudgmentController.java`: 공고 버전 없음 → 404.
- `domain/judgment/dto/response/NoticeJudgmentResponse.java`: 칸 추가 — `previousResult`(이전 기준 결과면 true), `judgedAt`, `usesApplyDate`. `UPDATING`·`FAILED`에서도 이전 결과가 있으면 결과 칸을 채운다(이 경우에만).
- `global/config/JudgmentClientConfig.java`: 판정일·판정 시각이 같은 서울 시계(`Clock` 빈)를 쓰게 한다.
- `src/main/resources/application.yml`: `oinkoink.judgment.engine-version`(기본 `0.1.0`, Python `ENGINE_VERSION`과 같은 값). 서비스가 `@Value`로 읽는다(-274 `JudgmentClientProperties`는 바꾸지 않음).
- `domain/judgment/README.md`: 기록·재사용·개방 여부 단락.

테스트(`backend/src/test/`):

- `.../service/ReuseKeyCalculatorTest.java`: 같은 입력 같은 키, 항목 하나씩 바꾸면 다른 키, `request_id`·`judge_date`는 무관.
- `.../service/NoticeJudgmentServiceTest.java`(기존 수정): 판정 API·조회기·저장소를 가짜로 두고 상태 분기.
- `.../service/NoticeJudgmentRecordTest.java`: Testcontainers DB + 가짜 판정 API. 픽스처 SQL `src/test/resources/judgment/record-fixture.sql`(매핑·공고·버전 v1/v2·분석 결과·회원 minsu).
  - 첫 조회 → 판정·기록 1건, 다시 조회 → 재사용(호출 없음)
  - `member.input_version` 증가(부모 소득 저장 가정) → 재판정·새 기록, 다시 → 재사용
  - 정정 v2 조회 → 재판정
  - `notice_version.rule_revision` 증가 → 재판정
  - 신청일 기준 기록을 어제(10/26) 시각으로 넣고 오늘(10/27) 조회 → 재판정. 시계는 테스트에서 고정
  - `judgment_enabled = false` → `NOT_SUPPORTED`·호출 없음, `true`로 바꾼 뒤 → 재판정
  - `NOT_READY` / `ERROR` / 연결 실패 + 이전 기록 → `UPDATING` / `FAILED` + `previousResult: true`, 기록 수 그대로
  - 저장한 기록 UPDATE 시도 → DB 트리거가 거부
- 컨트롤러 테스트: 404, 새 응답 칸.

개발·테스트에서 `judgment_enabled`를 바꾸는 방법은 픽스처 SQL과 `UPDATE housing.supply_type_mapping`이다(설정 값은 두지 않는다).

## 검증 — 단계 → 확인 방법

- 로컬 검사 → `cd backend && ./gradlew build` (checkstyle·전체 테스트, Docker 필요)
- 관통 확인(가능하면) → ai store로 샘플을 로컬 DB에 넣고 ai-api + `bootTestRun`으로 `NV-M08-1` 두 번 조회: 첫 번째 기록 생성, 두 번째 재사용(ai-api 로그에 호출 1번). DB 적재가 막히면 생략하고 사유를 결과 문서에 남긴다.
- MR 직전 → `git fetch origin`, `git rebase origin/develop`, 영향 검사 재실행

## 하지 않을 것

- 새 마이그레이션·테이블 변경(-228 DDL 그대로 사용)
- 목록·홈용 묶음 판정과 그 재사용(-249: 묶음은 이전 결과를 보이지 않음). 상세 1건만
- 지난 판정 다시 계산 API(-270 D32: 기본은 기록을 보여 주기). 재계산 경로는 만들지 않는다
- 입력 버전을 올리는 쓰기 쪽(-168), ai 스키마 조회 계층(-233), 인증(X-User-Id 임시 유지)
- `judgment_enabled` 쓰기 주체(AI 평가 실행기)
- 오류 코드 체계(-53)

## 열린 질문

1. **엔진 버전을 판정 API 호출 전에 어떻게 아나** → 추천: Java 설정 `oinkoink.judgment.engine-version`(Python `ENGINE_VERSION`과 같은 값). 엔진을 올리고 설정을 안 바꾸면 계속 재판정만 할 뿐 틀린 결과를 재사용하지는 않는다. 대안: ai-api에 버전 조회 주소 추가(AI 파트 작업).
2. **DB에 없는 공고 버전 id** → 추천: 404. 기록 FK가 공고 버전을 요구하고, 공고 목록도 DB에서 나온다. 대안: -176처럼 기록 없이 판정만.
3. **회원 찾기** → 추천: 임시로 `member.kakao_subject = X-User-Id`. 인증이 생기면 바꾼다. 프로필 값은 계속 `DevProfileStore`에서 읽고 `profile_version`만 `member.input_version`으로 덮는다.
4. **응답 칸 추가**(`previousResult`·`judgedAt`·`usesApplyDate`) 이름과, `UPDATING`·`FAILED`인데 결과 칸이 차는 경우를 FE(-197)와 맞춰야 한다. 이번에는 위 이름으로 두고 MR에 적는다.
