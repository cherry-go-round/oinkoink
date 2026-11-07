# S15P31A303-367 — LH 정정 감지 (원공고의 새 버전으로 묶기)

## 티켓·완료 기준

- 티켓: [S15P31A303-367](https://ssafy.atlassian.net/browse/S15P31A303-367)
- 브랜치: `feat/S15P31A303-367-lh-correction-link`
- 완료 기준(D1에 따라 고쳐 쓴 것, 티켓 본문도 같이 고친다):
  - [ ] LH 정정 글(`[정정공고]`)을 공식 API 목록 칸만으로 원공고와 묶는다. 원공고가 저장돼 있으면 정정 글을 같은 공고의 새 버전(`grouping_basis = TITLE_KEYWORD`)으로 저장한다
  - [ ] 원공고가 없거나 후보가 둘 이상이면 지금처럼 새 공고로 저장한다(D3)
  - [ ] 정정 글과 원공고가 같은 배치 후보에 함께 있으면 원공고는 처리하지 않는다(D4)
  - [ ] 새 버전이 저장되면 이전 버전은 `SUPERSEDED`가 되고 현재 버전에서 빠진다. 취소공고는 D5대로 한다
  - [ ] 정정 글을 저장한 뒤 다음 배치가 그 글을 다시 처리하지 않는다(D6)
  - [ ] 녹화한 목록 행·테스트 DB로 시험한다(정정 쌍, 묶으면 안 되는 쌍 포함)
  - [ ] 리뷰와 develop 머지

## 왜 필요한가

배치는 LH 정정 글을 새 게시글(새 `PAN_ID`)로 보고 버전 1인 새 공고로 저장한다. 11/03 첫 배치에서 LH 후보 48건 중 18건이 `[정정공고]`였다. 정정 전 공고와 정정 공고를 따로 처리해 크레딧을 두 번 쓰고(어림 18건 약 19만), 화면에는 같은 공고가 둘 보이며, 정정 전 규칙이 현재 공고로 남는다. 11/07부터 배치가 하루 약 4건을 처리하므로(S15P31A303-421) 지금 막는 효과가 크다.

## 결정

### D1. 원공고는 공식 API 목록 칸으로 찾는다 (11/07 재현 결정)

티켓은 LH 상세 HTML(`apply.lh.or.kr/…/selectWrtancInfo.do`)의 스크립트 변수 `otxtPanId`·`sOtxtPanId`로 원본 panId를 읽으려 했다(-173 PoC). 그런데 이 페이지는 11/07 현재 자동 요청에 「임시페이지」만 돌려준다(`robots.txt`도 같다). 막힌 페이지를 우회해 받지 않는다. 공공데이터포털 LH API의 목록·상세 JSON에는 원본 공고 칸이 없다(목록 칸: `PAN_ID`·`PAN_NM`·`CNP_CD_NM`·`UPP_AIS_TP_CD`·`AIS_TP_CD`·`PAN_DT`·`PAN_SS`·`DTL_URL` 등).

그래서 다음을 모두 만족하는 저장된 LH 공고 하나를 원공고로 본다.

- 정정 글 제목이 정정 표시(`[정정공고]`, 앞뒤 공백·괄호 변형 포함)로 시작한다
- 정정 표시를 뗀 공고명이 원공고 제목(정정 표시를 뗀 것)과 정규화 뒤 같다. 정규화는 공백·가운뎃점·괄호 종류를 맞추고 날짜 괄호(`(2026.11.05)`·`(26.10.21.공고)`)를 뗀다. 정정 글은 원공고와 다른 날짜를 달기 때문이다(LH 0000061206). 제목 앞 지역 표시(`[인천지역본부]`)는 같아야 한다
- 같은 상품(공급 유형 매핑 행)이다

DDL 주석대로 「제목이 같다는 이유만으로」 합치지 않는다. 정정 표시·상품을 함께 본다. 게시일은 저장하지 않아 비교하지 않는다(구현 중 바꿈). 원공고는 이미 저장된 공고에서만 찾으므로 정정 글보다 먼저 올라온 글이다. 차수만 다른 같은 이름 공고(「2026년 1차」·「2차」)는 공고명이 달라 묶이지 않는다. 원공고 후보가 둘 이상이면 묶지 않는다(D3).

`post_snapshot_hash`(게시 페이지 지문)는 HTML을 받지 않으므로 이 티켓에서 하지 않는다.

### D2. 새 버전 저장

묶이면 정정 글을 원공고의 다음 버전으로 저장한다.

- 공고 id·`service_notice_id`는 원공고 것
- 버전 id `NV-LH-{원공고 PAN}-{n}`, `version_no` = 원공고 최대 버전 + 1, `previous_version_id` = 원공고 현재 버전
- `grouping_basis = TITLE_KEYWORD`, `revision_reason`은 정정 글 제목
- `source_notice_ids` = [원공고 PAN, 정정 PAN]. `notice.original_source_notice_id`는 원공고 그대로이고, 정정 PAN은 버전의 `source_notice_id`(`LH:{PAN}`)에 남는다
- 저장한 뒤 이전 버전의 `post_status`를 `SUPERSEDED`로 바꾼다(`ai_worker`는 `notice_version` UPDATE 권한이 있고, 트리거는 `post_status` 변경을 허용한다)
- 현재 버전 포인터(`notice.current_notice_version_id`)는 지금처럼 저장할 때 새 버전으로 옮긴다. 새 버전 처리가 실패(미공개)하면 판정은 NOT_READY가 된다. 정정 전 규칙으로 판정하는 것보다 낫다
- 정정 요약(`change_summary`)은 만들지 않는다(BE S15P31A303-246 쪽)

### D3. 원공고를 못 찾으면 지금처럼 새 공고

정정 글의 원공고는 대개 14일 수집 기간 밖이라 저장돼 있지 않을 수 있다. 이때는 지금처럼 버전 1인 새 공고로 저장한다. 정정본이 최신 내용이므로 사용자에게는 이 공고가 보이는 것이 맞다. 후보가 둘 이상일 때도 같다. 로그에 이유를 남긴다.

### D4. 같은 배치에 원공고와 정정 글이 함께 있으면 원공고는 건너뛴다

후보를 고를 때, D1 규칙으로 정정 글이 가리키는 원공고가 같은 후보 목록에 있고 아직 저장되지 않았으면 원공고는 처리하지 않는다(`skipped_superseded`로 센다). 정정 전 내용을 추출하는 크레딧을 아낀다. 원공고가 이미 저장돼 있으면 D2대로 정정 글을 새 버전으로 처리한다.

### D5. 취소공고

제목이 취소 표시(`[취소공고]` 등)로 시작하는 글은 추출하지 않는다(규칙이 없다).

- D1 규칙으로 원공고를 찾으면 원공고 현재 버전의 `post_status`를 `CANCELLED`로 바꾼다. BE 목록은 이미 `canceled`를 읽는다
- 못 찾으면 건너뛰고 센다(`skipped_cancelled`)
- 같은 배치에 원공고가 있으면 원공고도 처리하지 않는다(D4와 같다)

### D6. 저장한 정정 글은 다시 처리하지 않는다

「이미 저장한 게시글」 판단(`list_saved_source_notice_ids`)이 공고의 `original_source_notice_id`만 본다. 정정 글을 새 버전으로 저장하면 정정 PAN은 버전의 `source_notice_id`에만 있으므로, 이 값도 저장된 게시글로 센다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/collect/corrections.py`(새): 정정·취소 표시 판정, 공고명 정규화, 원공고 후보 고르기. SH(S15P31A303-368)도 쓸 수 있게 기관 공통으로 둔다
- `ai/src/oinkoink_ai/store/collect_store.py`: 저장 공고 목록(`list_saved_notices`: 공고 id·제목·상품·현재 버전·최대 버전·게시 상태), 저장 게시글에 버전 `source_notice_id` 더하기, 게시 상태 바꾸기(`update_post_status`)
- `ai/src/oinkoink_ai/collect/base.py`: `collect_notices`가 거르기 전에 목록 전체를 한 번 넘기는 `on_listed`(D4)
- `ai/src/oinkoink_ai/worker/batch.py`: 후보 거르기에 D4·D5, `_process_notice`에서 원공고를 찾아 `build_notice_source`에 버전 정보를 넘기기(D2), 새 집계 칸
- `ai/src/oinkoink_ai/worker/pipeline.py`: `NoticeSource`의 버전 칸이 저장까지 이어지는지 확인(필요하면 `revision_reason`)
- `ai/tests/collect/test_corrections.py`, `ai/tests/worker/test_batch*.py`, `ai/tests/store/test_collect_store_db.py`: 아래 시험
- `ai/src/oinkoink_ai/collect/README.md`, `ai/src/oinkoink_ai/worker/README.md`: 정정 처리 설명
- `docs/result/ai/S15P31A303-367-lh-correction-link.md`: 결과 문서

## 검증 — 단계 → 확인 방법

- 판정 규칙 → 단위 시험: 정정 표시 변형, 날짜 괄호 제거, 지역 표시·차수가 다른 제목은 안 묶임, 상품이 다르면 안 묶임, 후보 둘이면 안 묶임
- 저장 → DB 시험(`pytest -m db`): 원공고 저장 뒤 정정 글 처리 → 같은 공고 버전 2, 이전 버전 `SUPERSEDED`, 현재 버전 포인터 이동, 저장 게시글에 정정 PAN 포함. 취소공고 → 원공고 `CANCELLED`
- 배치 → 가짜 수집기·파이프라인 시험: 같은 후보에 원공고·정정 글 → 원공고 건너뜀. 원공고 없음 → 새 공고. 다음 배치에 정정 글 다시 안 처리
- 실제 목록 → 개발 서버 LH 14일 목록(공식 API, 키 사용)을 받아 정정 글이 몇 건 묶이는지 세기만 한다(처리·저장하지 않음)
- AI 전체 검사 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`, `pytest -m db`

## 하지 않을 것

- `apply.lh.or.kr` 상세 HTML 받기, 게시 페이지 지문(`post_snapshot_hash`)
- SH·GH 정정 처리(S15P31A303-368·366). 공통 함수만 둔다
- 정정 요약, 화면·조회 API
- 이미 새 공고로 저장된 정정 글을 원공고와 합치기(지난 데이터 정리). 필요하면 따로 한다
- 사용자 준비사항·판정 기록을 새 버전으로 옮기기

## 열린 질문

- 없음(D1 11/07 재현 결정). D3~D5는 추천안이다. 다르게 하려면 알려 주세요
