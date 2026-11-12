# S15P31A303-652 — 서류만 다시 부르는 재추출 명령

## 1. 머리말

- 티켓: [S15P31A303-652](https://ssafy.atlassian.net/browse/S15P31A303-652)
- 브랜치: `fix/S15P31A303-652-docs-only-reextract`(652 두 번째 MR)
- 계획서: [S15P31A303-652-docs-only-reextract.md](../../plan/ai/S15P31A303-652-docs-only-reextract.md)
- 한 줄 요약: 처리 기록이 없는 공개 차수에 652 서류 수정을 반영할 수 있게, 서류 묶음만 GMS로 부르고 나머지 객체는 공개 차수 그대로 두는 `reextract-docs` 명령을 만들었다. 서버 반영은 머지 뒤다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/worker/pipeline.py` | `_run` 앞부분(원본 저장·PDF 바꾸기·파싱·P2c 준비·경로 붕괴 검사·묶기)을 `prepare_notice`·`PreparedNotice`로 떼어 냈다. `_list_points_lines`·`_list_rank_lines`를 규칙 목록을 받는 `list_points_lines`·`list_rank_lines`로 바꿨다 |
| `ai/src/oinkoink_ai/worker/reextract_docs.py`(새) | `rerun_docs`, `TrackMismatchError` |
| `ai/src/oinkoink_ai/validate/notice_docs.py` | `set_action_doc_ids`(새): 공고 행동의 서류 잇기만 다시 한다 |
| `ai/src/oinkoink_ai/worker/reextract_commands.py` | `run_reextract_docs`(새), 서류 묶음 글자당 어림 `DOC_CREDITS_PER_CHAR` |
| `ai/src/oinkoink_ai/worker/__main__.py` | `reextract-docs --ids NV,… [--apply] [--credit-limit N]` |
| `ai/src/oinkoink_ai/worker/README.md` | 명령 목록과 `reextract-docs` 절 |
| `ai/tests/worker/test_pipeline.py` | 서류만 다시 부르기 테스트 3개, `list_rank_lines` 테스트 이름 맞춤 |

## 3. 코드

- `rerun_docs(public, deps, rule_revision)`
  1. `build_source_from_revision`으로 공개 차수의 문서 행·S3 원본을 다시 읽고 `prepare_notice`로 묶음까지 만든다. 파싱은 S3 기록만 쓴다(`build_rerun_deps`의 `NoUpstage`).
  2. 다시 만든 신청 경로 id가 공개 차수와 다르면 `TrackMismatchError`로 멈춘다. 서류의 경로 표기를 P2c 경로 id로 맞추므로, id가 다르면 서류가 다른 경로에 붙는다.
  3. dry-run이면 서류 묶음 id·제목·글자 수만 보고하고 공개 차수를 그대로 돌려준다(GMS 0).
  4. 서류 묶음만 `extract_documents`로 부른다. 배점·순위 항목은 공개 차수 규칙에서 만든다.
  5. 공개 차수의 일정·모집단위·선정방식으로 `NoticeData`를 채우고 공개 차수 규칙으로 `finish_notice_docs`를 돈다. A(서류제출 대상자 발표 → REVIEW)·순위 연결·양식 연결이 첫 MR과 같이 돈다.
  6. 결과는 공개 차수에서 서류, 공고 행동의 서류 잇기(`set_action_doc_ids`), 절차 유형(`build_schedule_pattern`이 서류 단계를 본다), 조항만 바꾼다. 차수는 664의 `keep_public_fields`로 모든 객체에 단다. 조항은 다시 파싱한 것에 지금 차수를 단다(파이프라인 `_with_revision`과 같다. 이미 저장된 조항은 다시 넣지 않는다).
- 전환 기준·중복 제한·공고 행동은 서류 묶음에서 나오지 않으므로 `finish_notice_docs`가 비운 값을 쓰지 않고 공개 차수 것을 둔다.
- `prepare_notice`를 떼어 낸 것은 글 그대로 옮긴 것이다. 검증기 셋은 `_run`에서 만든다(서류만 다시 부르기는 서류 검증기만 쓴다). dry-run 분기도 `_run`에 남겼다.
- `reextract-docs`는 `--apply`가 없으면 DB를 읽기 전용으로, S3를 `ReadOnlyStore`로 연다. `--apply`면 `CachedLLM`으로 불러 끊겨도 다시 쓰고, 공고마다 서류 단계 전후·순위 연결 전후를 남긴 뒤 새 차수로 저장·공개한다. 공고 하나가 실패해도 다음 공고를 본다.
- 어림 크레딧은 652 실측(서류 묶음 23,500자에 약 8,400크레딧)으로 글자당 0.36이다. 서류 출력이 길어 묶음 글자 비율(514 SH428의 0.1)보다 높다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest -q`(ai) | 2376 passed, 56 skipped(DB). rebase 뒤 2399 passed, 56 skipped |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m compileall -q src` | 통과 |
| `uv run python -m oinkoink_ai.worker reextract-docs --help` | 명령과 인자가 나온다 |
| `prepare_notice`를 떼어 낸 직후 `uv run pytest -q tests/worker` | 144 passed, 12 skipped(떼기 전과 같음) |

새 테스트(제주 표본, 처리 기록 재생):

- 서류 묶음(`DOC-`)만 부르고, 규칙·일정·모집단위·전환 기준·신청 경로는 공개 차수와 같다(차수 칸 빼고). 같은 기록이면 서류도 같다. 차수 2로 `build_result_rows`를 통과하고 공고 행동의 서류 잇기가 새 서류 id 안에 있다
- dry-run은 LLM을 부르지 않고 서류 묶음과 글자 수를 낸다
- 신청 경로 id가 다르면 `TrackMismatchError`로 멈추고 LLM을 부르지 않는다

- 생략·실행 불가 항목: DB 저장 테스트(56 skipped, 로컬 DB 없음). 서버 dry-run·반영은 머지·배포 뒤
- 최신 기준 브랜치: `origin/develop` `35a76922` 위에서 작업했고, 커밋 뒤 `624f2566`(657 등 `ai/` 변경 포함)으로 rebase해 pytest·ruff·compileall을 다시 돌렸다

## 5. 남은 것·위험

- 미충족 완료 기준(652): 남은 공고(처리 기록 없음, QA 제외) 크레딧 확인과 반영, 공주·평택송화·021026 화면 확인, 61206·311962·311965 서류 확인, 가은님께 알리기
- 서버 반영 순서
  1. `reextract-docs --ids …`(`--apply` 없이)로 공고별 서류 묶음·어림 크레딧을 뽑아 확인받는다
  2. 660(596 세션) 적재 대상(GH 843·845, LH 020960·020995·021031)은 그 적재 뒤에 돌린다. SH 311962·311965·428은 596 세션과 순서를 맞춘다
  3. 확인받은 공고만 `--apply`. 다른 재추출·배치·배포와 겹치지 않을 때
- 위험
  - 공개 차수의 서류는 통째로 바뀐다. 서류 묶음을 새로 부르므로 같은 서류라도 이름·조건 표기가 조금 달라질 수 있다
  - 다시 만든 신청 경로가 공개 차수와 다르면(손으로 적재한 차수가 그 뒤 코드 변경과 맞지 않으면) 그 공고는 멈춘다. 그때는 따로 본다
