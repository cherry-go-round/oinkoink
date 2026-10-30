# S15P31A303-229 — 공고 1건 처리 실행 (제주 청년매입 파싱 → 저장)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-229 (SP 1 → 3으로 고침(10/30 재현), 4주차)
- 브랜치: `feat/S15P31A303-229-notice-pipeline` (develop `aaaa652`, 228 머지 뒤)
- 완료 기준(티켓 그대로):
  - [ ] 제주 청년매입 1건의 조항·규칙·근거가 DB에 있다
  - [ ] 단계 하나가 실패하면 이전 버전을 유지한다
  - [ ] BE에 데이터 위치 공유
  - [ ] 리뷰와 대상 브랜치 Merge
- 티켓 메모(10/29)도 이 티켓 범위다.
  - 실행 전 추출 지시 개정(topic_code 값 목록, B06 공통 기준 중복, 안내 묶음 올림 좁히기)
  - 개정 뒤 제주 1건을 실제 GMS로 돌려 fixture를 다시 받고, 공고당 크레딧을 실측한다
  - 배치 크레딧 상한, GMS 일시 오류 재시도, 재추출 실패 시 1차 결과 보존

## 왜 필요한가

단계별 모듈은 다 있다: 파싱 225, 추출 226, 검증 227, 저장 228. 하지만 이를 공고 1건으로 잇는 코드가 없다. 지금 상태로는 두 가지가 막혀 있다.

- **공고 단위 데이터가 비어 있다.** 추출은 묶음별 규칙·값참조표·세대범위만 낸다. 공고 버전·문서 객체, 공고일, 신청 경로 목록(P2c)이 없다. 그래서 규칙의 `apply_track_id`가 비어 있고, 이대로는 판정 엔진이 경로별 판정을 못 한다.
- **결과를 저장하는 흐름이 없다.** 묶음 사이 정리(P6b)와 저장으로 이어지는 흐름이 없어서, 실제 공고를 DB에 넣을 수 없다. BE의 02 화면 실제 판정과 지영님 276 DB 로더가 이 데이터를 기다린다.

가은님 배포(177)는 `python -m oinkoink_ai.worker` 진입점을 기다리고 있다. 지금은 진입점이 없어 "대기" 로그만 남긴다. 229에서 만든다고 가은님께 이미 답했다(10/30).

## 범위가 티켓보다 크다 (열린 질문 1)

티켓 본문·메모와 파이프라인 설계 ver1.3이 229에 둔 일을 모으면 아래와 같다. SP 1을 크게 넘는다.

| 묶음 | 내용 | 크기 |
| --- | --- | --- |
| ① 공고 1건 처리 흐름 | worker/ 서비스: 문서 → 파싱 → P2c → 묶기 → 추출 → 검증 → P6b → 저장, 단계 실패 처리, 처리 기록 | 큼 |
| ② P2c 최소 | 공고일 뽑기, 신청 경로 목록(제목 계층 × 공급구분 → applicant_type·supply_class), 모집 구분 1개, 모집단위 | 중간 |
| ③ P6b 최소 | 경로 맞추기, 같은 대상 규칙 합치기(topic_code 갈림 대비), natural_key 중복 최종 검사 | 중간 |
| ④ 추출 지시 개정 | topic_code 값 목록, B06 공통 기준 중복, 안내 묶음 올림 좁히기, "미만·초과는 cmp로", P34 배점 항목 칸 채우기와 "가점 규칙이면 필수" 검사 켜기, P2c 경로 목록을 지시 입력에 넣기 | 중간 |
| ⑤ 외부 호출 정책 | GMS 일시 오류 재시도 3회(SDK 재시도는 끈 채로 우리 코드에서), 재추출 실패 시 1차 결과 보존, 공고·배치 크레딧 상한 | 작음 |
| ⑥ 제주 실제 실행 | 실제 GMS·Upstage로 1회 실행(크레딧, 실행 전 확인), fixture 다시 받기, 크레딧 실측, 개발 서버 DB에 넣기, BE 공유 | 작음(+외부 확인) |
| ⑦ worker 진입점·배치 | `python -m oinkoink_ai.worker`(계속 떠 있으며 batch_job 가져가기), ai-api `POST /internal/batches` 트리거 | 중간 |

