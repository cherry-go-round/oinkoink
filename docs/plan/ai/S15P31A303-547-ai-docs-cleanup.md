# S15P31A303-547 — AI 파트 문서 정리

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-547
- 브랜치: `docs/S15P31A303-547-ai-docs-cleanup`
- 크기: 큰 작업(문서만). README 25개를 보고, AI 결과 문서 146개의 색인을 만든다.
- 완료 기준:
  - [ ] 목차와 범위를 계획서에 정한다(저장소 문서와 Notion 중 어디에 둘지 포함)
  - [ ] 오래된 설명을 지금 코드에 맞추고, 파이프라인 한 장 요약과 서버 운영 절차를 쓴다
  - [ ] AI 결과 문서 색인(티켓·한 줄 요약·관련 수치)을 만든다
  - [ ] 링크 검사, 리뷰와 develop Merge

## 왜 필요한가

AI 파트 설명이 티켓마다 README와 결과 문서에 흩어져 있다. 처음 보는 사람(발표 뒤 인수자, 다른 파트, 11/13 팀 미팅)이 따라갈 입구가 없다.

- `ai/README.md`는 로컬 실행·검사 명령이 중심이다. 운영 단락은 544·500 두 개만 있다.
- 서버 명령(`convert-pdf`·`relocate-evidence`·`fill-complexes` 등)은 `worker/README.md`, 판정 개방은 `ai/eval/README.md`에 있다. 적재 스크립트 절차(396·622·633·639)는 결과 문서에만 있다.
- `docs/result/ai/`에 결과 문서가 146개 있지만, 영역별로 찾을 색인이 없다.

## 둘 곳 — 저장소(추천)

문서는 저장소에 두고, Notion에는 입구 링크만 둔다.

- 코드와 같은 MR에서 함께 고칠 수 있고, 리뷰에서 바뀐 곳이 보인다.
- 백엔드가 이미 `backend/docs/`에 설계 문서를 둔다. 같은 모양으로 `ai/docs/`를 만든다.

## 목차

| 파일 | 내용 |
| --- | --- |
| `ai/docs/pipeline.md`(새) | 한 장 요약. 수집(LH·SH·GH, 정정 감지) → 원본·HWP→PDF → 파싱(Upstage → 조항) → 묶음 → 추출(Claude API Message Batches·캐시, GMS 재추출) → 변환·자동 검증·재추출 → 저장(차수·공개) → 판정 API. 단계마다 모듈·저장 위치·실패 처리를 한 줄로 쓰고 모듈 README로 잇는다. Mermaid 그림 1개 |
| `ai/docs/operations.md`(새) | 서버 운영 절차. 접속과 읽기 전용 조회, 일일 배치 설정(시각·상한·기관별 처리), 배치 뒤 품질 지표(544), 서버 명령(`convert-pdf`·`relocate-evidence`·`fill-complexes`·`refresh-nearby` 등), 적재 스크립트 순서(check → load → verify, 396), 일부 묶음 재추출(500), 판정 개방·닫기(`ai/eval/README.md`로 링크) |
| `ai/docs/result-index.md`(새) | AI 결과 문서 146개 색인. 영역(수집·파싱·추출·검증·저장·판정 엔진·판정 API·평가·배치 운영·위치/생활환경·카탈로그·인프라)별 표. 칸: 티켓·한 줄 요약·관련 수치(정확도·건수·크레딧·시간) |
| `ai/README.md` | 맨 위에 `ai/docs/` 입구 3개. 「운영」 두 단락은 `operations.md`로 옮기고 링크만 남긴다. 「폴더 구조」를 지금 패키지에 맞춘다 |
| 모듈 README(`ai/src/oinkoink_ai/*/README.md`, `ai/tests/fixtures/*/README.md`) | 지금 코드와 다른 문장을 고친다(아래 「조사」). 문장을 새로 쓰지 않고, 틀린 곳만 고친다 |
| `judgment/README.md`·`evaluation/README.md`·`reference/README.md`(새) | README가 없는 패키지 3개. 다른 모듈 README와 같은 틀(역할·파일·두는 것/두지 않는 것)로 짧게. 판정 엔진은 `docs/result/ai/S15P31A303-270` 설계와 엔진 버전 위치를 잇는다 |
| `docs/README.md` | 「AI 파트 문서」 칸에 `ai/docs/` 3개 링크 |

## 조사 — README와 코드가 다른 곳(11/11 develop `b3a9c2e7`)

코드로 확인한 것만 적는다.

