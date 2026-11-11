# S15P31A303-547 — AI 파트 문서 정리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-547
- 브랜치: `docs/S15P31A303-547-ai-docs-cleanup`
- 계획서: [S15P31A303-547-ai-docs-cleanup.md](../../plan/ai/S15P31A303-547-ai-docs-cleanup.md)
- 한 줄 요약: AI 파트 입구 문서 3개(`ai/docs/` 파이프라인 한 장 요약·서버 운영 절차·결과 문서 149개 색인)를 만들었다. 지금 코드와 다른 README 11개를 고치고, README가 없던 `judgment`·`evaluation`·`reference`에 README를 더했다. 문서만 바뀌었다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/docs/pipeline.md`(새) | 트리거부터 판정 API까지 Mermaid 그림 1개와 단계 표(하는 일·저장·코드), 실패 처리와 품질 보는 곳 |
| `ai/docs/operations.md`(새) | 지켜야 할 것(읽기 전용·크레딧 확인·쓰는 명령), 서버에서 명령 돌리기, 일일 배치 설정 표, 배치 뒤 품질 지표(544), 지난 공고 채우기 명령 표, 재추출(500)·적재 스크립트(396·525), 판정 열기, 엔진 버전 |
| `ai/docs/result-index.md`(새) | 결과 문서 149개(이 문서와 655·652 포함)를 12개 영역 표로. 칸: 티켓·제목·한 줄 요약·수치 |
| `ai/README.md` | 입구 문서 3개 표, 판정 API가 DB 공개 차수로 계산함, 운영 두 단락을 `operations.md`로 옮기고 링크, 「폴더 구조」에 빠진 패키지·테스트 폴더, 카탈로그 217개, Claude API 클라이언트 |
| `ai/src/oinkoink_ai/judgment/README.md`(새) | 판정 순서 0~7단계, 파일 21개, 엔진 버전 올리는 곳(BE 설정과 같이), 설계 문서(270) 링크 |
| `ai/src/oinkoink_ai/evaluation/README.md`(새) | 명령 4개(평가 실행기·개발셋·빈 칸 보고·새 공고 품질 지표) |
| `ai/src/oinkoink_ai/reference/README.md`(새) | 도시근로자 월평균소득 기준값과 쓰는 곳(648) |
| `worker/README.md` | 명령 목록 14개, 파일 표에 `complexes.py`·`floor_plans.py`·`reextract*.py`, `fill-complexes`의 `--agency`, `fill-house-complexes`·`refresh-nearby`·`fill-floor-plans`·`reextract*` 절 |
| `extract/README.md` | 지시 652-v1과 613 뒤 바뀐 점(542~652), 구조화 출력 9가지, `lease.py`·`schedule_pattern.py`·`unit_locations.py`, `extract_lease_terms`·`extract_jeonse_criteria`, 끝난 285 항목 지움 |
| `parse/README.md` | HWP→PDF는 523에서 했음(「아직 하지 않는 것」에서 「두지 않는 것」으로), 괘선 문장, `house_pdf.py`(514) |
| `validate/README.md` | `job_seeker.py`·`notice_docs.py`·`shapes.py`를 파일 표로, 「두지 않는 것」에 있던 `notice_docs.py` 설명을 표로 옮김 |
| `store/README.md` | `floor_plan_store.py`(623), 정정 요약 계산은 607 |
| `catalog/README.md` | 선택지 밖 값은 변환 단계가 미등록으로 바꿈(415), 버전 이력 1.1.0·1.2.0 순서 |
| `api/README.md`·`core/README.md` | 평가용 엔드포인트는 없고 CLI, 옛 이름 변환은 461에서 지움, `create_anthropic_client`, `store/db.py` 있음 |
| `tests/fixtures/extraction_samples/README.md`·`judgment_cases/README.md` | 지난 상태 문장(「추출 코드 전」·「153에서 정해지면」·「227로 옮긴다」·「231에서 더한다」) |
| `docs/README.md` | 「AI 파트 문서」 표 |

## 3. 코드

문서만 바뀌었다. 정한 것과 이유:

- **저장소 `ai/docs/`에 둔다.** 코드와 같은 MR에서 고칠 수 있고, 백엔드 `backend/docs/`와 같은 모양이다. Notion에는 머지 뒤 입구 링크만 단다.
- **README는 틀린 곳만 고쳤다.** 새 문장은 코드(`worker/__main__.py` 인자, 모듈 docstring, `core/config.py`·`.env.example`, `application.yml`)에서 확인한 것만 썼다. 조사는 계획서 「조사」 표에 있다.
- **운영 절차의 기본 동작을 나눴다.** 크레딧이 기본으로 드는 명령(`serve`·`run-local`·`relocate-evidence`), 인자 없이 DB에 쓰는 명령(`fill-*`·`refresh-nearby`), `--apply`일 때만 쓰는 명령을 따로 적었다.
- **색인은 결과 문서에서만 옮겼다.** 146개를 넷으로 나눠 서브에이전트가 각 문서의 한 줄 요약·결과 절에서 요약과 수치를 뽑고, 영역을 하나씩 붙였다. 숫자는 문서에 적힌 그대로 옮기고 계산하지 않았다. 표가 깨지지 않게 칸 안의 `|`·`;`는 `; `로 바꿨다. 영역이 둘에 걸치는 문서(예: 385·386·416 판정 엔진 + API, 499·523 수집 + 파싱·저장)는 주된 쪽 하나에 두었다.
- `ai/eval/README.md` 본문은 653·654·655 세션이 고치고 있어 손대지 않고 링크만 걸었다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 바뀐·새 `.md` 19개의 상대 링크 대상이 있는지(스크립트) | 링크 206개, 끊긴 링크 0 |
| `operations.md`·`worker/README.md`에 적은 명령 12개가 `worker/__main__.py`에 있는지(`grep`) | 모두 있음 |
| `operations.md`에 적은 환경 변수 7개가 `ai/.env.example`에 있는지(`grep`) | 모두 있음 |
| 색인 행 수 = `docs/result/ai/` 파일 수, 파일 이름 대조(`diff`) | rebase 전 146 = 146, 같음. rebase 뒤 655·652·547 세 줄을 더해 149 = 149 |
| 색인 표본 대조(171·270·364·500·515·529·622·633·639) | 요약·수치가 각 결과 문서와 맞음 |
| `git diff --check` | 공백 오류 없음 |

- 생략·실행 불가 항목과 이유: 애플리케이션 검사(`ruff`·`pytest`)는 문서만 바뀌어 생략했다. 색인 146행 전부를 원문과 하나씩 대조하지는 않았다(표본 9건만).
- 최신 기준 브랜치 반영 여부: develop `b3a9c2e7`에서 땄고 `35a5a4ce`에 rebase했다. 그 사이 655 평가셋과 652(서류 추출)가 들어왔다. 652가 고친 `validate/README.md` 한 줄은 충돌을 풀어 `notice_docs.py` 칸으로 옮겼고, 지시 버전을 652-v1로 맞췄다. `extract/README.md`·`worker/README.md`의 652 문장은 그대로 합쳐졌다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge.
- 남은 작업·위험:
  - 색인은 손으로 이어 간다. 새 결과 문서를 쓰면 `result-index.md`에 한 줄 더한다(문서 맨 위에 적음). 진행 중인 653·654·657 결과 문서는 머지되면 더한다.
  - BE 엔진 버전 기본값(0.7.0)이 Python(0.7.1)과 다르다. 판정은 맞고 기록 재사용만 풀린다(639에서 기록). `operations.md` 「엔진 버전」에 적었다.
  - 2차 정답 21개(231)는 Jira 완료지만 저장소에 없다. `judgment_cases/README.md`에 사실만 적었다.
- 전달 상태: MR에서 본다.
