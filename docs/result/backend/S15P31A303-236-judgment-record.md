# S15P31A303-236 — 판정 기록 저장·재사용 판단·판정 개방 여부 반영

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-236
- 브랜치: `feat/S15P31A303-236-judgment-record` (develop `aaaa652`에서 분리)
- 계획서: [S15P31A303-236-judgment-record.md](../../plan/backend/S15P31A303-236-judgment-record.md)
- 한 줄 요약: `GET /api/notices/{noticeVersionId}/judgment`가 판정 기록(`housing.assessment_record`)을 먼저 본다. 재사용할 수 있으면 판정 API를 부르지 않고, 아니면 판정한 뒤 JUDGED만 새 기록으로 남긴다. 판정을 열지 않은 상품은 판정 API를 부르지 않는다. 분석 중·실패면 이전 기준 결과를 함께 내린다. 민수 시나리오 DB 테스트 12건이 통과했다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/judgment/` 아래. 새 마이그레이션은 없다(-228 DDL을 그대로 씀).

| 위치 | 내용 |
| --- | --- |
| `entity/AssessmentRecord.java` | `housing.assessment_record` 엔티티. `@Immutable`, JSON 칼럼 문자열, `assessed_on_kst`는 `@Generated` |
| `repository/AssessmentRecordRepository.java` | 재사용 키로 최신 1건, 회원·공고로 최신 1건 |
| `repository/JudgmentTargetReader.java` | `JdbcClient`로 회원(`member_id`·`input_version`)과 공고 버전(내부 id·`rule_revision`·`schema_version`·`judgment_enabled`·`judgment_enabled_at`)을 읽는다. -168·-233 전까지 임시 |
| `service/ReuseKeyCalculator.java` | 재사용 키(SHA-256) |
| `service/AssessmentRecordMapper.java` | 판정 응답과 기록 칼럼 사이 변환 |
| `service/NoticeVersionNotFoundException.java` | DB에 없는 공고 버전 → 404 |
| `service/NoticeJudgmentService.java` | 재사용 → 판정 API → 저장 또는 이전 결과 흐름 |
| `dto/response/NoticeJudgmentResponse.java` | `previousResult`·`judgedAt`·`usesApplyDate` 칸 추가 |
| `controller/NoticeJudgmentController.java` | Javadoc에 404 추가(코드 변화 없음) |
| `README.md` | 「판정 기록·재사용」 단락, 조회 API 표 갱신 |
| `global/config/JudgmentClientConfig.java` | 서울 `Clock` 빈. 요청 조립기와 서비스가 같이 쓴다 |
| `src/main/resources/application.yml` | `oinkoink.judgment.engine-version`(기본 `0.1.0`, 환경 변수 `JUDGMENT_ENGINE_VERSION`) |

테스트(`backend/src/test/`):

| 위치 | 내용 |
| --- | --- |
| `.../service/ReuseKeyCalculatorTest.java` | 4건. 키 모양, `request_id`·`judge_date`·칸 순서 무관, 비교 항목마다 다른 키 |
| `.../service/NoticeJudgmentServiceTest.java` | 기존 테스트를 새 의존성에 맞춤 + 회원 없음·판정 미지원·공고 버전 없음 3건 |
| `.../service/NoticeJudgmentRecordTest.java` | 12건. Testcontainers DB + 가짜 판정 API, 테스트 트랜잭션으로 되돌림 |
| `.../controller/NoticeJudgmentControllerTest.java` | 404, 새 응답 칸 JSON |
| `src/test/resources/judgment/record-fixture.sql` | 매핑·공고·버전 v1/v2·공개된 규칙 차수 0·회원 민수 |

## 3. 코드

- **흐름**: 프로필(`DevProfileStore`) 또는 회원(`member.kakao_subject = X-User-Id`)이 없으면 `NOT_EVALUATED`다. 공고 버전이 DB에 없으면 404, `judgment_enabled = false`(매핑 없음 포함)면 판정 API를 부르지 않고 `NOT_SUPPORTED`다. 그다음 재사용 기록을 찾고, 없으면 판정 API를 부른다. 판정 API를 부르는 동안 DB 트랜잭션을 잡지 않도록 서비스에 `@Transactional`을 붙이지 않았다. 조회·저장은 저장소 메서드마다 따로 끝난다.
- **프로필 버전**: 요청의 `person.profile_version`을 개발용 프로필 파일 값이 아니라 `member.input_version`으로 덮는다. 기록의 `input_version`과 요청 스냅샷이 같은 값을 갖게 하기 위해서다.
- **재사용 키**: 회원, 입력 버전, 공고 버전 id(NV-…), `rule_revision`, `schema_version`, 엔진 버전, 그리고 요청 본문(`request_id`·`judge_date` 제외, 객체 칸 이름순 정렬)을 줄로 이어 SHA-256을 낸다. 요청 본문에 신청 경로·선택값·자가 확인 답·공고별 답이 모두 들어 있어 "모집단위·자격 경로·선택 맥락" 비교를 따로 만들지 않았다. 조회 전에는 DB 값과 설정 엔진 버전으로, 저장할 때는 응답 `judged` 값으로 계산한다.
- **재사용 조건**: 키가 같아도 DDL 주석대로 "유일키가 아니므로" 회원·입력 버전·공고 버전·규칙 차수·엔진·스키마 버전을 다시 비교한다. 신청일 기준(`judged.uses_apply_date`) 기록은 `assessed_on_kst`가 오늘(서울)일 때만 쓴다. 매핑의 `judgment_enabled_at`이 있으면 그 시각 이후 기록만 쓴다. 이 조건은 계획서에 없던 것이다. 티켓의 "true로 바뀌면 다음 조회 때 새로 판정한다"를 맞추려고 넣었고, DDL 주석("판정 제공이 바뀌면 재사용 검증 맥락에도 반영")을 근거로 삼았다. 활성 규칙 차수가 없으면(`rule_revision` null) 재사용하지 않는다.
- **저장**: 판정 API가 JUDGED로 답하고 `judged`·공고 대표 결과가 있을 때만 저장한다. 칼럼 배치는 계획서 표와 같다. 응답의 `rule_revision`이 DB에 없는 분석 차수라 FK 위반이 나면, 판정 결과는 그대로 보여 주고 기록만 남기지 않는다(경고 로그, 사람 값은 로그에 남기지 않음).
- **이전 기준 결과**: NOT_READY → `UPDATING`, ERROR·요청 실패 → `FAILED`. 같은 회원·같은 `notice_id`(버전 무관)의 가장 최근 기록이 있으면 결과 칸을 채우고 `previousResult: true`로 내린다. 판정 API NOT_SUPPORTED는 이전 결과를 붙이지 않는다.
- **기록 되읽기**: 엔티티가 `@Immutable`이고 DB 트리거가 UPDATE를 막는다. `assessed_on_kst`는 DB 생성 칼럼이라 `@Generated`로 저장 직후 다시 읽는다. 이것이 없으면 같은 영속성 컨텍스트 안에서 값이 null이라 당일 재사용이 깨진다(테스트 트랜잭션에서 드러나는 경우).
- **엔진 버전 설정 위치**: 계획서에는 `JudgmentClientProperties`에 넣는다고 적었다. 하지만 -274 클라이언트 record와 테스트 생성자를 건드리지 않으려고, 서비스가 `@Value("${oinkoink.judgment.engine-version}")`로 읽게 바꿨다. 계획서도 고쳤다.
- **이번에 하지 않은 것**: 묶음 판정 재사용(-249: 목록·홈은 이전 결과를 보이지 않음), 지난 판정 다시 계산 API(-270 D32), 입력 버전 쓰기(-168).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew build` | 첫 실행은 checkstyle 1건(`AssessmentRecordMapper` import 순서)으로 실패. 순서를 고친 뒤 재실행 성공. 테스트는 첫 실행에서 이미 돌았다: 75건, 실패·오류·건너뜀 0 |
| 판정 테스트 클래스별(`build/test-results`) | `NoticeJudgmentRecordTest` 12, `NoticeJudgmentServiceTest` 14, `ReuseKeyCalculatorTest` 4, `NoticeJudgmentControllerTest` 6, 기존 클라이언트·DTO 테스트 36 모두 통과 |

