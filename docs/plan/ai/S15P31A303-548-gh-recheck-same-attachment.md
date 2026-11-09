# S15P31A303-548 — GH 다시 보기가 내용이 같은 첨부 때문에 매 배치 새 버전을 만드는 것 고치기

## 티켓·완료 기준

- 티켓: [S15P31A303-548](https://ssafy.atlassian.net/browse/S15P31A303-548)
- 브랜치: `fix/S15P31A303-548-gh-recheck-same-attachment`
- 크기: 보통(조회 SQL 하나와 비교 한 줄, 테스트)
- 완료 기준:
  - [ ] 서버 DB에서 버전이 반복해 쌓인 GH 공고가 있는지 확인한다(읽기 전용)
  - [ ] 내용이 같은 첨부가 둘이어도 실제로 바뀌지 않은 공고는 바뀌었다고 보지 않는다(단위 테스트)
  - [ ] 첨부가 더해지거나 바뀐 경우는 지금처럼 잡는다(단위 테스트)
  - [ ] 이미 쌓인 버전이 있으면 정리 방법을 정해 결과 문서에 적는다
  - [ ] pytest·ruff, 결과 문서, 리뷰와 develop Merge

## 왜 필요한가

GH 다시 보기(366)는 상세의 첨부 URL 집합과 저장한 공고의 「알던 URL」 집합을 비교한다(`collect/base.py`의 `recheck_notice`). 알던 URL은 현재 버전의 `notice_document.source_url`이다(`store/collect_store.py`의 `list_recheck_notices`). 문서 ID는 내용 해시로 정한다(`worker/batch.py`의 `_build_extra_documents`, `DOC-{content_hash[:16]}`). 그래서 내용이 같은 첨부 두 개는 문서 행이 하나만 남고 두 번째 URL은 알던 URL에 없다. 결과적으로 매 배치 「첨부가 바뀜」이 되어 같은 공고의 새 버전이 쌓이고, 그때마다 추출 크레딧(공고당 약 3,900)과 GH 처리 몫을 쓴다.

함께 확인한 것: 문서·수집시도에 남기는 URL은 `redact_url`(인증키 제거)을 거친다. 이 함수는 쿼리를 다시 인코딩하므로, 쿼리에 공백·한글이 있는 첨부 주소는 원래 문자열과 달라질 수 있다. 상세에서 읽은 주소는 그대로 비교하므로 같은 첨부도 다르다고 볼 수 있다.

서버 확인(11/09, 읽기 전용):

- 저장된 23개 공고 모두 버전 1이다. 반복해 쌓인 버전은 없어 정리할 것이 없다.
- GH 845는 다시 보기 대상이고 지금은 「바뀜」이 아니다. 문서 행이 2개다. `DtlSn=3`은 받은 첨부이고, `DtlSn=4`는 받지 않는 링크 첨부라 수집시도가 없고 문서 행만 있다.
- 같은 문제가 데이터에 실제로 있다. LH `NV-LH-2015122300020995-1`은 성공한 첨부 수집시도가 10개인데 문서 행은 8개다. 이미지 4개가 내용이 같아 합쳐졌다. LH는 다시 보기 대상이 아니라 지금 영향은 없지만, GH 공고도 같은 모양이면 매 배치 새 버전이 생긴다.
- 그래서 알던 URL은 「문서 행 ∪ 성공한 첨부 수집시도」여야 한다. 문서 행만 쓰면 내용이 같은 첨부가 빠진다. 수집시도만 쓰면 링크 첨부가 빠진다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/store/collect_store.py`의 `list_recheck_notices`: 알던 URL을 현재 버전의 문서 URL과, 같은 버전에 연결된 성공한 첨부 수집시도의 URL을 합친 집합으로 바꾼다. 조건은 `collect_attempt.notice_version_id`가 현재 버전, `target='ATTACHMENT'`, `result='SUCCESS'`다.
  - 첨부 수집시도는 저장 뒤 공고 버전에 연결된다(`_append_attempts`). 그래서 이미 저장된 공고에도 바로 적용되고 스키마 변경이 없다.
  - 실패한 첨부는 지금처럼 알던 URL에 넣지 않는다. 다음 다시 보기에서 다시 받는다.
- `ai/src/oinkoink_ai/collect/base.py`의 `recheck_notice`: 상세의 첨부 주소에 `redact_url`을 적용한 뒤 비교한다. 저장된 값과 같은 형태로 맞추는 것이다. 「저장 때 없던 첨부」 이름(`changed_labels`)도 같은 방식으로 고른다.
- `RecheckNotice.document_urls` 이름은 그대로 두고, 주석을 「문서 행과 성공한 첨부 수집시도의 URL」로 고친다.
- 테스트
  - `ai/tests/collect/`의 다시 보기 단위 테스트: 쿼리에 공백이 있는 주소를 저장 형태(`redact_url`)로 알던 경우 바뀌지 않음으로 본다. 첨부가 더해지거나 주소가 바뀌면 지금처럼 바뀜으로 본다.
  - `ai/tests/worker/test_batch.py`의 DB 테스트(`test_batch_rechecks_saved_gh_notice` 틀): 내용이 같은 첨부 두 개로 저장한 GH 공고를 다시 보면 `recollected`가 생기지 않고, 첨부를 더하면 생긴다.
- 문서: 이 계획서, `docs/result/ai/S15P31A303-548-gh-recheck-same-attachment.md`

## 검증 — 단계 → 확인 방법

- 단위 테스트·정적 검사: ai 폴더에서 `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`, `uv run pytest`
- DB 테스트: 이 PC에는 Docker가 없어 `TEST_DATABASE_URL` DB 테스트는 건너뛴다. MR CI(Testcontainers)에서 도는 것을 확인하고 결과 문서에 적는다.
- 서버 확인(읽기 전용)
  - GH 공고별 버전 수: 11/09 조회로는 23개 공고 모두 버전 1이다.
  - 현재 버전의 문서 URL 수와 성공한 첨부 수집시도 URL 수가 다른 GH 공고: 이번 수정으로 「바뀜」이 사라질 공고다.
  - 새 SQL을 읽기 전용으로 돌려 GH 다시 보기 대상의 알던 URL이 어떻게 달라지는지 본다.

## 하지 않을 것

- 이미 쌓인 버전 정리: 서버에 해당 공고가 없으면 하지 않는다. 있으면 정리 방법만 결과 문서에 적고 DB는 쓰지 않는다.
- 문서 ID를 URL 기준으로 바꾸거나 같은 내용 첨부를 문서 행 둘로 남기는 저장 방식 변경
- 다시 보기 대상 고르기(마감·최근 공고), LH·SH 다시 보기

## 열린 질문

- 없음. `redact_url` 맞추기는 같은 「바뀌지 않았는데 바뀜으로 보는」 문제라 함께 넣었다. 빼야 하면 알려 달라.
