# S15P31A303-364 — 판정 API 번들 읽기 줄여 묶음 100건 시간 초과 해결

## 1. 머리말

- 티켓: [S15P31A303-364](https://ssafy.atlassian.net/browse/S15P31A303-364)
- 브랜치: `fix/S15P31A303-364-judgment-bundle-cache`
- 계획서: [S15P31A303-364-judgment-bundle-cache.md](../../plan/ai/S15P31A303-364-judgment-bundle-cache.md)
- 한 줄 요약: 판정용 번들 읽기에서 조항·문서를 빼고, 공개 차수 추출 결과를 프로세스 안에 캐시하고, 옛 칸 이름 변환을 번들당 한 번만 하게 했다. 실제 공고 크기 100건 묶음이 김제 국민임대 0.2초, SH 행복주택 2.5~2.8초로 3초 안에 들어왔다(바꾸기 전에는 둘 다 504).

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/store/notice_store.py` | `get_extraction_result(..., with_sources=True)`. `False`면 문서·조항을 읽지 않는다 |
| `ai/src/oinkoink_ai/store/bundle_store.py` | `ExtractionCache`(잠금 LRU), 머리 조회에 캐시 키 칸, 판정용 읽기와 옛 이름 변환 뒤 캐시에 담기 |
| `ai/src/oinkoink_ai/api/bundles.py` | 프로세스당 캐시 하나(`get_extraction_cache`)를 DB 로더에 넘김, 샘플 로더에서 옛 이름 변환 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `bundle.py`, `legacy_fields.py` | 옛 이름 변환을 `judge()`에서 `NoticeBundle.create`로 옮김 |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example` | `JUDGMENT_BUNDLE_CACHE_SIZE`(기본 32, 0이면 끔) |
| `ai/tests/store/test_bundle_cache.py` | 캐시 단위 시험(DB 없음) |
| `ai/tests/store/test_bundle_store_db.py` | 판정용 읽기·캐시 DB 시험 |
| `ai/tests/judgment/test_engine.py` | `judge()`가 추출 결과를 바꾸지 않는 시험(정답 케이스 전부) |
| `ai/src/oinkoink_ai/store/README.md`, `ai/src/oinkoink_ai/api/README.md` | 설명 |

## 3. 코드

### 판정용 읽기

판정 엔진(`judgment/`)은 `ExtractionResult.clause`·`document`를 읽지 않는다. 근거는 각 객체의 `source_clause_ids`로만 내고, 그건 `evidence_link`에서 읽으므로 그대로 둔다. 두 칸은 모델 기본값이 빈 목록이라 비워도 된다. 다른 호출(평가셋 추출 결과 받기, 저장 되읽기)은 기본값이라 바뀌지 않는다.

### 캐시

- `find_notice_bundle(conn, id, cache)`에 캐시를 넘길 때만 쓴다. 기존 호출(인자 없음)은 그대로다. 판정 API는 `api/bundles.py`가 워커 프로세스마다 하나를 만들어 넘긴다.
- 키는 `(공고 버전 id, 차수, md5(notice_version 행), notice.current_notice_version_id, 차수 공개 시각)`이다.
  - 새 차수가 공개되면 `notice_version.rule_revision`이 바뀌어 다시 읽는다.
  - 같은 판본을 다시 처리하면 `notice_version` 행이 UPDATE되어 md5가 바뀐다. 실패한 차수만 저장해 현재 차수가 그대로여도 게시 상태 등이 바뀌면 다시 읽는다.
  - 공개한 차수의 추출 행은 덮어쓰지 않으므로(DDL) 머리 행만 보면 된다.
  - 처음에는 행 xmin을 쓰려 했다. 그런데 같은 트랜잭션 안의 UPDATE는 xmin이 그대로라 행 내용의 md5로 바꿨다.
- 머리 조회(`judgment_enabled`·공개 여부·차수·경로 id)는 지금처럼 요청마다 한다. 판정을 닫으면 다음 요청에 바로 반영된다.
- 묶음 판정은 계산 스레드에서 도므로 `threading.Lock`으로 감쌌다. 캐시한 추출 결과 하나를 여러 요청이 같이 읽는다. 그래서 정답 케이스 전부에서 `judge()`가 받은 추출 결과를 바꾸지 않는지 시험으로 확인했다.

### 옛 칸 이름 변환을 번들당 한 번 (계획서 D4)

SH 행복주택은 캐시를 써도 100건이 504였다. 항목 하나 판정이 약 40ms였고, 프로파일을 보니 그중 약 18ms가 `judge()` 안의 `replace_legacy_rule_fields`가 추출 결과 전체를 훑는 시간이었다. 이 변환을 번들을 만드는 곳(DB 로더·샘플 로더·`NoticeBundle.create`)으로 옮겼다. DB 로더는 바꾼 결과를 캐시에 담는다. 항목당 판정이 약 23ms가 됐다. 판정 결과는 같아서 엔진 버전은 0.6.5 그대로다(182 정답 통과). 변환은 두 번 해도 결과가 같다(이미 카탈로그 이름인 칸은 바꾸지 않는다).

### 캐시 상한 근거

| 항목 | 값 |
| --- | --- |
| 개발 서버 ai-api 메모리(11/07 `docker stats`) | 135MiB / 512MiB, 워커 2개 |
| 추출 결과 하나(`tracemalloc`, 판정용 읽기) | SH 행복주택(규칙 93) 2.1MiB, 김제 국민임대(규칙 10) 0.42MiB |
| 상한 | 워커당 32개. SH 크기로 다 차도 32 × 2.1 ≈ 67MiB, 워커 2개 ≈ 134MiB → 합 약 270MiB < 512MiB |

지금 공개 공고는 14건이라 모두 담긴다. 공고가 늘면 오래 안 쓴 것부터 빠진다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과(204 files already formatted) |
| `cd ai && uv run python -m compileall -q src` | 통과 |
| `cd ai && uv run pytest` | 1537 passed, 43 skipped |
| `TEST_DATABASE_URL=…(로컬 postgres:18.6) uv run pytest -m db` | 43 passed |

DB 시험으로 본 것:
- 판정용 읽기: 조항·문서가 비고, 나머지는 저장한 결과(옛 이름 변환 뒤)와 같다. 같은 요청의 판정 응답이 전체 읽기 번들의 응답과 같다.
- 캐시: 같은 공개 차수는 두 번째부터 DB를 읽지 않는다.
- 다시 읽기: 새 차수를 공개한 뒤, 그리고 같은 판본을 다시 처리한 뒤(실패 차수 저장으로 게시 상태만 바뀜)에는 다시 읽는다.
- 캐시하지 않는 값: 캐시가 찬 뒤 판정을 닫으면 바로 규칙을 내지 않는다.

### 100건 묶음 시간

- 입력: 개발 DB 공개 차수를 읽기만 해서 받았다(11/07, 서버 ai 이미지 `oinkoink-ai:4a2638fa`, `ai_api` 계정, 읽기 전용 트랜잭션). `NV-282-LH03-1`(김제 국민임대, 규칙 10·조항 538)과 `NV-SH428-1`(SH 행복주택, 규칙 93·조항 998)이다.
- 방법: 로컬 테스트 DB(Docker `postgres:18.6`)에 저장하고, `TestClient`로 `/internal/judgments/batch`에 같은 공고 100건을 3번씩 보냈다(시간 상한 3초). 측정 스크립트는 일회용이라 저장소에 넣지 않았다.
- 「바꾸기 전」은 조항·문서까지 읽고 캐시 없이, 판정마다 옛 이름을 바꾼 것과 같은 비용이다.

| 공고 | 바꾸기 전 | 조항·문서만 건너뜀(캐시 없음) | 바꾼 뒤(캐시·변환 한 번) |
| --- | --- | --- | --- |
| 김제 국민임대 | 3번씩 3회: (200·2.94초, 504, 504), (200·2.74~2.84초 ×3), (504 ×3) | 200·1.10~1.25초 ×6 | **200·0.20~0.22초 ×6** |
| SH 행복주택 | 504 ×6 | 504 ×6 | **200·2.49~2.76초 ×6** |

공고 하나를 처음 읽는 비용(5번 중 최소): 김제 전체 15~18ms → 판정용 6~9ms, SH 전체 95~98ms → 판정용 80~85ms. SH는 조항보다 규칙·값참조표 같은 객체가 많아 조항을 빼도 조금만 준다.

- 생략·실행 불가: 개발 서버에서는 시간을 재지 않았다(배포 전). 묶음 하나에 서로 다른 공고 100개를 보내는 경우도 공고가 부족해 재지 않았다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 4a2638f(499 머지)로 rebase했다. 충돌은 없었다. rebase 뒤 AI 검사(1543 passed, 43 skipped)와 `pytest -m db`(43 passed)를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop 머지
- SH 행복주택 100건은 2.5~2.8초라 3초 상한까지 여유가 0.2~0.5초뿐이다. 서버가 로컬보다 느리거나 경로가 더 많은 공고면 넘을 수 있다. 남은 시간 대부분은 판정 계산(항목당 약 23ms)이다.
- 캐시는 같은 공고를 다시 물을 때만 돕는다. BE 묶음은 서로 다른 공고들이라 처음 보는 공고는 「읽기 6~85ms + 변환(SH 약 18ms) + 판정 8~23ms」가 공고마다 든다. SH 크기 공고가 수십 개 쌓이면 첫 요청은 다시 3초에 닿을 수 있다. 지금은 공개 공고 14건이다.
- 옛 칸 이름 변환은 -461에서 지울 때 `NoticeBundle.create`·DB 로더·샘플 로더 세 곳의 호출을 함께 지운다.
