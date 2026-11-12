# S15P31A303-382 — 서류 준비 진행률·카드 요약 조회 API

## 티켓·완료 기준

- 티켓: <https://ssafy.atlassian.net/browse/S15P31A303-382>
- 브랜치: `feat/S15P31A303-382-document-progress`
- 크기: 큼. 새 공개 API 계약을 정하고 -334(FE)가 따른다.
- 완료 기준:
  - [ ] 준비 완료+MyMy 대체를 분자로, 체크 대상을 분모로 묶음별·전체 진행률을 계산한다. 0건의 표현을 명세로 정하고 0으로 나누지 않는다.
  - [ ] 07·07-6용 서류 준비 n/m·서류 단계 산출 근거 한 줄·확정 서류 마감 재료를 제공한다. 화면 문구·D-day 책임은 FE 계약을 따른다.
  - [ ] 본인 기록만 조회하고 체크 대상·사람·단계 중복을 세지 않는다. 대상 없음·단계 전환·부분 준비·MyMy·권한 테스트 통과.
  - [ ] 체크 저장 후 재조회 값 일치, API 문서·리뷰·실제 머지 완료.

## 왜 필요한가

B16(-253)은 체크 값을 저장만 한다. B20(-187)은 서류 목록과 사람별 체크 값을 내리지만 n/m 집계·마감·단계 근거는 없다. 신청 상세(07-6) 서류 카드와 목록(07) 카드의 「서류 준비 n/m」은 지금 FE mock 값이다(`types.ts`의 `TODO(S15P31A303-382)`).

## 선행 티켓 확인(2026-11-09)

- -253: develop 머지. `DocumentCheckQueryRepository.findChecks`.
- -187: develop 머지(`6b3c8afa`). B20 `GET …/documents`, B21 `GET …/documents/{requirementId}`.
  - 지금 단계는 `DocumentStageRule.findCurrentStage(status, flow)`가 정한다. 모든 신청 상태가 단계 하나에 걸린다(`UNKNOWN`·`SUBMITTED` → `APPLY` …).
  - 체크 대상 펼치기(판정 결정 → `SELF`·`SPOUSE`·`PERSON:{id}`·`HOUSEHOLD`, 판정 없음 → `NOT_JUDGED` 한 항목)는 `DocumentListService` 안의 private record에 있다.
  - 묶음은 `acquireType` 6종(`DocumentListRule.findGroup`). B20 `totalCount`·`Group.count`는 **서류 수**다.

## 핵심 결정

### 체크 대상은 B20 결과를 재사용한다

382는 대상을 따로 계산하지 않는다. `DocumentListService.findDocuments(memberId, applicationId, null, false)`(지금 단계, 불필요 제외)를 불러 그 `groups[].documents[].targets[]`를 센다. 서류 목록과 카드가 같은 대상을 보게 되고, 187 코드를 바꾸지 않는다.

- 분모: 지금 단계의 체크 대상 수(사람별 항목). 결정이 「필요」·「확인 필요」인 대상만 들어 있다.
- 분자: 그중 `state`가 `PREPARED`·`REPLACED_BY_MYMY`인 수. `needsReconfirmation` 대상은 DB 제약상 `UNPREPARED`라 빠진다.
- B20 안에서 대상은 (`requirementId`, `stage`, `targetKey`)로 이미 겹치지 않는다(`putIfAbsent`). 다른 단계·정정 전 판본·선별에서 빠진 요건의 체크 행은 B20에 나오지 않으므로 세지 않는다. 단계가 바뀌면 새 단계 대상만 센다.
- 묶음별 `total`의 합은 전체 `total`과 같다.
- B20 `totalCount`(서류 수)와 이 API의 `total`(체크 대상 수)은 단위가 다르다. 명세에 적어 FE가 섞지 않게 한다.

### API — B22 서류 준비 진행률

B18·B19는 상태 확인 건, B20·B21은 서류 목록이 쓰고 있어 B22로 한다.