**결정(10/30 재현): A안, SP 3.** 229는 ①~⑥ + ⑦의 진입점 껍데기다. 트리거 API·실제 배치 흐름은 새 티켓으로 나눈다(SP 2~3).
- ⑦은 수집기(279)가 없으면 배치가 처리할 공고가 없다.
- 트리거 API 모양은 석호님 Spring 스케줄러와 맞춰야 한다.
- 단, 가은님 배포가 진입점을 찾으므로 ⑦의 진입점 껍데기는 229에 넣는다. 계속 떠 있으면서 batch_job을 가져가고, 수집기 전까지는 "처리할 공고 없음"으로 DONE 처리한다.

## 할 일 — 파일 단위 (A안 기준)

### 공고 1건 처리 (①⑤)
- `ai/src/oinkoink_ai/worker/pipeline.py`: `run_notice(source: NoticeSource, …) -> NoticeRunResult`
  - 입력 `NoticeSource`: 수집 결과 모양. 기관·게시글 키·제목·게시 URL·게시일, 문서 목록(종류·파일 형식·원본 URL·바이트 또는 S3 raw 키·기관 라벨). 279 수집기가 이 모양을 넘긴다.
  - 순서: `Document` 만들기(content_hash, `s3_key`) → `parse_document`(S3 재사용) → P2c → `build_bundles` → 추출 대상 묶음마다 `extract_rules` + 검증 → P6b → `ExtractionResult` 조립 → `save_notice_revision`
  - 실패 처리(설계 P7·실패 정책)
    - 파싱 실패 → 그 공고 FAILED 차수(`processing_failure_detail` = ENCRYPTED_PDF·CONVERSION_FAILED·PARSE_FAILED)
    - 추출 출력 없음 → 묶음 항목을 UNSUPPORTED 규칙으로 둔다. 공고 전체를 FAILED로 만들지 않는다.
    - 외부 오류(retryable)가 재시도 뒤에도 남으면 → 그 공고는 저장하지 않고 다음 배치로 넘긴다. 이전 버전·차수는 그대로다.
    - DB 오류 → 트랜잭션을 되돌린다(228).
  - 처리 기록(묶음·호출·검증 보고·크레딧)은 S3 `runs/{notice_version_id}/{rule_revision}/`에 둔다(설계 9절 임시안).
- `ai/src/oinkoink_ai/extract/rules.py`(⑤)
  - 429·5xx·타임아웃은 3회까지 다시 부른다(간격 늘림).
  - 재추출 호출이 실패하면 1차 결과를 버리지 않고, 1차 결과에 실패 표시를 붙여 돌려준다.
  - 호출 기록에 추정 크레딧을 이미 남기고 있으니, 공고 단위 상한을 넘으면 남은 묶음을 부르지 않고 그 공고를 다음 배치로 미룬다.
- `ai/src/oinkoink_ai/core/config.py`: `GMS_NOTICE_CREDIT_LIMIT`(공고당 상한, 기본 2만. 실측 뒤 다시 봄), `GMS_RETRY_ATTEMPTS`(기본 3)

### P2c·P6b (②③) — 설계 10.2 임시안대로 P2c는 extract/, P6b는 validate/
- `ai/src/oinkoink_ai/extract/notice_prep.py`(P2c)
  - 공고일: "모집공고일"·"공고일" 문형, 표지 날짜 줄, 일정표 공고 행. 못 뽑으면 게시일 + NEEDS_REVIEW.
  - 경로 목록: 제목 계층(예: "3-1. 대학생 계층") × 공급구분 → `ApplyTrack`(applicant_type·supply_class 코드, criteria_group DEFAULT). 코드로 못 바꾸면 원문 표기로 임시 경로를 둔다.
  - 모집 구분은 공고 전체 1개, 모집단위는 1개(공고 전체). 공급 개요표에서 단지·주택군 뽑기는 230.
- `ai/src/oinkoink_ai/validate/notice_finish.py`(P6b)
  - ① 경로 맞추기: 규칙의 경로 표기 → 경로 id. 못 맞추면 UNRESOLVED(SCHEMA_INVALID).
  - ② 같은 대상 규칙 합치기: natural_key가 같거나, 경로·적용단위·단계·조건식이 같으면 하나로. 조건식이 다르면 conflict_group·NEEDS_REVIEW.
  - ⑤ natural_key 중복 최종 검사
  - 값참조표·선정방식 합치기(③④), 양식 연결(⑥), 공고 행동·중복 제한(⑦)은 그 객체를 뽑는 230에서 한다.

