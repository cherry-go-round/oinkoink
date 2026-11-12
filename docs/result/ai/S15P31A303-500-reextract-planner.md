# S15P31A303-500 — 재추출 계획기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-500
- 브랜치: `feat/S15P31A303-500-reextract-planner`
- 계획서: [S15P31A303-500-reextract-planner.md](../../plan/ai/S15P31A303-500-reextract-planner.md)
- 한 줄 요약: 문제 모양 틀(`validate/shapes.py`)과 서버 명령 세 개(`reextract-plan`·`reextract`·`reextract-backfill`)를 만들었다. 같은 모양을 묶음 검사에 넣어 새 추출에서 재추출 사유로 쓴다. 개발 서버에서 이 브랜치 코드로 계획(읽기만)을 돌려 공고 14개를 찾았다. 처리 기록이 있는 2개는 0크레딧 점검에서 공개 차수와 LLM 객체가 같았다. 손으로 적재한 9개는 로컬 기록을 재생한 결과가 공개 차수와 같아 기록을 채울 수 있다(아직 올리지 않음). 실제 GMS 재추출은 하지 않았다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/validate/shapes.py`(새) | `ProblemShape`(이름·설명·찾기)와 등록부. 모양 `unsupported_without_placeholder`·`output_missing`. 규칙 id에서 묶음 id 읽기 |
| `ai/src/oinkoink_ai/validate/checks.py` | `validate_unsupported_placeholder`: 미등록 규칙이 아는 칸만 쓰고 칸 없는 요건을 빼면 재추출 사유(자리표시를 받는다) |
| `ai/src/oinkoink_ai/worker/reextract.py`(새) | 계획(`plan_notice`), 공개 차수 → 파이프라인 입력(`build_source_from_revision`), 다시 만들기(`rerun_notice`), LLM 객체 비교(`diff_llm_objects`), 묶음 글 비교(`list_changed_bundles`), 크레딧 어림 |
| `ai/src/oinkoink_ai/worker/reextract_commands.py`(새) | 서버 명령 세 개의 본체 |
| `ai/src/oinkoink_ai/worker/__main__.py` | 명령 등록, 사용법 |
| `ai/src/oinkoink_ai/worker/llm_cache.py` | `RecordedLLM`: 기록을 묶음 id로 그때그때 읽기(`load_record`, S3), 기록 없는 묶음 처리(`on_missing`: 오류·빈 출력·GMS) |
| `ai/src/oinkoink_ai/worker/pipeline.py` | 처리 기록에 묶음 글 해시(`text_sha256`) |
| `ai/README.md` | 「운영 — 일부 묶음만 다시 부르기」 |
| 시험 | `tests/validate/test_shapes.py`(새), `tests/validate/test_finalize.py`, `tests/worker/test_pipeline.py`, `tests/worker/test_llm_cache.py` |

## 3. 코드

### 왜 명령이 서버에서 도는가

622·633·639에서 손으로 한 순서(S3에서 원본·파싱·기록 받기 → 로컬 저장소 → dry-run → `--replay … --live` → 꾸러미 → 적재 스크립트)를 서버 ai-worker 컨테이너 한 곳으로 모았다. 컨테이너에는 DB·S3·GMS 키가 있다. `relocate-evidence`(615)와 같은 모양이다.

- **입력 다시 만들기:** 공개 차수의 공고 버전·문서 행으로 `NoticeSource`를 만든다. 파싱한 문서는 S3 원본(`s3_key`)을 읽는다. 파싱은 S3 기록만 쓰고, 없으면 Upstage를 부르지 않고 멈춘다(`NoUpstage`). 523 뒤 문서는 보기용 PDF로 파싱했으므로 그때만 변환을 켠다.
- **공고 버전·문서 칸:** 결과에는 공개 차수 값을 얹는다(처리 상태와 차수만 새 값). 정정 여부·받지 않은 문서 행은 입력에서 다시 만들 수 없다(622·633·639 꾸러미와 같은 방식).
- **비교:** LLM에서 나온 객체(규칙의 조건·효과·범위 등, 값참조표, 세대범위)만 본다. 검증 상태처럼 코드가 바뀌면 달라지는 칸은 보지 않는다.
- **기록 없는 묶음:** 그 차수 뒤에 코드가 새로 만든 묶음(497 LEASE)은 기록이 없다. 점검·기록 채우기는 빈 출력으로 두고 이름을 남긴다. 실행은 GMS로 부른다. 처음 서버 점검에서 이것 때문에 멈춰서 넣었다.
- **묶음 글 해시:** 새 처리 기록에 `text_sha256`을 남기고, 재생 전에 지금 묶음 글과 비교해 바뀐 묶음을 보고한다. 514처럼 묶기가 바뀌면 알 수 있다. 옛 기록은 해시가 없어 비교하지 않는다.

### 문제 모양

| 모양 | 뜻 | 검사 연결 |
| --- | --- | --- |
| `unsupported_without_placeholder` | 미등록 통과·순위·배점 규칙(막는 효과 제외)이 아는 칸을 읽는데 `NO_COLUMN|`(또는 옛 칸 표시 `UNSUPPORTED|`)가 없다. 항상 참은 빼다 | 재추출 사유(`validate_unsupported_placeholder`) |
| `output_missing` | 「재추출까지 출력 없음」으로 만든 미등록 규칙 | 이미 검증이 미등록 규칙으로 표시한다 |

- 계획서에 적은 「순위 규칙이 없는 순위 묶음」(두암2 B12)은 넣지 않았다. 규칙이 하나도 없으면 결과에서 그 묶음을 알아볼 수 없다(처리 기록에서 찾아야 한다).
- 「취업준비생 갈래」·「기준일 없는 순위 규칙」은 검증(⑪)·스키마가 이미 고쳐 공개 차수에 0개라 넣지 않았다.
- 크레딧 어림: 기록의 마지막 시도 토큰 × (입력 20, 출력 100 / 1k) × 1.5(잘림 여유). 배치 회차·캐시 재사용 기록은 토큰이 0이라 묶음당 2,500으로 어림한다.

### 서버에서 돌린 결과(11/10, 이미지 `oinkoink-ai:4ccbdbb1`, 이 브랜치 소스를 `PYTHONPATH`로 올려 실행)

- `reextract-plan`(읽기만): 공개 차수 공고 14개, 묶음 3개(기록 있음 2공고), 예상 7,500크레딧. 나머지 12공고는 「기록 없음」.
- `reextract --plan`(apply 없음, 0크레딧): 기록이 있는 932·958 모두 공개 차수와 LLM 객체 **0개 차이**, 글 바뀐 묶음 없음, 기록 없는 묶음 LEASE.
- `reextract-backfill`(apply 없음): 손으로 적재한 9개 공고의 로컬 기록(639 영구임대 5, 622 두암4, 631 두암2·944·933)이 모두 공개 차수와 **0개 차이**다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest -q`(`ai/`, develop `191b682d`에 rebase 뒤) | 2147 passed, 56 skipped |
| `uv run ruff check src tests`, `ruff format --check src tests` | 통과 |
| 묶음 검사 추가 전후 제주 파이프라인 결과 | develop과 규칙·검증 상태가 같음 |
| 서버 `reextract-plan`, `reextract`(점검), `reextract-backfill`(비교) | 위 3절 |

