# S15P31A303-551 — 입증서류·가점 제목과 전화번호 줄을 계층으로 세어 거짓 경로 붕괴로 FAILED가 되는 것 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-551](https://ssafy.atlassian.net/browse/S15P31A303-551)
- 브랜치: `fix/S15P31A303-551-false-path-collapse`
- 크기: 보통(함수 하나와 정규식 하나, 테스트)
- 완료 기준:
  - [ ] 계층 표시를 셀 때 계층 고르기와 같은 제외어를 쓰고, 전화번호 줄은 세지 않는다(단위 테스트)
  - [ ] 510의 실제 붕괴 사례(788·992)는 그대로 잡는다(기존 테스트 통과)
  - [ ] 서버에서 경로 붕괴로 FAILED가 된 공고를 찾아 거짓인지 확인한다(읽기 전용). 거짓이면 다시 처리할 공고 목록을 남긴다
  - [ ] pytest·ruff, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

`extract/notice_prep.py`의 `list_missing_tiers`(510)는 원문에 계층으로 나오는 신청자 유형 가운데 경로에 없는 것을 센다. 2종 이상이면 파이프라인이 LLM을 부르기 전에 공고 전체를 FAILED로 둔다(`worker/pipeline.py`). 그런데 원문 계층 표시를 셀 때 두 가지를 거르지 않는다.

1. **제외어**: 계층을 고르는 `_find_tier`는 서류·가점·배점 제목과 신청 방법 제목(`_NOT_TIER_WORDS`, `_METHOD_TITLE`)을 뺀다. `list_missing_tiers`는 빼지 않아서 자격·선정 장의 「청년 입증서류」「신혼부부 가점」 같은 짧은 제목이 계층으로 세진다.
2. **전화번호 줄**: `_TIER_LINE`(`n-n. 대상`)은 숫자 자리 수를 보지 않는다. 그래서 줄 머리의 「1600-1004 청년…」「031-123-4567 신혼부부…」 같은 전화번호 줄도 계층 줄로 잡힌다.

처리량을 하루 12건으로 올린 뒤라, 거짓 FAILED로 공고가 통째로 버려지는 일이 늘 수 있다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/extract/notice_prep.py`
  - `_find_tier`의 제외 판정(괄호를 지운 글에 서류·가점·배점 또는 신청 방법 낱말)을 `_is_not_tier_title(text)`로 꺼낸다. `_find_tier`와 `list_missing_tiers`가 함께 쓴다. 이름은 `docs/conventions/ai/function-naming.md`의 `is_…` 규칙을 따른다.
  - `list_missing_tiers`: `n-n. 대상` 줄과 자격·선정 장 짧은 제목 모두에서, 제외 대상이면 세지 않는다.
  - `_TIER_LINE`: 번호 마디를 1~2자리 숫자로 좁힌다(`\d{1,2}`). 계층 번호는 「3-1」「3-2-1」처럼 짧고, 전화번호(1600-1004, 031-123-4567)와 날짜(2026-11-09)는 마디가 3자리 이상이라 빠진다.
- `ai/tests/extract/test_notice_prep.py`
  - 경로가 둘(청년·신혼부부)인 공고에서 다음이 세지지 않음을 본다. 「청년 입증서류」「신혼부부 가점」 같은 자격 장 제목, 「n-n. 고령자 가점」 같은 줄, 「1600-1004 고령자 상담」「031-123-4567 대학생 문의」 같은 전화번호 줄. 결과는 `list_missing_tiers == []`이다.
  - 기존 788·992 테스트(`test_missing_tiers_when_tier_titles_are_not_headings` 등)는 그대로 통과해야 한다.
- 문서: 이 계획서, `docs/result/ai/S15P31A303-551-false-path-collapse.md`

## 검증 — 단계 → 확인 방법

- ai 폴더에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`. 로컬 `pg-test`가 떠 있으면 `uv run pytest -m db`도 돌린다.
- 서버 확인(읽기 전용, 이미 함)
  - 저장된 공고 버전 23개의 S3 처리 기록에 FAILED가 없다. `missing_tiers`는 모두 비었거나, 510 이전 처리라 칸이 없다.
  - batch_job 1~7 요약에도 FAILED 저장(`saved_failed`)이 없다.
  - 그래서 다시 처리할 공고는 없다. 결과 문서에 적는다.
- 가능하면 S3 파싱 기록이 있는 저장 공고 몇 건에 고친 `list_missing_tiers`를 돌려, 결과가 그대로 빈 목록인지 본다.

## 하지 않을 것

- `_NUMBERED_TIER`·`_find_tier`의 계층 고르기 규칙 변경(제외 판정을 함수로 꺼내기만 한다)
- 550(기호 없는 큰 제목이 마지막 계층 아래로 들어감)
- `MIN_MISSING_TIERS` 값 변경

## 열린 질문

- 없음