### 추출 지시 개정 (④)
- `ai/src/oinkoink_ai/extract/prompts.py`(`PROMPT_VERSION` 올림)
  - topic_code 값 목록
  - 공통 기준 절을 참조로 받은 묶음은 같은 순위 규칙을 다시 뽑지 않게 한다(B06).
  - 안내 묶음 올림 좁히기: 금지 문형 목록 정리, `bundles.py`
  - "미만·초과는 cmp로": B07에서 "24회 미만"을 between 23으로 바꾼 실패에 대응
  - P34 `points_item`·`points_item_label`
  - 입력에 P2c 경로 목록(경로 키·원문 표기)을 넣는다.
- `ai/src/oinkoink_ai/extract/llm_models.py`·`convert.py`: 경로 키, P34 칸
- `ai/src/oinkoink_ai/schema/models.py`: P34 "가점 규칙이면 필수" 검사 켜기(278에서 미룸)

### 진입점 껍데기와 정리 (⑦ 일부, 기타)
- `ai/src/oinkoink_ai/worker/__main__.py`: `python -m oinkoink_ai.worker`
  - 시작할 때 설정 확인. 필수 환경 변수가 비면 0이 아닌 코드로 끝난다.
  - `start_next_batch_job`를 몇십 초 간격으로 본다. 배치가 있으면 수집기(279) 전까지 "처리할 공고 없음" summary로 `finish_batch_job`
  - 종료 신호(SIGTERM)를 받으면 지금 공고를 끝내고 나간다.
- `ai/src/oinkoink_ai/worker/__main__.py`의 하위 명령 `run-local <manifest.json>`: 로컬 파일(제주 PDF·HWPX + 게시 메타)로 `run_notice`를 1회 실행한다. 제주 실행(⑥)과 개발 확인용.
- `ai/src/oinkoink_ai/worker/README.md`: 배치 위치(ai-worker, 10/29 B안)·시각(19:00 + D-3 07:00)으로 고친다. 공고 1건 흐름, 실패 처리, 진입점 설명.
- `ai/.env.example`: ai-api 주석을 지금 상태(배치 트리거·276 전에는 DB 변수 없이 뜸)로 고친다. 새 변수(크레딧 상한·재시도)를 추가한다.

### 테스트
- `ai/tests/worker/test_pipeline.py`: 226 제주 fixture(Upstage 응답 + GMS 기록)로 `run_notice`를 끝까지 돌린다(크레딧 0). 단, 지시 개정 뒤에는 ⑥에서 다시 받은 fixture로 바꾼다.
  - 메모리 S3 + 로컬 DB(`-m db`)에 저장한다.
  - 조항·규칙·근거 행 수, 경로 id가 붙었는지, processing_status를 본다.
  - 실패 주입: 파싱 실패 → FAILED 차수, 추출 외부 오류 → 저장 안 됨·이전 차수 유지, 재추출 실패 → 1차 결과 보존
- `ai/tests/extract/test_notice_prep.py`: 제주·SH·구리 공고일과 경로 목록
- `ai/tests/validate/test_notice_finish.py`: 경로 맞추기, 같은 대상 합치기(INCOME_R2 / INCOME_RANK2), 충돌 표시, 중복 검사
- `ai/tests/worker/test_main.py`: 환경 변수 누락 종료, 배치 가져가기 → DONE, 종료 신호

### 실제 실행 (⑥)
- 크레딧 확인을 받은 뒤 `run-local`로 제주 1건을 실제 GMS·Upstage로 1회 돌린다.
  - Upstage는 S3에 같은 응답이 있으면 다시 부르지 않는다.
  - 공고문 PDF는 PoC 때 응답이 fixture로만 있고 S3에는 없을 수 있다. 공고문 29쪽 + Q&A 9쪽 = 약 38쪽이다.
- GMS 기록을 `tests/fixtures/llm_outputs/`로 다시 받는다. 크레딧은 결과 문서에 남긴다.
- 개발 서버 DB에 넣는다(열린 질문 2). BE(석호·지영)에게 데이터 위치를 공유한다: 공고 `service_notice_id`·버전 id·조회 방법.

## 검증 — 단계 → 확인 방법