`NoticeJudgmentRecordTest`가 확인한 것(티켓 해야 할 일 7):

| 시나리오 | 확인 |
| --- | --- |
| 첫 조회 → 기록 1건, 다시 조회 → 재사용 | 판정 API 1회, 응답 결과 칸·`judgedAt` 같음 |
| 기록 내용 | 규칙 차수·입력 버전 7·ELIGIBLE·엔진 0.1.0·스키마 1.5·SHA-256 키·`assessed_on_kst` 10/26, 입력 JSON = 보낸 요청, context의 base_dates·대표 경로, 경로 조건·순위 |
| 기록 UPDATE | DB 트리거가 거부 |
| 입력 버전 7→8(부모 소득 저장 가정) | 재판정·새 기록, 그다음 재사용(호출 2회, 기록 2건) |
| 정정 v2 | 재판정 |
| 규칙 차수 0→1 공개 | 재판정, 그다음 재사용 |
| 신청일 기준: 10/26 결과 | 10/26 저녁 재사용, 10/27 재판정 |
| 고정 기준일 | 10/27에도 재사용 |
| `judgment_enabled` false → true | 닫힘: `NOT_SUPPORTED`·호출 없음·과거 기록 유지 / 다시 엶: 재판정 |
| NOT_READY + 이전 기록 | `UPDATING`, `previousResult: true`, 기록 수 그대로 |
| ERROR·TIMEOUT + 이전 기록 | `FAILED`(+ 사유), `previousResult: true`, 기록 안 남김 |
| 실패 + 이전 기록 없음 | 결과 칸 없음 |

