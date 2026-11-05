# S15P31A303-426 — ArchUnit 의존 규칙 테스트 추가(현재 위반 동결)

## 티켓·완료 기준

- 티켓: [S15P31A303-426](https://ssafy.atlassian.net/browse/S15P31A303-426), 현재 진행 중. 상위 에픽은 S15P31A303-424.
- 브랜치: `chore/S15P31A303-426-archunit-rules` (`origin/develop` 381df96에서 분리).
- 작업 크기: 큼. 코드 변경은 테스트 클래스 하나와 빌드 설정 몇 줄이지만, AGENTS의 의존 규칙을 바꾸고 모든 모듈에 적용되는 검사를 추가한다.
- 완료 기준(티켓):
  - [ ] 샘플 규칙으로 `archunit-junit6` 1.5.1이 JUnit 6.0.3에서 동작하는 것을 확인한다.
  - [ ] 신규 위반 시 `./gradlew test`가 실패한다.
  - [ ] 기존 위반은 freeze로 동결되어 있다.
  - [ ] 규칙 위치를 backend AGENTS에 연결한다.

## 왜 필요한가

`backend/AGENTS.md`의 의존 규칙은 문서로만 있어서 어겨도 알 수 없다. 실제로 `notice` 모듈이 `judgment`·`housingapplication`을 참조해 모듈 순환이 생겨 있다. 규칙을 테스트로 옮겨 새 위반을 막고, 이미 있는 위반은 목록으로 드러낸다.

문서의 규칙 중 일부는 DDD나 계층형 아키텍처가 요구하지 않는 내용이었다. 이번에 반드시 지킬 규칙만 남기고 나머지는 삭제한다.

## 강제할 규칙

같은 모듈 안의 계층 규칙 두 가지, 공통 코드 규칙 하나, 모듈 순서 규칙 하나다. 여기에 걸리지 않는 참조는 모두 허용한다.

| 번호 | 규칙 | 현재 위반(`import` 집계) | 처리 |
| --- | --- | --- | --- |
| 1 | 모듈의 `domain` 계층은 `presentation`·`application`·`infrastructure`를 참조하지 않는다 | 0건 | 강제 |
| 2 | `presentation`은 다른 계층과 다른 모듈에서 참조하지 않는다 | 0건 | 강제 |
| 3 | `global`은 업무 모듈을 참조하지 않는다 | 0건 | 강제 |
| 4 | 모듈은 아래 순서에서 자기보다 앞에 있는 모듈만 참조한다 | 15건 | 강제, 15건은 동결 |

모듈 순서는 [애그리거트 구조](../../../backend/docs/애그리거트구조.mmd)의 참조 방향에서 정했다. 같은 순서의 모듈끼리는 참조하지 않는다.

| 순서 | 모듈 | 이유 |
| --- | --- | --- |
| 1 | `member`, `notice` | 회원 사실과 공고 기준 정보는 서로를 몰라도 성립한다 |
| 2 | `judgment` | 판정 기록은 회원과 공고 버전을 대상으로 한다 |
| 3 | `housingapplication` | 신청 기록은 공고와 판정 기록을 참조한다 |
| 4 | `preparation` | 할 일과 일정은 신청 기록과 공고 일정을 조합한다 |

규칙 4를 어기는 15건은 모두 `notice`에서 나간다. `notice` → `judgment` 13건(A11·A13의 판정 배지와 결과 필터, A17의 해당 여부), `notice` → `housingapplication` 2건(B8 `ApplicationNoticeSearchService`, A21 `HomeScheduleService`)이다.

위반 수는 `import` 문을 센 값이다. ArchUnit은 바이트코드를 보므로 실제 동결 수는 다를 수 있고, 실행 결과를 결과 문서에 기록한다. 규칙 1~3에서 위반이 나오면 이 계획을 고쳐 알리고 처리 방법을 확인받는다.

## 할 일 — 파일 단위

- `backend/build.gradle`: `testImplementation 'com.tngtech.archunit:archunit-junit6:1.5.1'`을 추가한다. Boot BOM이 관리하지 않아 버전을 직접 적고 이유를 주석으로 남긴다. 동결 목록을 다시 적는 실행 옵션 `-PrefreezeArchRules`를 `test` 작업에 둔다(구현 중 추가).
- `backend/src/test/java/com/oinkoink/architecture/DependencyRulesTest.java`: 위 규칙 네 개를 작성한다. 제품 코드(`com.oinkoink`, 테스트 클래스 제외)만 검사한다. 모듈 순서는 코드에 목록으로 적고, `notice`의 규칙 4만 `FreezingArchRule`로 감싼다. 순서 목록에 없는 모듈은 규칙 4가 검사하지 못하므로, 모든 업무 클래스가 목록의 모듈에 속하는지도 함께 검사한다(구현 중 추가).
- `backend/src/test/resources/archunit.properties`: 동결 저장소 위치를 지정하고, 새 위반이 저장소에 자동으로 추가되지 않게 설정한다. 설정 이름과 기본 동작은 동작 확인 단계에서 실제로 확인한 값을 쓴다. 확인 결과 기본 설정은 사라진 위반을 목록에서 자동으로 지워 이름 변경만으로 목록이 망가지므로, 목록의 자동 생성과 자동 변경을 모두 끈다(구현 중 변경).
- `backend/config/archunit/`: ArchUnit이 만든 동결 저장소 파일을 그대로 커밋한다. Checkstyle 설정이 있는 `backend/config/` 아래에 둔다.
- `backend/AGENTS.md`: "의존과 계약"의 앞 세 항목을 위 규칙 네 개와 모듈 순서, "앞 순서 모듈의 기능에 뒤 모듈의 정보가 필요하면 앞 모듈이 인터페이스를 정의하고 뒤 모듈이 구현한다"로 바꾼다. 테스트 위치를 연결한다. "다른 모듈의 내부 Entity·Repository에 직접 의존하지 않고 application 계약으로 협력한다"와 계층별 호출 설명은 삭제한다. 나머지 항목은 그대로 둔다.
- ADR은 쓰지 않는다(구현 중 변경). 처음에는 ADR 0011을 계획했지만, 모듈 순서는 애그리거트 구조에 이미 있던 참조 방향을 옮긴 것이고 대안을 비교한 설계 선택이 아니다. 순환을 어떻게 풀지는 S15P31A303-443에서 정하고 그때 ADR로 기록한다.
- `backend/README.md`: 테스트 절의 표에 의존 규칙 테스트를 추가하고, 위반을 해소했을 때 동결 목록을 갱신하는 방법을 적는다. 같은 MR에서 README 전체의 낡은 내용, 다른 문서와 중복인 내용, 과거 작업 시점의 설명을 정리한다(구현 중 추가). 이 MR이 README를 늘렸고 리뷰어가 같아서 함께 다룬다. API 문서 작성 기준, 공통 오류 코드 표, 예외 로깅 정책은 판단이 갈릴 수 있어 그대로 둔다.
- `docs/result/backend/S15P31A303-426-archunit-rules.md`: 구조, 규칙별 선택 이유, 실제 동결 수, 검증 결과, 남은 위반과 담당 티켓을 기록한다.

## 검증 — 단계 → 확인 방법

- 동작 확인 → 규칙 3 하나만 넣고 `backend`에서 `.\gradlew.bat test --tests "*DependencyRulesTest"`가 통과하는지 본다. 테스트가 실제로 실행됐는지 Gradle 테스트 리포트의 실행 건수로 확인한다.
- 실패 확인 → `global`에 업무 모듈 `import`를 임시로 넣어 같은 명령이 실패하는지 보고 되돌린다. `git status`로 되돌린 것을 확인한다.
- 동결 확인 → 저장소를 만든 뒤 다시 실행해 통과하는지 본다. `notice`에 `judgment` 참조를 임시로 하나 더 넣어 실패하는지, 저장소 파일이 바뀌지 않는지 보고 되돌린다.
- 규칙 2·4의 범위 확인 → `preparation` → `notice`처럼 허용된 방향이 통과하고, `member` → `notice`처럼 같은 순서끼리의 참조가 실패하는지 임시 코드로 본다.
- 전체 로컬 검사 → `backend`에서 `.\gradlew.bat build`를 한 번 실행한다. Checkstyle(`checkstyleTest` 포함)·NullAway·전체 테스트를 함께 확인한다. Docker가 필요하며 이 PC에서 Docker 29.9.2가 실행 중인 것을 확인했다.
- 문서·diff → AGENTS·README의 링크와 `git diff --check`, 변경 파일 범위를 검토한다.
- 커밋·push·MR → 결과 문서와 커밋별 파일 목록을 제시하고 각각 따로 허락받는다. 머지는 사람이 한다.

## 하지 않을 것

- 동결한 위반의 해소. `notice`의 네 기능(A11·A13, A17, A21, B8)을 옮기거나 역전하는 작업은 S15P31A303-443에서 한다.
- 화면 이름(Home) 정리. 담당 티켓은 아래와 같다.
  - `presentation` 밖에서 화면 이름을 쓰지 않는다는 네이밍 규칙 추가: S15P31A303-436
  - `HomeNoticeCountResponse`·`countHomeNotices`: S15P31A303-437
  - `HomeScheduleService`·`HomeScheduleResponse`: S15P31A303-443(A21을 옮길 때 함께)
  - `HomeApplicationsService`·`HomeApplicationsResponse`: S15P31A303-440
- `infrastructure` → `application` 참조 범위 좁히기와 application 하위 패키지 규칙(S15P31A303-436).
- 시간대 없는 `now()` 금지 규칙(S15P31A303-427).
- 제품 코드 변경, 패키지 이동·이름 변경, Error Prone·JaCoCo 설정(S15P31A303-425), Spring Modulith 도입.
- 승인 없는 커밋·push·MR·Jira 수정, AI 머지, 실제 머지 전 Jira 완료 처리.

## 열린 질문

- 모듈 순서를 위 표대로 확정해도 되는가. → 확정했고 AGENTS에 반영한다. ADR은 쓰지 않기로 했다.
- 동결 저장소 위치를 `backend/config/archunit/`으로 해도 되는가.
- 후속 티켓의 Jira 내용을 고쳐도 되는가. S15P31A303-443의 범위를 `notice`의 네 기능 해소로 넓히고, 삭제하는 규칙을 전제로 한 S15P31A303-435를 443에 합치며, 위 화면 이름 정리를 436·437·440·443의 설명에 추가하는 안이다.
- 브랜치 type을 `chore`로 했다. 에픽이 리팩터링이라 `refactor`가 맞다면 브랜치와 이 문서의 이름을 바꾼다.
