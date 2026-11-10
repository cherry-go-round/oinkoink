# S15P31A303-612 — 공고 상세의 건설형 예비 지위 영향 안내

## 1. 머리말

- 티켓: [S15P31A303-612](https://ssafy.atlassian.net/browse/S15P31A303-612)
- 브랜치: `feat/S15P31A303-612-construction-reserve-notice-guidance`
- 계획서: [S15P31A303-612 계획서](../../plan/backend/S15P31A303-612-construction-reserve-notice-guidance.md)
- 한 줄 요약: B14에서 기존 예비 기록별로 현재 공고와 비교해 조건부 미래 영향과 근거를 구분한다.

## 2. 구조

- `ReserveReplacementRule`에서 기존 기록 각각과 대상 공고만 비교하며 B1·B15의 기존 카드 짝짓기는 별도로 유지한다.
- `MultipleApplicationReviewService.findForNotice`에서만 대상 공고를 `RESERVE` 가상 후보로 변환해 `RESERVE_REPLACED`를 대조한다.
- 공개 차수가 없는 공고도 B14 예비 후보에 포함할 수 있도록 전용 조회를 분리했다. 다른 안내는 기존 조회를 사용한다.
- `applicationId`·`recordNoticeId`는 실제 기록, `sourceNoticeId`·`restrictionId`는 근거, `affectedNoticeId`·이름은 영향 공고를 가리킨다. 양쪽 조항이 있으면 기존 기록 조항을 우선한다.
- B1/B15의 기존 `findForRecords` 대조, B14의 `DOC_SUBMITTED`·`RESERVE_HOLD` 규칙은 변경하지 않았다.
- B14 OpenAPI·API 명세와 [ADR 0023](../../../backend/docs/adr/0023-b14-future-reserve-impact.md)에 조건부 미래 문형과 응답 계약을 기록했다.
- 독립 검토에 따라 B14·B15 OpenAPI 예시를 분리하고 B14의 유효 근거 조건을 설명에 추가했다. 생성된 OpenAPI 예시도 검사했다.

## 3. 코드

- 법정 유형은 기존과 동일하게 `NATIONAL`, `PERMANENT`, `HAPPY`, `INTEGRATED`만 허용하고 기관은 비교하지 않는다.
- 공고에 연결된 진행 중 `RESERVE` 기록과 대상 공고가 같은 건설형 법정 유형이고, 양쪽 중 검증 통과·근거가 있는 `RESERVE_REPLACED` 조항이 하나라도 있을 때만 안내한다. 대상은 비교를 위한 가상 예비 후보다.
- 공고일 → 접수 시작일 → 발표일 순으로 처음 다른 확정 날짜가 빠른 공고가 영향 대상이다. 순서를 정할 수 없으면 `RESERVE_FUTURE_ONE_OF_TWO`와 null 영향 공고로 쌍당 한 줄을 반환한다.
- B14에서 실제 기록에 붙는 안내는 `FUTURE_IMPACT`로 표시하며, 기존 기록 카드 대조는 계속 `STATUS_CHECK`를 사용한다.
- 원문 충돌 여부와 무관하게 B14는 예비로 선정되면 지위가 없어질 **수 있다**는 조건부 미래 문형을 쓴다.
- B14 예비 조회는 현재 공고 버전과 법정 유형을 확인하되 조항·일정·지역은 현재 공개 차수에서만 읽는다. 신청 구분 미선택이면 구분별 일정을 함께 확인하고, 대상 공고도 공개 지역이 하나인 경우 짧은 이름을 사용한다.
- 공통 일정이 없는 경우 일정 행이 빠진 공개 신청 구분을 미확인으로 처리한다. 예비 전용 기록 조회는 `RESERVE` 상태로 한정해 다른 상태에 대한 추가 상세 조회를 피한다.

### 가독성 검토

- B14 대조를 기존 카드 짝짓기와 분리해 쌍별 반복, 기록 우선 근거, 영향 방향을 한 흐름에서 확인할 수 있다. 근거와 영향은 별도 값으로 전달한다.
- 공통 안내·응답 DTO에 B14 전용 값이 추가되어 조립 단계가 하나 늘었다. JSON unwrapping과 기존 긴 위치 인자의 대응은 유지보수 시 함께 살펴야 한다.
- B14 전용 조회는 기존 규칙의 공개 차수 경계를 보존하지만 같은 공고를 별도 조회하고 지역 SQL 일부를 반복한다. 추출 데이터 공개·일정 기준 변경 시 두 경로를 함께 점검해야 한다.
- 일정 조회의 누락 구분 처리도 같은 쿼리에 둬 날짜 집계와 함께 볼 수 있다. 공통 일정의 적용 범위는 기존 계약대로 구분을 한정하지 않은 일정으로 해석하며 실제 조회 비용은 측정하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 도메인 재현 테스트 | 수정 전 3건 실패: 날짜 미확정 중복, 기록 간 간섭, 양쪽 조항 우선순위. 수정 후 관련 테스트 통과 |
| `backend/gradlew.bat test --tests ...ReserveReplacementRuleTest --tests ...MultipleApplicationReviewServiceTest --tests ...NoticeMultipleApplicationControllerTest --tests ...MultipleApplicationReviewIntegrationTest` | 성공. 날짜 양방향·미확정·복수 기록·근거 우선순위 및 DB부터 B14 HTTP JSON까지 확인. 추가 보강 전 실행 |
| `backend/gradlew.bat --no-daemon build` | 실패. 테스트 태스크는 완료했으나 `checkstyleTest`의 줄 길이·import 순서 위반 두 건으로 빌드 실패. 위반은 이후 수정하고 재실행했다. |
| `backend/gradlew.bat --no-daemon checkstyleMain checkstyleTest test --tests com.oinkoink.global.config.OpenApiDocumentationTest` | 성공. Checkstyle과 생성된 B14·B15 OpenAPI 예시 검사 통과 |
| 조회 경계 재현 통합 테스트 | 변경 전 양쪽의 공개 차수 부재와 신청 구분별 접수일 충돌을 실패로 확인. 일부 테스트 데이터는 DB 보호 제약 위반으로 실패해 준비 방법을 수정했다. |
| `backend/gradlew.bat --no-daemon test --tests ...MultipleApplicationReviewIntegrationTest --tests ...MultipleApplicationReviewServiceTest --tests ...MultipleApplicationNoticeIntegrationTest` | 성공. 공개 차수 부재 양방향, 미공개·이전 차수 배제, 구분별 일정의 충돌·동일·미정·선택, 대상 지역명, 기존 B1·B15 회귀 확인 |
| `backend/gradlew.bat --no-daemon build` | 성공. 최초 조회 보완 뒤 독립 재검토의 추가 수정 전 상태 |
| 독립 재검토 후 일정 누락 재현 | 공통 일정이 없고 구분 하나의 일정이 없는 기록·대상 양방향 접수·발표 4건이 수정 전 실패 |
| `backend/gradlew.bat --no-daemon test --tests '*MultipleApplicationReviewIntegrationTest' --tests '*MultipleApplicationReviewServiceTest' --tests '*MultipleApplicationNoticeIntegrationTest'` | 성공, 106건. 누락 구분·모든 구분 동일·선택 구분의 현재 일정 연결, 공개되지 않은 일정·지역 배제, 예비 상태 및 회원 조회 범위를 추가 확인 |
| 독립 재검토 후 수정의 정적 재검토 | 추가 재현 가능한 결함 없음. 실행 검사는 별도로 수행 |
| `backend/gradlew.bat --no-daemon build` | 성공. 독립 재검토 후 추가 수정 상태의 전체 빌드·테스트·Checkstyle 통과 |
| `backend/gradlew.bat --no-daemon build` | 성공. `origin/develop`의 `1d0a1907`에 rebase한 후 전체 빌드·테스트·Checkstyle 통과 |
| `git diff --check` | 성공. 공백 오류 없음 |
| 개발 DB 읽기 전용 경로 확인 | 미확인. 승인된 개발 DB 접근 경로가 제공되지 않음 |

- 최초 검증은 `origin/develop` 반영 전 실행했다. 이후 `git fetch origin` 및 `git rebase origin/develop`으로 `1d0a1907`을 반영하고 전체 빌드를 재실행했다.
- rebase 중 ADR 목록이 충돌해 기존 0021과 이번 0022를 모두 보존했다. 기능 변경 범위는 유지했으며 실제 merge는 수행하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰·실제 머지는 수행하지 않았다. 개발 DB 실데이터 검증은 승인된 접속 경로 부재로 미확인이다.
- 재검토는 정적으로 수행됐다. 공통 일정이 있고 특정 구분에는 별도 일정이 없는 경우와 정정 버전을 넘는 선택 구분 연결은 직접 테스트하지 않았다. HTTP 통합 테스트는 보안 필터를 끄므로 실제 JWT 경로도 별도로 검증하지 않았다. 실측 쿼리 성능은 미확인이다.
- FE의 새 문형 구현·배포 순서 조율이 필요하다. 반영 전에는 모르는 문형을 숨겨 안내가 표시되지 않을 수 있다.
- 전달 상태: 기능 커밋 완료. 문서 작성 시점에 push, MR 생성·변경, Jira 상태 변경, merge는 수행하지 않았다.
