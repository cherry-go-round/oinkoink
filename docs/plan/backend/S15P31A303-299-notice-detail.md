# S15P31A303-299 — ai 스키마 조회 계층과 공고 상세·임대조건 API (A14~A17)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-299
- 브랜치: `feat/S15P31A303-299-notice-detail` (develop `0c14121`에서 분리)
- 완료 기준:
  - [ ] ai 스키마 뷰별 조회 모델·조회 서비스(현재 버전·특정 버전·처리 상태)
  - [ ] 샘플 추출 JSON 3건 테스트 픽스처
  - [ ] 공고 상세 API A14·A15·A16 (공통 요약·모집 구분·모집단위·일정)
  - [ ] 임대조건 표 API A17 (값 상태 5종·적용 대상 조건·`appliesToMe`·금액 기준일·물색형 기준표)
  - [ ] 테스트 작성·통과, 02 공고 정보가 실 데이터로 보임

## 왜 필요한가

FE 공고 상세(02) 공고 정보·주택·일정 탭이 목 데이터다(-328·-346·-347 연동 대기). A14~A17로 현재 공고 버전의 공고 데이터를 코드·값으로 내린다. 판정과 무관하게(판정 실패·미지원이어도) 내린다.

## 지금 상태

- 명세: A14~A17은 저장소 `docs/api/notice-analysis-api.md`에 있다(A17은 11/02 -361이 노션에서 옮겼다. 이 티켓은 구현에서 정한 것만 각 섹션 「BE 구현(-299)」에 적는다). A18·A19(-314)·A20~A22(-247)는 각 티켓 범위다.
- 조회 계층: 11/01 결정대로 구현은 `notice/infrastructure`, 다른 모듈에는 `notice/application` 계약. 지금 `NoticeTrackQuery`(-355, 판정용 최소 조회)와 `NoticeListReader`(-353, 목록 집계 SQL)가 있다.
- DB 권한: `backend` 계정은 공고 테이블에 SELECT만 있다(-158). 쓰기는 DB가 이미 막는다.
- 데이터 모양: 일반 칸 외 계약 칸은 각 행 `payload_json`(임대조건 금액·값 상태·면적, 일정 `source_label`·`applies_if` 등), 보조 객체(`recruit_group`·`lookup_table`·`selection_method`)는 `notice_revision.supporting_objects_json`에 있다(ai `store/rows.py`).

## 설계

### 범위 (11/02 사용자: A17까지 이 티켓에서)

MR 하나에 커밋을 셋으로 나눈다: ① 조회 계약·샘플 픽스처 ② A14~A17 API ③ 문서. (처음에는 API별 6커밋으로 적었으나, 서비스·API·테스트 파일 하나에 A14~A17이 함께 있어 파일을 쪼개 stage하지 않으려고 11/02 사용자 확인 후 바꿨다.)

### 조회 계층 범위 (티켓 할 일 1~4)

티켓 1번은 ai 스키마 테이블마다 조회 모델을 만들라고 하지만, 지금 쓰는 곳이 없는 모델(서류요건·공고 행동·중복 제한·정정 요약)은 만들지 않고 쓰는 티켓(-241·-243·-301 등)에서 같은 자리에 더한다. 이번에는 A14~A17이 쓰는 것만:

- `NoticeQuery`(notice/application 계약, 새 이름은 열린 질문 3): 현재 버전 찾기, 특정 버전 찾기, 처리 상태·수집 상태, 공고 요약 값, 모집단위, 일정, 임대조건·기준표
- 구현 `JdbcNoticeQuery`(notice/infrastructure). 읽기 전용 트랜잭션(`@Transactional(readOnly = true)`) + DB 권한
- 버전 고르기: `notice.current_notice_version_id`(비어 있으면 버전 번호가 가장 큰 버전), 그 버전의 활성 차수 `notice_version.rule_revision`. 차수가 없으면(분석 전) 공고 칸만 있고 모집단위·일정은 빈 목록
- 재사용 판단은 Python이 하므로 규칙 묶음은 읽지 않는다(할 일 4)

