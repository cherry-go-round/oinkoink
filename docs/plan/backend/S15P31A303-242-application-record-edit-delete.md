# S15P31A303-242 — [BE][APP] 과거 신청 상세, 기록 수정·삭제 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-242
- 브랜치: `feat/S15P31A303-242-application-record-edit-delete` (-310 브랜치 `f880111`에서 분리. -310 MR이 아직 머지 전이라 B10·B11 코드 위에 얹는다. -310 머지 뒤 `origin/develop`으로 rebase)
- 기준 명세: `docs/api/notice-analysis-api.md` B3·B7·B12·B13, 「B2~B13 구현 전 맞출 것」, 「B8~B13 추가 확인」
- 완료 기준(티켓):
  - [ ] 과거 신청 상세 API
  - [ ] 기록 수정·앱 기록 삭제 API (삭제 = 이력 없음 아님)
  - [ ] 수정 API 경로·모양을 신청 기록 명세에 반영
  - [ ] 테스트 작성·통과, 과거 신청 상세가 실 API로 동작

## 왜 필요한가

종료 상세의 「앱에서 기록 삭제」와 상세의 「입력 내용 수정」을 저장할 API가 없다. 명세에는 B7·B12·B13이 Notion 계약 그대로 있고 `CLOSED` 표현이 남아 있어, -375(ADR 0008)·-310 구현에 맞춰 확정해야 한다.

## 지금 코드 (-310 `f880111`)

- 과거 신청 상세: B3 `GET /me/housing-applications/{id}`가 이미 진행 중·종료를 같이 내린다(-252가 -242 몫을 합침). `completed`·`terminationReason`·`status`·`answers`·`submissions`가 있고, 공고 상품·시·군·구는 FE가 `noticeId`로 A14를 불러 얻는다. 「확인된 이력」 문구는 FE 고정 항목이다
- 등록: `HousingApplicationRecordService`가 B9 선택지로 칸을 검사해 `answers_json`·`apply_track_id`를 정한다. 수정은 이 검사를 그대로 쓴다
- 하위 표(준비 항목·제출 기록·확인 안내 숨김·사용자 할 일)는 이미 `ON DELETE CASCADE`다
- 입력 버전: `MemberInputVersionService.increaseInputVersion`(호출자 트랜잭션 필수)
- 판정은 신청 기록을 아직 읽지 않는다(`MemberProfileSnapshotReader` `records` 빈 목록). 엔진 계약 `History.records`는 모양이 정해지지 않았고 이력 조건 판정은 2차(-271)다

## 계약 (명세를 이렇게 고친다)

### B12 `PUT /me/housing-applications/{applicationId}/answers` — 공고 연결

- 요청 `{ "answers": {...} }`. 모양·검사는 B10과 같다(선정순위 `value` = B9 `optionId`)
- 기록의 공고는 그대로 두고, 공고 **현재 버전**의 B9 선택지로 검사한다. 저장할 때 `notice_version_id`·`rule_revision`·`apply_track_id`도 현재 버전 값으로 바꾼다(열린 질문 4)
- 직접 입력 기록이면 400 `VALIDATION_FAILED`
- 저장한 값과 같으면 성공, 입력 버전·`updated_at`을 바꾸지 않는다. 다르면 저장하고 입력 버전 +1
- 상태·종료 사유는 받지 않는다(열린 질문 1). 종료 기록도 고칠 수 있다
- 200 `{ "success": true }`

### B13 `PUT /me/housing-applications/{applicationId}/manual-notice` — 직접 입력

- 요청 `{ name, agency, url }`. 검사는 B11과 같다(공고명 trim·빈 값 400, 링크 http·https)
- 공고 연결 기록이면 400. 같은 값이면 입력 버전을 올리지 않는다
- 200 `{ "success": true }`

### B7 `DELETE /me/housing-applications/{applicationId}` — 앱 기록 삭제

