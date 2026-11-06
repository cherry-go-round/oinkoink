# S15P31A303-242 — [BE][APP] 과거 신청 상세, 기록 수정·삭제 API

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-242
- 브랜치: `feat/S15P31A303-242-application-record-edit-delete` (-310 브랜치 `f880111`에서 분리. -310은 그 뒤 develop에 머지됨)
- 계획서: [S15P31A303-242-application-record-edit-delete.md](../../plan/backend/S15P31A303-242-application-record-edit-delete.md)
- 한 줄 요약: 입력 내용 수정(B12 공고 연결·B13 직접 입력)과 앱 기록 삭제(B7)를 만들었다. 종료 목록 기록을 판정 요청 `history.records`에 싣고, 그 기록이 바뀔 때만 회원 입력 버전을 올린다. 과거 신청 상세는 기존 B3(-252)으로 충분해 테스트만 더했다.

## 2. 구조

| 위치 | 변경 |
| --- | --- |
| `housingapplication/application` | `HousingApplicationRecordService`에 `replaceAnswers`(B12)·`replaceManualNotice`(B13)·`deleteApplication`(B7). B10 검사를 `resolveAnswers`로 묶어 등록·수정이 같이 쓴다. 종료 기록 등록(B10·B11)에서도 입력 버전 +1. 요청 `ApplicationAnswersRequest`·`ManualNoticeRequest`(새), `ApplicationNotClosedException`(새). `ApplicationRecordWriter`에 `findRecord`·`updateLinked`·`updateManual`·`delete` |
| `housingapplication/infrastructure` | `JdbcApplicationRecordWriter`에 SELECT·UPDATE·DELETE. `JdbcClosedApplicationQuery`(새, 판정 요청용 종료 기록 조회) |
| `housingapplication/presentation` | `HousingApplicationRecordApi`·`Controller`·`Examples`에 B7·B12·B13. `HousingApplicationExceptionHandler`에 404 `APPLICATION_NOT_FOUND`·409 `APPLICATION_NOT_CLOSED` |
| `judgment/application` | `ClosedApplicationQuery`(새 인터페이스) |
| `judgment/infrastructure/profile` | `MemberProfileSnapshotReader`가 종료 기록을 `history.records`로 싣는다 |
| 테스트 | `HousingApplicationRecordChangeIntegrationTest`(새), `MemberProfileSnapshotReaderTest`에 1건, `HousingApplicationRecordRulesTest` 생성자, `OpenApiDocumentationTest` 경로 수 49 → 51 |
| 문서 | API 명세 B7·B12·B13·B10 판정 입력 문장·「B2~B13 구현 전 맞출 것」·「신청 관리 FE 고정 항목」·「B8~B13 추가 확인」·변경 이력, `judgment/README.md` history 행, `domain/README.md`, 계획서 결정 |

DB 스키마 변경은 없다.

## 3. 코드

- **경로**: `PUT /api/me/housing-applications/{id}/answers`(B12), `PUT …/{id}/manual-notice`(B13), `DELETE /api/me/housing-applications/{id}`(B7). 셋 다 200 `{"success": true}`.
- **B12**: 기록의 공고(서비스 id)로 B9 선택지를 다시 읽어 B10과 같은 규칙(`findTrack` → `findPriority` → `findApplyTrackId`)으로 검사한다. 저장할 때 `notice_version_id`·`rule_revision`·`apply_track_id`를 공고 현재 버전 값으로 바꾼다(결정 4). `apply_track_id` FK가 버전에 묶여 있어 옛 버전을 둔 채 새 선택지를 저장할 수 없다. 저장 값(칸별 답·버전·차수·신청 구분)이 모두 같으면 UPDATE하지 않는다. 상태·종료 사유는 받지 않는다(결정 1).
- **B13**: B11과 같은 정리·검사를 `toManualNotice`로 묶어 등록·수정이 같이 쓴다. 같으면 UPDATE하지 않는다.
- **B7**: `completed`가 아니면 409. 행 DELETE 한 번으로 준비 항목·제출 기록·확인 안내 숨김·사용자 할 일이 CASCADE로 지워진다. `history_awareness`와 다른 기록은 건드리지 않는다.
- **종류가 다른 수정**: 직접 입력 기록에 B12, 공고 연결 기록에 B13을 부르면 400 `VALIDATION_FAILED`.
- **본인 기록**: SELECT가 `member_id`로 거르므로 남의 기록은 없는 기록과 같이 404다. 숫자가 아닌 id도 404(B3과 같음).
- **판정 요청 records(결정 2)**: 판정(앞 모듈)이 신청 기록(뒤 모듈)을 참조하면 의존 규칙 위반이라, 판정에 `ClosedApplicationQuery`를 두고 housingapplication이 구현한다(backend/AGENTS.md). 칸은 `{application_id, source, notice_id, product_key, regions, status, termination_reason, recorded_at}`이다. `product_key`는 중복 대조와 같은 키(공고 버전 `product_key` 우선)이고, `regions`는 프로필 지역 칸처럼 이름이다. 신청 구분에 공급 배정이 있으면 그 모집단위만, 없으면(매입임대 등) 공고 버전 모집단위 전체를 본다. 직접 입력은 `null`·빈 목록이다. 엔진은 이 값을 아직 쓰지 않는다. 쓰는 규칙은 판정 로직 담당 몫이다.
- **입력 버전(결정 3)**: 판정 결과는 입력 버전으로 재사용을 정한다(`AssessmentRecordReuse`). 종료 기록이 판정 재료가 되었으니 종료 기록 등록·종료 기록 값 변경·삭제에서 +1 한다. 진행 중 기록 등록·수정은 판정 입력이 아니라 올리지 않는다. 중복신청 안내는 조회 때 기록을 다시 읽어 관계없다.
- **수정 시각**: `updated_at`은 기존 DB 트리거가 UPDATE마다 바꾸므로 코드에서 넣지 않는다.

