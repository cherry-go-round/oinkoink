# S15P31A303-461 — 옛 이름 공개 차수를 모두 바꾼 뒤 판정 엔진 규칙 변환층 지우기

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-461
- 브랜치: `refactor/S15P31A303-461-remove-legacy-rule-fields` (`origin/develop` a5d92241에서 땄다)
- 계획서: [S15P31A303-461-remove-legacy-rule-fields.md](../../plan/ai/S15P31A303-461-remove-legacy-rule-fields.md)
- 한 줄 요약: 서비스에서 판정에 들어가는 공개 차수에는 옛 칸 이름이 0건이었다. 그래서 판정 엔진의 옛 이름 변환층(`judgment/legacy_fields.py`)을 지우고 엔진을 0.8.4로 올렸다. 테스트 샘플은 지우기 전 변환으로 한 번 바꿔 써서, 엔진이 읽는 값이 지금과 같다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/legacy_fields.py` | 지움 |
| `ai/src/oinkoink_ai/judgment/bundle.py`·`store/bundle_store.py`·`api/bundles.py` | 변환 호출을 빼고 추출 결과를 그대로 씀 |
| `ai/src/oinkoink_ai/judgment/engine.py`, `backend/src/main/resources/application.yml` | 엔진 버전 0.8.3 → 0.8.4 |
| `judgment/context.py`·`classify.py` | `UNSUPPORTED|` 설명을 「추출이 붙이는 카탈로그 밖 칸」으로 고침 |
| `judgment/README.md`·`api/README.md`·`catalog/README.md` | 변환층 설명을 지우거나 「-461에서 지웠다」로 고침. 옛 목록 → 카탈로그 표는 기록으로 둠 |
| `ai/tests/fixtures/extraction_samples/*.json`(4개)·`judgment_cases/`(MT-01·MT-02·U4-23·U4-24) | 조건식의 옛 칸 이름을 카탈로그 이름으로 바꿈(뿌리 46개) |
| `ai/tests/fixtures/schema_examples/rule-m08-rank2.json` | 세대원 `total_asset` → `total_assets`(스키마 모델 예시라 판정과 무관) |
| 두 픽스처 README | 칸 이름 설명을 지금 이름으로 고침 |
| `ai/tests/judgment/test_legacy_fields.py` | 지움 |
| `ai/tests/extract/test_columns.py` | 변환층 시험 3종을 지우고, 규칙 샘플이 카탈로그 이름만 쓰는지 보는 시험을 더함 |
| `tests/judgment/test_evaluate.py`·`tests/store/test_bundle_store_db.py`·`tests/judgment/test_engine.py` | 변환 없이 읽음, 주석 고침 |
| `tests/judgment/test_points.py`·`test_documents.py` | 시험용 칸 바꾸기를 새 모양에 맞춤. 본인 장애 `contains registered_disabled_relations [SELF]` → `is_severely_disabled_employment_act == true`, 세대원 `UNSUPPORTED|is_disabled`·`UNSUPPORTED|is_basic_livelihood` → 시험용 이름 |
| `tests/extract/test_change_summary.py` | 미혼 규칙이 any 두 비교가 되어, 바꾸는 자리를 첫 비교로 옮김 |

## 3. 코드

### 0건 확인

- **조회.** SSH로 서버 `oinkoink-ai-api` 컨테이너(이미지 `oinkoink-ai:514bc311`, 변환층이 아직 있는 코드)에서 아래 스크립트를 돌렸다. 연결은 `read_only = True`다.
- **실행 시각.** 2026-11-19 13:11:37 ~ 13:11:41 KST(04:11:37~04:11:41 UTC).
- **세는 법.** 칸 이름 글자로 검색하지 않았다. 세대원 `monthly_income`처럼 옛 이름과 카탈로그 이름이 같은 칸이 있어 오탐이 난다. 대신 공고 버전마다 현재 공개 차수를 판정 API와 같게 읽고(`get_extraction_result(with_sources=False)`), 변환 함수가 바꾸는 것이 있는지 `model_dump`로 비교했다.

결과:

| 항목 | 수 |
| --- | ---: |
| 공개 차수가 있는 공고 버전 | 129 |
| 판정 열린 상품 | 115 |
| 다른 스키마 버전 | 0 |
| 변환이 바꾸는 차수 | 3 |

변환이 바꾸는 3건:

| 공고 버전 | 차수 | 남은 옛 칸 |
| --- | ---: | --- |
| `NV-QA07-1` | 0 | 8개(`owns_house_self`·`study_work_status`·`total_asset`·세대원 `same_registry` 등) |
| `NV-QA13-1` | 0 | 13개(위에 `school_*`·`income_base_*`·`is_householder` 등) |
| `NV-QA17-1` | 1 | 19개(위에 세대원 `alive`·`parents_divorced`·수급 칸 등) |

- 셋 다 QA 테스트 공고다. 2026-11-16 11:02에 서비스에서 내렸고(`notice.hidden_at`, 사유 「QA 테스트 공고라 서비스에서 내림」), QA 공고 4건이 모두 내려져 있다.
- BE는 판정을 공고 id로 현재 버전을 찾는 데서 시작하고, 그 조회가 `hidden_at is null`로 거른다(`JdbcNoticeTrackQueryRepository.findCurrentVersion`). 컬럼 설명(`V202611131100__add_notice_hidden.sql`)도 숨긴 공고를 판정 입력에서 뺀다고 적는다. 목록 묶음 판정의 경로는 따로 읽어 보지 않았다.
- 그래서 「서비스에서 판정에 들어가는 공개 차수」 기준 0건으로 보고 진행했다(재현님 결정).

<details>
<summary>조회 스크립트</summary>

```python
"""S15P31A303-461: 공개 차수 가운데 옛 칸 이름 변환층이 바꾸는 것이 남았는지 센다. 읽기만 한다.

    ssh … 'docker exec -i oinkoink-ai-api python -I - -' < count_legacy_revisions.py
"""
import json, sys
from datetime import UTC, datetime
import psycopg
from psycopg.rows import dict_row
from oinkoink_ai.core.config import get_settings
from oinkoink_ai.judgment import legacy_fields as lf
from oinkoink_ai.schema import SCHEMA_VERSION
from oinkoink_ai.store.db import build_conninfo
from oinkoink_ai.store.notice_store import get_extraction_result

OLD_USER = set(lf.USER_RENAMES) | set(lf.USER_UNSUPPORTED)
OLD_MEMBER = set(lf.MEMBER_RENAMES) | set(lf.MEMBER_UNSUPPORTED)

def list_old_names(value, found):  # 바뀐 차수의 옛 칸 이름(보고용)
    if isinstance(value, dict):
        for k, v in value.items():
            if k == "user" and v in OLD_USER: found.add(f"user:{v}")
            elif k == "member" and v in OLD_MEMBER: found.add(f"member:{v}")
            list_old_names(v, found)
    elif isinstance(value, list):
        for v in value: list_old_names(v, found)
    return found

conn = psycopg.connect(build_conninfo(get_settings()), row_factory=dict_row)
conn.read_only = True
with conn, conn.cursor() as cur:
    cur.execute("""
        SELECT v.source_notice_version_id AS vid, v.rule_revision, v.schema_version,
               r.published_at::text AS published_at,
               COALESCE(m.judgment_enabled, false) AS judgment_enabled
        FROM notice_version v
        JOIN notice n ON n.notice_id = v.notice_id
        LEFT JOIN supply_type_mapping m ON m.supply_type_mapping_id = n.supply_type_mapping_id
        JOIN notice_revision r
            ON r.notice_version_id = v.notice_version_id AND r.rule_revision = v.rule_revision
        WHERE r.published_at IS NOT NULL
        ORDER BY v.source_notice_version_id""")
    for v in cur.fetchall():
        if v["schema_version"] != SCHEMA_VERSION:
            print(v["vid"], "OTHER_SCHEMA"); continue
        extraction = get_extraction_result(conn, v["vid"], v["rule_revision"], with_sources=False)
        converted = lf.replace_legacy_rule_fields(extraction)
        before = extraction.model_dump(mode="json")
        if converted is not extraction or converted.model_dump(mode="json") != before:
            print(v["vid"], v["rule_revision"], sorted(list_old_names(before, set())))
```

실제로 돌린 것은 같은 내용에 시각·합계를 JSON으로 내는 부분을 더한 것이다.

</details>

### 샘플 바꾸기

- 변환층을 지우기 전에 그 변환 함수(`_replace_value`)로 샘플을 한 번 바꿔 썼다(일회용 스크립트).
  - 조건식 뿌리(`all`·`any`·`not`·`cmp`·`between`·`in`·`contains`·`quantify` 노드)만 바꿨고, 바뀐 뿌리만 다시 썼다. 파일의 나머지 모양·순서·들여쓰기는 그대로다.
  - 정답 케이스는 `patch`만 바꿨다. 요청 사람 칸은 이미 카탈로그 이름이다(-414).
- 모양이 바뀐 옛 칸은 변환과 같은 조건이 됐다.
  - `is_married == false`는 `is_married_or_engaged == false` 또는 `is_engaged == true`가 됐다.
  - `study_work_status in [UNIVERSITY, JOB_SEEKER]`는 `is_university_student`와 `is_job_seeker`를 any로 묶은 조건이 됐다.
  - 대응 칸이 없는 옛 세대원 칸은 변환이 읽던 대로 `UNSUPPORTED|alive` 등 판정 불가 칸으로 적었다. 그래서 182 정답(제주 부모 세대범위 R-M08-05·07·09의 NEEDS_REVIEW 등)이 바뀌지 않는다.
- **같은지 확인.** 아래 두 결과의 `model_dump`가 16개 모두 같다.
  - 바꾼 파일을 그대로 읽은 결과
  - 바꾸기 전 파일(`git show HEAD:`)을 변환층으로 읽은 결과
  - 대상은 샘플 4개와 정답 케이스 12개다. 정답 케이스는 patch를 입힌 입력으로 비교했다.

### 남긴 것

- `UNSUPPORTED|` 접두어 처리는 지우지 않았다. 티켓 본문은 지우라고 했지만 지금도 쓰는 곳이 있다.
  - 추출(`extract/convert.py`)이 카탈로그 밖 칸 이름 앞에 붙인다.
  - 빠뜨린 조항 규칙의 `natural_key`(`validate/finalize.py`)도 이 접두를 쓴다.
  - 엔진 `display.py`와 BE `JdbcNoticeQueryRepository`가 그 키를 읽는다.
- 그 밖에 남긴 것:
  - `tests/conftest.py`의 옛 칸 목록과 `tests/fixtures/llm_outputs`: 226 LLM 기록의 옛 이름으로, 카탈로그 밖 칸 변환을 시험하는 입력이다.
  - BE 테스트 데이터의 옛 이름: BE는 엔진을 돌리지 않는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 0건 확인 스크립트(서버 `oinkoink-ai-api`, 읽기 전용) | 129건 중 3건, 모두 숨긴 QA 공고(위 표) |
| 숨김 확인(같은 컨테이너, 읽기 전용 조회) | 3건 모두 `hidden_at` 2026-11-16 11:02, QA 공고 4건 모두 숨김 |
| 샘플 바꾸기 전후 `model_dump` 비교(위 절) | 16개 모두 같음 |
| `uv run ruff check .`, `uv run ruff format --check .`(`ai/`) | 통과 |
| `uv run pytest`(`ai/`) | 2687 passed, 66 skipped. 182 정답(`tests/judgment/test_cases.py`·`test_evaluate.py`)과 엔진·버전 맞춤(`test_engine_version_sync.py`) 포함. 첫 실행에서 9건이 실패했다. 테스트 안에서 샘플의 옛 칸 이름을 찾아 바꾸던 곳(`test_points.py`·`test_documents.py`·`test_change_summary.py`)이었고, 바뀐 이름·모양에 맞춘 뒤 모두 통과 |
| 평가셋 재실행: 서버에서 평가셋 공고 28건의 현재 공개 차수를 `revision_metrics export --revision current`로 내보냄(읽기 전용, 04:36 UTC) → 같은 파일로 `python -m oinkoink_ai.evaluation --extraction-dir …`를 엔진 0.8.3(`eval-20261119T043644Z`)과 0.8.4(`eval-20261119T044312Z`)로 실행 | 아래 |

| 엔진 | 사례 | 경로 | 경로 일치 | 잘못된 지원 가능(공고·경로·순위) | 처리 실패 | 합격 상품 |
| --- | ---: | ---: | ---: | --- | ---: | --- |
| 0.8.3(지우기 전) | 311 | 510 | 503 | 0·0·0 | 0 | 12/14 |
| 0.8.4(지운 뒤) | 311 | 510 | 503 | 0·0·0 | 0 | 12/14 |

- 사례 311개의 채점 결과가 두 엔진에서 하나도 다르지 않다.
- 불합격 2개 상품은 지우기 전부터 그렇다. 영구임대는 경로 42/44, 수요자맞춤형 매입임대는 15/20이다. 이 티켓과 무관하다.
- 생략·실행 불가 항목과 이유:
  - BE 테스트: 바꾼 것이 설정 기본값 한 줄이다. AI 테스트 `tests/judgment/test_engine_version_sync.py`가 두 값이 같은지 본다.
  - DB 테스트: skipped 66건 중 61건은 `TEST_DATABASE_URL`이 없어 건너뛴 DB 테스트다. 그래서 고친 `tests/store/test_bundle_store_db.py`는 이 PC에서 돌지 않았다. CI의 DB 테스트에서 확인된다.
- 최신 기준 브랜치 반영 여부: 11/19 `git fetch` 뒤 `origin/develop`이 땄을 때와 같은 a5d92241이다.

## 5. 남은 것·위험

- 미충족 완료 기준: 리뷰와 develop Merge.
- 남은 작업·위험:
  - 숨긴 QA 공고 3건(`NV-QA07-1`·`NV-QA13-1`·`NV-QA17-1`)은 옛 이름 규칙이 그대로다. 다시 보이게 하면 엔진이 옛 칸을 카탈로그에 없는 칸으로 읽어 판정이 틀릴 수 있다. 다시 열 일이 생기면 새 이름 차수부터 만든다.
  - 엔진 버전이 올라 BE의 기존 판정 기록은 재사용되지 않는다. 공고를 열 때 다시 판정한다. 결과는 같다(평가셋 311사례 동일).
  - BE 설정은 환경 변수 `JUDGMENT_ENGINE_VERSION`이 기본값보다 앞선다. 11/19 서버 `/opt/oinkoink/env/*.env`에는 이 값이 없어 기본값 0.8.4를 쓴다.