- `completed = true` 기록만 지운다. 아니면 409 `APPLICATION_NOT_CLOSED`(명세의 `CLOSED` 표현을 `completed`로 고친다)
- 행을 지우고 하위 표는 CASCADE로 함께 지운다. 입력 버전 +1
- `history_awareness`·다른 기록은 건드리지 않는다. 마지막 기록을 지워도 「이력 없음」을 만들지 않는다
- 삭제한 기록은 행이 없으므로 중복신청 안내(B14·B15·카드)에서 빠진다
- 삭제 확인 문구는 명세대로 FE 고정 항목으로 둔다(열린 질문 5)
- 200 `{ "success": true }`

### 공통

- 없는 기록·다른 회원 기록은 404 `APPLICATION_NOT_FOUND`(B3과 같음). 미인증 401
- 동시 수정은 마지막 저장을 따른다(잠금 없음)
- 판정·중복 대조를 저장 때 돌리지 않는다

## 할 일 — 파일 단위

- `application/HousingApplicationRecordService.java`: `updateAnswers`·`updateManualNotice`·`delete`. B10 검사 부분을 등록·수정이 같이 쓰도록 메서드로 묶는다(새 클래스 없이)
- `application/ApplicationRecordWriter.java`·`infrastructure/JdbcApplicationRecordWriter.java`: 기록 한 건 읽기(회원 id로 거름), 칸·공고 버전 UPDATE, 직접 입력 UPDATE, DELETE
- `application/UpdateManualNoticeRequest.java` 또는 B11 요청 재사용, `UpdateAnswersRequest.java`(새, `answers`만)
- `application/ApplicationNotClosedException.java`(새) + `presentation/HousingApplicationExceptionHandler.java`: 409 `APPLICATION_NOT_CLOSED`. 404는 기존 `ApplicationNotFoundException` 재사용
- `presentation/HousingApplicationRecordApi.java`·`Controller.java`·`Examples.java`: B7·B12·B13 경로와 OpenAPI 문서
- `member` 모듈 `MemberInputVersionService` 호출(공개 서비스, 기존 다른 모듈 쓰기와 같은 방식)
- `judgment/infrastructure/profile/MemberProfileSnapshotReader.java`: 종료 기록을 `History.records`로 싣는다. 읽기 인터페이스 `judgment/application/ClosedApplicationQuery`(새)를 housingapplication `infrastructure/JdbcClosedApplicationQuery`(새)가 구현한다(판정이 뒤 모듈을 참조하지 않도록)
- `HousingApplicationRecordService.createLinked`·`createManual`: 종료 기록 등록이면 입력 버전 +1(열린 질문 1)
- 테스트 `HousingApplicationRecordIntegrationTest`(또는 새 `...UpdateIntegrationTest`): 아래 검증 표, `OpenApiDocumentationTest` 경로 수
- 문서: 명세 B7·B12·B13·「B2~B13 구현 전 맞출 것」·「B8~B13 추가 확인」(공고 버전 행 답)·변경 이력, 판정 README의 `records` 출처 행(종료 기록으로 채움, 칸 모양), 결과 문서

## 검증 — 단계 → 확인 방법

- 통합 테스트(MockMvc + Testcontainers)
  - B3 종료 상세: 종료 사유·`completed`·`status: CONTRACTED`+`completed` 계약 완료 기록이 그대로 나옴
  - B12: 값이 바뀌면 입력 버전 +1·칸별 `answerState`(`UNKNOWN`·`NOT_PROVIDED`) 유지, 같은 값이면 버전 그대로, 선택지 없음 409, 직접 입력 기록 400
  - B13: 값 변경 +1, 같은 값 그대로, 빈 공고명·잘못된 링크 400, 공고 연결 기록 400
  - B7: 진행 중 기록 409, 종료 기록 삭제 후 B3 404·하위 표 삭제·입력 버전 +1, 삭제 후 중복신청 안내에서 빠짐, 마지막 기록 삭제 후 `history_awareness` 그대로
  - 공통: 다른 회원 기록 404, 미인증 401
  - 판정 요청: 종료 기록(계약 완료·미선정·직접 입력)이 `history.records`에 실리고 진행 중 기록은 빠짐, 삭제 후 빠짐
