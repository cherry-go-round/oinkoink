# S15P31A303-548 — GH 다시 보기가 내용이 같은 첨부 때문에 매 배치 새 버전을 만드는 것 고치기

## 1. 머리말

- 티켓: [S15P31A303-548](https://ssafy.atlassian.net/browse/S15P31A303-548)
- 브랜치: `fix/S15P31A303-548-gh-recheck-same-attachment`
- 계획서: [S15P31A303-548-gh-recheck-same-attachment.md](../../plan/ai/S15P31A303-548-gh-recheck-same-attachment.md)
- 한 줄 요약: 다시 보기의 「알던 첨부 주소」를 현재 버전의 문서 행 주소와 성공한 첨부 수집시도 주소의 합집합으로 바꿨다. 상세의 첨부 주소도 저장할 때와 같은 `redact_url` 형태로 맞춰 비교한다. 내용이 같은 첨부가 둘이어도 바뀌지 않은 공고를 「바뀜」으로 보지 않는다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/store/collect_store.py` | `list_recheck_notices`의 `document_urls`: 문서 행 주소(NULL 제외) ∪ 현재 버전에 연결된 성공한 `ATTACHMENT` 수집시도 주소. `RecheckNotice` 설명 |
| `ai/src/oinkoink_ai/collect/base.py` | `recheck_notice`가 상세 첨부 주소에 `redact_url`을 적용해 비교. 설명 |
| `ai/tests/collect/test_base.py` | 쿼리에 공백·한글이 있는 주소를 저장 형태로 알던 경우 바뀌지 않음, 갱신 시각이 다르면 바뀜 |
| `ai/tests/worker/test_batch.py` | DB 테스트: 내용이 같은 이미지 둘로 저장한 GH 공고. 문서 행에는 두 번째 주소가 없지만, 알던 주소에는 둘 다 있고 다시 보기에서 `recollected`가 생기지 않는다 |

스키마·저장 방식·문서 ID 규칙은 바꾸지 않았다.

## 3. 코드

- **원인**: 문서 ID가 내용 해시(`DOC-{content_hash[:16]}`)라, 내용이 같은 첨부 두 개는 문서 행이 첫 주소 하나만 남는다. 다시 보기는 문서 행 주소만 알던 주소로 써서, 두 번째 주소가 매번 새 첨부로 보였다.
- **합집합인 이유**: 문서 행만 쓰면 내용이 같은 첨부가 빠진다. 수집시도만 쓰면 받지 않는 링크 첨부(`LINK_ONLY`)가 빠진다. GH 845의 `DtlSn=4`가 그런 경우로, 수집시도는 없고 문서 행만 있다. 그래서 둘을 합친다.
- **실패한 첨부는 넣지 않았다**: 지금처럼 다음 다시 보기에서 「바뀜」으로 보고 다시 받는다.
- **이미 저장된 공고에도 바로 적용된다**: 첨부 수집시도는 저장 뒤 공고 버전에 연결되기 때문이다(`_append_attempts`).
- **`redact_url` 맞추기**: 저장한 주소는 인증키를 지우며 쿼리를 다시 인코딩한다(`parse_qsl`→`urlencode`). 상세에서 읽은 주소도 같은 함수를 거쳐야 공백·한글이 든 주소를 같은 첨부로 본다. 인증키가 없는 ASCII 주소는 결과가 같다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`(ai) | 통과 |
| `uv run pytest -q`(ai 전체) | 1794 passed, 49 skipped(DB 테스트) |
| 로컬 Docker `postgres:18.6`(`pg-test`, `oinkoink_test`)에서 `TEST_DATABASE_URL=… uv run pytest -m db -q` | 49 passed(새 DB 테스트 포함) |
| 새 DB 테스트를 예전 `collect_store.py`로 돌림 | 실패: 알던 주소에 `https://lh/img/2`가 없음. 고친 코드로 되돌리면 통과. 테스트가 이 문제를 잡는다 |
| 서버 `housing.notice_version` 공고별 버전 수(읽기 전용) | 23개 공고 모두 버전 1. 반복해 쌓인 GH 공고 없음 → 정리할 것 없음 |
| 서버에서 옛 쿼리와 새 쿼리의 알던 주소 비교(읽기 전용, 현재 버전 23개) | 달라진 것은 LH `NV-LH-2015122300020995-1` 하나. 내용이 같아 문서 행에서 빠졌던 이미지 주소 4개가 더해지고 빠진 주소는 없음. GH 845는 그대로(2개) |

- 최신 기준 브랜치 반영 여부: 549 머지 뒤 `origin/develop`에서 브랜치를 땄다. 커밋 전에 다시 fetch해 확인한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(사람 몫).
- 남은 작업·위험: 없음. LH·SH는 다시 보기 대상이 아니라 이번 변경의 영향을 받지 않는다. 같은 모양의 LH 공고(`…20995`)가 있지만 지금은 영향이 없다.