- 생략·실행 불가 항목과 이유: 계획서의 관통 확인(ai-api + 로컬 DB로 `NV-M08-1` 두 번 조회)은 하지 않았다. `bootTestRun`은 빈 Testcontainers DB를 띄워 회원·공고 행이 없으므로 `NOT_EVALUATED`·404만 나온다. 확인하려면 ai store로 샘플 3건을 적재하고 회원 행을 넣는 별도 준비가 필요하다. 판정 API 연결 자체는 -176에서 확인했고, 기록·재사용은 실제 DB(PostgreSQL 18.6) 테스트로 확인했다.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 후 `origin/develop`이 분리 시점(`aaaa652`)과 같다. rebase가 필요 없다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(이번 범위인 상세 1건 기준). 다섯 항목 모두 위 테스트로 확인했다.
- 남은 작업·위험:
  - **임시 연결 3가지**: `JudgmentTargetReader`(-168·-233 대체 예정), `X-User-Id` = `kakao_subject`(인증 전), 프로필 값은 `DevProfileStore`. 실제 회원 행이 없는 환경(개발 서버 포함)에서는 모두 `NOT_EVALUATED`다.
  - **판정 API와 DB의 값이 어긋날 수 있다**: 지금 Python 판정 API는 샘플 JSON(-273)을 읽고 Java는 DB를 읽는다. 둘의 `rule_revision`·`schema_version`·`judgment_enabled`가 다르면 재사용을 못 하거나(매번 재판정) 기록 저장이 FK로 실패한다(결과는 보여 줌). -276 DB 로더가 들어오면 맞춰진다.
  - **엔진 버전 설정 값 관리**: Python `ENGINE_VERSION`을 올릴 때 `JUDGMENT_ENGINE_VERSION`(또는 yml 기본값)도 같이 올려야 재사용이 된다. 안 맞으면 매번 재판정만 할 뿐 틀린 결과를 재사용하지는 않는다.
  - **응답 칸 FE 합의**: `previousResult`·`judgedAt`·`usesApplyDate`와 "`UPDATING`·`FAILED`인데 결과 칸이 찬 경우"를 FE(-197)와 맞춰야 한다. 404도 새로 생겼다.
  - 기록 저장 FK 실패를 삼키는 처리는 경고 로그만 남는다. 운영에서 자주 나면 알림이 필요하다.
- 전달 상태: 미커밋·미push·MR 없음. DB를 쓰는 코드라 MR에서 BE 담당 승인 여부를 확인한다(마이그레이션 변경은 없음).