- `./gradlew build`(checkstyle·NullAway·전체 테스트) 한 번
- `bootTestRun` + Postman: B10 등록 → B12 수정 → B3 확인, 종료 기록 B7 삭제 → B2에서 빠짐

## 하지 않을 것

- 상태 변경·종료 목록 옮기기·제출 기록(B4~B6, -186)
- 판정 엔진에서 `records`를 쓰는 로직(기존 계약자 재신청 제한 등, 판정 로직 담당)
- 07-4 전체 이력 없음·모름 저장, 이력 조건 판정 연결(2차)
- FE 연동(-207·-209)

## 결정 (2026-11-06 사용자)

1. **상태는 수정에서 받지 않는다.** 홈 화면 등에서 따로 바꾸도록 나눈 것이라 B12·B13은 입력 칸만 고친다. 상태는 B4(-186)
2. **종료 기록을 판정 요청에 넘긴다.** BE는 판정 요청 `person.history.records`에 기록을 채우기만 하고, 판정에서 쓰는 로직(기존 계약자 재신청 제한 등)은 판정 로직 담당이 한다
3. **입력 버전:** `records`에 들어가는 종료 기록이 바뀔 때만 +1(아래 목록 확정)
4. **B12는 공고 최신 버전을 가리키게 바꾼다**
5. **삭제 확인 문구는 FE 고정.** 서버 응답은 `{ success: true }`

### `history.records` 채우기 (결정 2)

`MemberProfileSnapshotReader`가 회원의 종료 기록(`is_completed = true`)을 읽어 아래 모양으로 싣는다. 엔진 계약은 `list[dict]`라 칸 이름은 BE가 정하고 판정 담당에게 알린다.

```json
{
  "application_id": "1024",
  "source": "LINKED",
  "notice_id": "N-M08",
  "product_key": "LH|PURCHASE|청년매입임대",
  "regions": ["제주특별자치도 제주시"],
  "status": "CONTRACTED",
  "termination_reason": null,
  "recorded_at": "2026-10-20T14:02:00+09:00"
}
```

- `product_key`(상품, 중복 대조와 같은 키)·`regions`(모집단위 시·군·구 이름, 중복 제거)는 공고 연결 기록만 있고 직접 입력은 `null`·빈 목록. 지역은 프로필 지역 칸처럼 이름으로 보낸다(-414 D6). 기록한 신청 구분에 공급 배정이 있으면 그 모집단위만, 없으면 공고 버전 전체를 본다(구현 중 보완: 매입임대는 공급 배정이 없다)
- 읽기는 판정이 정한 `ClosedApplicationQuery`를 housingapplication이 구현한다(모듈 순서 규칙, backend/AGENTS.md)
- 계약 완료 = `status == CONTRACTED`이고 `termination_reason == null`(B2·B3과 같은 규칙)
- 진행 중 기록은 넣지 않는다(종료 목록만)
- 판정 담당이 다른 칸 이름·모양을 원하면 맞춘다

### 입력 버전 (결정 3)

판정 결과는 저장해 두고 입력 버전으로 재사용을 정한다. 기록이 판정 재료가 되었으니 `records`에 들어가는 내용이 바뀌면 번호를 올린다. 중복신청 안내는 조회 때마다 기록을 읽으므로 관계없다.
- 종료 기록 등록(B10·B11에 `terminationReason`이 있을 때): +1 (-310 코드에 한 줄 더함)
- 종료 기록 수정(B12·B13): 값이 바뀌면 +1
- 진행 중 기록 수정: `records`에 안 들어가므로 올리지 않는다(명세의 「값이 바뀌면 +1」을 이렇게 좁힌다)
- 삭제(B7, 항상 종료 기록): +1
- B4로 종료 목록으로 옮길 때 +1은 -186 몫으로 명세에 적는다
