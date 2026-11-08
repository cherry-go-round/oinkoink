# S15P31A303-313 — 지난 일정의 상태 확인 건·숨김 설정 API

## 1. 머리말

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-313>
- 브랜치: `feat/S15P31A303-313-status-confirmations`
- 계획서: [S15P31A303-313-status-confirmations.md](../../plan/backend/S15P31A303-313-status-confirmations.md)
- 한 줄 요약: 07-5 팝업·홈 알림용 상태 확인 건 목록(B18)과 확인 건 숨김(B19)을 `housingapplication` 모듈에 만들었다. 확인 건은 조회할 때마다 계산하므로 B4·B5로 답하면 저절로 해소된다.

## 2. 구조

| 위치(`backend/src/main/java/com/oinkoink/domain/housingapplication/`) | 내용 |
| --- | --- |
| `domain/StatusConfirmationRule` | PRE-04 확인 건 표를 순수 함수로. 상태·절차·제출 기록·현재 일정으로 기록 하나의 확인 건을 찾는다 |
| `domain/StatusConfirmationKey` | 확인 건 키(`상태:일정 종류`) 7가지와 읽기 |
| `domain/ConfirmationAnswer`·`ConfirmationHide` | 답 코드와 저장 방법(B4·B5·07-1·저장 안 함), 숨김 종류 |
| `application/StatusConfirmationService` | 진행 중 카드 → 공고 현재 버전·일정·절차 → 제출 기록 → 숨김 → 규칙 → 정렬. 숨김 저장 |
| `application/ConfirmationPreferenceQueryRepository`, `infrastructure/JdbcConfirmationPreferenceQueryRepository` | 숨김 중인 (기록, 키) 읽기 |
| `infrastructure/ConfirmationPreferenceRepository` | 숨김 저장(있으면 고치고 없으면 만듦) |
| `application/dto/response/StatusConfirmationResponse` | B18 응답 |
| `presentation/dto/ConfirmationHideRequest` | B19 요청 |
| `presentation/api/StatusConfirmationApi`·`StatusConfirmationExamples` | HTTP 계약·OpenAPI 문서 |
| `presentation/StatusConfirmationController`·`StatusConfirmationExceptionHandler` | 실행, 400·404 변환 |

새 하위 패키지(`application/dto/response`, `presentation/api`, `presentation/dto`)에 `package-info.java`(`@NullMarked`)를 더했다. 이 모듈은 아직 -436 이전 전이지만 새 코드는 패키지 배치 규칙(ADR 0014~0016)을 따랐다. DB 스키마·마이그레이션 변경은 없다(`confirmation_preference`는 이미 있었다).

문서: `docs/api/notice-analysis-api.md`에 B18·B19 절, 엔드포인트 표, 「홈 호출 구성」의 07-5 줄, B4·B5의 「07-5 확인 건 해소」 규칙, 변경 이력을 더했다. `domain/README.md`의 `housingapplication` 행을 고쳤다.

테스트: `StatusConfirmationRuleTest`(10개), `StatusConfirmationControllerTest`(4개), `StatusConfirmationIntegrationTest`(7개), `OpenApiDocumentationTest`(경로 수 55→57, B18·B19 요약).

## 3. 코드

계획서의 설계 선택 11개를 추천안대로 구현했다. 열린 질문 2(당첨 먼저 공고 결과에 예비입주자)는 넣기로 했고, 3은 Jira 본문을 「B18부터」로 고쳤다.