`GET /api/me/housing-applications/{applicationId}/document-progress`

```json
{
  "applicationId": "1024",
  "progress": "READY",
  "stage": "REVIEW",
  "basis": { "status": "DOCUMENT_TARGET", "statusFlow": "STANDARD" },
  "judged": true,
  "trackNeeded": false,
  "prepared": 3,
  "total": 8,
  "groups": [
    { "acquireType": "EXTERNAL_ISSUE", "prepared": 2, "total": 6 },
    { "acquireType": "MYMY", "prepared": 1, "total": 2 }
  ],
  "deadline": { "event": "DOC_SUBMIT", "point": "END", "sourceLabel": "대상자 서류제출 10.27(화) ~ 10.28(수) 10:00~16:00", "dateStatus": "FIXED", "date": "2026-10-28", "time": "16:00" }
}
```

| 필드 | 설명 |
| --- | --- |
| `progress` | `READY` 대상 1건 이상, `NO_TARGETS` 지금 단계에 대상 0건(`prepared`·`total`은 0, `groups`는 `[]`), `DOCUMENT_INFO_MISSING` B20 `documentInfo: MISSING`(직접 입력·분석 없음·요건 없음. `prepared`·`total`은 0) |
| `stage` | B20 `currentStage`와 같다 |
| `basis` | 단계를 정한 근거. 문장은 FE가 만든다(예: 「서류제출 대상이라 심사 서류를 준비해요」). `statusFlow`는 B3과 같은 값, 모르면 `null` |
| `judged`·`trackNeeded` | B20과 같다. 판정 전이면 모두 확인 필요라 m이 커질 수 있음을 FE가 알린다 |
| `prepared`·`total` | 비율은 내리지 않는다. 0건이어도 나누는 계산이 없다 |
| `groups` | B20 묶음 순서와 같다 |
| `deadline` | 지금 단계의 제출 마감 일정. 모양은 B17 `due`와 같다. 없으면 `null` |

- 0건 구분을 `progress` 하나로 한다. `total: 0`만으로는 「서류 정보 없음」과 「이 단계엔 낼 서류가 없음」을 FE가 구별하지 못한다.
- 종료 목록 기록도 조회한다(B20과 같음).

### 마감 재료

공고 현재 판본의 일정에서 지금 단계에 맞는 일정의 끝 시점을 고른다. 날짜를 만들지 않고 `dateStatus`를 그대로 내린다. D-day는 FE가 `FIXED`일 때만 계산한다.

| 단계 | 일정 |
| --- | --- |
| `APPLY` | `APPLY` |
| `REVIEW` | `DOC_SUBMIT` |
| `CONTRACT` | `CONTRACT` |
| `AFTER_HOUSING` | 없음(`null`) |

신청 구분별 일정은 기록의 `trackId` 것을 먼저, 없으면 공통 일정을 쓴다. 일정 후보 고르기는 B17 `due`가 쓰는 `NextScheduleRule`·`ScheduleEntry` 변환을 재사용하고, 새 규칙이 필요하면 구현 전에 알린다.

### 오류