### A14 공고 요약 `GET /api/notices/{noticeId}`

- `receipt`·`totalUnits`·`title`·`displayType`·`supplyTypeName`·`corrected`·`canceled`는 A11 카드와 같은 값이어야 한다. 목록 SQL·조립을 같이 쓸지가 열린 질문 4
- `supplyFrame` = `supply_type_mapping.supply_frame`(미매핑이면 `null`), `noticeDate`, `applyUrl` = `notice.source_url`
- `noticeFileId`: 현재 버전 `notice_document` 중 `document_kind = NOTICE`·PDF·파일 있음(`s3_key`)인 첫 문서의 계약 id. 없으면 `null`

### A15 모집단위 `GET /api/notices/{noticeId}/recruit-units?trackId=`

- `recruitment_unit`(현재 버전·차수). `trackId`를 주면 그 신청 구분에 `supply_allocation`이 있는 단위만
- `houseCount`: 배정 호수 합(같은 `allocation_group_id`는 한 번), `recruitGroup` `{id, name}`은 `payload_json.recruit_group_id` → `supporting_objects_json.recruit_group`
- `regionLabel`: `payload_json`의 `sido`·`sigungu`·`gu`를 이어 붙임
- `areaRange`·`depositRange`·`monthlyRentRange`·`rentStatus`·`rentConditional`: 그 단위의 `rental_terms`. `trackId`를 주면 그 신청 구분 행 + 신청 구분 없는 행
- `houseListPublic`: 호별형만. 추출 계약에 칸이 없다 → 열린 질문 5
- `supportLimitMax`: 물색형만, `lookup_table`(`SUPPORT_LIMIT`, KRW) 최댓값(목록과 같은 계산)

### A16 일정 `GET /api/notices/{noticeId}/schedule?trackId=`

- `notice_schedule`(현재 버전·차수)을 `payload_json.source_order` 순으로. `trackId`를 주면 공통(`apply_track_id` null) + 그 신청 구분
- `start`·`end`: `FIXED`일 때만, 시각은 원문에 있을 때만(`time_value` null이면 `time: null`)
- 계약에 없는 칸: `timeQualifier`·`sourceText`는 추출 계약(`ScheduleItem`)에 없다. `condition`은 `applies_if`(식)라 문장이 아니다 → 열린 질문 6

### A17 임대조건 `GET /api/notices/{noticeId}/rent-conditions?recruitUnitId=&trackId=`

| 칸 | 출처·규칙 |
| --- | --- |
| 행 | 현재 버전·차수 `rental_terms`. `recruitUnitId`를 주면 그 단위 행, 없으면 공고 단위(`recruit_unit_id` null) 행 |
| `trackId` 거르기 | 행의 `apply_track_id`가 그 신청 구분이거나, 신청 구분이 없는 행 중 그 신청 구분 배정이 같은 모집단위(·주택형)에 있는 행. `attach_kind = NOTICE` 행은 늘 남김 |
| `attachKind`·`houseType`·`rentStructure`·`valueStatus`·`exclusiveAreaM2`·`deposit`·`monthlyRent`·`depositBreakdown`·`installmentInitial`·`marketRateRatio`·`leaseTerm`·`amountBasisDate`·`amountBasisNote` | `payload_json` 그대로(snake → camel). 값이 없으면 `null`, 0으로 채우지 않음 |
| `maxConversion` | `payload_json`의 `max_conversion_deposit`·`max_conversion_rent`. 둘 다 없으면 `null` |
| `house` | 호별형: `source_house_id`로 모집단위 `houses_json`에서 `{houseId, address, buildingName, dong, ho}` |
| `trackId` | 행의 신청 구분(추출 id). 없으면 `null` |
| `units` | 같은 모집단위·주택형의 `supply_allocation`. `total` = 전체(같은 `allocation_group_id`는 한 번), `track` = 요청 신청 구분분. 주택형이 없는 행이거나 배정이 없으면 `null` |
| `condition` | `applies_if_key`가 있으면 `{key, appliesToMe, missingFields}`, 전원 대상(`applies_if` 없음)이면 `null` |
| `appliesToMe`·`missingFields` | 내 판정 기록 응답의 `applies`(`object = RENT_CONDITION`, `id` = 행 id). 기록 고르기는 열린 질문 9. `missing_fields`의 세대원 관계 되돌리기는 A3과 같은 규칙(판정 모듈이 변환해 넘김) |
| `conversionAvailable` | 그 행에 맞는 `conversion_rule`(`supporting_objects_json`, `applies_to`가 공고·그 모집단위·그 주택형)이 있고 `valueStatus = PRESENT`. 개발 DB에는 전환 기준이 아직 없다(-286) |
| `evidenceCount` | `evidence_link`(`owner_kind = rent_condition`, 그 행 id) 수 |
| 정렬 | `appliesToMe` TRUE → null·UNKNOWN → FALSE, 그 안에서 적재 순서 |
| `lookupTables` | `supplyFrame = SEARCH`일 때만 `lookup_table` 중 `SUPPORT_LIMIT`·`SELF_PAYMENT`·`LEASE_INTEREST_RATE`(화면 표시용. 판정 규칙으로 쓰지 않음). `evidenceCount`는 그 표의 `evidence_clause_ids` 수 |

