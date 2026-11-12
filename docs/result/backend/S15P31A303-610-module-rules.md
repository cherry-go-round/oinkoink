# S15P31A303-610 — 업무 모듈 기준과 preparation 합치기(MR 1)

## 1. 머리말

- 티켓: [S15P31A303-610](https://ssafy.atlassian.net/browse/S15P31A303-610)
- 브랜치: `refactor/S15P31A303-610-module-rules`(`origin/develop` 2c0c5db1 기준)
- 계획서: [S15P31A303-610-application-aggregate.md](../../plan/backend/S15P31A303-610-application-aggregate.md). MR 두 개를 덮는 계획서이고 이 문서는 MR 1의 결과다.
- 한 줄 요약: 업무 모듈을 만드는 기준과 절차를 `backend/AGENTS.md`에 두고, 그 기준대로 자기 애그리거트가 없는 `preparation` 모듈을 `housingapplication`에 합쳤다([ADR 0024](../../../backend/docs/adr/0024-merge-preparation-into-housingapplication.md)). 동작·공개 API는 그대로다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `backend/AGENTS.md` | "의존과 계약" 끝에 "업무 모듈 추가" 절. 모듈 순서에서 `preparation`을 빼고 `notification`을 4번으로 |
| `backend/docs/adr/0024-…`, `backend/docs/adr/README.md` | 새 ADR과 목록 |
| `backend/src/main/java/com/oinkoink/domain/preparation/**` | `housingapplication`의 같은 계층·하위 패키지로 이동(main 53개). `package-info.java` 9개와 겹치는 `ApplicationClosedException`은 삭제 |
| `backend/src/test/java/com/oinkoink/domain/preparation/*` | 테스트 19개를 대상 계층의 하위 패키지로 이동: `*ControllerTest` → `presentation`, `*IntegrationTest`·`PreparationScheduleTest` → `application`, 나머지 → `domain` |
| `backend/src/test/resources/preparation/*.sql` | `housingapplication/`로 이동(3개), 테스트의 경로 문자열 수정 |
| `DependencyRulesTest` | `MODULE_ORDER`에서 `preparation` 제거 |
| `notification/application/DeadlineCandidateService` | S15P31A303-601이 서류 기한 규칙(`DocumentDeadlineRule`·`DocumentStageRule`)을 `preparation`에서 import하고 있어 `housingapplication`으로 바꿈. `notification`은 순서상 뒤라 허용 |
| `ApplicationClosedException`(housingapplication) | 서류 체크 저장도 이 예외를 쓴다. Javadoc 수정 |
| 도메인 README, `backend/docs/notification-design.md` | 모듈 트리·설명, "preparation 다음 순서" 문장 |

공개 API 경로(`/api/me/preparation/schedules` 등)와 DB 테이블 이름(`preparation_item`)은 바꾸지 않았다.

## 3. 코드

### 모듈 기준(AGENTS "업무 모듈 추가")

- 기준 세 줄: 모듈은 자기 애그리거트를 하나 이상 가진다(조회·화면·기능만으로는 만들지 않는다) / 애그리거트 하나는 한 모듈에만 둔다 / 같은 업무 개념의 애그리거트는 한 모듈에 모은다. 첫 줄로 조회만 있는 모듈을, 셋째 줄로 애그리거트가 따로 있다는 것만으로 모듈을 나누는 경우를 막는다.
- 애그리거트 = 모듈(일대일)은 적지 않았다. 지금도 `housingapplication`(신청 기록·공고별 찜)과 `notification`(푸시 기기·알림 설정)이 애그리거트를 둘씩 가진다.
- 절차: 계획서 열린 질문 → 사용자 확인 → ADR → `MODULE_ORDER`. 없애거나 합칠 때도 같다.
- 처음 계획의 "모듈마다 근거 ADR이 있는지 테스트로 검사"와 "기존 모듈의 소급 ADR"은 사용자 결정으로 뺐다. 문서의 존재를 테스트가 검사하는 방식은 쓰지 않는다.

### 합치기

- 이동은 `git mv`로 하고, 바뀐 것은 패키지 선언·import(같은 패키지가 된 import 삭제와 정렬)뿐이다. 그 밖의 변경 줄은 아래 세 가지다(`git diff`에서 package·import 줄을 뺀 나머지를 뽑아 확인).
  - `DocumentCheckService`: `new ApplicationClosedException()` → `new ApplicationClosedException(applicationId)`. preparation 쪽 같은 이름 예외를 지우고 housingapplication 예외를 쓴다. HTTP 응답은 `DocumentCheckExceptionHandler`(컨트롤러 범위)가 정하므로 409·`APPLICATION_CLOSED`·문구("종료한 신청 기록의 서류 체크는 바꿀 수 없습니다.")가 그대로다.
  - `DocumentCheckControllerTest`: 같은 이유로 예외 생성 인자 `"10"`을 넣었다. 단언(409, `APPLICATION_CLOSED`)은 그대로다.
  - 테스트 픽스처 경로 문자열 `/preparation/…sql` → `/housingapplication/…sql`, 그중 한 줄은 120자를 넘어 줄바꿈.
- 테스트는 원래 `com.oinkoink.domain.preparation` 한 패키지에 모여 있었다. `housingapplication` 테스트가 계층별 하위 패키지에 있어 그 배치를 따랐다. 계층 패키지로 옮기면 접근 범위가 넓어질 뿐 좁아지지 않는다.

### 가독성 검토

- 서류 준비 쪽 클래스가 `housingapplication`의 계층 패키지에 섞여 `application` 패키지의 클래스 수가 늘었다. 이름이 `Document*`·`NextTask*`·`PreparationSchedule*`로 시작해 구분되지만, 하위 패키지로 묶을지는 이번 범위에서 정하지 않았다(클래스 이름만으로 패키지를 나누지 않는다는 AGENTS 원칙과 다음 MR의 루트 모델을 본 뒤 판단).
- 한계: 공개 API 경로·테이블 이름에 `preparation`이 남아 코드 위치와 이름이 다르다. ADR 0024 결과에 적었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 합치기 전(문서만 바뀐 상태, 코드는 `origin/develop`과 같음) `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,614바이트 저장 |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` 1회차 | Checkstyle 실패: 패키지 이름이 바뀌어 import 정렬 위반 여러 건, 한 줄 길이 초과. 정렬·줄바꿈 후 2회차도 같은 이름의 중첩 타입 import 순서 위반 → 정렬 기준에서 `;`를 빼고 다시 정렬 |
| 같은 명령 3회차 | 성공, Checkstyle 경고 0건 |
| `./gradlew build`(Docker 29.9.2) | `BUILD SUCCESSFUL in 7m 30s`. 테스트 결과 파일 165개·1526건, failures·errors 0 |
| 합친 뒤 `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,614바이트. 바이트 비교는 한 곳 다름(Jackson JSON 노드 스키마의 속성 순서). JSON 키 정렬 후 비교 차이 0건 |
| `git diff`에서 package·import 외 변경 줄 추출 | 위 "합치기"의 세 가지와 지운 `package-info`의 `@NullMarked`뿐 |
| `git diff --stat -- backend/config/archunit` | 변경 없음(동결 추가 없음) |
| 새·바뀐 상대 링크 대상 | 모두 있음(README → AGENTS·ADR 0024, ADR 0024 → AGENTS·ADR 0010, 알림 설계 → ADR 0024, 계획서 → ADR 0024, 결과 문서 → 계획서·ADR 0024) |

- 빌드 뒤 정정: import 정리 스크립트가 이번 이동과 무관한 `SameNoticeDateRuleTest`의 중복 import 한 줄도 지워, 그 파일을 원래대로 되돌리고 `./gradlew checkstyleTest compileTestJava`를 다시 돌려 성공했다. 위 표의 전체 빌드는 이 정정 전 상태로 돌았다. 아래 rebase 뒤 빌드는 정정 후 상태다.

### 커밋 뒤 rebase(2026-11-10)

커밋 뒤 develop에 S15P31A303-211(서류 상세 화면, preparation 파일 21개 수정)과 S15P31A303-601(마감 알림, `notification`이 preparation의 서류 기한 규칙을 import)이 머지되어 다시 반영했다.

| 명령·확인 방법 | 결과 |
| --- | --- |
| `git rebase origin/develop`(211 반영) | 도메인 README 두 커밋과 이동 커밋이 충돌. README는 211이 고친 문단을 두고 이 MR의 문장만 다시 넣었다. 이동한 파일 75개는 211이 반영된 develop 내용에서 같은 변환(패키지 이름·같은 패키지 import 삭제·import 정렬·픽스처 경로)으로 다시 만들고, 손으로 고친 세 곳(예외 생성 인자 두 곳, 줄바꿈 한 곳)을 다시 적용했다 |
| 211이 건드리지 않은 이동 파일을 원래 이동 커밋과 비교 | 손으로 고친 두 파일(예외 생성 인자) 말고는 같음 |
| `git rebase origin/develop`(601 반영, 2c0c5db1) | 충돌 없음. `DeadlineCandidateService`의 import 두 줄을 `housingapplication`으로 바꿈 |
| 최신 develop(2c0c5db1)을 임시 worktree로 꺼내 `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,420바이트(211이 서류 목록 API를 바꿔 처음 기준과 다름) |
| `./gradlew build` | `BUILD SUCCESSFUL in 4m 35s`. 테스트 결과 파일 169개·1536건, failures·errors 0 |
| 합친 코드 `./gradlew bootTestRun` → `GET /v3/api-docs` | 200, 174,420바이트. 바이트는 다르고 JSON 키 정렬 후 비교 차이 0건 |
| `git diff -M origin/develop`에서 package·import 외 변경 줄 추출 | 문서(README)와 위 "합치기"의 세 가지, 지운 `package-info`의 `@NullMarked`뿐 |
| `git diff --stat origin/develop -- backend/config/archunit` | 변경 없음 |

- 생략·실행 불가 항목: 없음.
- 최신 기준 브랜치 반영 여부: 위 빌드는 2c0c5db1 기준이다. 그 뒤 develop에 S15P31A303-555가 머지됐지만 `backend/`를 바꾸지 않아 rebase 후 다시 빌드하지 않는다.

## 5. 남은 것·위험

- 미충족 완료 기준(610, MR 2 범위): 루트 `HousingApplicationRecord`와 상태 전이·종료 기록·직접 입력 공고 규칙의 domain 이동과 단위 테스트, 서비스 정리, 애그리거트 경계 ADR, `애그리거트구조.mmd`.
- 위험: 서류 체크 저장은 아직 루트를 거치지 않는다(같은 모듈 안으로 들어왔으므로 MR 2에서 고친다). 다른 사람이 진행 중인 브랜치가 `com.oinkoink.domain.preparation`을 import하면 머지 때 충돌한다.
- 전달 상태: 커밋은 브랜치에 있고 미push. push·MR은 별도 승인을 받는다. 머지는 사람이 한다.
