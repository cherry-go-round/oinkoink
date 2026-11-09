# S15P31A303-578 — 프로필 시점별 값 저장과 판정 요청 이력 칸

## 1. 머리말

- 티켓: [S15P31A303-578](https://ssafy.atlassian.net/browse/S15P31A303-578)
- 브랜치: `feat/S15P31A303-578-profile-fact-history`
- 계획서: [S15P31A303-578-profile-fact-history.md](../../plan/backend/S15P31A303-578-profile-fact-history.md)
- 한 줄 요약: 소득·자산·자동차·무주택·거주지·세대주·수급 자격 칸이 바뀌면 덮어쓰지 않고 바뀐 날부터의 값을 이력 표에 더한다. 값이 바뀐 적 있는 칸은 판정 요청 `person.fact_history`로 보낸다. 기준일에 맞는 값은 엔진이 고른다.

## 2. 구조

| 위치 | 무엇 |
| --- | --- |
| `db/migration/V202611091420__create_member_profile_fact_history.sql` | 새 표 `member_profile_fact_history`(PK 회원·칸·적용 시작일, 값 `jsonb`, 값-상태 CHECK), 기존 회원 첫 행 채우기, `backend` 권한 |
| `member/domain/profile/FactHistory` | 대상 칸 명단(27칸)과 행을 쌓는 규칙 1~4 |
| `member/domain/profile/FactRecord` | 한 시점 값(적용 시작일·상태·값) |
| `member/infrastructure/persistence/MemberFactHistoryRepository` | JDBC. 칸별 최신 행, 행 2개 이상인 칸의 이력, 덮어쓰기·더하기(upsert) |
| `member/application/ProfileFactHistoryWriter` | 저장 전후 답 → 규칙 → 저장. 본인 표에 쓰는 두 곳이 부른다 |
| `OnboardingService.updateStepAnswers` | 온보딩·U4 단계 저장 때 기록 |
| `ProfileAnswerWriter.saveSelf` | A23 추가 질문·U4 추가 질문 칸 저장 때 기록 |
| `MemberProfileQueryService.CompletedProfile.factHistory` | 다른 모듈에 이력 공개 |
| `judgment/.../dto/FactHistoryEntry`, `Person.factHistory`, `ProfileSnapshot.factHistory` | 판정 요청 `fact_history` |
| `MemberProfileSnapshotService` | 이력 → `fact_history`, 지역 코드는 이름으로 |
| `backend/docs/adr/0020-member-profile-fact-history.md` | 결정 기록 |
| 문서 | ADR 목록, 도메인 README, judgment README 판정 요청 표, 마이그레이션 README, FE-BE API 명세 변경 이력·U4 |

## 3. 코드

- **규칙을 도메인 순수 함수로 둠**: `FactHistory.decide(바뀐 칸, 칸별 최신 행, 오늘)`이 저장할 행을 돌려준다. 같은 날 덮어쓰기, 모름·미입력에서 값으로 바뀌면 덮어쓰기, 거주지 묶음을 DB 없이 단위 테스트로 고정했다.
- **바뀐 칸은 저장 전후 프로필 답으로 정함**: 이력 값(DB에서 읽은 JSON 타입, 예: 금액이 `Integer`)과 비교하지 않는다. 저장 전후의 `ProfileAnswer`(같은 Java 타입)로 비교하므로 타입이 달라서 잘못 비교할 일이 없다. 입력일(`asOf`)만 다른 경우는 바뀐 게 아니다.
- **거주지 묶음**: 안 바뀐 거주지 칸은 프로필 표가 아니라 이력의 가장 늦은 값을 오늘부터 다시 둔다. 온보딩 단계 저장은 기본 표(시·도·시군구·전입일)만 알고 추가 정보 표(거주 시작일)는 모르기 때문이다.
- **저장 지점 두 곳**: 본인 표에 쓰는 곳은 `OnboardingService`(기본 표 통째 저장)와 `ProfileAnswerWriter.saveSelf`(추가 정보·체크리스트 칸)뿐이다. `HouseholdMemberService`가 쓰는 `has_children`은 대상이 아니다. 둘 다 같은 트랜잭션에서 부른다.
- **`fact_history`는 행 2개 이상인 칸만, 없으면 null**: 판정 JSON 매퍼가 null 칸을 보내지 않는다. 그래서 값이 바뀐 적 없는 회원의 요청은 지금과 같고, 엔진 계약에 칸이 없던 때와도 같다. 재사용 키에는 요청 본문이 들어가므로 이력이 바뀌면 새로 판정한다(이력이 바뀔 때 입력 버전도 오른다).
- **테스트 위치**: 저장부터 판정 요청까지 보는 통합 테스트는 judgment 패키지(`ProfileFactHistoryIntegrationTest`)에 두었다. member가 judgment를 참조하지 않는 모듈 순서를 테스트에서도 지키려는 것이다.
- **가독성 검토**: 새 클래스는 기존 JDBC 저장소(`NoticeAnswerRepository`의 `JsonMapper`·`cast(:x as jsonb)`)와 `ProfileAnswerWriter`의 주석 밀도·이름 방식에 맞췄다. 규칙 번호는 `FactHistory` Javadoc과 ADR에 같은 순서로 적었다.
  - 한계: `saveSelf`의 인자가 6개로 늘었다.
  - 한계: 생성자에 인자가 하나 늘면서 테스트의 `Person`·`ProfileSnapshot` 생성 8곳을 고쳤다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava compileTestJava` | 성공(NullAway·Error Prone 포함) |
| `./gradlew test --tests "*FactHistory*" --tests "*DbRolePermissionTest" --tests "*JudgmentRequestFactoryTest" --tests "*ProfileEditIntegrationTest"` | 성공. `FactHistoryTest` 8, `ProfileFactHistoryIntegrationTest` 3, `FactHistoryMigrationTest` 1, `DbRolePermissionTest` 5, `JudgmentRequestFactoryTest` 5, `ProfileEditIntegrationTest` 7 |
| `./gradlew build` (1차) | 실패: `checkstyleTest` line-length 2건(생성자 인자를 더한 `JudgmentRequestFactoryTest`·`ReuseKeyCalculatorTest`). 테스트는 1277개 모두 통과 |
| `./gradlew build` (줄 나눔 뒤) | 성공. 테스트 1277개, 실패 0 |
| `./gradlew build` (rebase 뒤, develop 5075823a) | 성공. 테스트 1290개, 실패 0 |
| `./gradlew build` (리뷰 반영·2차 rebase 뒤, develop 90a51fdc) | 성공. 테스트 1354개, 실패 0 |

- 9월·10월 예시: 9/3 소득 250만 → 10/15 300만 저장. 이력은 `2026-09-03 250만`, `2026-10-15 300만` 두 행이다. 판정 요청에는 `"fact_history":{"applicant_monthly_income":[{"from":"2026-09-03","state":"ANSWERED","value":2500000},{"from":"2026-10-15","state":"ANSWERED","value":3000000}]}`이 실린다. 같은 날 다시 고치면 행 하나, 같은 값을 다시 저장하면 입력 버전 그대로다.
- 생략·실행 불가 항목
  - 실제 판정 엔진과 연동해 보지 못했다. 엔진이 아직 `fact_history`를 받지 않는다(지영 님 티켓). 엔진 모델이 `extra="forbid"`라 지금 엔진에 보내면 422가 난다. 그래서 보내기는 기본 꺼짐이다(아래).
- MR 리뷰 반영(11/09)
  - develop에 머지되면 백엔드가 개발 서버에 자동 배포된다(infra/deploy/README.md). 기존 회원은 첫 행이 가입일이라 배포한 날 대상 칸 하나만 고쳐도 `fact_history`가 실려, 엔진 MR보다 먼저 머지되면 그 회원의 상세·묶음 판정이 422(BE는 `BAD_RESPONSE`)로 실패한다.
  - 보내기만 설정 `oinkoink.judgment.send-fact-history`(환경변수 `JUDGMENT_SEND_FACT_HISTORY`, 기본 `false`)로 껐다. `JudgmentRequestFactory`가 꺼져 있으면 `fact_history`를 싣지 않는다. 이력 저장은 그대로라 지금부터 쌓인다. `ProfileFactHistoryIntegrationTest`에 꺼져 있으면 싣지 않는 확인을 더했다.
  - ADR 번호를 0020으로 바꿨다(아래 충돌). 마이그레이션의 `COMMENT ON TABLE`도 함께 고쳤다.
  - 리뷰 제안 중 반영하지 않은 것: 주소 변경 시 거주 시작일 처리, 같은 날 원래 값으로 되돌린 행 지우기, 이력 없이 값만 있는 칸의 첫 행 남기기. 아래 남은 것에 적었다.
  - 거주지 지역 코드 → 이름 변환은 기존 `facts` 변환 함수를 그대로 써서 통합 테스트를 따로 두지 않았다.
- 최신 기준 브랜치 반영 여부: 커밋 뒤 `origin/develop`(5075823a)에, MR 충돌 뒤 다시 `origin/develop`(90a51fdc)에 rebase했다(autostash). develop의 최신 마이그레이션은 202611071330이라 버전은 그대로다.
  - 충돌: develop에 -443의 ADR 0017(notice 모듈 순서 위반)이 먼저 들어와 번호가 겹쳤다. 이어서 알림 작업(-597)의 ADR 0018·0019가 들어와 이 작업의 ADR을 0020으로 바꾸고, 코드 주석·SQL 주석·문서의 참조도 함께 고쳤다.
  - 충돌: ADR 목록·도메인 README의 member 행. develop이 바꾼 notice 행은 그대로 두었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음(티켓 본문의 11/09 결정 기준)
- 남은 작업·위험
  - **보내기 켜기**: 엔진이 `fact_history`를 받게 배포된 뒤 `JUDGMENT_SEND_FACT_HISTORY=true`로 켜야 시점별 값이 판정에 쓰인다. 그 전까지 판정은 지금 값으로 한다.
  - 주소만 바꾸면 거주 시작일 두 칸(추가 정보 표, 1단계에서 다시 묻지 않음)이 옛 값으로 새 주소에 따라간다. 현재 값에도 있던 문제다. 주소가 바뀌면 두 시작일을 미입력으로 돌려 다시 물을지 정해야 한다.
  - 같은 날 원래 값으로 되돌리면 `[9/3 A, 11/9 A]`처럼 의미 없는 행이 남아 `fact_history`가 실린다. 판정 결과는 같다.
  - 이력 행 없이 값만 있는 칸(마이그레이션 뒤 SQL로 넣은 로컬 샘플 등)은 처음 고칠 때 옛 값이 남지 않는다. 운영에서는 생기지 않는다.
  - 잘못 입력 정정은 구분하지 않는다. 고친 날 이전이 기준일인 공고는 예전 값으로 판정된다(ADR 0020 한계).
  - 자녀·세대원 행, 인원 칸, 혼인·학생 칸은 현재 값만 둔다.
  - 엔진 쪽 「기준일이 전입일보다 앞이면 확인 필요」 처리는 판정 담당 몫이다.
- 전달 상태: MR !345 열림. 머지 안 함
