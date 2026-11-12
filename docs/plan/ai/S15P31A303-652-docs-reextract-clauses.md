# S15P31A303-652 — 서류만 다시 부르기의 조항 원문 불일치

652 세 번째 MR이다. 두 번째 MR(`reextract-docs`)을 서버 19곳에 돌리다 나온 저장 오류를 고친다.

## 티켓·완료 기준

- 티켓: [S15P31A303-652](https://ssafy.atlassian.net/browse/S15P31A303-652)
- 브랜치: `fix/S15P31A303-652-docs-reextract-clauses`
- 이 MR의 기준
  - [ ] 이미 저장된 조항은 공개 차수 원문을 써서 GH 839가 저장된다
  - [ ] 한 공고의 저장 오류가 나머지 공고를 막지 않는다

## 왜 필요한가

- 11/11 12:59 `reextract-docs --apply`가 GH 839를 저장하다 `NoticeStoreError: 조항 C-b27a358c-0074-r001의 원문이 이전 차수와 다릅니다`로 멈췄다. 지금 코드로 다시 파싱한 표 행 글이 저장된 같은 id 조항과 다르다(그 뒤 표 렌더링이 바뀌었다). 저장은 이미 있는 조항의 글이 바뀌는 것을 막는다(`store/notice_store._save_clauses`).
- 저장 오류를 공고별로 잡지 않아 뒤 15곳도 손대지 못했다(공고마다 따로 돌려 피했다).

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/worker/reextract_docs.py`: 결과 조항은 공개 차수에 있는 id면 공개 차수 조항을, 없는 id만 다시 파싱한 조항을 쓴다
- `ai/src/oinkoink_ai/worker/reextract_commands.py`: `run_reextract_docs`가 저장 오류를 공고별로 남기고 다음 공고를 본다(결과 코드 1)
- 테스트: `tests/worker/test_pipeline.py`(저장된 조항 원문 유지), `tests/worker/test_main.py`(저장 실패 뒤 다음 공고)

## 검증 — 단계 → 확인 방법

- 단위 테스트 → `uv run pytest -q`(ai). 조항 테스트는 고치기 전 코드로 실패를 확인한다
- 정적 검사 → `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`
- 서버(머지·배포 뒤) → `reextract-docs --ids NV-GH-839-1 --apply`. GMS 응답은 캐시에 있다

## 하지 않을 것

- 일반 재추출(`reextract`, 500)의 같은 문제. 처리 기록을 재생하는 10곳은 걸리지 않았다

## 열린 질문

- 없음