- 모듈: 판정 기록은 판정 모듈 것이므로 notice 모듈은 판정 모듈의 공개 application 계약(예: `RentConditionApplicability` 조회)으로 받는다. -353 목록이 `NoticeJudgmentService`를 부르는 것과 같은 방향이다
- 근거 열기(A8 `RENT_CONDITION`)는 -301

### 공통

- 경로는 기존처럼 `/api` 접두사, 로그인 필요(`/api/notices/**`는 이미 인증 필요). 없는 공고 404 `NOTICE_NOT_FOUND`
- `asOf`: 서울 시각(`Clock`), 접수 상태 계산은 -353 `ReceiptStatus`
- Swagger(Api 인터페이스·Examples), JSpecify, 가독성 지침
- 할 일 12(유의사항·중복신청 원문)는 명세에 API가 없다 → 열린 질문 7. 할 일 15(A8 `RENT_CONDITION`)는 -301에서

## 할 일 — 파일 단위

- `notice/application/NoticeQuery`(계약)·`notice/infrastructure/JdbcNoticeQuery`(SQL)
- `notice/application/NoticeDetailService`, 응답 record(`NoticeSummaryResponse`·`RecruitUnitsResponse`·`ScheduleResponse`·`RentConditionsResponse`)
- `notice/presentation/NoticeDetailApi`·`NoticeDetailController`·`NoticeDetailExamples`, 404 처리
- `judgment/application`: 회원·공고 버전의 임대조건 해당 여부(`applies`)를 내주는 공개 조회(A17용)
- 테스트 픽스처: 샘플 3건(열린 질문 8)
- 테스트: 조회 계층(현재·이전 버전, 차수 없음), A14~A17 서비스(DB), A17 `appliesToMe` 정렬·`trackId` 거르기·값 상태 5종·행복주택 소득 있음/없음 행, 컨트롤러(JSON 모양·404·400), `OpenApiDocumentationTest`
- `notice/README.md`, `domain/README.md`, 명세 A14~A17(정한 것 반영)

## 검증 — 단계 → 확인 방법

- `./gradlew build`(`backend/`, Docker Desktop 켬)
- 가독성 지침 검토를 결과 문서에 따로 적음
- FE 실 데이터 표시: 로컬 DB에 샘플을 넣고 FE를 붙여 볼 수 있으면 확인, 못 하면 이유를 적음

## 하지 않을 것

- 판정 결과 만들기(-176·-280·-355), 보증금 전환·전세임대 계산(-314)
- 서류요건·공고 행동·중복 제한·정정 요약 조회 모델(쓰는 티켓에서)
- A8 근거 대상 추가(-301), 02의 중복신청 안내 한 줄(결정 45)
- 지도 좌표

