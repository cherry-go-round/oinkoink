# S15P31A303-273 — 판정 API 라우트·걸러내기·실패 처리 구현

## 1. 머리말

- 티켓: [S15P31A303-273](https://ssafy.atlassian.net/browse/S15P31A303-273)
- 브랜치: `feat/S15P31A303-273-judgment-api-gate`
- 계획서: [S15P31A303-273-judgment-api-gate.md](../../plan/ai/S15P31A303-273-judgment-api-gate.md)
- 한 줄 요약: ai-api에 판정 API 두 개(상세 `POST /internal/judgments`, 묶음 `POST /internal/judgments/batch`)를 열었다. 0단계 걸러내기(`judgment/gate.py`)를 엔진 맨 앞에 붙였고, -249에서 정한 실패 처리(503·시간 상한·ERROR)를 구현했다. DB 로더(-276) 전까지는 샘플 추출 JSON으로 번들을 만든다.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/bundle.py` (새) | `NoticeBundle`(engine.py에서 옮김)·`NoticeHead`(공고 머리 정보). `NoticeBundle.create(extraction)` |
| `ai/src/oinkoink_ai/judgment/gate.py` (새) | `find_gate_response()`: NOT_SUPPORTED → NOT_READY → 모르는 스키마 버전 순서로 거른다 |
| `ai/src/oinkoink_ai/judgment/engine.py` | `judge()` 맨 앞에서 걸러내기. 묶음 도우미 `create_detail_request()`·`build_batch_item()` |
| `ai/src/oinkoink_ai/judgment/contract.py` | `BatchRequest.items` 최대 100건(183 R7) |
| `ai/src/oinkoink_ai/api/judgments.py` (새) | 라우트 두 개, 동시 계산 상한(`JudgmentLimiter`), 시간 상한, 로그 |
| `ai/src/oinkoink_ai/api/bundles.py` (새) | 샘플 번들 로더 `SampleBundleStore`, 의존성 `get_bundle_finder` |
| `ai/src/oinkoink_ai/main.py` | 판정 라우터 등록 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `JUDGMENT_SAMPLE_DIR`·`JUDGMENT_DETAIL_TIMEOUT_SECONDS`(1.5)·`JUDGMENT_BATCH_TIMEOUT_SECONDS`(3.0)·`JUDGMENT_MAX_CONCURRENCY`(4) |
| `ai/tests/fixtures/judgment_api/` (새) | -183 예시 요청 4개, 기대값 4개, 샘플 번들 목록 `bundles.json`, README |
| `ai/tests/judgment/test_gate.py`, `ai/tests/api/test_judgments.py` (새) | 걸러내기 6건, API 14건 |
| `ai/tests/judgment/test_engine.py` | `NoticeBundle(extraction)` → `NoticeBundle.create(extraction)` |
| README·머리말 문구 | `ai/README.md`, `api/README.md`, `store/README.md`, `schema/README.md`, `schema/expr.py`·`schema/models.py` 주석, `tests/fixtures/extraction_samples/README.md` |

## 3. 코드

**걸러내기와 번들 모양(계획서 Q1)**

- 스키마 모델이 `schema_version: Literal["1.2"]`라 모르는 버전 공고는 `ExtractionResult`로 읽히지 않는다. 그래서 `NoticeBundle`에 버전과 상관없이 읽는 `NoticeHead`(공고 버전 id·rule_revision·schema_version·경로 id)를 두고, `extraction`은 아는 버전일 때만 채운다. -276 로더는 공고 버전 행과 경로 id를 먼저 읽고, 아는 버전이면 나머지를 읽으면 된다.
- 모르는 버전이면 D17대로 status `JUDGED`를 낸다. 경로마다 `NEEDS_REVIEW`·대표 사유 `UNSUPPORTED`이고, 조건·물을 칸·기준일은 비운다. 경로 식별은 `NEED_NOTICE_CHECK`, 공고 대표는 내 신청 경로(없으면 공고 순서 첫 경로), n/m은 모집단위를 읽지 못해 0/0이다.
- 걸러내기는 `gate.py`, 버전 상수 `ENGINE_VERSION`은 `engine.py`에 있다. 두 파일이 서로 import하지 않도록 `NoticeBundle`을 `bundle.py`로 옮기고 엔진 버전은 인자로 넘긴다.
- 판정 미지원은 규칙 미공개보다 먼저 본다. 둘 다 해당하면 NOT_SUPPORTED다.

**라우트와 실패 처리**

- 공고 1건 계산(`_judge_notice`)에서 예상하지 못한 예외가 나면 그 공고만 `ERROR`다. 상세는 200 `{"status": "ERROR"}`이고, 묶음은 나머지 공고를 계속 계산한다. 번들을 못 찾으면 `NOT_READY`다(Q3). 샘플 폴더를 정하지 않아도 모든 공고가 NOT_READY다.
- 과부하는 `threading.BoundedSemaphore`로 막는다. 자리가 없으면 기다리지 않고 바로 503이다. 자리는 계산 스레드가 끝날 때 돌려준다. 그래서 시간 상한으로 먼저 응답한 요청도 스레드가 끝날 때까지는 자리를 차지한다.
- 시간 상한(Q2): 계산은 `asyncio.to_thread`로 돌리고, `asyncio.wait_for`가 상한을 넘으면 멈춤 표시를 세우고 바로 504를 돌려준다(본문 없음). 묶음은 공고 사이마다 멈춤 표시를 보고 남은 공고를 계산하지 않는다. 상세는 공고 한 건이라 중간에 끊지 못하고, 끝난 결과는 버린다. 503이 아니라 504를 쓰는 까닭은 Java가 503에만 재시도하기 때문이다(-249 D2).
- 묶음 흐름(공고마다 상세 요청으로 바꾸기 → `judge` → 요약)은 설계 4절의 엔진 `judge_batch` 대신 API 층에 두었다. 공고 하나의 예외를 그 공고만 ERROR로 바꾸는 일과 시간 상한에서 멈추는 일이 API 층 몫이라서다. 변환·요약 함수만 엔진에 있다.
- 로그에는 request_id·공고 버전 id·상태별 건수·소요 시간·예외 클래스 이름만 남긴다. 예외 메시지에는 입력값이 섞일 수 있어 남기지 않는다.

**샘플 번들 로더**

- `JUDGMENT_SAMPLE_DIR/bundles.json`이 공고 버전 id → 샘플 파일·`judgment_enabled`·`has_published_revision`을 적는다. 읽은 번들은 폴더별 저장소에 담아 두고 다시 읽지 않는다. 라우트는 `get_bundle_finder` 의존성으로 받으니 -276은 이 의존성만 바꾸면 된다.
- 테스트용 `bundles.json`은 -183 예시 03·04의 기대 상태에 맞췄다. NV-M08-1은 판정 개방·공개, NV-SH428-1은 규칙 미공개, NV-YJ26-1은 판정 미지원이다. 실제 매핑표 값이 아니다.

**-183 예시**

- 요청 4개는 PoC(`j183_contract/examples/`, 10/27) 그대로 들였다. 응답 원본은 -272 계약 변경(C1 `purpose` 등) 이전 모양이라 지금 모델을 통과하지 못한다. 그래서 지금도 같은 칸만 기대값으로 옮겼다. 상세는 `status`·`notice`·경로별 result·best_scope_unit·rank, 묶음은 공고마다 status·notice·tracks_summary다. 응답 전체는 계약 모델(`DetailResponse`·`BatchResponse`)로 검사한다.
- 예시 02(부모 소득 입력 후 RANK 2, 근거 R-M08-09)도 엔진이 손으로 쓴 값과 같게 냈다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .` (`ai/`) | 통과 |
| `uv run ruff format --check .` | 통과(99 files already formatted) |
| `uv run python -m compileall -q src` (CI `ai-build`와 같음) | 통과 |
| `uv run pytest` | 357 passed. 새 테스트 20건 포함, 기존 182 정답 12건(`test_engine.py`) 그대로 통과 |
| 완료 기준 ① -183 예시 | `test_detail_examples_follow_contract`(01·02), `test_not_supported_example`(03), `test_batch_example_follows_contract`(04) 통과 |
| 완료 기준 ② 상태 4종·503·시간 상한 | JUDGED(예시 01·02), NOT_SUPPORTED(03), NOT_READY(목록에 없음·샘플 폴더 없음·예시 04), ERROR(상세·묶음, 묶음 일부만 ERROR), 묶음 101건 422, 503(상세·묶음), 504(상세·묶음, 상한에서 1초 안에 응답, 묶음은 첫 공고 뒤 계산하지 않음) 통과 |
| 완료 기준 ③ 모르는 스키마 버전 | `test_gate.py`(경로마다 NEEDS_REVIEW·UNSUPPORTED, 공고 대표, 판정 미지원이 먼저), API `test_unknown_schema_version_is_needs_review`(schema_version "9.9" 샘플을 로더가 읽어 JUDGED) 통과 |
| 로그 | `test_logs_have_no_person_values`: 예외 메시지에 넣은 생년월일·소득 값이 로그에 없고 상태·예외 클래스 이름만 있음 |
| 응답 시간 한 번 재기(저장소 밖 임시 스크립트, TestClient, 지영 PC, 각 20회) | 상세 예시 01 중앙값 5.2ms(최대 8.7ms), 묶음 예시 04(3건) 5.0ms, 묶음 제주 공고 100건 609.6ms(최대 658.5ms). 목표(상세 p95 0.5초·묶음 1초, 183 R6) 안이다. 서버 사양·부하 시험이 아니다 |

- 생략·실행 불가 항목과 이유: Java에서 실제로 부르는 연동 확인은 하지 못했다. ai-api가 개발 서버에 배포되지 않았고(infra/deploy에 ai-api 없음), Java 호출 쪽(-274·-176)도 아직 없다.
- 최신 기준 브랜치 반영 여부: 검사 전 `git fetch origin`으로 develop에 -227이 들어온 것을 확인했다. 브랜치에 커밋이 없어 `git merge --ff-only origin/develop`(37a6a48)로 반영한 뒤 위 검사를 다시 돌렸다. 겹친 파일 `validate/README.md`는 -227이 같은 문구를 먼저 고쳐 두어 이 브랜치의 변경을 뺐다. 커밋 뒤 MR 직전에 `git rebase origin/develop`을 다시 한다.

## 5. 남은 것·위험

- 미충족 완료 기준
  - 리뷰와 develop Merge: 사람이 한다
- 남은 작업·위험
  - 개발 서버에서 Java가 부르려면 ai-api 배포가 따로 필요하다(티켓 참고, 10/29 현재 infra/deploy에 ai-api 없음). 배포 때 `JUDGMENT_MAX_CONCURRENCY`를 서버 CPU에 맞춘다(Q4 기본 4는 임시)
  - 상세는 시간 상한에서 계산을 끊지 못하고 결과만 버린다. 그동안 동시 계산 자리를 차지한다. 공고 한 건이 수 ms라 지금은 문제가 없지만, 가점(-275)·큰 공고로 한 건이 길어지면 엔진 안에 멈춤 확인을 넣어야 한다
  - 묶음 100건이 600ms대다. 같은 공고를 100번 계산한 값이고 실제 목록은 공고마다 다르다. -276 로더가 DB를 읽는 시간은 들어 있지 않다
  - 504·503·ERROR의 Java 쪽 처리(-249 D2·D4)와 -53 에러 코드 연결은 Java 티켓 몫이다. 이 API는 504를 새로 쓰니 석호에게 알린다(-249에는 "timeout"으로만 적혀 있다)
  - `NoticeBundle`이 `head`·`extraction`(선택)·두 플래그 모양으로 바뀌었다. -276 로더는 이 모양으로 만든다
  - `bundles.json`의 판정 개방·공개 값은 테스트용이다. 실제 값은 매핑표·규칙 차수(-276)에서 온다
- 전달 상태: 커밋 4개(구현 1, 문서 3), push 후 develop 대상 MR을 올렸다. 판정 계약(`judgment/contract.py`, 공용 코드)의 묶음 100건 제한이 Java DTO와 겹쳐 담당자 확인 후 사람이 머지한다
