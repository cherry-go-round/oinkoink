# S15P31A303-299 — ai 스키마 조회 계층과 공고 상세·임대조건 API (A14~A17)

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-299
- 브랜치: `feat/S15P31A303-299-notice-detail` (develop `0c14121`에서 분리, 커밋 전 -358·-361이 머지된 `228b24a`로 올림)
- 계획서: [S15P31A303-299-notice-detail.md](../../plan/backend/S15P31A303-299-notice-detail.md)
- 한 줄 요약: 공고 상세 공고 정보 API 4개(A14 요약·A15 모집단위·A16 일정·A17 임대조건)와 그 아래 ai 스키마 읽기 계약 `NoticeQuery`를 만들었다. 샘플 추출 JSON 3건을 실제 적재 코드로 넣은 픽스처로 시험했다. 정한 것은 명세 A15~A17 섹션의 「BE 구현(-299)」에 적었다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `notice/application/NoticeQuery`·`notice/infrastructure/JdbcNoticeQuery` | ai 스키마 읽기 계약과 SQL. 현재 버전·특정 버전·처리 상태, 모집단위·배정·일정·임대조건·보조 객체(모집 구분·화면용 기준표·전환 기준 적용 대상)·근거 수. `payload_json`을 계약 record로 옮긴다 |
| `notice/application/NoticeDetailService` | A14~A17 조립 |
| `notice/application/*Response`, `NoticeDetailNotFoundException` | 명세 A14~A17 응답, 404 |
| `notice/presentation/NoticeDetailApi`·`NoticeDetailController`·`NoticeDetailExamples`·`NoticeDetailExceptionHandler` | 경로 4개, 문서, `NOTICE_NOT_FOUND` |
| `notice/infrastructure/NoticeListReader.findNotice`, `NoticeListService.findCard`, `NoticePageAssembler.receipt`(공개 범위만 넓힘) | A14가 목록(-353)과 같은 접수·호수 계산을 쓰도록 |
| `judgment/application/RentApplicabilityService`, `AssessmentRecordRepository`(조회 메서드 1개), `ConditionAssembler.splitMissingFields`(분리) | A17 `appliesToMe`: 현재 버전·차수 판정 기록의 `applies` |
| `ai/tests/fixtures/extraction_samples/export_backend_fixture.py` → `backend/src/test/resources/notice/sample-notices.sql` | 샘플 3건 적재 결과를 SQL로 내보내는 스크립트와 그 결과 |
| `docs/api/notice-analysis-api.md` | A15·A16·A17 섹션 「BE 구현(-299)」, 변경 이력. A17 본문은 -361이 먼저 옮겼다 |
| `notice/README.md`, `domain/README.md`, `judgment/README.md`, ai 샘플 README | 구조·데이터 안내 |

테스트:

| 위치 | 내용 |
| --- | --- |
| `NoticeDetailServiceTest`(DB, 6) | 샘플 3건으로 A14(현재 버전·공고일·접수·공고문 id·404), A15(단지형 호수·금액 범위·조건 갈림, 신청 구분 거르기, 호별형·물색형 칸), A16(기재 순서·개별 안내 날짜 없음), A17(값·조건 키·주택형 배정 잇기/못 잇기, 신청 구분 거르기, 공고 단위 행·전환 가능, 물색형 기준표만) |
| `NoticeDetailRentOrderTest`(1) | `appliesToMe` 정렬 TRUE → 모름 → FALSE, 모르는 칸 옮기기 |
| `RentApplicabilityServiceTest`(2) | 임대조건 applies만, 세대원 칸 관계, 기록 없음 |
| `NoticeDetailControllerTest`(3) | 쿼리 이름·null 금액, 404 코드, 잘못된 id 400 |
| `OpenApiDocumentationTest`(수정) | 경로 수 14, A17 요약 |

## 3. 코드

계획서 열린 질문 3~10은 추천안대로 했다.

