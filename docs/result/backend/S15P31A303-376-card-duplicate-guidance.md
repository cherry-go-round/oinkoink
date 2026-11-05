# S15P31A303-376 — 신청 기록 카드용 중복신청 안내 API

## 1. 머리말

- 티켓: [S15P31A303-376](https://ssafy.atlassian.net/browse/S15P31A303-376)
- 브랜치: `feat/S15P31A303-376-card-duplicate-guidance`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-376-card-duplicate-guidance.md)
- 한 줄 요약: 07·07-6용 B15를 추가하고 홈 B1에 실제 안내를 연결했다. 안내 문장은 BE에서 빼고 문형 코드와 값을 내리도록 B1·B14 계약을 바꿨다.

## 2. 구조

| 계층 | 파일 | 책임 |
| --- | --- | --- |
| domain | `MultipleApplicationRule` | `Guidance.message`를 `wording`·`releaseEvent`·`releaseDate`·`regionCheckRequired`·`sourceNoticeName`으로 교체. 판단 분기는 유지 |
| application | `MultipleApplicationNoticeResponse` | B14·B15 전체 응답과 안내 한 건 `Item`. B1도 `Item`을 쓴다 |
| application | `MultipleApplicationNoticeAssembler` | 표시 순서·건수·`sameTypeNames` 조립 |
| application | `MultipleApplicationNoticeService` | 진행 중 기록 수집, B15 목록, 카드별 대표 안내. `MultipleApplicationNoticeQuery` 구현체 |
| application | `NoticeMultipleApplicationService` | B14가 공통 조립을 쓰도록 변경 |
| infrastructure | `JdbcMultipleApplicationReviewQuery` | 공급유형 키의 표시명 조회 추가 |
| presentation | `MultipleApplicationNoticeApi`·`Controller` | B15 경로와 OpenAPI |
| 삭제 | `NoticeMultipleApplicationResponse`, `HomeApplicationsResponse.MultipleApplicationNotice` | 공통 응답으로 대체 |
| 문서 | API 명세, 188 계약, ADR 0013, 도메인 README, [FE 전달 문서](../../api/S15P31A303-376-frontend-handoff.md) | 계약 변경과 FE 전달 |

DB 마이그레이션과 의존성 변경은 없다. FE 코드는 고치지 않았다.

## 3. 코드

- 문장을 BE에서 뺐다. 188 문장은 새 공고를 보는 02를 전제로 해서 카드에 쓰면 "이 공고"가 자기 공고로 읽힌다. 같은 판단이 화면마다 다른 문장이 되므로 문장은 표현이다. 판단 분기는 BE에 남겼다(ADR 0013).
- B15는 파라미터가 없다. B1·B14와 같이 서버가 로그인한 회원의 진행 중 기록을 찾는다. 다른 회원 ID를 받을 입력이 없어 권한 경계가 단순하다.
- B15 실패는 공통 5xx이고 B1은 기존 `HomeApplicationsService`가 `null`로 바꾼다. `MultipleApplicationNoticeService`가 Bean으로 등록되면서 기존 `ObjectProvider` 경로가 그대로 동작한다.
- 카드 대표 안내는 B14 정렬의 기록별 첫 항목이다. 합치지 않는다.
- `sameTypeNames`는 표시명을 못 찾는 키가 하나라도 있으면 비운다. 일부만 보이면 비교 범위를 줄여 안내하게 된다.
- `MultipleApplicationNoticeAssembler`를 둔 이유는 B14·B15·B1이 같은 정렬과 응답을 실제로 공유하기 때문이다. 계획서의 서비스 내부 조립에서 이렇게 바꿨고 계획서를 고쳤다.
- 삭제 해제 문구는 공고별 값이 필요 없어 BE에 필드를 두지 않았다. 공고 30개 조사에서 서류제출 제한이 있는 8개 공고에 모두 같은 조항이 있었다.

### TDD

1. 기존 테스트의 문장 단언을 문형·값 단언으로 바꾸고, 새 서비스·컨트롤러·통합 테스트를 먼저 썼다.
2. `.\gradlew.bat compileTestJava`로 타입 부재 컴파일 실패를 확인한 뒤 구현했다.
3. 기존 문장 단언을 문형·값 단언으로 하나씩 대응시켰다. 문장의 날짜는 `releaseDate`, 사건은 `releaseEvent`, 지역 문구는 `regionCheckRequired`, 공고명은 `sourceNoticeName`로 검증한다.

### 가독성 검토

