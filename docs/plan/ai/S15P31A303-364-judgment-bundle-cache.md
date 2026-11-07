# S15P31A303-364 — 판정 API 번들 읽기 줄여 묶음 100건 시간 초과 해결

## 티켓·완료 기준

- 티켓: [S15P31A303-364](https://ssafy.atlassian.net/browse/S15P31A303-364)
- 브랜치: `fix/S15P31A303-364-judgment-bundle-cache`
- 완료 기준:
  - [ ] 판정용 번들 읽기가 조항·문서를 읽지 않고, 판정 응답은 전체 읽기와 같다(테스트)
  - [ ] 같은 공개 차수를 다시 읽을 때 캐시를 쓰고, 새 차수 공개나 같은 판본 재저장 뒤에는 새 값을 읽는다(테스트)
  - [ ] `judgment_enabled`·공개 여부는 캐시하지 않고 요청마다 읽는다(테스트)
  - [ ] 평가 공고 크기 100건 묶음의 전후 시간을 재서 결과 문서에 적는다. 김제 국민임대·SH 행복주택이 3번 모두 200
  - [ ] ai-api 메모리 상한(512m, 워커 2개) 안에서 캐시 크기를 정한 근거를 결과 문서에 적는다
  - [ ] 리뷰와 develop 머지

## 왜 필요한가

판정 묶음 API(`/internal/judgments/batch`)는 항목마다 `store/bundle_store.find_notice_bundle`을 부르고, 그 안에서 `get_extraction_result`가 공고 버전의 추출 결과 전체를 DB에서 다시 읽는다. 조항(`source_evidence`)·문서까지 다 읽어서, 실제 공고 크기로 100건을 보내면 시간 상한(3초)을 넘겨 504가 난다(로컬 측정: 김제 국민임대 3번 중 2번, SH 행복주택 3번 모두). 판정 계산은 0.07~0.31초이고 나머지는 읽기다.

지금 개발 서버는 공개 공고가 14건이라 묶음도 14건 이하이고, ai-api 로그에 시간 초과는 없다. 다만 -503·-307로 SH·GH 공고가 늘고 BE는 100건씩 끊어 보내므로(`JudgmentClient.BATCH_LIMIT`) 공고가 늘면 터진다. 시간 상한 값은 바꾸지 않는다.

## 결정

### D1. 판정용 읽기는 조항·문서를 읽지 않는다

- 판정 엔진(`judgment/`)은 `ExtractionResult.clause`·`document`를 읽지 않는다(코드 확인: 근거는 각 객체의 `source_clause_ids`로만 낸다). 두 칸은 모델 기본값이 빈 목록이라 비워도 모델이 만들어진다.
- `get_extraction_result`에 키워드 인자 `with_sources: bool = True`를 더한다. `False`면 `DOCUMENT_SPEC`·`CLAUSE_SPEC` 조회를 건너뛴다. 근거 연결(`evidence_link` → `source_clause_ids`)은 판정 응답에 나가므로 그대로 읽는다.
- 다른 호출(평가셋 추출 결과 받기, 저장 되읽기 시험)은 기본값이라 바뀌지 않는다.

### D2. 공개 차수 추출 결과를 ai-api 프로세스 안에 캐시한다

- 위치: `store/bundle_store.py`. 머리 조회(`judgment_enabled`·공개 여부·차수)는 지금처럼 요청마다 하고, 추출 결과만 캐시에서 꺼낸다(완료 기준 3).
- 키: `(공고 버전 id, rule_revision, 공고 버전 행 md5, 공고의 현재 버전, 차수 공개 시각)`. 머리 조회에 `md5(v::text)`·`n.current_notice_version_id`·`r.published_at`을 더해 읽는다(구현 중 바꿈: 처음에는 행 xmin을 쓰려 했으나 같은 트랜잭션 안의 UPDATE는 xmin이 그대로라 행 내용 md5로 바꿨다).
  - 새 차수 공개: `notice_version.rule_revision`이 바뀌어 키가 달라진다.
  - 같은 판본 재저장: `notice_version` 행을 UPDATE하므로 행 md5가 바뀐다.
  - 공개한 차수의 추출 행은 덮어쓰지 않는다(DDL 주석). 그래서 머리 행만 보면 된다.
- 크기: 프로세스마다 항목 수 상한을 둔 LRU. 상한은 측정으로 정한다(아래 D3).
- 묶음 판정은 계산 스레드에서 돌므로(`asyncio.to_thread`) 캐시는 `threading.Lock`으로 감싼다. 캐시한 `ExtractionResult`를 여러 요청이 같이 읽으므로, `judge()`가 받은 추출 결과를 바꾸지 않는지 시험으로 확인한다(두 번 판정 전후 덤프가 같다).
- 샘플 출처(`SampleBundleStore`)는 이미 읽은 번들을 담아 두므로 그대로 둔다.

### D3. 캐시 상한 근거

- 개발 서버 `docker stats`(11/07): ai-api 135MiB / 512MiB(워커 2개). 남는 몫은 약 370MiB다.
- 실제 공고 추출 결과 하나의 메모리(`tracemalloc`): SH 행복주택(규칙 93) 2.1MiB, 김제 국민임대(규칙 10) 0.42MiB. 워커당 캐시가 SH 크기로 다 차도 64MiB 남짓이 되게 **32개**로 한다(32 × 2.1 ≈ 67MiB, 워커 2개 ≈ 134MiB → 135 + 134 ≈ 270MiB < 512MiB). 지금 공개 공고는 14건이라 모두 담긴다.

### D4. 옛 칸 이름 변환을 번들당 한 번만 한다 (구현 중 추가, 11/07 재현 결정)

- 측정해 보니 SH 행복주택은 캐시를 써도 100건이 504였다. 판정 계산이 항목당 약 40ms이고, 그중 약 18ms가 `judge()` 안의 옛 칸 이름 변환(`replace_legacy_rule_fields`, -414 D1)이 추출 결과 전체를 훑는 시간이다.
- 변환을 `judge()`에서 빼서 번들을 만드는 곳(DB 로더 `find_notice_bundle`·샘플 로더·`NoticeBundle.create`)에서 한 번 한다. DB 로더는 바꾼 결과를 캐시에 담는다. 판정 결과는 같아서 엔진 버전은 올리지 않는다(182 정답 그대로 통과).

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/store/notice_store.py`: `get_extraction_result(..., with_sources=True)`
- `ai/src/oinkoink_ai/store/bundle_store.py`: 머리 조회에 캐시 키 칸, LRU 캐시(`ExtractionCache`), 판정용 읽기(`with_sources=False`)와 옛 이름 변환
- `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`: 캐시 항목 수 `JUDGMENT_BUNDLE_CACHE_SIZE`(기본 32). 0이면 캐시를 끈다
- `ai/src/oinkoink_ai/api/bundles.py`: 프로세스당 캐시 하나를 DB 로더에 넘기기, 샘플 로더에서 옛 이름 변환
- `ai/src/oinkoink_ai/judgment/engine.py`·`bundle.py`·`legacy_fields.py`: 옛 이름 변환을 `judge()`에서 `NoticeBundle.create`로(D4)
- `ai/tests/store/`·`ai/tests/api/test_judgments_db.py`: 아래 시험
- `ai/src/oinkoink_ai/store/README.md`, `ai/src/oinkoink_ai/api/README.md`: 캐시 설명
- `docs/result/ai/S15P31A303-364-judgment-bundle-cache.md`: 결과 문서(측정 전후, 상한 근거)

## 검증 — 단계 → 확인 방법

- 판정용 읽기 → DB 시험: 제주 샘플을 저장하고 `with_sources=False`로 읽으면 조항·문서가 비고, 그 번들로 판정한 응답이 전체 읽기 번들의 응답과 같다
- 캐시 → DB 시험: 같은 공고 두 번째 읽기는 `get_extraction_result`를 부르지 않는다. 새 차수를 공개하거나 같은 판본을 다시 저장한 뒤에는 다시 읽는다
- 캐시하지 않는 값 → DB 시험: 캐시가 찬 뒤 `judgment_enabled`를 끄면 다음 요청이 바로 판정 미지원으로 답한다
- 캐시 공유 → `judge()` 전후 추출 결과 덤프가 같다(정답 케이스 전부)
- 시간 → 개발 DB에서 김제 국민임대·SH 행복주택 공개 차수 추출 결과를 받아(읽기만, `ai/eval/README.md` 방식) 로컬 테스트 DB에 저장하고, 100건 묶음을 바꾸기 전·후 각 3번 잰다. 캐시를 끈 채(조항·문서만 건너뛴 경우)도 재서 첫 요청 비용을 적는다
- AI 전체 검사 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`, `TEST_DATABASE_URL=… uv run pytest -m db`

## 하지 않을 것

- 시간 상한(`judgment_batch_timeout_seconds` 3초) 바꾸기
- 묶음 안 항목을 여러 연결로 나눠 읽기, 미리 캐시 채우기
- 프로세스 밖 캐시(Redis 등)
- BE 쪽 묶음 크기 바꾸기

## 열린 질문

- 없음