| 파일 | 지금 문장 → 코드상 사실 |
| --- | --- |
| `ai/README.md` | 판정 API가 「DB 로더(-276) 전까지 샘플 JSON」 → 기본은 DB, 샘플은 `JUDGMENT_SAMPLE_DIR`일 때만(`api/bundles.py`). 「폴더 구조」에 `evaluation`·`floor_plan`·`geo`·`reference`, tests의 `api`·`collect`·`eval`·`evaluation`·`floor_plan`·`geo`·`reference`·`worker`가 없다. 카탈로그 「200개」 → 217개(1.2.1). core에 Claude API 클라이언트(`create_anthropic_client`, 515)가 없다 |
| `api/README.md` | 「평가용 엔드포인트」를 둔다 → 평가는 CLI(`python -m oinkoink_ai.evaluation`). 옛 칸 이름 변환은 아직 쓰인다(461에서 지움) |
| `core/README.md` | `create_anthropic_client` 빠짐. 「저장 코드는 store/(228)에서 추가한다」 → 이미 있다 |
| `worker/README.md` | 명령 목록에 `collect-gh`·`fill-floor-plans`·`fill-complexes`·`fill-house-complexes`·`refresh-nearby`·`reextract-plan`·`reextract`·`reextract-backfill`이 없다. 파일 표에 `complexes.py`·`floor_plans.py`·`reextract*.py`가 없다. `fill-complexes`는 LH만이 아니라 `--agency LH|GH|SH` |
| `extract/README.md` | 지시 버전 613-v1 → 648-v1. 구조화 출력 「7가지」 → 9가지(LEASE·전세 기준). 파일 표에 `lease.py`·`schedule_pattern.py`·`unit_locations.py`가 없다. 「아직 하지 않는 것」의 주택목록(285)은 이미 했다 |
| `parse/README.md` | HWP→PDF 「변환 도구 미정」 → 523에서 soffice로 했다. 파일 표에 `house_pdf.py`(514)가 없다 |
| `validate/README.md` | 파일 표에 `shapes.py`(500)·`job_seeker.py`·`notice_docs.py`가 없다. `notice_docs.py`가 「두지 않는 것」에 있다 |
| `store/README.md` | `floor_plan_store.py`(623)가 없다. 정정 요약 「계산은 뒤에」 → 607에서 했다 |
| `catalog/README.md` | 「validate가 선택지 밖 값을 검사하지 않는다」 → 변환 단계가 미등록으로 바꾼다(`extract/convert.py`). 버전 이력 순서가 뒤집혀 있다 |
| `tests/fixtures/extraction_samples/README.md` | 「추출 코드가 나오기 전」·「153에서 정해지면」·「검증 모듈(227)로 옮긴다」 같은 지난 상태 문장 |
| `tests/fixtures/judgment_cases/README.md` | 「나머지 21개는 231에서」 → 지금 12개. 231 상태를 Jira로 확인하고 고친다 |

맞는 것으로 확인: `floor_plan`·`geo`·`collect`·`schema` README, fixture `gh`·`lh`·`sh`·`llm_outputs`·`upstage_responses`·`judgment_api` README, 설정 이름(`core/config.py` ↔ `.env.example`).

## 할 일 — 순서

1. 모듈 README를 코드와 대조해 틀린 문장을 고친다(조사 결과는 아래에 붙인다).
2. `pipeline.md`·`operations.md`를 쓴다. 명령은 `worker/__main__.py`와 `core/config.py`, 서버 compose에서 확인한 것만 적는다.
3. 결과 문서 146개를 영역별로 나눠 읽고 `result-index.md`를 만든다. 한 줄 요약과 수치는 각 문서의 「결과」·「검증」에서만 가져온다. 결과 문서 본문은 고치지 않는다.
4. `ai/README.md`·`docs/README.md`에 입구 링크를 단다.
5. 링크 검사(아래 「검증」).

## 검증 — 단계 → 확인 방법

- 상대 링크 → 바뀐 `.md` 파일의 상대 링크 대상이 모두 있는지 스크립트로 확인
- 명령·설정 이름 → `operations.md`에 적은 서브명령이 `worker/__main__.py`에 있는지, 환경 변수 이름이 `core/config.py`·`.env.example`에 있는지 grep
- 색인 개수 → `docs/result/ai/*.md` 수와 색인 행 수가 같은지
- 문서만 바뀌므로 애플리케이션 검사(ruff·pytest)는 생략하고, 결과 문서에 이유를 적는다

## 하지 않을 것

- `ai/eval/README.md` 본문: 653·654·655 세션이 지금 고치고 있다. 링크만 건다
- 652 세션이 `extract/README.md`를 고칠 수 있다. push 전에 최신 develop으로 rebase하고 겹치면 그쪽 문장을 따른다
- 결과 문서·계획서 본문 고치기, 지난 문서 지우기
- Notion 페이지 쓰기: 입구 링크는 머지 뒤 재현님이 단다
- 코드 변경

## 열린 질문

1. **둘 곳:** 저장소 `ai/docs/`(추천) / Notion
2. **색인 범위:** AI 결과 문서 146개 전부(추천) / 판정·평가·운영처럼 자주 보는 영역만