- P2c·P6b → `uv run pytest tests/extract/test_notice_prep.py tests/validate/test_notice_finish.py`
- 공고 1건 흐름 → `uv run pytest tests/worker`(fixture 재생, 크레딧 0)와 `TEST_DATABASE_URL=… uv run pytest -m db`(로컬 postgres:18.6)
- 지시 개정 → 226 제주 묶음 3개를 개정 지시로 다시 뽑아, 같은 규칙의 topic_code 일치·B07 경계(cmp)·B06 중복 없음을 결과 문서에 비교한다(실제 GMS, ⑥과 같은 실행)
- 진입점 → `uv run python -m oinkoink_ai.worker`가 환경 변수 누락 시 0이 아닌 코드로 끝나는지, 로컬 DB에 넣은 배치를 DONE으로 바꾸는지
- 실제 실행 → 개발 서버 DB에서 제주 공고의 조항·규칙·근거 행 수 조회(BE 공유 내용)
- 전체 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run python -m oinkoink_ai.schema.export`, CI와 같은 Docker 검사
- GMS·Upstage 실제 호출은 ⑥ 한 번뿐이고, 실행 전에 확인을 받는다.

## 하지 않을 것

- 수집기(목록·상세·첨부 받기, 정정 감지, raw/ 저장) → 279
- ai-api 배치 트리거 `POST /internal/batches`와 실제 배치 흐름(수집 → 공고별 처리, 스레드 2~4개, 같은 공고 그룹 순서) → 새 티켓(A안)
- 데이터 객체(임대조건·일정·서류·공급 배정·선정방식)·공고 행동·중복 제한 추출과 그 P6b 합치기(③④⑥⑦) → 230
- 모집단위·주택을 공급 개요표·주택목록에서 뽑기(P2b·P2c ④) → 230
- 정정 요약 계산, 같은 버전 새 차수에서 id 유지(설계 9절) → 정정 처리 구현 때
- 의존 역인덱스 → 276(필요하면)
- 판정 엔진 DB 로더 → 276(지영)

## 결정 (10/30 재현)

1. **범위:** A안. SP 3. 229 = ①~⑥ + 진입점 껍데기. 트리거 API·실제 배치 흐름(⑦)은 새 티켓이다(279 뒤).
2. **개발 서버 DB 넣기:** 먼저 로컬에서 실행해 결과를 확인한다. 서버에 넣는 방법(S3 `runs/` + `save-result`)은 로컬 결과를 본 뒤 정한다. S3 쓰기·서버 명령은 실행 전에 확인을 받는다.
3. **크레딧 상한:** 공고당 2만(추정 1만~1.6만의 위쪽 끝을 조금 넘는 값). 제주 실측 뒤 결과 문서에서 다시 본다. 상한을 넘으면 그 공고는 남은 묶음을 부르지 않고 다음 배치로 미룬다. 배치·월 단위 총량 관리(처리 대상 상품 한정 등)는 새 티켓에서 정한다.
4. **경로 목록 범위:** 계층 이름 → applicant_type 사전만 둔다. 사전에 없으면 OTHER + 원문 표기다.

## 구현 중 바뀐 것 (10/30)

- **HWP·HWPX 직접 파싱:** 제주 Q&A가 HWPX인데 `parse_document`가 PDF만 받았다. 그래서 HWP·HWPX는 원본을 그대로 Upstage에 보내게 넓혔다(파이프라인 9절 대안, `parse/document.py`).
- **로컬 저장소:** `run-local`이 같은 파일의 Upstage 응답을 다시 쓰도록 `store/object_store.FileObjectStore`를 더했다. 실제 S3에는 쓰지 않는다.
- **GMS 출력 원본 기록:** 1차 실행 뒤 fixture를 다시 받을 출력이 남지 않은 것을 알았다. 그래서 `LLMCallRecord.output`과 처리 기록 `runs/{버전}/{차수}/llm/{묶음}.json`(fixture 모양)을 더했다.
- **P6b 보강(1차 실제 실행에서 찾음):**
  - 세대범위 키에 경로가 두 번 들어가던 것을 고쳤다.
  - 질문이 다른 본인확인 규칙은 합치지 않는다(`describe_rule_meaning`에 질문을 넣음).
  - 같은 값참조표도 합치고 규칙의 참조를 고친다.
  - UNSUPPORTED 규칙은 합치지 않는다.
- **안내 묶음 올림을 한 번 더 좁힘:** 금지 문형이 있어도 제출·통보·서류·동의 절차 문장이면 조건으로 올리지 않는다(규칙 0개였던 B18·B19, 공고 크레딧의 35%).
- **프롬프트 캐싱은 쓰지 않음:** GMS가 캐시를 만들지만 읽지 못했다(Haiku 6회 중 0회).
- **P34:** LLM 출력 칸을 늘리지 않고 변환에서 topic_code로 배점 항목을 채운다. 스키마 검사를 켰고 제주 샘플 9개 규칙을 옮겼다.
- **fixture 다시 받기와 마지막 실제 실행은 230으로 넘김(10/30 재현):** 230에서 데이터 객체를 넣으면 지시가 다시 바뀐다. 개발 서버 DB 적재와 BE 공유도 그 실행 결과로 한다.
