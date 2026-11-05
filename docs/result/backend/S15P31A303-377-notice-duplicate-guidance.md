# S15P31A303-377 — 공고 상세 중복신청 안내 조회 API

## 1. 머리말

- 티켓: [S15P31A303-377](https://ssafy.atlassian.net/browse/S15P31A303-377)
- 브랜치: `feat/S15P31A303-377-notice-duplicate-guidance`
- 계획서: [구현 계획](../../plan/backend/S15P31A303-377-notice-duplicate-guidance.md)
- 한 줄 요약: B14 HTTP 계약·정렬·건수와 A8 `DUPLICATE_RESTRICTION`을 구현하고, 188 커밋 `90f9779`를 이 브랜치에 병합해 실제 대조에 연결했다. 티켓 시나리오를 실제 PostgreSQL로 검증했다.

## 2. 구조

| 계층 | 파일 | 책임 |
| --- | --- | --- |
| presentation | `NoticeMultipleApplicationApi`·`Controller`·`Examples` | B14 경로·입력 검증·OpenAPI |
| presentation | `HousingApplicationExceptionHandler` | 없는 공고 404 처리 대상에 B14 추가 |
| application | `NoticeMultipleApplicationService` | 공고 확인, 진행 중 기록 ID 수집, 188 대조 호출, 표시 순서, 건수 |
| application | `NoticeMultipleApplicationResponse` | B14 응답 |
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
7. 188 병합 후 테스트를 먼저 188 타입으로 바꿔 컴파일 실패를 확인하고, 임시 경계 `NoticeMultipleApplicationReviewSource`를 지워 188 서비스를 직접 호출했다. 임시 경계의 빈 목록 테스트도 함께 지웠다.
8. `NoticeMultipleApplicationIntegrationTest` 8개를 추가했다. 188 구현 위에서 처음부터 통과해 이 테스트들의 assertion 실패 단계는 없다.

### 가독성 검토

- 임시 경계와 `ObjectProvider`를 없애 생성자 의존이 실제 협력 대상과 같아졌다.
- 정렬 기준을 `DISPLAY_ORDER` 상수로 분리해 `findNotices`는 확인 → 수집 → 대조 → 조립 순서로 읽힌다.
- 남은 한계: 통합 테스트의 픽스처 보조 메서드가 188 통합 테스트와 일부 겹친다. 두 클래스의 private 메서드라 공용 테스트 지원 코드는 만들지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `.\gradlew.bat test --tests "*NoticeMultipleApplication*"` 구현 전 | 타입 부재 컴파일 실패 |
| `.\gradlew.bat test --tests "*NoticeEvidenceDuplicateRestrictionTest"` 구현 전 | 2건 실패 |
| `.\gradlew.bat build` 재점검 후 | 성공. 테스트 532개 통과, 실패·건너뜀 0. NullAway·Checkstyle·`DependencyRulesTest` 포함 |
| `.\gradlew.bat compileTestJava` 188 연결 전 | 테스트를 188 타입으로 바꾼 뒤 컴파일 실패 확인 |
| `.\gradlew.bat build` 188 연결 후 | 성공. 188 테스트를 포함해 952개 통과, 실패·건너뜀 0. 통합 테스트 8개 포함 |
| `git diff --check` | 문제 없음 |

- 티켓 시나리오와 A8 실제 조회는 `NoticeMultipleApplicationIntegrationTest`가 Testcontainers PostgreSQL에서 검증한다. 상태·제출 사실은 186 API 없이 픽스처로 넣었다.
- `bootTestRun`으로 띄운 앱에 테스트 픽스처를 넣고 curl로 확인했다. 실제 로그인 토큰으로 B14 200·401·404·400, 제출 취소·미선정·다른 상품의 응답 변화, A8 200·404를 확인했다. 임시 DB에서 테이블 이름을 바꿔 대조 오류를 유도하면 B14는 500이고 A14는 200이다.
- 실제 추출 공고 데이터로는 검증하지 않았다. curl의 공고 이름·제한 조항·상태는 픽스처 값이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰, 실제 머지.
- 이 브랜치에는 188 커밋이 병합돼 있다. 188이 `develop`에 머지되기 전에 MR을 열면 188 변경이 함께 올라간다. 188이 수정되면 최신 188을 다시 반영한다.
- 188 리뷰에서 남은 `release_events`·`region_scope`·짧은 이름은 188에서 고친다. 반영되면 안내 문장이 달라질 수 있어 이 브랜치의 문장 검증을 다시 실행한다.
- AI의 조항 ID 형식은 `DX-\S+`이고 A8 `subjectId` 검증은 영문·숫자·`_.-`만 받는다. 이 범위 밖 문자가 ID에 들어가면 400이 된다. 샘플은 `DX-M08-01` 형식이며 다른 대상의 ID도 같은 검증을 쓴다.
- 대조 오류 시 줄을 숨기는 정책을 FE(333)와 공유해야 한다. API 명세 Notion 원본 반영 담당도 정해야 한다.
- 전달 상태: 미stage·미커밋·미push·MR 미생성.