## 열린 질문

11/02 사용자 확인: 3~10은 모두 추천안(A)으로 진행.

1. ~~A17 명세~~: 11/02 노션 본문 받음.
2. ~~MR 나누기~~: 11/02 사용자 결정 — A17까지 이 티켓, MR 하나(커밋은 API별).
3. **조회 계약 이름·나누기**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 새 `NoticeQuery`(상세용)를 만들고 `NoticeTrackQuery`(판정용)는 그대로 | 판정 모듈 코드를 안 건드림. 계약이 둘이 됨 |
   | B | `NoticeTrackQuery`를 키워 하나로 | 계약 하나. 판정 모듈 테스트·-358 MR과 충돌 가능, 이름이 범위와 안 맞음 |

4. **A14의 접수·호수 값을 목록(-353)과 맞추는 방법**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | `NoticeListReader`에 공고 하나를 읽는 메서드를 더하고, `NoticePageAssembler`의 `receipt` 조립을 공개해 같이 씀 | 목록과 상세 값이 늘 같음. -353 담당 코드를 고치므로 그쪽 확인 필요 |
   | B | 상세용 SQL·조립을 새로 씀 | 다른 사람 코드 안 건드림. 같은 계산이 두 벌이라 어긋날 수 있음 |

5. **`houseListPublic`**: 추출 계약에 "주택 목록 공개 여부" 칸이 없어요. 호별형 `houses_json`이 비어 있지 않으면 `true`, 비어 있으면 `false`로 둘까요(추천), 아니면 AI에 칸을 요청하고 그때까지 `null`?
6. **A16의 계약에 없는 칸**: `timeQualifier`·`sourceText`는 늘 `null`, `condition`은 `applies_if`가 있으면 원문 대신 `source_label`을 쓰거나 `null`. 추천: 셋 다 `null`로 두고 명세 22장에 "추출 계약에 칸 없음"을 적어 AI 확인 사항으로 남김.
7. **할 일 12(유의사항·중복신청 원문)**: 명세 A14~A17에 내릴 자리가 없어요. 추천: 이 티켓에서 빼고 Jira에 적기.
8. **샘플 3건 픽스처 만드는 방법**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | ai 저장 코드(`store/rows.py`의 행 변환)로 샘플 JSON → SQL insert 파일을 한 번 만들어 `backend/src/test/resources`에 둠(만드는 스크립트도 같이) | 실제 적재와 같은 행 모양. 계약이 바뀌면 다시 만들어야 함 |
   | B | 필요한 행만 SQL로 손으로 씀(-355 `assessment-fixture.sql`처럼) | 단순. 실제 샘플과 다를 수 있고 "샘플 3건" 기준을 못 채움 |
9. **A17 `appliesToMe`에 쓸 판정 기록**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 그 회원·공고의 판정 기록 중 **현재 공고 버전·현재 규칙 차수**로 만든 가장 최근 기록 | 단순하고 판정을 다시 부르지 않음. 그 뒤 프로필을 고쳤으면 A1은 404(재판정 필요)인데 A17은 이전 값을 보일 수 있음 |
   | B | A1과 같은 재사용 기준(프로필·답·엔진 버전까지 같음)을 통과한 기록만 | A1과 늘 일치. 판정 요청 본문을 다시 만들어야 해서 A17이 프로필 조회까지 하게 됨 |

   추천 이유: 명세는 "기록이 없거나 이전 버전 기록이면 `null`"만 요구하고, 화면은 A1/A2 직후 A17을 부르므로 보통 같은 기록이 잡힌다.
10. **A17 `units`가 주택형 문자열로 배정과 이어지는지**: 명세 추가 확인대로 `supply_allocation.house_type`과 `rental_terms` 주택형이 같은 문자열이라고 보고 같을 때만 잇는다. 다르면 `units: null`. 샘플 3건에서 실제로 맞는지 결과 문서에 적는다.