| HTTP | code | 언제 |
| --- | --- | --- |
| `401` | `UNAUTHORIZED` | 로그인 필요 |
| `404` | `APPLICATION_NOT_FOUND` | 없는 기록이거나 본인 기록이 아님. 숫자가 아닌 `applicationId`도 같다(B20과 같음) |

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/preparation/` 아래:

- `domain/DocumentProgress.java`: 대상의 (묶음, 체크 상태) 목록으로 전체·묶음별 n/m을 세는 규칙. 묶음 순서는 입력 순서를 유지한다.
- `application/DocumentProgressService.java`: `DocumentListService.findDocuments` → 집계 → 마감 일정 → 응답 조립.
- `application/dto/response/DocumentProgressResponse.java`
- `presentation/api/DocumentProgressApi.java`, `presentation/api/DocumentProgressExamples.java`, `presentation/DocumentProgressController.java`. 404 변환은 B20의 기존 핸들러가 이미 처리하는지 확인하고 재사용한다.
- 마감 일정과 `basis.statusFlow`에 필요한 공고 일정·절차는 `NoticeQueryRepository`·`ApplicationFlowRule`을 쓴다. B20이 같은 값을 private으로 계산하므로, 187 코드를 바꾸지 않는 선에서 같은 호출을 한 번 더 한다(가독성 검토에 한계로 남긴다).

문서:

- `docs/api/notice-analysis-api.md`: 변경 이력, 전체 Endpoint 목록, 신청 관리 호출 구성(「목록·상세의 서류 카드」 행), B22 절, B17의 「-382가 내린다」 문구 정리, B20 `totalCount`와 단위가 다르다는 주석.
- `backend/src/main/java/com/oinkoink/domain/README.md`: `preparation` 설명에 진행률 추가.

테스트(`backend/src/test/java/com/oinkoink/domain/preparation/`):

- `DocumentProgressTest.java`: 대상 없음, 부분 준비, MyMy, `needsReconfirmation`, 묶음 합 = 전체.
- `DocumentProgressControllerTest.java`: 응답 모양·404·401.
- `DocumentProgressIntegrationTest.java`(187의 `document-list-fixture.sql` 재사용):
  - B16 저장 → B22 재조회에서 n이 바뀐다.
  - 세대원 3명 서류 → 대상 3개로 센다. 같은 요건을 두 번 저장해도 1개다.
  - 상태를 바꿔 단계가 바뀌면 이전 단계 체크가 빠진다.
  - 다른 회원 기록은 404.
  - 직접 입력 기록은 `DOCUMENT_INFO_MISSING`.
  - B20 대상 수 합과 B22 `total`이 같다.

## 검증 — 단계 → 확인 방법

- 집계 규칙 → `DocumentProgressTest` 통과.
- 저장 후 재조회·단계 전환·권한 → `DocumentProgressIntegrationTest` 통과.
- 전체 검사 → `backend`에서 `./gradlew build`(checkstyle·NullAway·ArchUnit·`OpenApiDocumentationTest` 경로 수 갱신 포함).
- 실제 서버 → `./gradlew bootTestRun` + curl로 B16 저장 → B20·B22 조회 값 비교.

## 하지 않을 것

- 체크 쓰기·정정 해제 정책(-253, -378).
- 체크 대상 계산 변경(187 코드 수정). 공용화가 필요해 보이면 결과 문서에 남긴다.
- 홈 카드 n/m(현재 디자인 제외), B2 목록 응답에 필드 추가, FE 연동(-334), 화면 문구·D-day 계산.
- DB 마이그레이션, 새 의존성.

## 위험

- B22가 B20 전체 목록을 만들어 센다. 세대원 라벨·판정 기록 조회까지 함께 돌아 카드용으로는 무겁다. 목록(07)에서 카드마다 부르면 그만큼 반복된다(열린 질문 1).
- 187이 판정 기록 버전 불일치(정정 뒤 재판정 전)를 「판정 없음」으로 보므로, 그 사이 m은 모든 요건의 확인 필요 항목 수가 된다. `judged: false`로 알린다.

## 열린 질문

없음. 아래 네 건은 2026-11-09 사용자가 권장안대로 확정했다.

1. 목록(07) 카드의 n/m은 B22 하나로 하고, FE는 서류 단계 카드(`DOCUMENT_TARGET`)만 부른다. B2 항목에는 더하지 않는다.
2. 분모는 체크 대상(사람별 항목)이다. 세대원 3명 서류는 3이다.
3. 마감 일정은 `APPLY`→`APPLY`, `REVIEW`→`DOC_SUBMIT`, `CONTRACT`→`CONTRACT`, `AFTER_HOUSING`→없음이다.
4. 계획 확인 뒤 Jira를 `진행 중`으로 바꿨다.