- 생략·실행 불가 항목과 이유: 실제 GMS 재추출(`--apply`)과 기록 올리기(`reextract-backfill --apply`)는 하지 않았다. 둘 다 S3·DB에 쓰는 일이라 대상을 확인받은 뒤 한다. 서버 확인은 배포 전이라 이 브랜치 소스를 임시로 올려 `PYTHONPATH`로 덮어 돌렸다(DB·S3 쓰기 없음). 서버 `~/500-src`·`~/500-rec`는 확인 뒤 지운다.
- 최신 기준 브랜치 반영 여부: 반영. develop `191b682d`에 rebase했다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「실행: 확인받은 목록만 … 실제 크레딧을 기록한다」 → 도구는 만들었고 점검까지 했다. 실제 실행은 열린 질문 2대로 따로 한다.
  - 리뷰와 develop Merge.
- 남은 작업·위험:
  - 기록 채우기 9개 올리기(S3 쓰기)는 확인받아 한다. 641(GH 8건)·644·640(평택·안성)은 다른 세션의 로컬 기록으로 같은 방법을 쓸 수 있다.
  - 새 검사(`validate_unsupported_placeholder`)는 지시 639-v1을 따르지 않은 미등록 규칙에 재추출을 한 번 더 부른다. 배치 비용이 조금 늘 수 있다.
  - 기록 없는 묶음을 GMS로 부르는 실행은, 그 묶음이 공고에 새 객체(LEASE 임대기간 등)를 더한다. 비교는 규칙·값참조표·세대범위만 본다.
