# S15P31A303-367 — LH 정정 감지 (제목으로 원공고의 새 버전에 묶기)

## 1. 머리말

- 티켓: [S15P31A303-367](https://ssafy.atlassian.net/browse/S15P31A303-367)
- 브랜치: `feat/S15P31A303-367-lh-correction-link`
- 계획서: [S15P31A303-367-lh-correction-link.md](../../plan/ai/S15P31A303-367-lh-correction-link.md)
- 한 줄 요약: 배치가 LH `[정정공고]` 글을 공고명·상품이 같은 저장 공고의 새 버전으로 저장하고 이전 버전을 `SUPERSEDED`로 바꾼다. 같은 목록에 정정 글이 있는 원공고는 처리하지 않고, `[취소공고]` 글은 처리하지 않은 채 원공고를 `CANCELLED`로 바꾼다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/collect/corrections.py`(새) | 정정·취소 표시 판정(`read_post_kind`), 공고명 정규화(`normalize_notice_name`), 원공고 고르기(`find_original`). 기관 공통 |
| `ai/src/oinkoink_ai/collect/base.py` | `collect_notices(on_listed=…)`: 거르기 전에 목록 전체를 한 번 넘긴다 |
| `ai/src/oinkoink_ai/store/collect_store.py` | `list_saved_notices`(저장 공고·현재 버전·최대 버전·게시 상태), `update_post_status`, 저장 게시글에 정정 게시글 id 더하기 |
| `ai/src/oinkoink_ai/worker/batch.py` | `CorrectionLinks`, 목록 거르기(취소·대체된 원공고), 정정 글 새 버전 저장과 SUPERSEDED, 취소 표시. `build_notice_source(original=…)` |
| `ai/tests/collect/test_corrections.py`(새), `ai/tests/worker/test_batch.py` | 제목 규칙, 배치(가짜 저장소), 실제 DB 배치 |
| `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md` | 정정 처리 설명 |

배치 집계(`batch_job.summary_json`)에 새 칸: `linked_corrections`(새 버전으로 묶은 정정 글), `skipped_superseded`(같은 목록에 정정·취소 글이 있어 건너뛴 원공고), `skipped_cancelled`(취소 글), `cancelled`(CANCELLED로 바꾼 원공고).

## 3. 코드

### 원공고 찾기

티켓은 LH 상세 HTML(`apply.lh.or.kr`)의 `otxtPanId`로 원본 panId를 읽으려 했다. 그런데 이 페이지는 11/07 자동 요청에 「한국토지주택공사 임시페이지」만 돌려줬다(`robots.txt`도 같다). 막힌 페이지를 우회하지 않고, 공식 API 목록 칸만 쓰기로 했다(11/07 재현 결정, 계획서 D1). 공공데이터포털 LH 목록·상세 JSON에는 원본 공고 칸이 없다.

- 정정 글: 제목 맨 앞 `[정정공고]`(괄호·띄어쓰기 변형 포함). 거듭 정정(`[정정공고][정정공고]`)도 같다. 취소 글은 `[취소공고]`다. 표시가 맨 앞이 아니면 원공고로 본다.
- 공고명: 표시를 모두 떼고, 괄호 모양·가운뎃점·공백을 맞추고, 날짜 괄호(`(2026.11.05)`·`(2026. 10. 21.)`·`(26.10.21.공고)`)를 뗀다. 날짜는 저장된 정정 글 `0000061206`(「…모집공고(2026.11.05)」)처럼 정정 글이 원공고와 다른 날짜를 달아서 뗀다. 지역 표시(`[인천지역본부]`)와 차수(「2차」)는 그대로라 다른 공고와 섞이지 않는다.
- 원공고: 같은 기관의 저장 공고 중 공고명(처음 저장한 제목 기준)과 상품(매핑 키, 없으면 현재 버전의 `product_key`)이 같은 것이 하나뿐일 때. 둘 이상이면 묶지 않는다. 게시일은 저장하지 않아 비교하지 않는다. 원공고는 이미 저장된 공고에서만 찾는다.

### 새 버전 저장

- `build_notice_source(original=…)`: 공고 id는 원공고의 `service_notice_id`, 버전은 최대 버전 + 1이다. 버전 id는 원공고 현재 버전 id의 끝 번호만 바꾼다(`NV-LH-…-1` → `-2`, 수동 적재 id `NV-282-LH03-1`도 같다). 이전 버전은 현재 버전, `grouping_basis = TITLE_KEYWORD`, `revision_reason`은 정정 글 제목이다. `source_notice_ids`는 [원공고, 정정 글] 순서라, 공고의 `original_source_notice_id`는 원공고 그대로이고 정정 글 id는 버전의 `source_notice_id`(`LH:{PAN}`)에 남는다.
- 저장(`save_notice_revision`)은 기존 두 번째 버전 길을 그대로 쓴다. 현재 버전 포인터가 새 버전으로 옮겨 가므로, 옛 버전 규칙은 BE 목록·상세·판정에서 빠진다. 처리가 실패(미공개 차수)해도 포인터는 옮겨 가 판정이 NOT_READY가 된다(D2: 정정 전 규칙으로 판정하지 않는다).
- 같은 트랜잭션에서 이전 버전 `post_status`를 `SUPERSEDED`로 바꾼다(`RunStatus.SAVED`일 때만). `ai_worker`는 `notice_version` UPDATE 권한이 있고 트리거는 `post_status` 변경을 막지 않는다.
- 한 배치에 같은 원공고의 정정 글이 둘이면, 첫 글을 저장한 뒤 `CorrectionLinks`가 원공고의 현재·최대 버전을 바꿔 두어 둘째 글이 버전 3이 된다.

### 목록 단계 거르기

`collect_notices`는 목록마다 `skip`을 부르기 전에 `on_listed`로 목록 전체를 넘긴다. 배치는 여기서 정정·취소 글이 가리키는 (공고명, 상품)을 모은다. 그다음 `skip`에서 이렇게 거른다.

1. 저장한 게시글 → `skipped_saved`. 정정 게시글 id(버전의 `source_notice_id`)도 저장한 게시글로 센다(D6).
2. 상품 미분류 → `unclassified`
3. 취소 글 → `skipped_cancelled`. 목록 처리 뒤 저장된 원공고가 있으면 현재 버전을 `CANCELLED`로 바꾼다(이미 CANCELLED면 그대로). 원공고가 없으면 아무것도 하지 않는다.
4. 같은 목록에 정정·취소 글이 있는 원공고 → `skipped_superseded`. 정정 전 내용을 추출하는 크레딧을 아낀다. 이 경우 정정 글은 원공고가 저장돼 있지 않으므로 새 공고(버전 1)로 저장된다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd ai && uv run ruff check .` | 통과 |
| `cd ai && uv run ruff format --check .` | 통과 |
| `cd ai && uv run python -m compileall -q src` | 통과 |
| `cd ai && uv run pytest` | 1593 passed, 46 skipped. rebase 뒤 다시 실행해 1603 passed, 46 skipped(511 시험 추가) |
| `TEST_DATABASE_URL=…(로컬 postgres:18.6) uv run pytest -m db` | 46 passed(rebase 뒤에도 46 passed) |

시험으로 본 것:
- 제목 규칙: 정정·취소 표시 변형, 거듭 정정, 맨 앞이 아닌 표시, 날짜 괄호 세 가지와 날짜가 아닌 괄호 유지, 지역·상품·차수가 다르면 안 묶임, 후보 둘이면 안 묶임
- 배치(가짜 저장소): 정정 글 → 원공고 버전 2(id·이전 버전·근거·사유·게시글 id) + SUPERSEDED, 한 배치 정정 둘 → 버전 2·3, 원공고 없음·상품 다름 → 새 공고, 원공고·정정 글 함께 → 원공고 상세를 받지 않음, 취소 → 상세 없이 CANCELLED, 이미 CANCELLED·원공고 없음 → 그대로
- 실제 DB 배치: 원공고 저장 → 정정 글 배치 → 같은 공고에 버전 1(SUPERSEDED, 현재 아님)·버전 2(ACTIVE, 현재, `TITLE_KEYWORD`, `LH:{정정 PAN}`), 정정 PAN으로 된 공고 없음, 다음 배치는 정정 글 건너뜀, 취소 글 → 버전 2 CANCELLED

실제 데이터 확인:
- 개발 서버에서 LH 14일 목록(공식 API)을 받아 묶일 건수를 세려 했지만, `apis.data.go.kr`가 두 번 모두 HTTP 504를 돌려줘 하지 못했다.
- 대신 개발 DB 저장 공고 15건의 제목을 읽기 전용으로 읽어 이 규칙에 넣어 봤다. 이미 새 공고로 저장된 LH 정정 글 2건(`2015122300021026`, `0000061206`)은 원공고가 DB에 없어 묶이지 않는다(D3대로). 이 확인에서 날짜 괄호 차이를 찾아 정규화에 넣었다.
- 최신 기준 브랜치 반영 여부: `origin/develop` 5e8d0a4(511 머지)로 rebase했다. 충돌은 없었다. rebase 뒤 AI 검사와 `pytest -m db`를 다시 돌렸다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop 머지
- 실제 LH 목록으로 묶이는 건수는 아직 보지 못했다. 배포 뒤 첫 배치의 `linked_corrections`·`skipped_superseded`·`skipped_cancelled`로 본다.
- 원공고가 14일 수집 기간 밖이면 저장돼 있지 않아 정정 글은 여전히 새 공고가 된다. 정정본이 최신이라 화면 내용은 맞지만, 원공고와는 따로 남는다.
- 제목 규칙이라 LH가 정정 글 제목을 원공고와 다르게(지역 표시·글자) 바꾸면 묶지 못하고 새 공고가 된다(잘못 묶이지는 않는 쪽).
- 이미 새 공고로 저장된 지난 정정 글 2건은 그대로다. 합치려면 따로 한다.
- 정정 요약(`change_summary`)은 만들지 않는다(BE S15P31A303-246). 사용자 준비사항·판정 기록은 옛 버전에 남는다.
- LH 상세 HTML이 다시 열리면 원본 panId로 묶는 방식을 더할 수 있다. 게시 페이지 지문도 그때 한다.
