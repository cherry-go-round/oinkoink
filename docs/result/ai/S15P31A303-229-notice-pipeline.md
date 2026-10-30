# S15P31A303-229 — 공고 1건 처리 실행 (제주 청년매입 파싱 → 저장)

## 1. 머리말

- 티켓: [S15P31A303-229](https://ssafy.atlassian.net/browse/S15P31A303-229) (SP 1 → 3)
- 브랜치: `feat/S15P31A303-229-notice-pipeline` (develop `aaaa652`, 228 머지 뒤)
- 계획서: [S15P31A303-229-notice-pipeline.md](../../plan/ai/S15P31A303-229-notice-pipeline.md)
- 한 줄 요약:
  - 파싱 → P2c → 묶기 → 추출 → 검증 → P6b → 저장을 공고 1건으로 잇는 `worker/pipeline.py`를 만들었다.
  - ai-worker 진입점 `python -m oinkoink_ai.worker`(serve·run-local)도 만들었다.
  - 제주 청년매입 1건을 실제 Upstage·GMS로 돌렸다. 결과는 COMPLETE, 규칙 25개, 실제 GMS **5,701 크레딧**·Upstage **$0.38**이었다.
  - 그 결과로 찾은 비효율을 줄여 같은 공고의 추출 대상을 7묶음에서 5묶음으로 줄였다(추정 −35%).

## 2. 구조

| 경로 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/pipeline.py` (새 파일) | `run_notice(NoticeSource, PipelineDeps)`, `NoticeSource`·`SourceFile`(수집 결과 모양), 실패 처리(FAILED 차수 / DEFERRED), 처리 기록 `runs/…/report.json`·`runs/…/llm/{묶음}.json` |
| `ai/src/oinkoink_ai/worker/__main__.py`·`__init__.py` (새 파일) | `serve`(시작 검사·대기 배치 가져가기·종료 신호), `run-local MANIFEST`(로컬 파일, 실제 Upstage·GMS) |
| `ai/src/oinkoink_ai/extract/notice_prep.py` (새 파일) | P2c: 공고일, 신청 경로(계층 × 공급구분 / 제목 대상 낱말), 모집 구분·모집단위 각 1개 |
| `ai/src/oinkoink_ai/validate/notice_finish.py` (새 파일) | P6b: 경로 맞추기, 같은 규칙·세대범위·값참조표 합치기와 충돌, natural_key 중복 |
| `ai/src/oinkoink_ai/extract/rules.py` | GMS 일시 오류 재시도(tenacity), 타임아웃은 다시 안 보냄, 재추출 오류 시 1차 결과 보존, 경로 목록 입력, 출력 원본 기록 |
| `ai/src/oinkoink_ai/extract/prompts.py` | 지시 `229-v1`(아래 3절) |
| `ai/src/oinkoink_ai/extract/bundles.py` | 안내 묶음 올림 좁히기(신청·자격 문형만, 동의서·서식 제외, 절차 문장 제외) |
| `ai/src/oinkoink_ai/extract/convert.py` | 가점·감점 규칙의 배점 항목(P34)을 topic_code에서 채움 |
| `ai/src/oinkoink_ai/validate/finalize.py` | 같은 규칙 합치기를 공용 함수(`merge_same_rules`)로, 뜻 비교에 본인확인 질문 |
| `ai/src/oinkoink_ai/parse/document.py` | HWP·HWPX 원본을 그대로 Upstage에(나누지 않음) |
| `ai/src/oinkoink_ai/store/object_store.py` | `FileObjectStore`(run-local용 로컬 폴더) |
| `ai/src/oinkoink_ai/schema/models.py` | P34 "ADD_POINTS·SUBTRACT_POINTS면 points_item 필수" 검사 켬 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `GMS_RETRY_ATTEMPTS`(3), `GMS_NOTICE_CREDIT_LIMIT`(2만), `WORKER_POLL_SECONDS`(30), ai-api 환경 변수 주석 |
| `.gitignore` | `.local-store/`·`.local-runs/` |
| 테스트 | 새 파일 `tests/worker/test_pipeline.py`·`test_main.py`·`tests/extract/test_notice_prep.py`·`tests/validate/test_notice_finish.py`, 고친 파일 `test_rules.py`·`test_bundles.py`. DB 픽스처를 `tests/conftest.py`로 옮김 |
| `ai/tests/fixtures/extraction_samples/jeju-youth-purchase.json` | 가점 규칙 9개에 `points_item`·`points_item_label`(1회용 스크립트, 줄 추가만) |
| README | `worker/`(전면), `extract/`·`validate/`·`parse/`(새 파일·바뀐 동작) |

## 3. 코드

### 공고 1건 처리 (`run_notice`)
- **순서:**
  1. 원본 → S3 `raw/{content_hash}.{확장자}`
  2. 파싱. S3에 같은 응답이 있으면 다시 부르지 않는다.
  3. P2c
  4. 묶기
  5. 추출 대상 묶음마다 추출 + 묶음 검증. 다음 묶음 전에 크레딧 상한을 본다.
  6. P6b
  7. `ExtractionResult` 조립 → `save_notice_revision`(228)
  8. 처리 기록
- **입력 `NoticeSource`:** 수집기(279)가 넘길 모양이다. `run-local`은 목록 파일(JSON)로 같은 모양을 만든다.
- **외부 의존 주입:** 파싱·LLM·저장을 `PipelineDeps`로 받는다. 테스트는 기록된 Upstage 응답과 GMS 출력을 재생한다(크레딧 0).
- **실패 처리:**

  | 경우 | 처리 |
  | --- | --- |
  | 공고문 파싱 실패 | 문서만 든 FAILED 차수 저장. 공개하지 않아 이전 차수가 그대로 |
  | 다른 문서 파싱 실패 | 그 문서만 빼고 계속 |
  | Upstage·GMS 일시 오류(재시도 뒤에도) | DEFERRED, 저장 안 함 |
  | 크레딧 상한 초과 | DEFERRED, 남은 묶음을 부르지 않음 |
  | 400·401 등 | 그대로 올림 |
  | DB 오류 | 트랜잭션 전체 되돌림(228) |

### P2c·P6b
- **P2c 공고일:**
  - "모집공고일·공고일" 문형과 일정표 "모집공고" 행에서 뽑는다. "(…수정)" 날짜는 쓰지 않는다.
  - 없으면 첫 쪽의 날짜만 있는 줄을 쓰고, 그것도 없으면 게시일 + NEEDS_REVIEW다. 날짜가 둘 이상이어도 NEEDS_REVIEW다.
- **P2c 경로:**
  - 제목의 "○○ 계층" × 일반·우선공급이다.
  - 계층이 없는 공고는 공고 제목의 대상 낱말(청년·대학생·신혼부부·고령자 …)로 1개를 만든다.
  - 사전에 없는 계층은 OTHER + 원문 표기다. 모집 구분·모집단위는 공고 전체 1개다(공급 개요표 나누기는 230).
- **P6b ① 경로 맞추기:**
  - 경로가 1개면 모두 그 경로다. 여럿이면 경로 키 → 원문 낱말 순으로 맞추고, 못 맞추면 UNRESOLVED(SCHEMA_INVALID)다.
  - natural_key를 `경로 키|적용단위|stage|topic`으로 다시 만든다. UNSUPPORTED 규칙처럼 모양이 다른 키는 앞에 경로 키만 붙인다.
- **P6b ② 합치기:**
  - 묶음끼리 같은 natural_key이면 뜻이 같을 때 합치고, 다르면 `CG-N-…` 충돌 표시다.
  - topic만 다른 같은 규칙도 합친다. 충돌 규칙과 UNSUPPORTED 규칙은 제외다.
  - 내용이 같은 세대범위·값참조표는 하나로 합치고, 규칙의 참조(household_scope_id, 조건식의 scope·lookup)를 고친다.
- **P6b ⑤:** 내용이 다른데 키가 같은 세대범위·값참조표는 내용 해시 8자를 붙인다.

### 지시 개정(229-v1)과 추출 호출
- **지시문:**
  - topic_code 값 목록을 주고, 순위·단계를 topic에 붙이지 않게 했다(226의 `INCOME_R2`/`INCOME_RANK2` 갈림).
  - 산정방법·기준 설명 절은 다른 절이 정한 순위 규칙을 다시 만들지 않게 했다(B06).
  - "미만·초과"는 between이 아니라 cmp로 쓰고 경계를 ±1 하지 않게 했다(B07).
  - 입력 끝에 P2c 경로 목록을 넣고, 경로 키를 쓰게 했다.
- **P34:** LLM 출력 칸을 늘리지 않았다(GMS 문법 크기 한도). 변환이 topic_code에서 점수 단계 `_1·_2·_3`을 떼어 배점 항목을 만들고, 이름은 원문 요약이다.
- **재시도:**
  - 429·5xx·연결 오류는 `GMS_RETRY_ATTEMPTS`번까지 지수 대기로 다시 보낸다.
  - 타임아웃은 GMS가 처리 중일 수 있어 다시 보내지 않는다(PoC 154 중복 과금).
  - 재추출 호출이 오류면 1차 결과를 쓴다(`retry_error`).
- **안내 묶음 올림 좁히기(두 번):**
  1. 금지 문형을 낱말("불가"·"제외"·"중복")에서 문형("신청 불가·중복신청·당첨 취소·부적격·○○에서 제외")으로 바꾸고 동의서·서식 절은 뺐다. 제주 대상 12묶음 → 7묶음.
  2. 1차 실행 뒤, 금지 문형이 있어도 제출·통보·서류·동의 절차 문장이면 세지 않게 했다. 7묶음 → 5묶음.
- **HWP·HWPX:** 표시 PDF 변환 도구가 정해지기 전이라 원본을 직접 파싱한다. 근거 쪽은 Upstage가 그린 쪽이다.

### 진입점 `serve`
- **시작 검사:** GMS·Upstage·POSTGRES_PASSWORD·AWS 키·S3_BUCKET 중 빈 것이 있으면 코드 2로 끝난다. DB에 붙지 못하면 코드 1이다.
- **도는 동안:**
  - 30초마다 `start_next_batch_job`을 본다. 수집기(279) 전이라 "처리할 공고 없음"으로 DONE 처리한다.
  - 실행 중의 DB 오류는 기록하고 계속 돈다. SIGTERM을 받으면 지금 배치를 마치고 나간다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest` | 415개 통과, 17개 건너뜀(DB 테스트). 226 제주 기록 재생으로 `run_notice` 끝까지, 실패 경우(공고문 파싱 실패·Q&A만 실패·GMS 일시 오류·크레딧 상한), P2c·P6b 단위, GMS 재시도·1차 보존, 절차 문장 올림 제외, 진입점 시작 검사·목록 파일 |
| `TEST_DATABASE_URL=… uv run pytest -m db` (postgres:18.6, 포트 15432, rebase 뒤 158 권한 마이그레이션 포함) | 18개 통과(228 store 15 + 공고 1건 처리 저장과 "실패한 재처리는 이전 차수 유지" + 진입점이 대기 배치를 DONE으로 + **ai_worker 계정 권한**: `SET ROLE ai_worker`로 저장·공개·재추출·되읽기·배치 가져가기·끝내기·수집시도가 되고, 배치 넣기·회원 테이블 읽기는 거절) |
| `uv run ruff check .` / `ruff format --check .` / `compileall -q src` / `schema.export` | 통과. JSON Schema 바뀐 것 없음(P34 검사는 model_validator) |
| **제주 실제 실행** `run-local`(10/30 12:49~12:54, 지시 229-v1, 안내 묶음 1차 좁히기까지) | 아래 표 |
| GMS 프롬프트 캐싱 확인(Haiku로 같은 지시문 6회) | 매번 `cache_creation_input_tokens 6030`, `cache_read 0`. 캐시를 만들지만 읽지 못한다 → 쓰지 않음. 37 크레딧 |

**제주 실제 실행 결과**
- **결과:** COMPLETE. 문서 2개(공고문 29쪽, Q&A HWPX 9쪽), 조항 629개, 경로 `YOUTH|GENERAL|DEFAULT` 1개, 공고일 2026-10-02 CONFIRMED, 규칙 25개(UNRESOLVED 0).
- **비용:** 7묶음 모두 1차 시도에 통과해 재추출이 없었다.

  | | 추정 | 실제(콘솔 사용량 차이) |
  | --- | ---: | ---: |
  | GMS | 5,515 | **5,701**(68,889 → 74,590) |
  | Upstage | 38쪽 | **$0.38**($4.04 → $4.42) |

- **묶음별(추정 크레딧 / 규칙 수):** B01 464/1, B04 972/13, B06 580/0, B07 860/10, B15 651/2, B18 883/0, B19 1,105/0
- **226과 비교한 개정 효과:**
  - B07 "12회 이상 24회 미만"이 `>= 12 그리고 < 24`가 됐다. 226의 UNRESOLVED 2개가 PASSED다.
  - topic_code에 순위가 붙지 않는다.
  - B06은 순위 규칙을 다시 뽑지 않았다(0개).
  - 가점 규칙에 배점 항목이 채워졌다.
- **비용 구조:**
  - 매 호출 반복되는 지시문·출력 형식(호출당 약 8~9천 토큰)이 약 45%다.
  - 규칙 0개 묶음(B18·B19)이 약 35%다. 2차 좁히기로 이 둘은 빠진다. 같은 기록 기준이면 약 3,700 크레딧이다(추정, 다시 돌리지 않음).
- **이 실행에서 찾아 고친 P6b 문제(실제 출력으로 다시 확인하지는 않음, 단위 테스트로 확인):**
  - 세대범위 키 경로 중복
  - 질문이 다른 본인확인 규칙 합침(B01 `CONTRACT_HISTORY` + B15 `OTHER_REGISTRY`)
  - 같은 소득·자산 기준표가 6개로 남음

- **생략·실행 불가 항목과 이유:**
  - 2차 실제 실행(절감 실측, 고친 P6b 확인, 지시 229-v1 fixture 다시 받기)은 하지 않았다. 230에서 데이터 객체를 넣으면 지시가 다시 바뀌어 fixture를 또 받아야 하므로 230으로 넘긴다(10/30 재현 결정).
  - 그래서 GMS 출력 fixture는 아직 226-v1 기록이다. 테스트는 재생이라 지시 버전과 무관하게 돈다.
  - 개발 서버 DB 적재도 하지 않았다(실행 결과는 로컬 `shim/`에만 있다).
  - CI와 같은 Docker 검사는 이번에 돌리지 않았다(228에서 같은 의존성으로 통과).
- **최신 기준 브랜치 반영 여부:** develop `fe557f1`(158 DB 계정·권한, 236, 280, 276 판정 DB 로더 머지 포함)로 rebase했다. 276이 DB 테스트 픽스처를 같은 모양으로 `tests/conftest.py`에 먼저 옮겨, conftest·`test_notice_store_db.py` 머리말 충돌은 develop 쪽을 쓰고 worker/ 언급만 더했다. `.env.example`의 ai-api 주석은 276에 맞춰 고쳤다. rebase 뒤 전체 테스트 415개·DB 테스트 29개(276 포함)·ruff·format을 다시 돌려 통과했다. 158의 ai_worker 권한표가 저장 코드가 쓰는 권한과 같은지 확인했고, 위 권한 테스트를 더한 뒤 전체 검사·DB 테스트를 다시 돌렸다.

## 5. 남은 것·위험

- **미충족 완료 기준:**
  - [ ] "제주 청년매입 1건의 조항·규칙·근거가 DB에 있다": 로컬 실행·로컬 DB 테스트까지만 했다. 개발 서버 DB에는 230의 최종 실행 결과로 넣는다(방법: S3 `runs/` + 서버에서 저장 명령, 또는 서버에서 run 실행. 실제 S3·서버 작업이라 그때 확인을 받는다).
  - [ ] "BE에 데이터 위치 공유": 위와 함께.
  - [x] "단계 하나가 실패하면 이전 버전을 유지한다": FAILED 차수 미공개, DEFERRED 미저장, 저장 트랜잭션(DB 테스트 포함)
  - [ ] "리뷰와 대상 브랜치 Merge": MR 전
- **남은 작업·위험:**
  - **230:**
    - 데이터 객체·선정방식·공고 행동·중복 제한 추출과 P6b ③④⑥⑦
    - 모집단위·주택 나누기
    - 상품 3개 실행
    - fixture 다시 받기
    - 더 줄일 비용과 정확도 확인: B06을 참조로만 넣기, effort low, 지시문 줄이기
  - **배치 티켓(새로 만들 것):** ai-api `POST /internal/batches`, 실제 배치 흐름(수집 → 공고별 처리, 스레드 2~4개), 배치·월 크레딧 총량, 처리 대상 상품 한정
  - **크레딧 총량:** 공고당 실제 약 5,700(좁히기 뒤 추정 3,700)이다. 100만 한도로 약 175~270건이다. 상품마다 묶음 수가 달라 230에서 다시 잰다.
  - **HWP 근거 쪽:** 직접 파싱한 HWP·HWPX의 쪽은 Upstage 기준이라, 표시 PDF 변환이 생기면 근거 쪽이 다를 수 있다.
  - **P2c 사전:** 제주(단일 경로)만 실제 공고로 확인했다. 계층이 있는 SH·LH 공고는 단위 테스트만 했다.
  - **처리 대상 묶음 안의 비효율:** B15(기타 유의사항, 651)는 금지 문장 2개로 올라와 규칙 2개다.
- **전달 상태:** 사용자 승인 후 커밋했다(feat·test·docs 3개, develop `fe557f1` 위). 승인 후 push해 develop 대상 MR을 만든다. 머지되면 ai-worker가 새 진입점으로 배포되므로, 서버 `ai-worker.env`(158 이후 `POSTGRES_USER=ai_worker`와 그 비밀번호 포함)를 가은님께 확인받은 뒤 사람이 머지한다. 실행 결과(추출 결과·처리 기록·Upstage 파싱 응답)는 `shim/2026-10-30/jeju-run/`(Git 밖)에 있다. 이 실행의 GMS 출력 원본은 기록 기능을 넣기 전이라 남지 않았다.
