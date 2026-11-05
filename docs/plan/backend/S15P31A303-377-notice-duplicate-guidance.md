# S15P31A303-377 — 공고 상세 중복신청 안내 조회 API

## 티켓·완료 기준

- 티켓: [S15P31A303-377](https://ssafy.atlassian.net/browse/S15P31A303-377), 진행 중
- 브랜치: `feat/S15P31A303-377-notice-duplicate-guidance` (`origin/develop` `8218b2b`에서 분리)
- 크기: 큼. 새 공개 API와 A8 근거 대상을 추가하고 `housingapplication`·`notice` 두 모듈을 변경한다.
- 선행: 188 공통 대조 규칙(미커밋, 메인 체크아웃에서 진행 중). 후속: FE 333.
- 완료 기준:
  - [ ] 공고를 열 때 본인의 유효 기록마다 신규 공고와 대조하고 라벨·문장·기존 공고 근거를 반환한다.
  - [ ] 기존 공고에 제한 조항이 있고 동일 유형 목록 또는 같은 상품 키가 확인된 경우만 안내한다. 판정 결과·신청 버튼은 바꾸지 않는다.
  - [ ] 지금 신청 불가를 먼저 배치한다. 3줄 이상이면 FE가 2줄+외 n건을 표시할 수 있도록 전체 건수·목록 계약을 제공한다.
  - [ ] 제주 서류제출 대상→경기 청년매입 앞으로 영향, 제출 후 지금 신청 불가, 미선정 시 해제, 국민임대 비교 제외, 직접 입력 제외·근거·권한 테스트 통과.
  - [ ] 원문 충돌은 단정하지 않고 날짜·문형은 188 코어를 사용한다. 문서·리뷰·실제 머지 완료.

## 왜 필요한가

공고 상세 02에서 사용자가 새 공고를 볼 때, 이미 진행 중인 본인 신청 때문에 이 공고에 신청이 막히거나 앞으로 막힐 수 있음을 알려야 한다. 대조 규칙은 188이 제공하므로 377은 이를 HTTP 계약으로 내리고 정렬·건수·근거 접근을 정한다.

## 진행 방식

188이 머지되기 전에 시작하므로 두 단계로 나눈다. 188 파일을 이 브랜치로 복사하지 않고 수정하지도 않는다.

| 단계 | 시점 | 내용 |
| --- | --- | --- |
| 1 | 지금 | API 명세, A8 근거 대상, 응답·정렬·건수·권한·HTTP. 188 결과와 같은 모양의 임시 경계 뒤에서 테스트 대역으로 검증 |
| 2 | 188 머지 후 | rebase, 임시 경계 삭제, `MultipleApplicationReviewService.findForNotice` 직접 호출, 티켓 시나리오 통합 테스트 |

MR은 2단계가 끝난 뒤 연다. 1단계만으로는 항상 빈 목록을 반환하는 API이므로 `develop`에 넣지 않는다.

사용자 결정으로 2단계는 188 머지를 기다리지 않고, 188 커밋 `90f9779`를 이 브랜치에 병합해 진행했다. 188 머지 전에는 MR을 열지 않고, 188이 바뀌면 최신 188을 다시 반영한다.

## API 계약

새 엔드포인트 **B14**를 둔다. A14 필드로 넣지 않는 이유는 두 가지다.

- A14는 `notice` 모듈이고 `notice`는 `housingapplication`을 참조할 수 없다. 의존 규칙의 동결 목록에도 새 참조를 추가할 수 없다.
- 대조 실패가 공고 상세 상단과 하단 버튼까지 막으면 안 된다.

```text
GET /me/notices/{noticeId}/multiple-application-notices
```

```json
{
  "totalCount": 3,
  "items": [
    {
      "applicationId": "1024",
      "restrictionId": "dup-jeju-1",
      "restrictionCode": "DOC_SUBMITTED",
      "label": "CURRENT_RESTRICTION",
      "message": "188 고정 문형으로 만든 문장",
      "sourceNoticeId": "notice-lh-jeju"
    }
  ]
}
```

| 경우 | 응답 | 의미 |
| --- | --- | --- |
| 안내 있음 | 200, `items` 전체, `totalCount` | 서버는 자르지 않는다. 2줄+외 n건은 FE가 표시한다 |
| 안내 없음 | 200, `items: []`, `totalCount: 0` | 제한 없음의 확정이 아니다. 줄을 표시하지 않고 제한 없다는 문구도 만들지 않는다 |
| 기록 없음 | 200, 빈 목록 | 대조를 호출하지 않는다 |
| 없는 공고 | 404 `NOTICE_NOT_FOUND` | A14·B9와 같은 예외를 쓴다 |
| 미인증 | 401 | 기존 보안 설정을 따른다 |
| 대조 오류 | 공통 5xx | 빈 목록으로 삼키지 않는다. FE는 줄만 숨기고 공고 상세는 유지한다 |

- 정렬: `CURRENT_RESTRICTION` → `FUTURE_IMPACT` → `STATUS_CHECK`, 같은 라벨은 최근 등록 기록 먼저(`applicationId` 내림차순), 그다음 `restrictionId` 오름차순이다.
- 한 기록이 조항 두 개에 걸리면 두 줄이다. 조항마다 근거가 다르므로 합치지 않는다.
- `message`는 188 고정 문형이다. 문서의 "화면 문장은 FE가 생성한다"의 예외로 B14에 명시한다. B1 `multipleApplicationNotice.message`와 같은 방식이다.

근거는 기존 A8에 대상을 더해 연다. 새 파일·조항 응답을 만들지 않는다.

```text
GET /notices/{sourceNoticeId}/evidences?subjectType=DUPLICATE_RESTRICTION&subjectId={restrictionId}
```

A8은 항상 현재 공고 버전을 읽고 188도 현재 버전·공개 차수의 조항을 대조하므로 기준이 같다.

## 할 일 — 파일 단위

### 1단계 (188 머지 전)

테스트를 먼저 작성해 실패를 확인한 뒤 구현한다.

- `docs/api/notice-analysis-api.md`: 전체 Endpoint 목록·빠른 탐색·변경 이력에 B14를 추가하고 본문 절을 쓴다. A8 대상 표에 `DUPLICATE_RESTRICTION`을 추가한다.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/application/NoticeMultipleApplicationServiceTest.java`: 정렬·건수·빈 목록·기록 없을 때 대조 미호출·없는 공고·오류 전파.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/presentation/NoticeMultipleApplicationControllerTest.java`: 인증·JSON 필드·404·입력 검증.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/NoticeMultipleApplicationService.java`: `NoticeQuery.findCurrentVersion`으로 공고를 확인하고 `ApplicationCardQuery.findActiveCards`로 기록 ID를 모은 뒤 대조·정렬·응답 조립을 한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/NoticeMultipleApplicationResponse.java`: 위 응답 DTO.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/NoticeMultipleApplicationReviewSource.java`: **임시 경계.** 188 `Review`의 필요한 값만 담는다. 375의 `MultipleApplicationNoticeQuery`처럼 `ObjectProvider`로 받고 없으면 빈 목록이다. 2단계에서 삭제한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/presentation/NoticeMultipleApplicationApi.java`, `NoticeMultipleApplicationController.java`, `NoticeMultipleApplicationExamples.java`: B9와 같은 구성으로 B14와 OpenAPI 설명을 둔다. `NoticeDetailNotFoundException`은 `HousingApplicationExceptionHandler`의 대상에 컨트롤러를 더해 재사용한다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/NoticeEvidenceService.java`: 허용 대상에 `DUPLICATE_RESTRICTION`을 추가한다. `findOwnerClauseIds(versionId, revision, "duplicate_restriction", subjectId)`로 읽고 비어 있으면 `EvidenceSubjectNotFoundException`이다.
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/NoticeEvidenceApi.java`: A8 설명에 대상을 추가한다.
- `backend/src/test/java/com/oinkoink/domain/notice/application/NoticeEvidenceDuplicateRestrictionTest.java`: A8 새 대상의 조회·없는 대상을 대역으로 검증한다. 공개 차수의 `evidence_link`는 트리거가 추가를 막고 샘플 SQL은 생성 파일이라, 실제 DB 경로는 2단계 통합 테스트가 맡는다.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: 경로 수와 B14 요약을 갱신한다.

### 2단계 (188 머지 후)

- 최신 `origin/develop`으로 rebase하고 188 공개 계약이 이 계획과 같은지 대조한다. 달라졌으면 계획서를 고치고 알린다.
- `NoticeMultipleApplicationReviewSource`를 삭제하고 서비스가 `MultipleApplicationReviewService`를 직접 호출하게 바꾼다. 서비스 테스트의 대역도 옮긴다.
- `backend/src/test/java/com/oinkoink/domain/housingapplication/infrastructure/NoticeMultipleApplicationIntegrationTest.java`: 아래 티켓 시나리오를 실제 PostgreSQL로 검증한다. 픽스처의 근거는 AI 저장 방식대로 `evidence_link`에 넣는다. 미공개 차수에 행을 넣고 공개하는 방식으로 A8 `DUPLICATE_RESTRICTION`의 실제 조회와 타 회원 격리도 함께 본다.
- 안내 문장의 공고 이름이 짧은 이름인지 확인한다. 188은 지금 원문 제목을 문장에 넣고 짧은 이름을 소비 API 몫으로 남겼으나, 완성된 문장을 받는 377은 이를 바꿀 수 없다. 188에서 376·377 공통으로 처리하도록 요청한다.
- `backend/src/main/java/com/oinkoink/domain/README.md`: 공개 계약 위치를 갱신한다.
- `docs/result/backend/S15P31A303-377-notice-duplicate-guidance.md`: 결과 문서를 작성한다.

## 검증 — 단계 → 확인 방법

- 정렬·건수 → 세 라벨이 섞인 입력에서 `CURRENT_RESTRICTION`이 먼저 오고 `totalCount`가 잘리지 않은 전체 수인지 확인한다.
- 권한 → 미인증 401, 타 회원 기록이 결과에 없는지 확인한다.
- 근거 → B14의 `sourceNoticeId`·`restrictionId`로 A8을 열어 기존 공고 조항이 나오는지, 신규 공고 조항이 아닌지 확인한다.
- 티켓 시나리오(2단계) → 제주 서류제출 대상 기록으로 경기 청년매입을 열면 `FUTURE_IMPACT`, 제출 기록을 넣으면 `CURRENT_RESTRICTION`, 미선정 종료면 빈 목록, 국민임대 공고는 빈 목록, 직접 입력만 있으면 빈 목록.
- 원문 충돌(2단계) → 단정 문형이 아닌 가능성 문형으로 내려오는지 확인한다.
- 판정 무영향 → A1·A14 코드와 응답을 변경하지 않았는지 diff로 확인한다.
- 전체 검사 → `backend`에서 `.\gradlew.bat build` 실행(NullAway·Checkstyle·ArchUnit·테스트). DB 테스트는 Docker가 필요하다. 1단계는 대역 검증임을 결과 문서에 구분해 적는다.
- 186 쓰기 API에서 시작하는 실제 앱 흐름은 186 완료 전에는 검증하지 못한다. 상태·제출 기록은 픽스처로 넣고 그렇게 기록한다.

## 하지 않을 것

- 188 파일 수정·복사, 기록 카드 API(376), 186 상태·제출 쓰기 API, FE 화면(333).
- 새 제한 규칙(SAME_NOTICE_DATE 등), 판정 결과·신청 버튼 변경, 결과 저장, DB 마이그레이션, 의존성 추가.
- A14 응답 변경, 서버 쪽 2줄 자르기.
- 사용자 승인 없는 커밋·push·MR, AI 머지.

## 188 머지 전에 해결이 필요한 문제

**실제 데이터에서 안내가 하나도 나오지 않을 수 있다.** 188의 `JdbcMultipleApplicationReviewQuery`는 근거 조항 ID를 `payload_json.evidence_clause_ids`에서 읽는다. 그러나 AI 저장(`ai/src/oinkoink_ai/store/rows.py`)은 `evidence_clause_ids`를 payload에서 빼고 `evidence_link`(`owner_kind = duplicate_restriction`)에 넣는다. 근거가 비면 `MultipleApplicationRule.review`가 안내를 만들지 않는다.

188의 통합 테스트는 픽스처가 payload에 근거를 직접 넣어서 이 차이가 드러나지 않는다. 코드를 읽어 확인한 내용이며 실제 데이터로 실행해 보지는 않았다. 188 범위이므로 여기서 고치지 않고 188 쪽에 전달한다.

## 열린 질문

사용자가 B14 별도 엔드포인트, A8 `DUPLICATE_RESTRICTION`, 대조 오류 5xx를 권장안대로 승인했다. 188은 이 계약에 맞춘다.

1. 대조 오류 시 줄을 숨기는 정책은 FE 담당자(333)와 공유가 필요하다.
2. API 명세 원본은 Notion이다. 저장소 반영 후 Notion에도 옮기는 작업을 누가 할지 확인이 필요하다.

## 모델 추천

- 구현: **Claude Opus 5.5 + effort medium.** 계약이 이 계획서로 정해져 있어 남은 일은 기존 패턴을 따르는 구현과 테스트이지만, 모듈 의존 규칙·NullAway·권한을 함께 지켜야 한다.
- 2단계 rebase 때 188 계약이 이 계획과 달라지면 그 대조만 **effort high**로 올린다.
- 이는 작업 특성에 따른 추천이며 모델을 자동 변경하지 않는다.