### 가독성

- 등록과 수정이 같은 검사를 쓰도록 `resolveAnswers`(칸 → 저장 값)·`toManualNotice`(직접 입력 정리)로 묶었다. 공개 메서드는 「기록 읽기 → 검사 → 같으면 끝 → 저장 → 버전」 순서로 읽힌다.
- 입력 버전 규칙은 `increaseInputVersionIfClosed` 한 곳에 이유와 함께 둔다. 삭제는 항상 종료 기록이라 바로 올린다.
- 한계: 같은 값인지 판단할 때 `ApplicationAnswers` record의 `equals`에 기댄다. `basis`(값 출처)만 바뀌어도 변경으로 본다(값 출처도 저장 값이라 의도한 동작).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `./gradlew compileJava compileTestJava` | 통과(NullAway 포함) |
| `./gradlew test --tests '*HousingApplicationRecord*' --tests '*MemberProfileSnapshotReaderTest' --tests '*OpenApiDocumentationTest' --tests '*DependencyRulesTest'` | 37개 중 1개 실패: 테스트가 넣은 모집단위 지역 행이 픽스처에 이미 있어 중복 키. `on conflict do nothing`으로 고친 뒤 `*HousingApplicationRecordChangeIntegrationTest` 통과 |
| `./gradlew build`(1회차) | 테스트 1089개 통과, `checkstyleMain` 실패(Javadoc 두 줄이 120자 초과) |
| `./gradlew build`(줄 나눈 뒤) | 통과. 테스트 108개 클래스 1089개, 실패 0·건너뜀 0. 주석만 바뀌어 테스트는 1회차 결과를 그대로 썼다 |

통합 테스트가 본 경우: 종료 상세(미선정 사유·계약 완료 `CONTRACTED`+`completed`), B12 값 변경 → 칸별 `UNKNOWN`·`NOT_PROVIDED` 유지·입력 버전 +1, 같은 값 → 그대로, 진행 중 기록 수정 → 그대로, 종료 기록 등록 → +1, 없는 선택지 409, 상태·값 불일치 400, 직접 입력 기록에 B12 400, 공고 연결 기록에 B13 400, B13 공백 정리·같은 값·빈 공고명·`ftp:` 링크, 진행 중 기록 삭제 409, 종료 기록 삭제 → 제출 기록 CASCADE·B3 404·B2 종료 목록 빠짐·+1, 마지막 기록 삭제 후 `history_awareness` 유지·records 비어 있음, records 모양(상품 키·지역 이름·직접 입력 null), 다른 회원 기록 404, 숫자 아닌 id 404, 토큰 없음 401. 스냅샷 테스트는 종료 기록만 `history.records`에 실리는지 본다.

- 생략·실행 불가 항목과 이유: `bootTestRun` + Postman 수동 확인은 하지 않았다. 같은 흐름을 MockMvc 통합 테스트가 실제 DB·보안 필터로 본다. 삭제 후 중복신청 안내 제외는 따로 테스트하지 않았다. 중복 대조(`JdbcMultipleApplicationReviewQuery`)는 진행 중 기록(`not is_completed`)만 읽고 삭제는 종료 기록만 허용하므로 지운 기록은 원래 대조 대상이 아니다.
- 최신 기준 브랜치 반영 여부: 아직 하지 않았다. -310이 develop(`73097d8`)에 머지되었고, develop에서 `domain/README.md`·`OpenApiDocumentationTest.java`가 바뀌어 겹친다. 작업 트리에 미커밋 변경이 있어 커밋 승인 후 `git rebase origin/develop`을 하고 겹친 파일을 확인한 뒤 `./gradlew build`를 다시 돌린다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 「과거 신청 상세가 실 API로 동작」은 B3(-252)이 이미 실 API이고 이번에 종료 상세 테스트를 더했다.
- 남은 작업·위험
  - **판정 담당**: `history.records` 칸 모양을 알려야 한다. 엔진 `History.records`는 `list[dict]`라 칸이 정해져 있지 않다. 다른 모양을 원하면 맞춘다.
  - **-186(B4)**: 상태 변경으로 종료 목록에 넣거나 뺄 때 입력 버전 +1을 해야 한다(명세 「B2~B13 구현 전 맞출 것」에 행 추가).
  - **`statusRecordedAt`**: B2·B3의 기록 시각이 행 수정 시각이라 입력 내용만 고쳐도 바뀐다(기존 트리거 동작). 상태 기록 시각을 따로 두려면 칼럼이 필요하다.
  - **FE(-207·-209)**: B12 요청의 선정순위 칸은 `value`(명세 초안의 `optionId` 아님). 수정 화면은 B3 `answers.priorityCategory.optionId`로 채운다.
  - 티켓의 「계약 완료 기록은 재신청 제한 판정 입력」은 records에 싣는 데까지만 했다. 판정 규칙 연결은 판정 로직 담당이다.
- 전달 상태: 미커밋·미push. 커밋 승인 후 develop으로 rebase·빌드, 그다음 push·MR 승인이 필요하다. 머지는 사람이 한다.