- `review` 안에서 라벨과 문장을 함께 고르던 분기를 `choosePhrase`로 나눴다. 호출부는 대상 판단 → 해제 기준 → 문형 선택 → 결과 생성 순서로 읽힌다.
- 9개 값을 가진 `Guidance`와 11개 값을 가진 `Item`은 필드별 한 줄로 두었다. 생성부도 같은 순서다.
- 비용: `Phrase` private record와 Assembler가 늘었다.
- 남은 한계: 통합 테스트의 픽스처 보조 메서드가 188·377 통합 테스트와 일부 겹친다. 공용 테스트 지원 코드는 만들지 않았다. `findNotices`의 `Long.valueOf(item.applicationId())`는 응답의 문자열 ID를 다시 숫자로 바꾼다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat compileTestJava` 구현 전 | 타입 부재 컴파일 실패 확인 |
| `.\gradlew.bat compileTestJava checkstyleMain checkstyleTest` 구현 후 | 오류 출력 없음 |
| `.\gradlew.bat build` | 성공. 테스트 989개 통과, 실패·건너뜀 0. NullAway·Checkstyle·`DependencyRulesTest` 포함 |
| `.\gradlew.bat test --tests "*MultipleApplication*" --tests "*OpenApiDocumentationTest"` 예시 문자열 수정 후 | 결과 파일 기준 실패 0 |
| `git diff --check` | 문제 없음 |

- 티켓 시나리오는 `MultipleApplicationNoticeIntegrationTest` 9개가 Testcontainers PostgreSQL에서 검증한다. 제출 전/후·미선정·예비·발표일 경과(KST 경계)·정정 날짜·다건 권한·동일 유형·홈 연결·실패 시 카드 유지를 포함한다.
- 상태·제출 사실은 186 쓰기 API가 없어 픽스처로 넣었다. 앱에서 상태를 바꾸는 실제 흐름은 검증하지 못했다.
- 실제 추출 공고 데이터로 검증하지 않았다. `sameTypeNames`의 실제 표시값은 시드의 공급유형명(예: "청년 매입임대")이라 기획 예시("청년·신혼Ⅰ·Ⅱ·든든전세")보다 길다.
- `bootTestRun`으로 띄운 앱에 테스트 픽스처를 넣고 실제 로그인 토큰으로 curl 46건을 확인했다. 모두 기대와 일치했다.

| 묶음 | 건수 | 확인 내용 |
| --- | --- | --- |
| 인증·기록 없음 | 5 | 토큰 없음·위조 401, 기록 없음·직접 입력만 있으면 빈 목록, 직접 입력 카드 B1 `null` |
| 상태 변화 | 12 | 제출 전·후·취소, 예비, 당첨, 상태 모름, 계약 완료, 미선정의 B15와 B1 |
| 날짜 | 5 | 발표 당일·다음 날, 미정, 정정 전·후 |
| 문형 | 6 | 원문 충돌 제출 전·후, 지역 범위, 서류제출 종료 해제, 검증 실패, 근거 없음 |
| 동일 유형 | 3 | 원문 목록, 자기 상품명, 표시명 누락 |
| 다건·권한 | 4 | 회원별 격리, 한 기록의 조항 2개에서 B15 전체와 B1 첫 항목 |
| 계약·회귀 | 7 | B14·B15 `message` 없음, A8 근거 열림, B2·B3 회귀, 없는 기록 404, OpenAPI |
| 대조 오류 | 4 | 제한 테이블을 임시로 숨겨 B15·B14 500, B1 200과 카드 유지·안내 `null`, 복구 후 정상 |

- curl의 공고·제한 조항·상태는 픽스처 값이다. 예비자 유지기간 경과는 curl에서 재현하지 않았고 단위·통합 테스트로 확인했다. curl은 rebase 전 코드 기준이다.
- FE 코드를 바꾸지 않아 FE 검사는 생략했다.
- 최신 기준 브랜치 반영 여부: 미반영. `origin/develop`이 분기점보다 32커밋 앞서 있다. 미커밋 변경에 임시 커밋을 만들지 않고 커밋 승인 후 rebase한다. develop의 `OpenApiDocumentationTest` 경로 수가 43이므로 rebase 때 44로 맞춘다. 충돌 예상 파일은 이 테스트, API 명세, ADR 목록이다. 위 검사는 rebase 전 결과다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰, 실제 머지.
- **머지 영향:** 머지 후 FE가 반영할 때까지 안내가 있는 홈 카드에 제목과 「제한 내용 확인」만 있고 문장이 비어 보인다. 333 담당자에게 전달이 필요하다.
- B14 응답이 바뀌었다. `message` 필드가 없어지고 필드가 늘었다. FE에 B14 호출은 없다.
- Jira: 376 본문은 수정했다. 333 본문 수정은 권한 판단으로 거부되어 반영하지 못했다.
- API 명세 원본 Notion 반영 담당은 377과 같이 미정이다.
- 메인 체크아웃의 미커밋 `docs/api/S15P31A303-375-frontend-handoff.md`에 "376 연결 전이어서 null"과 `{ "message": "..." }` 설명이 남아 있다. 사용자 파일이라 고치지 않았다.
- `schedule_pattern` 미추출로 `DOCS_AT_APPLY` 예외가 적용되지 않을 수 있는 188의 데이터 한계는 그대로다.
- 전달 상태: 미커밋·미push·MR 미생성.
