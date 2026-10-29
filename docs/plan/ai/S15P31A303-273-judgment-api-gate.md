# S15P31A303-273 — 판정 API 라우트·걸러내기·실패 처리 구현

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-273
- 브랜치: `feat/S15P31A303-273-judgment-api-gate` (`origin/develop` d1f3b1e, -272 머지 뒤에서 땄다)
- 완료 기준:
  - [ ] 상세·묶음 API가 -183 예시 요청에 계약대로 응답
  - [ ] 응답 상태 4종(JUDGED·NOT_SUPPORTED·NOT_READY·ERROR)과 503·시간 상한 테스트 통과
  - [ ] 모르는 스키마 버전이 NEEDS_REVIEW(UNSUPPORTED)로 나오는 테스트 통과
  - [ ] 리뷰와 develop Merge (사람이 한다)

## 왜 필요한가

-272로 엔진 `judge()`는 생겼지만 Java가 부를 HTTP 입구가 없다. 판정 미지원·규칙 미공개·모르는 스키마 버전을 엔진 앞에서 걸러야 하고(-270 D17, 3절 0단계), 과부하·느린 계산·예외를 -249에서 정한 대로 돌려줘야 Java(-176·-274)가 실패 처리를 만들 수 있다. DB 로더(-276) 전까지는 샘플 추출 JSON으로 `NoticeBundle`을 만든다.

## 할 일 — 파일 단위

**엔진 (`ai/src/oinkoink_ai/judgment/`)**

- `gate.py` (새 파일): 0단계 걸러내기. 순서는 ① `judgment_enabled` false → `NOT_SUPPORTED` ② `has_published_revision` false → `NOT_READY` ③ `schema_version`이 `SCHEMA_VERSION`(1.2)이 아님 → status `JUDGED`, 경로마다 `NEEDS_REVIEW`·main_reason `UNSUPPORTED`, 조건·물을 칸 비움, 공고 대표 `NEEDS_REVIEW`(D17). 통과하면 `None`을 돌려 엔진이 계속 계산한다.
- `engine.py`: `judge()` 맨 앞에서 `gate.py`를 부른다. `NoticeBundle`은 아래 Q1대로 고친다. 머리말의 "0단계(-273) 아직 없다"를 지운다. 묶음 한 건 요약(`DetailResponse` → `BatchItem`)과 묶음 요청 → 상세 요청 변환을 여기 둔다.
- `contract.py`: `BatchRequest.items`에 `max_length=100`(-183 R7). 100건 넘으면 422.
- `__init__.py`: 새 공개 이름 추가.
- `bundle.py` (구현 중 추가): `gate.py`와 `engine.py`가 함께 읽어 서로 import하지 않게 `NoticeBundle`·`NoticeHead`를 여기로 옮겼다. 아는 버전 추출 결과로는 `NoticeBundle.create(extraction)`으로 만든다.

**API (`ai/src/oinkoink_ai/api/`, `main.py`, `core/`)**

- `api/judgments.py` (새 파일): `POST /internal/judgments`(상세), `POST /internal/judgments/batch`(묶음).
  - 공고 버전마다 번들을 찾고 → `judge()` → 묶음이면 `BatchItem`으로 요약. 공고 하나의 예상하지 못한 예외는 그 공고만 `ERROR`(묶음은 나머지 계속, 상세는 `{"status": "ERROR"}`).
  - 과부하: 동시에 계산 중인 요청 수가 상한(`JUDGMENT_MAX_CONCURRENCY`)이면 기다리지 않고 바로 **503**.
  - 시간 상한: 상세 1.5초·묶음 3초(-249 D1, 설정값). 계산은 스레드에서 돌리고 상한이 지나면 Q2대로 응답한다. 묶음은 공고 사이마다 멈춤 표시를 확인해 남은 공고를 계산하지 않는다. 상세는 공고 한 건이라 중간에 끊지 못하고 끝난 결과를 버린다.
  - 로그: `request_id`·공고 수·상태별 건수·소요 시간·예외 클래스 이름만. 사람 스냅샷 값과 예외 메시지는 남기지 않는다(core/README, 예외 메시지에 입력값이 섞일 수 있어서).
- `api/bundles.py` (새 파일): -276 전까지 쓰는 샘플 번들 로더 `find_sample_bundle(notice_version_id) -> NoticeBundle | None`. `JUDGMENT_SAMPLE_DIR` 폴더의 `bundles.json`(공고 버전 id → 샘플 파일·`judgment_enabled`·`has_published_revision`)을 읽는다. 폴더가 설정되지 않았거나 목록에 없으면 `None` → Q3. 라우트는 FastAPI 의존성으로 받아서 테스트와 -276이 갈아 끼운다.
- `main.py`: 라우터 등록.
- `core/config.py`, `ai/.env.example`: `JUDGMENT_SAMPLE_DIR`, `JUDGMENT_DETAIL_TIMEOUT_SECONDS`(1.5), `JUDGMENT_BATCH_TIMEOUT_SECONDS`(3.0), `JUDGMENT_MAX_CONCURRENCY`(Q4).

**문서 (결정 82 이전 문구 정리)**