- **조회 계약 둘**: 상세용 `NoticeQuery`를 새로 두고 판정용 `NoticeTrackQuery`(-355)는 그대로 뒀다. 판정 모듈 코드와 -358 MR을 건드리지 않는다.
- **A14는 목록 계산 재사용**: `NoticeListReader`의 목록 SQL에 공고 id 조건만 붙여 한 건을 읽고, `toCard`·`receipt`를 그대로 써서 A11 카드와 값이 같다. -353 코드는 메서드 2개 추가와 `receipt`의 공개 범위(private → 패키지)만 바꿨다.
- **공고 단위 행·배정**: 임대조건 `attachKind: NOTICE` 행은 모든 모집단위에 적용하고(A15 금액 범위·A17 `recruitUnitId` 요청에 포함), 모집단위 없는 공급 배정(물색형)은 모든 모집단위의 배정으로 본다. 그렇지 않으면 제주 호별형 카드에 금액이 비고, 전세임대에 신청 구분을 주면 지역이 모두 빠졌다.
- **`recruitUnitId` 없음 = 공고의 모든 행**: 명세 「없으면 공고 전체 행」을 공고의 모든 행으로 읽었다(명세 A17 「BE 구현」에 적음).
- **`recruitGroup`**: 샘플 3건 모두 모집 구분이 「전체」 하나라 `null`로 내린다(명세 「공고가 나누지 않았으면 null」).
- **`houseListPublic`**(질문 5): 호별형에서 `houses_json`이 있으면 `true`. 제주 샘플은 주택 목록이 첨부 xlsx라 `false`(「계약 시 안내」)로 보인다.
- **A16 계약에 없는 칸**(질문 6): `timeQualifier`·`sourceText`·`condition`은 늘 `null`. 원문은 `sourceLabel`에 있다.
- **`appliesToMe`**(질문 9): 현재 버전·차수의 가장 최근 판정 기록. 판정 모듈 공개 계약(`RentApplicabilityService`)으로 받아 공고 모듈이 판정 기록 저장소를 직접 읽지 않는다.
- **`units`**(질문 10): 같은 모집단위·같은 주택형 문자열만 잇는다. SH 샘플은 임대조건 「29」와 배정 「29S」가 달라 `null`이 된다(명세 A17 「BE 구현」에 적음).
- **샘플 픽스처**(질문 8): 실제 적재 코드로 넣은 뒤 행을 `jsonb_populate_record` INSERT로 내보낸다. 공개한 차수에는 추출 행을 넣을 수 없어(guard_extracted_row) 공개·지역 연결·현재 버전 지정은 SQL 끝에서 DB 함수로 다시 한다. 내부 id는 900001부터라 다른 테스트 픽스처 id와 겹치지 않는다.

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- `NoticeQuery.RentCondition`: 칸이 20개 가까이라 붙는 곳(`RentAttachment`)·금액(`RentAmounts`)으로 묶고 기준일·단서·조건 키만 위에 뒀다. 생성부(`JdbcNoticeQuery.toRentCondition`)도 같은 묶음으로 먼저 만든다.
- `NoticeDetailService`: API마다 공개 메서드 하나(버전 찾기 → 행 읽기 → 거르기 → 조립 → 정렬)로 읽히고, 여러 조립 함수가 같이 쓰는 값은 `RecruitUnitContext`·`RentRowContext`로 묶어 위치 인자를 줄였다. 거르기 규칙(`isInRecruitUnit`·`isForTrack`·`hasAllocation`)은 이름으로 드러냈다.
- null 의미는 응답 record `@param`에 적었다(모름과 해당 없음 구별, 0으로 채우지 않음).
- `NoticeDetailApi`: 문서 애너테이션 속성별·파라미터 애너테이션별 줄.
- 남은 한계: `NoticeDetailService`가 300줄을 넘는다. API별 조립 클래스로 나눌 수 있지만 지금은 공통 함수(배정 거르기·호수 세기·모집 구분)를 같이 써서 한 파일에 뒀다. `RentConditionsResponse.Row`는 칸이 21개로 명세 모양 그대로다(평평한 JSON 계약).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 픽스처 SQL을 빈 스키마(마이그레이션만)에 적재 (`psql -1 -v ON_ERROR_STOP=1`) | 성공. 공고 3건 현재 버전·차수 0 공개, 공급 틀 UNIT·COMPLEX·SEARCH |
| `uv run ruff check`·`ruff format`(내보내기 스크립트) | 통과 |
| `./gradlew test --tests '*NoticeDetail*' --tests '*RentApplicabilityServiceTest' …`(관련 묶음) | 성공. 새 테스트 12건 + 목록·A3·OpenAPI |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬, develop `0c14121` 기준) | 성공. 테스트 260건(실패 0, 건너뜀 0) |
| `./gradlew clean build` (develop `228b24a`로 올린 뒤, 충돌 해결·주석 수정 포함) | 성공. checkstyle·NullAway 컴파일·테스트 267건(실패 0, 건너뜀 0) |
| FE 02 공고 정보 실 데이터 표시 | 하지 않았다. 로컬 DB에 샘플을 넣고 FE를 붙여야 하는데, 로그인 회원이 필요하다(-355~-358과 같은 이유) |

- 최신 기준 브랜치 반영: 커밋 전 develop `228b24a`(-358·-361 머지)로 올렸다. 명세(-361 재배치)·README·`OpenApiDocumentationTest`(경로 수 15) 충돌을 풀었다.

## 5. 남은 것·위험

미충족 완료 기준:

- [ ] 02 공고 정보가 실 데이터로 보임: 확인하지 못했다.

그 밖:

- 티켓 할 일 1의 서류요건·공고 행동·중복 제한·정정 요약 조회 모델은 만들지 않았다(쓰는 티켓 -241·-243·-301 등에서 `NoticeQuery`에 더함).
- 할 일 12(유의사항·중복신청 원문): 명세에 내릴 API가 없어 하지 않았다. Jira에 적는다.
- 할 일 15(A8 `RENT_CONDITION` 근거): -301.
- 샘플 데이터의 한계: 단지형 전용면적·임대기간·최대 전환 금액·시세 비율·호별형 주택 목록이 샘플에 없어, 그 칸을 `payload_json`에서 옮기는 코드는 값이 있는 경우를 시험하지 못했다(모두 `null`로만 확인). 실제 추출 데이터가 들어오면 확인이 필요하다.

전달 상태: 미커밋, 미push, MR 없음.
