# S15P31A303-366 — GH 저장 뒤 정정 글 재수집

## 1. 머리말

- 티켓: [S15P31A303-366](https://ssafy.atlassian.net/browse/S15P31A303-366)
- 브랜치: `feat/S15P31A303-366-gh-correction-recollect`
- 계획서: [S15P31A303-366-gh-correction-recollect.md](../../plan/ai/S15P31A303-366-gh-correction-recollect.md)
- 한 줄 요약: 배치가 GH 차례마다 저장한 GH 공고 중 접수 마감 전인 것을 최대 20건 상세만 다시 받아(크레딧 없음) 첨부 주소(`v=` 갱신 시각 포함)를 비교한다. 바뀌었으면 첨부를 받아 같은 공고의 새 버전(`SAME_POST`)으로 처리하고 이전 버전을 `SUPERSEDED`로 바꾼다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/base.py` | `recheck_notice`(상세만 받아 첨부 주소 비교, 바뀌었고 `download`면 첨부까지)와 `RecheckOutcome`. 상세 뒤 첨부를 받는 부분을 `_collect_files`로 나눔 |
| `ai/src/oinkoink_ai/store/collect_store.py` | `list_recheck_notices`(다시 볼 공고: 현재 버전 ACTIVE·접수 마감 전·오래 안 본 순)와 `RecheckNotice` |
| `ai/src/oinkoink_ai/worker/batch.py` | GH 차례 맨 앞 다시 보기(`_recheck_saved_notice`), 정정이면 `SAME_POST` 새 버전, 새 글은 남은 몫만큼만, `BatchLimits.recheck_limit` |
| `ai/src/oinkoink_ai/core/config.py`, `ai/.env.example`, `ai/src/oinkoink_ai/worker/__main__.py` | `BATCH_RECHECK_LIMIT`(기본 20) |
| `ai/tests/collect/test_base.py`, `ai/tests/collect/test_gh.py`, `ai/tests/worker/test_batch.py` | 다시 보기 단위·녹화 HTML·배치·실제 DB 시험 |
| `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md` | GH 정정 설명 |

배치 집계에 새 칸: `rechecked`(다시 본 공고), `recollected`(첨부가 바뀌어 새 버전으로 처리), `recollect_deferred`(바뀌었지만 기관 몫이 없어 다음 배치로), `recheck_failed`(상세 실패), `recheck_unmapped`(상품 매핑이 사라짐).

## 3. 코드

### GH가 같은 글을 고쳐 쓰는지 (완료 기준 1)

11/07 GH 청약센터에서 정정 글 세 건의 상세만 지금 수집기로 다시 받았다(첨부는 받지 않았다. robots.txt 확인과 요청 간격은 수집기 그대로).

| 글 | 게시일(11/02 목록) | 첨부 `v=` | 11/02 녹화와 |
| --- | --- | --- | --- |
| 778 `[정정공고] 광주송정복합 통합공공임대주택 예비입주자 모집공고` | 2026-01-29 | 신청서류 `20260128…`, 정정 공고문 HWP·PDF `20260202…` | 녹화 없음 |
| 788 `[정정공고] '26년 상반기 경기행복주택 예비입주자 추가모집 공고` | 2026-04-23 | 공고문 HWP·PDF 모두 `20260504…` | 녹화 없음 |
| 685 정정 장기전세(동탄2 A93) | (목록 녹화 범위 밖) | 공고문·신구대조표 `20250203…`, 카탈로그 `20250210…` | 같음 |

- 게시일은 그대로이고, 정정 파일은 같은 `pbancNo`에 며칠 뒤 시각(`v=`)으로 올라온다. 그래서 첨부 주소 집합이 정정 신호가 된다.
- 세 글 모두 11/02 목록에서 이미 제목에 `[정정공고]`가 있었고 `pbancKndCd`는 02다. 정정 전 제목을 본 기록이 없어 「제목·`pbancKndCd`가 바뀌지 않는 정정」이 있는지는 확인하지 못했다. 첨부 주소만 보므로 제목이 바뀌지 않아도 잡힌다.

### 정정 신호

`notice_document.source_url`은 GH 다운로드 주소 전체(`selectFileDown.do?…&v=…`)다. 다시 받은 상세의 첨부 주소 집합이 현재 버전 문서 주소 집합과 다르면 정정으로 본다. 받지 않은 카탈로그도 문서 행이 있어 포함된다. 새로 생긴 주소의 파일 이름을 사유(「첨부 갱신: …」)로 남긴다.

### 다시 볼 글 고르기

`list_recheck_notices`는 기관의 저장 공고 중 현재 버전이 `ACTIVE`이고, 현재 차수 `APPLY` 일정의 끝날짜가 오늘 이후이거나 일정이 없으면 공고일이 60일 안인 것을 고른다. 마지막 상세 수집시도(`collect_attempt`)가 오래된 것부터 `BATCH_RECHECK_LIMIT`건이다. 다시 보기의 상세 시도도 수집시도로 남겨 다음 배치의 순서에 쓴다.

### 배치 흐름

- GH 차례 맨 앞에서 다시 본다(`_RECHECK_AGENCIES = {GH}`). LH·SH는 새 게시글로 정정하므로 보지 않는다(-367·-368).
- 기관 처리 공고 수·크레딧 몫이 남아 있으면 바뀐 글의 첨부를 받아 처리한다. 정정 글이 먼저 몫을 쓰고, 새 글은 남은 몫만큼만 상세·첨부를 받는다. 몫이 없으면 첨부를 받지 않고 `recollect_deferred`로 센다. 지문이 그대로라 다음 배치가 다시 찾는다.
- 새 버전은 -367의 길(`build_notice_source(original=…)`)을 쓰고 `basis = SAME_POST`, `reason` = 「첨부 갱신: …」만 넘긴다. 같은 게시글이라 `source_notice_ids`는 한 번만 들어간다(`[pbancNo]`).
- 다시 보기로 찾은 공고는 목록 정정 묶기와 상관없어서, `CorrectionLinks.record_new_version`은 목록에서 찾은 원공고가 아니면 넘어간다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과 |
| `cd ai && uv run python -m compileall -q src` | 통과 |
| `cd ai && uv run pytest` | 1662 passed, 47 skipped |
| `TEST_DATABASE_URL=…(로컬 postgres:18.6) uv run pytest -m db` | 47 passed |

시험으로 본 것:
- 다시 보기(가짜 어댑터): 같으면 상세만(첨부 안 받음, 상세 시도 기록), 바뀌면 새 파일 이름과 함께 첨부까지, 몫이 없으면 첨부 안 받음, 상세 실패
- GH 녹화 HTML(685): 첨부 주소에 모두 `&v=`가 있고, 카탈로그 하나만 뒤 시각이다. 저장 주소에서 그 하나를 빼면 바뀐 것으로, 그 파일 이름이 나온다
- 배치(가짜 저장소): 같으면 보기만, 바뀌면 같은 공고 버전 2(`SAME_POST`·사유·게시글 id)와 이전 버전 SUPERSEDED, 상한 1건을 정정 글이 먼저 써서 새 글은 상세도 받지 않음, 몫 0이면 `recollect_deferred`, LH는 다시 보지 않음
- 실제 DB: GH 공고를 저장하면 다시 볼 목록에 문서 주소와 함께 나오고, 마감이 지난 날짜로는 나오지 않는다. 첨부가 같으면 `rechecked`만, 하나 더해지면 버전 2(`SAME_POST`, 「첨부 갱신: 정정 신구대조표.pdf」, 현재)·버전 1(SUPERSEDED)
- 공개한 추출 행(일정)은 DB 트리거가 수정을 막아(정상 동작) DB 시험은 녹화 처리 기록의 마감보다 이른 날짜로 배치를 돌렸다.

- 최신 기준 브랜치 반영 여부: `origin/develop` ddc1c31에서 땄고, 커밋 전 확인 때 develop에 새 커밋이 없었다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop 머지
- 배치는 LH → SH → GH 순서로 크레딧 몫을 나눠, GH 몫이 0인 날에는 정정을 찾고도 처리하지 못한다(`recollect_deferred`). 그동안 옛 규칙이 남는다. 이를 막는 표시는 이번 범위가 아니다.
- 지금 개발 DB에는 저장된 GH 공고가 거의 없어 배포 직후에는 `rechecked`가 0일 수 있다. -307·-503으로 GH 공고가 쌓이면 늘어난다.
- 정정 전 제목을 본 기록이 없어 「제목이 안 바뀌는 정정」은 실제로 확인하지 못했다(첨부 비교라 영향은 없다).
- 첨부 주소에 `v=`가 없는 기관 사이트 변경이 생기면 갱신을 놓친다. GH가 다운로드 주소 형식을 바꾸면 다시 본다.