- `store/README.md`, `schema/README.md`, `schema/expr.py` 머리말, `schema/models.py` 74행 주석: "backend 엔진"·"BE 엔진" → Python 판정 엔진(`judgment/`). `schema/`는 재현 담당이라 주석·문서 문구만 바꾸고 모델은 건드리지 않는다.
- `api/README.md`: 판정 API 라우트·상태·실패 처리 요약, 담당 "미정" → 지영(-273).
- (구현 중 조정) `validate/README.md`의 같은 문구는 develop에 먼저 머지된 -227이 고쳐 두어 빼고, 같은 문구가 남은 `tests/fixtures/extraction_samples/README.md`와 `ai/README.md`의 "`/health`만 있다"를 더했다.

**테스트·fixture (`ai/tests/`)**

- `tests/fixtures/judgment_api/`: -183 예시 요청 4개(지영 PoC `j183_contract/examples/`)를 그대로 들이고, 기대값은 지금 계약에서도 그대로인 칸(status, `notice`, 경로별 result·best_scope_unit·rank, 묶음 `tracks_summary`)만 옮긴다. 예시 응답 원본은 C1(`purpose`) 이전 모양이라 계약 모델을 통과하지 못해 통째로 들이지 않는다. `bundles.json`: NV-M08-1 판정 개방·공개, NV-SH428-1 공개 규칙 없음, NV-YJ26-1 판정 미지원(예시 03·04의 기대 상태와 같다). 샘플 파일은 `extraction_samples/`를 가리킨다.
- `tests/judgment/test_gate.py`: 걸러내기 3갈래와 순서, 모르는 스키마 버전이 JUDGED + 경로마다 NEEDS_REVIEW(UNSUPPORTED)이고 계약 모델을 통과.
- `tests/api/test_judgments.py`: -183 예시 4개(상세 01·02·03, 묶음 04), 상태 4종(ERROR는 예외를 던지는 가짜 로더·엔진), 묶음 101건 422, 503(상한을 미리 채워 둠), 시간 상한(느린 가짜 로더 + 작은 상한), 로그에 사람 값(예: `birth_date` 값)이 없음.

## 검증 — 단계 → 확인 방법

- 최신 반영 → `git fetch origin`, `git rebase origin/develop`
- 로컬 검사 → `ai/`에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest` (CI `ai` 잡과 같은 묶음인지 구현 때 `.gitlab-ci.yml`에서 확인)
- -183 예시 → 위 API 테스트가 예시 요청을 보내 기대 칸과 같고 응답이 `DetailResponse`·`BatchResponse` 모델을 통과
- 기존 정답 12건 → `tests/judgment/test_engine.py`가 그대로 통과(걸러내기가 정상 공고를 막지 않음)
- 응답 시간 → 예시 01 상세·04 묶음의 소요 시간을 한 번 재서 결과 문서에 적는다(-249 D1 "엔진이 생기면 다시 본다"). p95 측정·부하 시험은 하지 않는다

## 하지 않을 것

- DB 로더(-276). 샘플 로더는 같은 `NoticeBundle` 모양만 맞춘다
- ai-api 배포(infra/deploy). 티켓 참고대로 따로 필요하다는 점만 결과 문서에 남긴다
- 가점·서류(-275), Java 호출 쪽(-274·-176), -53 에러 코드 연결
- 인증·내부망 제한(배포·인프라에서 다룬다), 스키마 모델 변경

## 열린 질문

- **Q1 모르는 스키마 버전 공고의 `NoticeBundle` 모양**: 스키마 모델이 `schema_version: Literal["1.2"]`라 모르는 버전은 `ExtractionResult`로 읽히지도 않는다. 그래도 D17 응답에는 경로 id·`rule_revision`·공고 버전 id가 필요하다. **추천**: `NoticeBundle`에 공고 머리 정보 `NoticeHead`(notice_version_id·rule_revision·schema_version·apply_track_ids)를 두고 `extraction`은 아는 버전일 때만 채운다(`ExtractionResult | None`). -276 로더는 버전과 상관없이 공고 버전 행·경로 id만 먼저 읽으면 된다. 다른 안: 재현에게 모델의 `schema_version`을 `str`로 풀어 달라고 하기(스키마 담당 변경이라 비추천)
- **Q2 시간 상한을 넘었을 때 응답**: Java는 같은 시간에 이미 timeout으로 끊고 재시도하지 않는다(-249 D2). 그래서 응답 모양보다 계산을 멈추는 게 핵심이다. **추천**: HTTP **504**, 본문 없음. 묶음 일부만 돌려주지 않는다(Java가 받지 못한다). 503으로 주면 Java가 재시도해 부하가 두 배가 된다
- **Q3 번들을 못 찾은 공고 버전**: **추천**: `NOT_READY`(그 버전에 공개된 규칙 없음과 같게 본다). 404로 하면 묶음에서 공고 하나 때문에 전체가 실패한다
- **Q4 동시 계산 상한 기본값**: **추천**: 4. 판정은 CPU 계산이고 서버 사양이 정해지지 않았다. 배포 때 설정값으로 바꾼다

<!-- 작성 후 사용자에게 링크와 결정을 제시하고 멈춘다.
실제 확인 전에는 확인 완료로 기록하지 않는다. -->
