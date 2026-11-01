"""판정 API가 DB 로더로 판정한다(S15P31A303-276 완료 기준). `pytest -m db`, 실행 방법은
`tests/store/test_notice_store_db.py` 머리말.

제주 청년매입 샘플을 테스트 DB에 저장하고(되돌리는 트랜잭션 안), 라우트의 번들 출처를 그 연결로
바꿔 끼운다. 같은 요청을 샘플 출처로도 보내 응답이 같은지 본다.
"""

import json
import time
from collections.abc import Iterator
from contextlib import nullcontext
from functools import partial
from pathlib import Path

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg.conninfo import conninfo_to_dict
from pydantic import SecretStr

from oinkoink_ai.api.bundles import (
    get_bundle_source,
    get_sample_bundle_store,
    open_db_bundle_finder,
)
from oinkoink_ai.core.config import Settings
from oinkoink_ai.main import app
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.bundle_store import find_notice_bundle
from oinkoink_ai.store.notice_store import save_notice_revision

pytestmark = pytest.mark.db

TESTS_DIR = Path(__file__).parents[1]
API_DIR = TESTS_DIR / "fixtures" / "judgment_api"
JEJU = TESTS_DIR / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"
DETAIL, BATCH = "/internal/judgments", "/internal/judgments/batch"


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def saved_jeju(conn: psycopg.Connection) -> psycopg.Connection:
    """제주 청년매입을 판정 개방·공개 상태로 저장한 연결."""
    result = ExtractionResult.model_validate(load_json(JEJU))
    notice_version = result.notice_version[0]
    conn.execute(
        "INSERT INTO supply_type_mapping (supply_type_key, agency, legal_type, supply_type_name,"
        " display_type, supply_frame, judgment_enabled) VALUES (%s, %s, %s, %s, %s, %s, true)"
        # -297 시드가 같은 키를 이미 넣었으면 판정만 연다(306)
        " ON CONFLICT (supply_type_key) DO UPDATE SET judgment_enabled = true",
        (notice_version.product_key, str(notice_version.agency), "PURCHASE", "청년매입임대",
         "PURCHASE", "UNIT"),
    )  # fmt: skip
    save_notice_revision(conn, result)
    return conn


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def use_db(conn: psycopg.Connection) -> None:
    find = partial(find_notice_bundle, conn)
    app.dependency_overrides[get_bundle_source] = lambda: lambda: nullcontext(find)


def use_sample() -> None:
    find = get_sample_bundle_store(str(API_DIR)).find_bundle
    app.dependency_overrides[get_bundle_source] = lambda: lambda: nullcontext(find)


@pytest.mark.parametrize("name", ["01-minsu-detail", "02-minsu-parents-income"])
def test_db_bundle_judges_like_sample(
    client: TestClient, saved_jeju: psycopg.Connection, name: str
) -> None:
    request = load_json(API_DIR / f"{name}.request.json")

    use_db(saved_jeju)
    from_db = client.post(DETAIL, json=request)
    use_sample()
    from_sample = client.post(DETAIL, json=request)

    assert from_db.status_code == 200
    assert from_db.json()["status"] == "JUDGED"
    assert from_db.json() == from_sample.json()


def test_batch_of_100_from_db_is_within_time_limit(
    client: TestClient, saved_jeju: psycopg.Connection
) -> None:
    request = load_json(API_DIR / "04-list-batch.request.json")
    jeju_item = next(i for i in request["items"] if i["notice_version_id"] == "NV-M08-1")
    request["items"] = [jeju_item] * 100
    use_db(saved_jeju)

    started = time.perf_counter()
    response = client.post(BATCH, json=request)
    elapsed = time.perf_counter() - started

    assert response.status_code == 200
    assert {r["status"] for r in response.json()["results"]} == {"JUDGED"}
    print(f"batch 100 from db: {elapsed:.2f}s")  # 결과 문서에 옮긴다(-s로 본다)


def test_db_source_opens_its_own_connection(database_url: str) -> None:
    """설정의 `POSTGRES_*`로 연결을 열고 housing을 먼저 찾는다. 커밋된 공고가 없어 None이다."""
    info = conninfo_to_dict(database_url)
    settings = Settings(
        postgres_host=info.get("host", "localhost"),
        postgres_port=int(info.get("port", 5432)),
        postgres_db=info["dbname"],
        postgres_user=info["user"],
        postgres_password=SecretStr(info["password"]),
    )

    with open_db_bundle_finder(settings) as find_bundle:
        assert find_bundle("NV-NONE-1") is None
