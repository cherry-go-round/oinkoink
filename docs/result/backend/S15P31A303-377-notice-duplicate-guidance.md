# S15P31A303-377 — 공고 상세 중복신청 안내 조회 API

## 1. 머리말

- 티켓: [S15P31A303-377](https://ssafy.atlassian.net/browse/S15P31A303-377)
- 브랜치: `feat/S15P31A303-377-notice-duplicate-guidance`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-377-notice-duplicate-guidance.md)
- 한 줄 요약: 1단계로 B14 HTTP 계약·정렬·건수와 A8 `DUPLICATE_RESTRICTION`을 구현했다. 188 대조 연결과 티켓 시나리오 검증은 188 머지 후 2단계에서 한다.

## 2. 구조

| 계층 | 파일 | 책임 |
| --- | --- | --- |
| presentation | `NoticeMultipleApplicationApi`·`Controller`·`Examples` | B14 경로·입력 검증·OpenAPI |
| presentation | `HousingApplicationExceptionHandler` | 없는 공고 404 처리 대상에 B14 추가 |
| application | `NoticeMultipleApplicationService` | 공고 확인, 진행 중 기록 ID 수집, 표시 순서, 건수 |
| application | `NoticeMultipleApplicationResponse` | B14 응답 |
| application | `NoticeMultipleApplicationReviewSource` | 188 결과를 받는 임시 경계. 2단계에서 삭제 |
| notice application | `NoticeEvidenceService` | A8에 `DUPLICATE_RESTRICTION` 대상 추가 |
| 문서 | `docs/api/notice-analysis-api.md` | B14 절, 목록, A8 대상, 변경 이력 |

## 3. 코드

- B14를 A14 필드가 아닌 별도 호출로 뒀다. `notice`는 `housingapplication`을 참조할 수 없고, 대조 실패가 공고 상세를 막으면 안 된다.
- 대조 오류는 그대로 전달한다. 빈 목록은 제한 없음으로 읽힐 수 있어 실패를 대신하지 않는다.
- 표시 순서는 `Label` 선언 순서를 쓴다. 같은 라벨은 `applicationId` 내림차순, `restrictionId` 오름차순이다.
- A8은 AI 저장 방식대로 `evidence_link`(`owner_kind = duplicate_restriction`)를 읽는다. 연결이 없으면 대상 없음이다.

### TDD

1. 서비스·컨트롤러 테스트를 먼저 작성해 타입 부재로 컴파일이 실패하는 것을 확인한 뒤 구현했다.
2. A8 테스트는 구현 전 `InvalidEvidenceSubjectException`으로 실패하는 것을 확인했다.
3. A8 테스트를 처음에는 실제 DB로 작성했으나 `tr_evidence_link_immutable`이 공개 차수 추가를 막아 대역 테스트로 바꿨다. 샘플 SQL은 생성 파일이라 고치지 않았다.
4. `OpenApiDocumentationTest`의 경로 수를 39에서 40으로 갱신했다.
5. 재점검에서 테스트를 보강했다. 실제 서버의 B14 401, 안내 없음 200, 188 미연결 빈 목록, A8 `DX-` ID의 HTTP 통과, B14 태그를 추가로 본다. 이 테스트들은 기존 동작을 고정하는 것이라 구현 전 실패 단계가 없다.
6. 재점검에서 문서를 고쳤다. 예시의 조항 ID를 실제 형식(`DX-`)으로, 문장을 188 문형으로 바꿨다. 정해지지 않은 재시도 UI 문구를 지웠고, B14 태그를 같은 모듈의 `신청 기록`으로 맞췄다.

### 가독성 검토

- `Review`는 값 6개라 묶지 않았다. 같은 `String`이 이어지는 위치 인자가 있으나 2단계에서 188 타입으로 바뀌는 임시 record다.
- 정렬 기준을 `DISPLAY_ORDER` 상수로 분리해 `findNotices`는 확인 → 수집 → 대조 → 조립 순서로 읽힌다.
- 남은 한계: `ObjectProvider`와 임시 경계는 188 머지 전까지의 추가 단계다. 2단계에서 없앤다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat test --tests "*NoticeMultipleApplication*"` 구현 전 | 타입 부재 컴파일 실패 |
| `.\gradlew.bat test --tests "*NoticeEvidenceDuplicateRestrictionTest"` 구현 전 | 2건 실패 |
| `.\gradlew.bat build` 재점검 후 | 성공. 테스트 532개 통과, 실패·건너뜀 0. NullAway·Checkstyle·`DependencyRulesTest` 포함 |
| `git diff --check` | 문제 없음 |

- 188 대조는 대역으로만 검증했다. 티켓 시나리오와 실제 DB의 A8 경로는 실행하지 않았다.

## 5. 남은 것·위험

- 미충족 완료 기준: 실제 대조 결과 반환, 티켓 시나리오 테스트, 원문 충돌 문형, 리뷰, 실제 머지. 모두 2단계 이후다.
- 지금 상태의 B14는 임시 경계 구현체가 없어 항상 빈 목록이다. 2단계 전에는 MR을 열지 않는다.
- 188의 `JdbcMultipleApplicationReviewQuery`가 근거를 `payload_json`에서 읽어 실제 데이터에서 안내가 나오지 않을 수 있다. 188에서 `evidence_link`를 읽도록 맞춰야 한다.
- 188은 안내 문장에 원문 제목을 넣는다. 티켓의 공고 짧은 이름을 쓰려면 188에서 376·377 공통으로 처리해야 한다.
- AI의 조항 ID 형식은 `DX-\S+`이고 A8 `subjectId` 검증은 영문·숫자·`_.-`만 받는다. 이 범위 밖 문자가 ID에 들어가면 400이 된다. 샘플은 `DX-M08-01` 형식이며 다른 대상의 ID도 같은 검증을 쓴다.
- 대조 오류 시 줄을 숨기는 정책을 FE(333)와 공유해야 한다. API 명세 Notion 원본 반영 담당도 정해야 한다.
- 전달 상태: 미stage·미커밋·미push·MR 미생성.
