# 주요 흐름 시퀀스 다이어그램

1차 코어의 흐름 4개를 "누가 언제 무엇을 부르고 어디에 저장하는지" 순서로 그린다(S15P31A303-155). BE·AI·FE가 같은 그림으로 지금 흐름을 확인하기 위한 문서다.

**기준: develop `ba44c8c`(2026-11-10).** 그 뒤 흐름을 바꾸는 MR은 이 문서의 해당 그림도 함께 고친다.

| 그림 | 흐름 | 지금 |
| --- | --- | --- |
| [ⓐ-1](#a-1-배치-수집--추출--저장) | 공고 배치: 수집 → 추출 → 저장 | 구현(스케줄러는 기본 꺼짐) |
| [ⓐ-2](#a-2-앱이-공고-상세02를-열-때-판정) | 공고 상세(02) 판정 | 구현 |
| [ⓑ](#b-신청-기록-등록-07-3) | 신청 기록 등록(07-3) | 구현(02에서 들어오는 길은 FE 미연결) |
| [ⓒ](#c-서류-체크-07-610) | 서류 체크(07-6·10) | 구현 |
| [ⓓ](#d-중복신청-대조) | 중복신청 대조(02·카드) | 구현(홈·신청 기록·공고 상세 연결) |

## 읽는 법

**참여자**

| 이름 | 뜻 |
| --- | --- |
| 앱 | FE(Expo). 화면 문장은 FE가 만든다 |
| backend | Spring. 화면 API(`/api/...`), 판정 기록·재사용, 배치 스케줄러. 사용자는 JWT(`Authorization: Bearer`)로 식별한다 |
| ai-api | Python FastAPI. 판정 API(`/internal/judgments`)·배치 접수(`/internal/batches`). 내부망 전용 |
| ai-worker | Python. 배치를 가져가 수집·변환·파싱·추출·검증·저장 |
| DB | PostgreSQL `housing` 스키마 하나. 계정별 권한은 `backend/src/main/resources/db/migration/README.md` "계정과 권한" |
| S3 | `raw/`·`converted/`·`parsed/`·`snapshot/`·`runs/`·`llm/`(`infra/s3/README.md`) |
| 외부 | 공고 사이트(LH 공공데이터포털·SH·GH), Upstage(파싱), GMS 또는 Anthropic(LLM 추출), 주소 API(Juso·VWorld·Kakao) |

**표시**

- 메시지 끝 괄호 = API 번호와 티켓. API 번호(A·B)는 [FE-BE API 명세](../api/notice-analysis-api.md)의 번호다. 주소는 실제 코드대로 `/api`를 붙여 적는다.
- `FE 미연결`: backend에는 있는데 앱이 아직 부르지 않는 것.
- **입력 버전 +1**: `member.input_version`이 오르는 지점. 판정 재사용 키에 들어가므로, 오르면 다음 02 판정 때 새로 판정한다. 값이 실제로 바뀌지 않으면 오르지 않는다(`MemberInputVersionService`). 오르는 곳은 다음과 같다.
  - 온보딩 단계 저장, 내 정보 수정, 추가 질문의 공통 답, 세대원 추가·수정·삭제
  - 신청 기록 등록·수정은 **종료 기록일 때만**, 종료 기록 삭제
  - 신청 상태 변경, 제출 기록·취소(행이 실제로 생기거나 지워질 때)
  - 공고 전용 답은 올리지 않는다. 판정 요청 본문이 바뀌어 그 공고만 다시 판정된다.

---

## ⓐ 공고 1건 관통

### ⓐ-1 배치: 수집 → 추출 → 저장

```mermaid
sequenceDiagram
    autonumber
    participant BE as backend
    participant API as ai-api
    participant W as ai-worker
    participant DB as DB (housing)
    participant S3
    participant EXT as 외부

    Note over BE: NoticeBatchScheduler 매일 05:00 KST, slot_key DAILY:날짜<br/>기본 꺼짐 (NOTICE_BATCH_SCHEDULER_ENABLED, -390)
    BE->>API: POST /internal/batches {kind DAILY, slot_key} (-294)
    API->>DB: create_batch_job_if_idle
    alt 새 배치
        API-->>BE: 202 QUEUED
    else 같은 slot_key가 이미 있음
        API-->>BE: 200 기존 배치
    else 다른 배치가 대기·실행 중
        API-->>BE: 409 BUSY
    else DB 연결 실패
        API-->>BE: 503 (최대 3번 시도, 놓친 시각은 다시 부르지 않음)
    end

    Note over W: 시작할 때 끊긴 RUNNING 배치를 FAILED로 닫음 (-391)
    loop 30초마다
        W->>DB: start_next_batch_job (FOR UPDATE SKIP LOCKED, RUNNING)
    end

    W->>EXT: LH·SH·GH 최근 14일 목록, 기관마다 최대 5건 상세·첨부 (-279·-295·-296)
    Note over W,DB: 이미 저장한 공고·상품 미분류 공고는 거름, 정정·취소 처리,<br/>GH는 같은 글 첨부 재확인, 수집 시도는 collect_attempt에 기록
    W->>S3: 원본 raw/, HTML snapshot/
    W->>S3: HWP·HWPX를 PDF로 바꿔 converted/ (-523·-531, 실패하면 원본 사용)
    W->>EXT: Upstage 파싱 (parsed/ 캐시가 있으면 생략)
    W->>EXT: LLM 추출. GMS 또는 Claude Message Batch (-515)
    Note over W,EXT: 서버 배치는 세 기관 공고를 회차마다 Batch 하나로 묶음 (-529)<br/>응답은 S3 llm/에 기록해 같은 요청을 다시 과금하지 않음

    loop 공고 버전마다
        W->>W: 묶음별 추출 결과 검증, 공고 단위 마무리
        alt 저장 가능
            W->>DB: save_notice_revision 한 트랜잭션
            Note over W,DB: 공고·버전·차수·문서·추출 객체 INSERT, evidence_link<br/>→ link_recruitment_unit_regions → (공개 가능 상태면) activate_notice_revision<br/>→ change_summary → notice.current_notice_version_id
            W->>EXT: 단지 주소 좌표 (Juso·VWorld·Kakao)
            W->>DB: notice_complex 저장 (-505)
            W->>S3: runs/{notice_version_id}/{rule_revision}/report.json
        else 공고문 파싱 실패, 경로 붕괴 (-510)
            W->>DB: FAILED 차수 저장 (공개하지 않음, 이전 차수 유지)
        else Upstage·LLM 일시 오류, 크레딧 상한 초과
            Note over W: 저장하지 않고 DEFERRED, 다음 배치가 다시 (끝난 묶음은 llm/ 재사용)
        end
    end
    W->>DB: finish_batch_job (DONE 또는 FAILED, summary_json)
```

| 단계 | 호출 주체 | 읽기 / 쓰기 | 티켓 |
| --- | --- | --- | --- |
| 배치 시각·접수 | backend 스케줄러 → ai-api | 쓰기 `batch_job` | -390·-294 |
| 배치 가져가기·정리 | ai-worker | 읽기·쓰기 `batch_job` | -229·-391 |
| 수집 | ai-worker → LH·SH·GH | 쓰기 `collect_attempt`, S3 `raw/`·`snapshot/` | -279·-295·-296 |
| 변환·파싱·추출·검증 | ai-worker → Upstage·LLM | S3 `converted/`·`parsed/`·`llm/` | -229·-515·-523·-529 |
| 저장·공개 | ai-worker | 쓰기 공고 테이블·`recruitment_unit_region`·`notice_complex`, 함수 `link_recruitment_unit_regions`·`activate_notice_revision` | -228·-353·-505 |

- 400·401처럼 다시 보내도 같은 오류면 배치를 FAILED로 끝낸다. 배치 크레딧 상한은 기관별 몫으로 나눈다.
- ai-worker는 옛 버전·차수를 지우지 않는다.
- 입력 버전: 이 흐름은 회원 입력을 바꾸지 않는다.

### ⓐ-2 앱이 공고 상세(02)를 열 때: 판정

```mermaid
sequenceDiagram
    autonumber
    participant App as 앱
    participant BE as backend
    participant API as ai-api
    participant DB as DB (housing)

    App->>BE: GET /api/me/notices/{noticeId}/assessment (A1)
    BE->>DB: 공고 현재 버전, 회원 input_version, 재사용할 판정 기록
    alt 재사용할 기록 있음
        BE-->>App: 200 JUDGED
    else 없음
        BE-->>App: 404 ASSESSMENT_NOT_FOUND
        App->>BE: POST /api/me/notices/{noticeId}/assessment (A2)
        BE->>DB: member.profile_completed_at, member_profile_* 4개 표, member_profile_fact_history,<br/>종료된 신청 기록, notice_specific_response (내 신청 구분, 공고 전용 답)
        alt 프로필 미완료
            BE-->>App: 200 NOT_EVALUATED (판정 API를 부르지 않음)
        else 판정할 수 있음
            BE->>DB: assessment_record를 재사용 키로 찾기
            Note over BE,DB: 재사용 키 = 회원 · input_version · 공고 버전 · rule_revision · schema_version<br/>· 엔진 버전 · 판정 요청 본문 해시. uses_apply_date면 오늘 기록만 (ReuseKeyCalculator)
            alt 재사용 가능
                BE-->>App: 200 JUDGED
            else 새로 판정
                BE->>API: POST /internal/judgments
                API->>DB: 공개된 차수의 공고 묶음 읽기 (ai_api 계정)
                API-->>BE: JUDGED / NOT_SUPPORTED / NOT_READY / ERROR
                alt JUDGED
                    BE->>DB: INSERT assessment_record
                    BE-->>App: 200 JUDGED (경로별 결과, 공고 대표 결과)
                else NOT_SUPPORTED
                    BE-->>App: 200 NOT_SUPPORTED
                else NOT_READY, 최신 차수가 분석 중
                    BE-->>App: 200 UPDATING, retryAfterSeconds 30 (+ PREVIOUS 기록)
                else NOT_READY, 최신 차수가 FAILED
                    BE-->>App: 200 FAILED ANALYSIS_FAILED (+ PREVIOUS 기록)
                else ERROR, 연결 실패, 시간 초과
                    BE-->>App: 200 FAILED REQUEST_FAILED (이전 기록 없음)
                end
            end
        end
    end
    opt 경로 세부
        App->>BE: GET /api/me/assessments/{assessmentId}/conditions · ranking · evidences (A3·A4·A7)
    end
```

| 단계 | 호출 주체 | 읽기 / 쓰기 | 티켓 |
| --- | --- | --- | --- |
| 기존 판정 조회(A1) | 앱 → backend | 읽기 `notice`·`member`·`assessment_record` | -355 |
| 판정 입력 모으기(A2) | backend | 읽기 `member_profile_basic`·`member_profile_extra`·`member_profile_checklist`·`member_household_person`·`member_profile_fact_history`·`housing_application_record`·`notice_specific_response` | -281·-402·-309·-578 |
| 재사용 조건 확인(SYS-10) | backend | 읽기 `assessment_record` | -236 |
| 판정 실행(SYS-08) | backend → ai-api | ai-api가 읽기 공고 테이블·`supply_type_mapping` | -273·-274·-276 |
| 판정 기록 저장(SYS-09) | backend | 쓰기 `assessment_record`(JUDGED만) | -236 |

- `noticeId`는 `notice.service_notice_id`다. backend가 `current_notice_version_id`로 공고 버전을 고른다.
- 이전 결과(PREVIOUS)는 같은 회원 · 같은 공고(버전 무관) · **지금 input_version**의 가장 최근 기록이다. 내 정보를 바꾼 뒤에는 예전 결과를 보이지 않는다(-574).
- 프로필 시점별 값(`person.fact_history`, -578·-624)은 값이 두 번 이상 바뀐 칸만 싣는다. 설정 `JUDGMENT_SEND_FACT_HISTORY`(기본 꺼짐)를 켰을 때만 보내고, 이력 자체는 꺼져 있어도 쌓인다.
- 판정은 입력 버전을 올리지 않는다. 내 신청 구분 지정(A6 `PUT .../my-track`)도 올리지 않고, 요청 본문이 바뀌어 그 공고만 다시 판정된다.

---

## ⓑ 신청 기록 등록 (07-3)

```mermaid
sequenceDiagram
    autonumber
    participant App as 앱
    participant BE as backend
    participant DB as DB (housing)

    alt 07-3에서 시작
        App->>BE: GET /api/me/housing-applications/notice-search?q= (B8, -406)
        BE->>DB: notice 제목·모든 버전 제목·기관명·지역명(recruitment_unit_region, region) 부분 일치
        BE-->>App: 공고 후보 (마감·취소 포함, 공고일 최신순, 공고마다 recordedCount)
    else 02에서 진입 (FE 미연결)
        Note over App: noticeId로 공고 고정, ②부터
    end

    alt 공고를 찾음
        App->>BE: GET /api/me/notices/{noticeId}/housing-application-form (B9, -241)
        BE->>DB: housing_application_category · supply_allocation · assessment_rule · notice_schedule<br/>(현재 버전, 공개 차수), 내 신청 구분, 재사용할 판정 기록
        BE-->>App: tracks, 칸별 추천값, 선정순위 선택지, statusFlow
        Note over App: statusFlow로 상태 선택지를 펼침 (종료 사유 3개, 모름 포함)
        App->>BE: POST /api/me/housing-applications (B10, -207·-310)
        Note over App,BE: noticeId · answers(신청자 유형·공급구분·선정순위) · status · terminationReason
        BE->>DB: INSERT housing_application_record (registration_kind LINKED, 현재 버전·apply_track_id는 서버가 정함)
        opt terminationReason이 있음 (종료 기록)
            BE->>DB: member.input_version +1
            Note over BE,DB: 입력 버전 +1. 종료 기록만 판정 입력(신청 이력)이 된다
        end
        BE-->>App: 201 기록
    else 검색 실패 → 직접 입력
        App->>BE: POST /api/me/housing-applications/manual (B11, -207)
        Note over App,BE: name · status 필수, agency · url · terminationReason 선택
        BE->>DB: INSERT housing_application_record (registration_kind MANUAL, manual_notice_name)
        opt 종료 기록
            BE->>DB: member.input_version +1
        end
        BE-->>App: 201 기록
    end
    Note over BE: 등록할 때 판정·중복 대조를 돌리지 않는다. 볼 때 다시 계산한다
```

| 단계 | 호출 주체 | 읽기 / 쓰기 | 티켓 |
| --- | --- | --- | --- |
| ① 공고 검색(B8) | 앱 → backend | 읽기 `notice`·`notice_version`·`recruitment_unit`·`recruitment_unit_region`·`region`·`housing_application_record` | -406 |
| ②·③ 입력 정보(B9) | 앱 → backend | 읽기 `housing_application_category`·`supply_allocation`·`assessment_rule`·`notice_schedule`·`assessment_record` | -241 |
| ④ 등록(B10·B11) | 앱 → backend | 쓰기 `housing_application_record`, 종료 기록이면 `member.input_version` | -207·-310 |

- 멱등 키는 없다. 같은 공고에 여러 번 등록하는 것을 허용한다.
- 등록 뒤 수정(B12·B13)은 종료 기록일 때만, 삭제(B7)는 종료 기록만 가능하고 입력 버전을 올린다(-242).

---

## ⓒ 서류 체크 (07-6·10)

```mermaid
sequenceDiagram
    autonumber
    participant App as 앱
    participant BE as backend
    participant DB as DB (housing)

    App->>BE: GET /api/me/housing-applications/{applicationId}/documents (B20, -187·-210)
    BE->>DB: housing_application_record 상태, notice_schedule (공고 절차)
    BE->>BE: 서류 단계 = 신청 상태 × 공고 절차 (DocumentStageFinder)
    BE->>DB: document_requirement (공개 차수, 내 신청 구분) · preparation_item · member_household_person
    Note over BE: 필요 여부는 추출의 서류 묶음 requirement_group으로 정한다 (-638)<br/>COMMON · ELIGIBILITY · POST_SELECTION = 모두 냄, 그 밖 = 해당자만. 판정 기록은 읽지 않는다<br/>단 대상자가 정해진 자격 증빙은 내 유형일 때만 모두 냄 (-680)<br/>신청 기록에 신청 구분이 없으면 trackNeeded 표시
    BE-->>App: currentStage · nextStage · 출처별 묶음 · 서류마다 필요 여부·체크 값
    App->>BE: GET .../document-progress (B22, -382)
    BE-->>App: prepared/total, 출처별 수, 그 단계 제출 마감

    App->>App: 체크를 먼저 화면에 반영
    App->>BE: PUT .../document-checks (B16, -253·-378)
    Note over App,BE: requirementId · stage · targetKey(SELF, PERSON, HOUSEHOLD) · state · issuedOn
    alt 종료 기록, 지금 단계 아님, 제출한 단계
        BE-->>App: 409 APPLICATION_CLOSED / DOCUMENT_STAGE_NOT_CURRENT / DOCUMENT_STAGE_SUBMITTED
        App->>App: 체크를 되돌리고 안내
    else 저장 가능
        BE->>DB: 다른 차수 행 is_current 내림, preparation_item UPSERT (DB 트리거가 제출 단계를 한 번 더 막음)
        alt 저장 성공
            BE-->>App: 200 항목 + warnings (발급일 경고)
            App->>BE: B20 · B22 · B17 다시 조회
        else 저장 실패
            BE-->>App: 오류
            App->>App: 체크를 되돌리고 안내
        end
    end

    opt 07-6 '제출했어요'
        App->>BE: PUT .../submissions/{stage} (B5, -186) — 취소는 DELETE (B6)
        BE->>DB: INSERT 또는 DELETE document_submission_fact (단계 APPLY · REVIEW · CONTRACT)
        opt 행이 실제로 생기거나 지워짐
            BE->>DB: member.input_version +1
            Note over BE,DB: 입력 버전 +1. 제출한 단계의 체크는 읽기 전용
        end
        BE-->>App: 200
    end
```

| 단계 | 호출 주체 | 읽기 / 쓰기 | 티켓 |
| --- | --- | --- | --- |
| 서류 단계 산출 | backend | 읽기 `housing_application_record`·`notice_schedule` | -187 |
| 필요 여부(required_if) | backend | 읽기 `document_requirement`의 `requirement_group` | -187·-638·-680 |
| 체크 상태 병합 | backend | 읽기 `document_requirement`·`preparation_item` | -210·-378 |
| 진행률(B22) | 앱 → backend | 읽기 B20과 같은 대상 | -382 |
| 체크 저장(B16) | 앱 → backend | 쓰기 `preparation_item` | -253·-378 |
| 제출 기록(B5·B6) | 앱 → backend | 쓰기 `document_submission_fact`, `member.input_version` | -186 |

- 체크 저장은 입력 버전을 올리지 않는다(판정 입력이 아님).
- 재분석으로 서류 요건 id가 바뀌어도 `natural_key`로 체크를 다시 붙인다(-378).
- 서류 준비(체크)와 실제 제출은 별개다. 실제 제출은 `document_submission_fact`만 기준으로 한다.

---

## ⓓ 중복신청 대조

**판정하지 않고, 저장하지 않는다.** 볼 때마다 내 기록과 공고 제한 조항을 대조한다(-188 규칙, `RestrictionMatchService`).

```mermaid
sequenceDiagram
    autonumber
    participant App as 앱
    participant BE as backend
    participant DB as DB (housing)

    App->>BE: GET /api/me/notices/{noticeId}/multiple-application-notices (B14, -377·-333)
    BE->>DB: 내 housing_application_record — LINKED · 진행 중 · 종료 사유 없음
    BE->>DB: 기존 공고의 공개 차수 multiple_housing_applications_restriction · 근거 조항,<br/>document_submission_fact (REVIEW), notice_schedule, 새 공고의 공급유형
    BE->>BE: 대상 공고 판단 (조항이 없거나 추출 실패면 안내 없음)
    BE->>BE: 문형 계산 — DOC_SUBMITTED · RESERVE_HOLD × label · wording
    Note over BE: label: CURRENT_RESTRICTION · FUTURE_IMPACT · STATUS_CHECK<br/>날짜가 지났는데 상태 그대로면 끄지 않고 RESULT_CHECK<br/>이 공고에 이미 진행 중 기록이 있으면 ALREADY_APPLIED_MAY_NOT_COUNT (-555)
    BE-->>App: count, items (라벨 · 문장 틀 값 · 근거 조항)

    App->>BE: PUT /api/me/housing-applications/{applicationId}/status (B4, -186)
    BE->>DB: UPDATE housing_application_record (상태, 종료면 is_completed와 사유)
    opt 값이 실제로 바뀜
        BE->>DB: member.input_version +1
        Note over BE,DB: 입력 버전 +1. 저장할 때 대조하지 않는다
    end
    BE-->>App: 200

    App->>BE: 홈 카드 GET /api/me/home/applications (B1) · 신청 기록 카드 B15 · 02 B14
    BE->>BE: 새 상태로 다시 대조 (위와 같은 계산 + 기록 간 대조)
    Note over BE: 기록 간 대조: 예비 지위 교체 (-312), 입주 시 대기명부 제외 (-380), 문형 표시 (-555)
    BE-->>App: 바뀐 안내 (예: 미선정 → 안내 사라짐)
```

| 단계 | 호출 주체 | 읽기 / 쓰기 | 티켓 |
| --- | --- | --- | --- |
| 대조 대상 고르기 | backend | 읽기 `housing_application_record` | -188·-376·-377·-333 |
| 제출·날짜 확인 | backend | 읽기 `document_submission_fact`·`notice_schedule` | -188 |
| 제한 조항 대조 | backend | 읽기 `multiple_housing_applications_restriction`·`notice_revision`·`supply_type_mapping`·`housing_application_category`·`evidence_link`·`source_evidence` | -188 |
| 상태 변경(B4) | 앱 → backend | 쓰기 `housing_application_record`, `member.input_version` | -186 |

- 문장은 `label`·`wording` 코드마다 앱에 고정한 틀에 값만 채운다. LLM을 쓰지 않는다. backend는 안내를 자르지 않고 전부 준다.
- 중복 안내는 자격 판정 결과와 합치지 않는다.
- 날짜가 지난 진행 중 기록은 홈에서 상태를 묻는다(B18·B19, -313·-589). 답에 따라 B4나 B5로 저장하고, 날짜만으로 상태를 바꾸지 않는다.

---

## 열린 질문

1. **02 → 신청 기록 등록이 FE에서 연결되지 않았다**: 등록 화면은 `noticeId`가 있으면 공고를 고정하지만, 02에서 그 주소로 여는 곳이 없다.
2. **[-188 계약 문서](../api/S15P31A303-188-duplicate-application-contract.md)가 코드보다 뒤처졌다**: "HTTP 엔드포인트가 아니다"라고 적혀 있고, 기록 간 대조(-312·-380)와 -555 문형이 없다.
3. **서류 재확인 표시**: `preparation_item.needs_reconfirmation` 칼럼은 있지만 공고 정정에 따른 재확인 처리는 아직 없다(-378 범위 밖).