- **해소는 조회할 때 계산한다.** 확인 건을 저장하지 않으므로 B4로 상태를 바꾸거나 B5로 제출하면 다음 조회에서 조건이 맞지 않아 빠진다. B6으로 취소하면 다시 생긴다. -186 코드는 고치지 않았고 `resolved_at`은 쓰지 않는다.
- **키에 날짜가 없다.** `SUBMITTED:DOC_TARGET_ANNOUNCE`처럼 상태와 일정 종류만 쓴다. 정정으로 날짜만 바뀌면 같은 키라 숨김이 유지되고, 상태가 바뀌면 다른 키라 후속 단계 확인 건은 새로 보인다.
- **「지났다」는 보수적으로 본다.** 그 기록에 적용되는 같은 종류 일정이 모두 확정이고 모두 지났을 때만 묻는다(-252 `ScheduleEntry.passed`와 같은 기준). 미정·개별 안내가 섞이면 묻지 않는다. 표시는 가장 늦은 일정이다.
- **기록 하나에 한 건.** 해당하는 후보를 앞 단계부터 보고 처음 맞는 하나만 준다. 당첨 먼저 공고의 당첨은 서류 제출 확인 → 계약 확인 순서다.
- **절차를 모르면 신청 완료에 묻지 않는다.** 다음 결과가 서류제출 대상인지 당첨인지 모르기 때문이다. 서류제출 대상·당첨·예비입주자는 절차와 무관하게 다음 단계가 정해져 있어 묻는다.
- **답 버튼은 BE가 저장 방법까지 내린다.** `save`·`status`·`terminationReason`·`stage`로 FE가 B4·B5를 그대로 부르거나 07-1을 연다. 문장은 FE가 만든다.
- **취소된 공고·직접 입력·종료 기록**은 확인 건이 없다(-254·-243과 같은 기준).
- **숨김 저장**은 `ON CONFLICT`로 기록 × 키 한 행을 유지한다. 오늘 숨김과 다시 보지 않기는 서로 지우지 않는다. 지금 목록에 없는 키도 표에 있는 모양이면 저장한다.

가독성 검토:

- 서비스 `findConfirmations`는 「숨김 읽기 → 카드마다 공고·제출 기록 → 규칙 → 숨김 빼기 → 정렬」 순서가 메서드 안에서 읽힌다. 확인 건 표는 규칙의 `findCandidates` 한 곳에 상태별로 모여 있다.
- 키 7가지를 이름 있는 상수로 두고 규칙과 키 읽기가 같은 상수를 쓴다. 문자열이 두 곳에 흩어지지 않는다.
- 답 코드마다 저장 방법을 enum 필드로 두어, 응답 조립은 필드를 옮기기만 한다.
- 남은 한계: 응답 `Option`은 nullable 문자열 세 칸(`status`·`terminationReason`·`stage`)이 위치 인자로 이어진다. 응답 JSON 모양 그대로라 묶지 않았고, 생성부는 `toOption` 한 곳이다. 같은 신청 기록의 공고·일정을 기록마다 읽는다(B1·B2와 같은 방식). 진행 중 기록 수가 적어 묶어 읽지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileJava` | 성공(NullAway·Error Prone 포함) |
| `.\gradlew.bat test --tests "*StatusConfirmation*" --tests "…OpenApiDocumentationTest"` | 24개 통과, 실패 0(규칙 10, HTTP 4, DB 통합 7, OpenAPI 3) |
| `.\gradlew.bat build` | 성공. 테스트 1,193개 통과, 실패 0(Checkstyle·NullAway·패키지 배치·의존 규칙 테스트 포함) |
| `.\gradlew.bat bootTestRun` + curl | 테스트 DB에 `sample-notices.sql`을 넣고 QA 계정 `qx15`로 로그인해 기록 3건(N-M08 신청 완료·서류제출 대상, N-SH428 신청 완료)을 SQL로 만든 뒤 오늘(11/08) 기준으로 확인했다. 아래 표. 서버 로그 ERROR 0건 |
| `git diff --check`, 새 파일 줄 끝 공백 검사 | 문제 없음 |

curl 확인(11/08):

| 순서 | 결과 |
| --- | --- |
| 처음 목록 | 3건, 날짜순(SH 9.21 → M08 10.19 → M08 서류 마감 10.28). 답 버튼과 저장 방법이 표대로 |
| B19 오늘 숨김(A) 200 | A가 빠짐. DB에 `hidden_until_kst_date = 2026-11-08` |
| B19 다시 보지 않기(C) 200 | C가 빠짐. DB에 `hidden_permanently = true` |
| B5 `REVIEW`(B) 200 | B가 빠짐(당첨 발표 12.14 전이라 다음 건 없음) → 목록 비어 있음 |
| B4 A → `DOCUMENT_TARGET` 200 | A의 새 키 `DOCUMENT_TARGET:DOC_SUBMIT`이 보임(오늘 숨김은 옛 키에만) |
| DB 상태 | 조회만으로 바뀐 상태 없음. `resolved_at`은 모두 비어 있음 |
| 토큰 없음 GET·PUT / 모르는 키 / 모르는 `hide` / `abc` / 없는 id | 401·401 / 400 / 400 / 404 / 404 |

- 생략·실행 불가 항목과 이유: 07-5·홈 화면 연동은 FE 몫이라 확인하지 않았다. 남의 기록 404는 bootTestRun DB에 다른 회원 기록이 없어 curl로는 보지 못했고, 통합 테스트(`990201`)로 확인했다.
- 최신 기준 브랜치 반영 여부: 11/08 `origin/develop` 476773d에서 분리해 구현·검증했다. 검증 뒤 `origin/develop`에 커밋 6개(0900d00, -524)가 더 들어왔는데 모두 `ai/`·`docs/*/ai/` 파일이라 백엔드·명세와 겹치지 않는다. 커밋 뒤 rebase하고, 바뀐 백엔드 파일이 없으면 검사를 다시 돌리지 않는다.

완료 기준별 확인:

| 완료 기준 | 확인 |
| --- | --- |
| 확정 일정이 지났고 미확인인 기록 찾기, TBD·개별 안내 날짜 미생성 | 규칙 `onlyFixedPassedDates…`·`everyApplicableEntry…`, 통합 `passedResultDates…` |
| `statusFlow`별 선택지(결정 76) | 규칙 `submittedAsksForTheNextResultOfItsFlow`, 통합(당첨 먼저 공고에 예비입주자 포함) |
| 당첨 먼저 당첨자 서류 마감 확인 건(결정 67) | 규칙 `winnerFirstWinner…`, 통합 `answersSavedWithB4AndB5…`(B4 당첨 → `SELECTED:DOC_SUBMIT`) |
| 여러 건 한 목록, 정정 건 합치는 위치 | B18이 날짜순 목록. 정정 건은 FE가 합친다(명세 「홈 호출 구성」) |
| 오늘 숨김·다시 보지 않기 | 통합 `todayHideLastsOnlyThatKstDay…`, HTTP `hidesOneConfirmation…` |
| B4·B5 재사용, 저장 후 해소, 「아직 확인 못함」은 상태 유지 | 통합 `answersSavedWithB4AndB5…`(B4·B5·B6·계약 완료), `NOT_YET`은 `save: NONE` |
| 정정 때 숨김 유지·옛 날짜 독촉 제거·후속 단계 별도 | 통합 `correctionThatPostpones…`·`hiddenStaysAfterCorrection…`·`todayHide…`(상태 바뀐 뒤 새 키) |
| 날짜 경과만으로 상태를 바꾸지 않음 | 통합 `passedResultDates…`(조회 뒤 DB 상태 그대로), 규칙 `answersSayHowToSave…` |
| 명세 반영, B5에 해소 규칙 | `docs/api/notice-analysis-api.md` B18·B19, B4·B5 규칙 |

## 5. 남은 것·위험

- 미충족 완료 기준: 정정 건 목록은 이 티켓에서 만들지 않았다. 정정 API(-246)를 Jira에서 찾을 수 없어, 07-5 「확인할 것」에 정정 건을 합치는 일은 정정 API가 생긴 뒤 FE가 한다. 07-5·홈 화면 연동은 FE 몫이라 확인하지 못했다.
- 남은 작업·위험:
  - `confirmation_preference.resolved_at`은 쓰지 않는다. 나중에 해소 시각이 필요하면 B4·B5 흐름(-186)에 더해야 한다.
  - -436이 `housingapplication`을 옮기면 새 파일의 위치·import가 바뀔 수 있다. MR 직전 rebase에서 따라 고친다.
  - B18·B19 계약은 FE와 아직 합의하지 않았다. Notion 명세 반영은 사용자 몫이다.
- 전달 상태: 이 문서와 함께 커밋 3개(feat·test·docs). push·MR 전이며 별도 승인이 필요하다.
