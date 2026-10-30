# S15P31A303-176 — 공고 판정 결과 조회 API (1차)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-176
- 브랜치: `feat/S15P31A303-176-notice-judgment-api`
- 계획서: [S15P31A303-176-notice-judgment-api.md](../../plan/backend/S15P31A303-176-notice-judgment-api.md)
- 한 줄 요약: `GET /api/notices/{noticeVersionId}/judgment`가 개발용 프로필로 판정 요청을 만들어 ai-api에 묻고, 결과를 화면 판정 상태 5종으로 나눠 돌려준다(저장 없음). 로컬에서 제주 청년매입 1건이 실제 ai-api 판정으로 나오는 것을 확인했다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/judgment/` 아래.

| 위치 | 내용 |
| --- | --- |
| `controller/NoticeJudgmentController.java` | 주소·`X-User-Id` 헤더·id 모양 검사 |
| `service/NoticeJudgmentService.java` | 프로필 읽기 → 요청 조립 → `judgeDetail` → 화면 응답. -236이 기록 조회를 끼울 자리 |
| `service/DevProfileStore.java` | 개발용 프로필 저장소(임시). `classpath:dev/profiles/<userId>.json` |
| `dto/response/` | `NoticeJudgmentResponse`, `TrackJudgment`, `JudgmentStatus`, `JudgmentFailureReason` |
| `client/JudgmentClient.java` | HTTP/1.1 고정(아래 3절) |
| `README.md` | 「판정 결과 조회 API」 단락 |
| `src/main/resources/dev/profiles/minsu.json` | 민수 프로필(-183 예시 01의 person)과 NV-M08-1 답 |
| `src/test/java/.../service/NoticeJudgmentServiceTest.java` | 결과 유형 → 판정 상태, 요청 조립 |
| `src/test/java/.../controller/NoticeJudgmentControllerTest.java` | `@WebMvcTest`. 응답 JSON 모양·400 |
| `src/test/java/.../client/JudgmentClientTest.java` | Upgrade 헤더 없음 확인 추가 |

## 3. 코드

- **판정 상태**: 판정 API 결과 유형을 `switch`로 나눈다. Success → `JUDGED`, NotReady → `UPDATING`, NotSupported → `NOT_SUPPORTED`, JudgmentError·RequestFailure → `FAILED`(+ `failureReason`). 프로필이 없으면 판정 API를 부르지 않고 `NOT_EVALUATED`다.
- **"지원 불가"가 새지 않게**: 응답 칸 `notice`·`tracks`·`fieldsToAsk`는 `JUDGED`일 때만 채우고 나머지는 null이다. 실패를 예외·5xx로 바꾸지 않고 200으로 내려 화면이 판정 자리만 다르게 그린다.
- **화면 응답 칸**: 판정 API 응답에서 화면이 쓰는 값만 옮겼다. 경로마다 `applyTrackId`·`idStatus`·`result`·`bestScopeUnit`·`mainReason`·`rank`·`fieldsToAsk`, 공고 대표 결과는 `NoticeResult`를 그대로 쓴다. 칸 이름은 앱 기본 JSON(camelCase)이다. 문구 조립과 n/m 생략은 하지 않았다.
- **개발용 프로필**: 파일은 판정 요청과 같은 snake_case 모양이라 `JudgmentJsonMapper`로 읽어 `Person`을 재사용했다. 공고별 답이 없으면 빈 선택값으로 보낸다. 사용자 id는 파일 이름이 되므로 컨트롤러가 `^[A-Za-z0-9_-]{1,64}$`로 막는다(`../minsu` → 400).
- **HTTP/1.1 고정(-274 수정)**: 로컬 관통 첫 시도에서 모든 공고가 `FAILED(BAD_RESPONSE)`였다. JDK `HttpClient` 기본값(HTTP/2)이 평문 연결에서 `Upgrade: h2c`를 보내고, uvicorn이 "Unsupported upgrade request"로 거절했다. -274 테스트의 JDK 가짜 서버는 업그레이드를 무시해 놓쳤다. 클라이언트를 HTTP/1.1로 고정하고, 가짜 서버가 받은 Upgrade 헤더가 비어 있는지 확인을 더했다(고정 줄을 빼면 이 테스트가 실패하는 것을 확인함).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew build` | 성공. checkstyle 통과, 테스트 55건 실패 0(새 테스트: 서비스 11·컨트롤러 5) |
| HTTP/1.1 고정 줄을 빼고 `./gradlew test --tests '...JudgmentClientTest.judgedDetailReturnsSuccess'` | 실패(의도한 회귀 확인). 줄을 되돌린 뒤 위 build 통과 |
| ai-api `JUDGMENT_SAMPLE_DIR=ai/tests/fixtures/judgment_api uv run oinkoink-ai-api` + `./gradlew bootTestRun --args='--oinkoink.judgment.base-url=http://localhost:8000'` 후 curl `X-User-Id: minsu` `NV-M08-1` | `JUDGED`. 대표 결과 ELIGIBLE 1/1, 대표 경로 AT-M08-youth-general, 경로 MATCH·ELIGIBLE·RANK 3, 2순위용 부모 `monthly_income` 물을 칸 — 예시 01 기대값과 같은 값 |
| 같은 환경 `NV-SH428-1` / `NV-YJ26-1` | `UPDATING` / `NOT_SUPPORTED`, 결과 칸 null |
| `X-User-Id: nobody` | `NOT_EVALUATED` |
| ai-api를 끄고 `NV-M08-1` | `FAILED`, `failureReason: CONNECTION` |

- 생략·실행 불가 항목과 이유: 없음. FE 화면(02)에서의 표시는 FE 티켓(-197) 범위라 확인하지 않았다.
- 최신 기준 브랜치 반영 여부: 작업 시작 때 `origin/develop`(e8932ec)에서 브랜치를 땄다. MR 직전에 다시 fetch·rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준(티켓 전체): 01·Home용 다건 조회 메서드, 경로 결과 변형 문구·"지원 가능 n / 전체 m" 생략 규칙, U4 27~30 화면 값, 이전 결과 흐리게 표시(UPDATING·FAILED), 판정 기록 재사용(-236). 이번 1차 기준은 모두 충족.
- 남은 작업·위험:
  - `X-User-Id` 헤더와 `DevProfileStore`는 임시다. 인증·프로필 테이블이 생기면 바꾼다. 지금은 헤더만 알면 누구나 개발용 프로필로 판정을 부를 수 있다(민감 정보 없음, 판정 API는 내부망).
  - `dev/profiles/minsu.json`이 `src/main/resources`에 있어 실행 jar에도 들어간다. 가짜 값이라 문제는 없지만 프로필 저장소가 생기면 지운다.
  - 실패도 200 + `FAILED`로 내리는 방식은 FE(-197)와 아직 맞춰 보지 않았다.
  - `JudgmentClient` 변경은 -274(머지됨) 코드 수정이다. 공용 코드 승인 대상인지 MR에서 확인이 필요하다.
- 전달 상태: 로컬 커밋 3개(클라이언트 수정·API·문서). 미push·MR 없음.
