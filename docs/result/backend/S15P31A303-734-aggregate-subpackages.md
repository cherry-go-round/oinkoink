# S15P31A303-734 — 애그리거트 경계를 유지하며 세부 패키지 정리

## 1. 머리말

- 티켓: [S15P31A303-734](https://ssafy.atlassian.net/browse/S15P31A303-734)
- 브랜치: `refactor/S15P31A303-734-aggregate-subpackages`
- 계획서: [승인된 파일별 배치와 검증 계획](../../plan/backend/S15P31A303-734-aggregate-subpackages.md)
- 한 줄 요약: 신청 기록·프로필의 핵심을 루트 가까이 두고 주변 계산·사용 사례·엔진 계약을 하위 패키지로 정리했다.

## 2. 구조

제품 Java 파일 128개와 대응 단위 테스트 18개를 이동하고 소비자의 import·정적 import·중첩 타입·Javadoc 참조를 갱신했다.

| 대상 | 배치 결과 |
| --- | --- |
| 신청 기록 domain | 루트·상태·제출·체크 핵심·입력 값·변경 예외 22개를 루트에 유지. 주변 계산 21개는 `document`, `schedule`, `confirmation`, `multipleapplication` |
| 신청 기록 application | 기본 기록 등록·조회와 기반 계약 14개는 루트. 서류·상태·상태 확인·중복신청·일정 사용 사례는 다섯 묶음으로 이동하고 DTO·예외도 각 묶음 아래 배치 |
| 신청 기록 presentation | 기본 API의 Controller·핸들러 7개는 루트. 나머지는 application과 대응하는 다섯 묶음 아래 Controller·API·예제·요청을 함께 배치 |
| 프로필 domain | 루트·사람·답·변경 예외 11개는 루트. 온보딩 4개, 항목 정의 4개, 이력 2개를 `onboarding`, `field`, `history`로 이동. 기존 `question` 유지 |
| 엔진 계약 DTO | request 8개, response 루트 8개, track 9개, condition 4개, display 4개, document 2개 |

새 내부 패키지 32개에 `@NullMarked`를 선언했다. 외부 계약 DTO는 기존 역직렬화 null 계약을 유지했다. 배치 지침·네이밍 설명·README와 [ADR 0029](../../../backend/docs/adr/0029-aggregate-aware-subpackages.md)를 맞추고, [구조도](../../../backend/docs/애그리거트구조.mmd)에는 객체 보유·DB 자식·조회 계산·외부 JSON 해석의 차이를 표시했다.

## 3. 코드

- `ApplicationFlowRule`과 `ScheduleEntry`를 함께 이동해 `fixed()`·`period()`의 패키지 전용 협력을 유지했다. `Profile`과 `ProfilePerson`도 사람 생성·변경 및 변경 답 조회의 패키지 전용 협력을 유지한다.
- `LinkedNoticeService`의 클래스·조회 메서드 두 개·중첩 `LinkedNotice`·`decideFlow()`를 하위 사용 사례에서 호출할 수 있게 공개했다. 생성자·`corrected()`·`flow()`는 기존 접근 범위다.
- 하위 API가 공유하는 `HousingApplicationFormExamples` 클래스와 `UNAUTHORIZED`·`NOTICE_NOT_FOUND` 상수만 공개했다. 예제 JSON은 같다.
- 배치 ArchUnit은 application·presentation의 루트 또는 업무 묶음 한 단계 아래에 기존 기술별 위치를 허용한다. Controller·핸들러의 OpenAPI 애너테이션 금지와 기존 모듈 의존 규칙을 계속 검사한다.
- 기존 `JudgmentDtoTest`의 상세·묶음 요청/응답 round-trip과 null 생략 검사를 사용했다. 추가 `AssessmentJsonCompatibilityTest` 두 건은 과거 JSON 문자열을 `AssessmentRecord`에 직접 넣어 복원하는 경로와 미지 필드 무시·null 생략을 검증한다.

### 가독성 검토

- 신청 기록의 루트가 판단하는 상태·제출·체크 값을 한 패키지에서 읽을 수 있고, 주변 일정·서류 계산은 업무 이름으로 찾을 수 있다. Controller에서 요청·API, 서비스에서 입력·결과 DTO를 찾는 위치도 각 사용 사례 아래로 모였다.
- 프로필의 선언·변경 호출·저장 흐름을 확인했다. `ProfileSaveService` → `Profile`의 변경 계산 → `ProfileRepository.save`의 부분 저장·이력 저장 관계는 그대로다. 이력을 루트가 직접 보유하는 것처럼 표현하던 문서를 바로잡았다.
- 신청 기록의 `ApplicationRecordWriter`·`ApplicationStatusWriter`·`DocumentCheckDao` 저장 책임은 유지한다. 다음 할 일은 조회 계산이며, 상태 확인 숨김은 기록과 수명만 공유한다.
- 비용: import와 충돌하는 외부 타입의 FQCN이 길어졌고 두 공유 클래스의 일부 선언이 공개됐다. 패키지 배치 검사로 애그리거트의 개념적 응집도까지 증명하지는 못한다. 판정 application의 패키지 전용 조립 협력은 함께 둔다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend`에서 `.\gradlew.bat build` 재실행 | 테스트 결과 파일 `in-progress-results-generic.bin`의 `NoSuchFileException`으로 실패. 전체 통과로 집계하지 않음 |
| `.\gradlew.bat cleanTest build --stacktrace` | 성공(4분 22초). 전체 테스트 1,674건, 실패 0·오류 0·생략 0. 컴파일·Checkstyle·jar 작업은 동일 소스의 기존 성공 결과를 재사용 |
| `.\gradlew.bat test --tests '*AssessmentJsonCompatibilityTest' checkstyleTest` | 성공, 추가 JSON 검사 2건 및 테스트 Checkstyle 통과 |
| 변경 전후 `.\gradlew.bat bootTestRun --args="--server.port=18080 --management.server.port=18081"` 및 `/v3/api-docs` 수집 | 객체 키 순서를 정규화한 전체 JSON 일치. 경로 73개·스키마 238개, 예제·HTTP 계약 포함 |
| `node .../734-audit.cjs` 본문 대조 | 기존 Java의 package/import/FQCN·공백 제외 시 제품 본문 차이는 위 두 클래스의 접근 제어뿐. 기존 테스트 본문 차이는 배치 검사뿐 |
| `734-moves.json`의 이동 전후 대응과 package 선언 확인 | 146개 전부 새 위치에 존재, 이전 파일 잔존·잘못된 package 선언 없음 |
| `node .../734-review.cjs` | 변경 문서의 상대 파일 링크 정상, 새 내부 package-info 32개 및 루트 타입 개수 확인 |
| `git diff --check` | 통과 |
| `git diff --name-only -- backend/src/main/resources backend/build.gradle backend/src/test/resources` | 변경 없음. DB 리소스·fixture·의존성 보존 |

중간 실패와 조치:

- 첫 컴파일에서 공유 예제의 package-private 접근 오류를 발견해 필요한 오류 상수만 공개했다.
- 첫 전체 build에서 긴 FQCN 10개 줄의 Checkstyle 위반과 테스트 실행기의 `java.io.EOFException`이 발생했다. 줄바꿈을 수정했다. EOF는 Gradle 작업 동시 실행 중 발생했으나 원인은 확정하지 않았다.
- 이어진 전체 build도 결과 파일의 `NoSuchFileException`으로 실패했다. 앞선 전체·단독 검사와 실행 시간이 겹쳐 결과 디렉터리 충돌 가능성이 있다. 실행 중인 다른 Java 테스트 프로세스가 없음을 확인하고 `cleanTest build --stacktrace`로 결과를 초기화한 단일 검증을 시작했다. 두 실패의 근본 원인은 아직 확정하지 않았다.
- 단일 실행은 전체 1,674건이 통과하고 정상 종료했다. 의존 검사 5건·배치 검사 12건·기존 엔진 DTO 검사 17건·추가 저장 JSON 검사 2건이 포함된다. 이전 결과 파일 오류는 재발하지 않았다.
- 추가 테스트의 AssertJ 타입 추론과 `Long` 생성자 인자 오류를 수정하고 단독 검사를 통과했다.
- API 수집용 앱은 수집 후 직접 종료했으므로 해당 `bootTestRun` 종료 코드 1은 검사 실패로 집계하지 않았다.

- 생략·실행 불가 항목과 이유: Mermaid 구조도는 코드·관계 라벨을 검토했으며 별도 렌더러로 시각 확인하지 않았다. 사용자가 요청한 기존 curl 회귀 스크립트는 저장소·로컬 임시 경로에서 찾지 못했고 과거 결과 파일만 확인했다. 사용자의 후속 지시대로 새 스크립트 작성·curl 회귀 실행은 생략했다.
- 최신 기준 브랜치 반영 여부: 작업 시작 기준은 `48d4ff8d`. 최종 검토 때 `origin/develop`은 `38e37764`로 전진했으며 차이는 FE 코드와 FE 계획·결과 문서다. 백엔드 차이는 없다. 미커밋 상태이므로 임시 커밋·stash 없이 커밋 승인 이후 rebase한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 구현·로컬 검증 기준은 없음. 최신 develop 반영과 CI·사람의 머지는 전달 단계에 남아 있다.
- 남은 작업·위험: 커밋 승인 후 최신 develop 반영, 별도 push·MR 승인과 CI 확인. 공개 범위·긴 FQCN의 비용은 위 가독성 검토에 기록했다.
- 전달 상태: 미stage·미커밋·미push, MR 없음. Jira는 진행 중이며 사람의 머지 후 완료 조건을 확인한다.
