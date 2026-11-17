"""평면도 채우기 단계(623). DB 대신 가짜 연결과 저장 함수를 쓴다."""

from collections import Counter
from contextlib import contextmanager
from dataclasses import replace
from datetime import datetime
from typing import Any

import pytest

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.floor_plan import FloorPlanRef, FloorPlanSearch, FloorPlanSource, FloorPlanTarget
from oinkoink_ai.schema.codes import Agency, DocumentKind, FileFormat
from oinkoink_ai.store.complex_links import ComplexLinkSummary
from oinkoink_ai.store.floor_plan_store import StoredFloorPlan
from oinkoink_ai.worker import batch, floor_plans

JPG = b"\xff\xd8\xff\xe0" + b"0" * 32
TARGET = FloorPlanTarget("NV-LH-1-1", Agency.LH, "https://lh.example/plan")
GOOD = FloorPlanRef(FloorPlanSource.LH_NOTICE, "https://lh.example/a.jpg", "31A.jpg", "31A(청년)")
HTML = FloorPlanRef(FloorPlanSource.MYHOME, "https://myhome.example/b", "39A.jpg", "39A")
FAILED = FloorPlanRef(FloorPlanSource.SH_HOUSEINFO, "https://sh.example/c.jpg", "17", "17")


class FakeStore:
    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}

    def has_object(self, key: str) -> bool:
        return key in self.objects

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        self.objects[key] = body


class FakeClient:
    def fetch_bytes(self, url: str) -> bytes:
        if url == FAILED.image_url:
            raise ExternalServiceError("floor_plan", "HTTP 404", status_code=404, retryable=False)
        return b"<html>not image</html>" if url == HTML.image_url else JPG


class FakeFinder:
    def __init__(self, refs: list[FloorPlanRef]) -> None:
        self.refs = refs
        self.targets: list[FloorPlanTarget] = []

    def fetch_floor_plans(self, target: FloorPlanTarget) -> FloorPlanSearch:
        self.targets.append(target)
        return FloorPlanSearch(refs=self.refs, complexes=2, complexes_matched=1, errors=1)


@contextmanager
def _fake_connect():
    yield object()


def _patch_store(monkeypatch: pytest.MonkeyPatch, *, existing: int = 0) -> list[Any]:
    added: list[Any] = []
    monkeypatch.setattr(floor_plans, "count_floor_plan_documents", lambda conn, v: existing)
    monkeypatch.setattr(floor_plans, "find_floor_plan_target", lambda conn, v: TARGET)

    def _add(conn: object, version: str, documents: list[Any]) -> int:
        added.extend(documents)
        return len(documents)

    monkeypatch.setattr(floor_plans, "add_notice_documents", _add)

    def _keys(conn: object, version: str) -> ComplexLinkSummary:
        return ComplexLinkSummary(version, floor_plans=Counter(KEYED=1, UNMATCHED=2))

    monkeypatch.setattr(floor_plans, "save_floor_plan_keys", _keys)
    return added


def test_update_downloads_images_and_adds_documents(monkeypatch: pytest.MonkeyPatch) -> None:
    added = _patch_store(monkeypatch)
    store = FakeStore()
    at = datetime(2026, 11, 10, 9, 0)

    counts = floor_plans.update_notice_floor_plans(
        _fake_connect, store, FakeClient(), FakeFinder([GOOD, HTML, FAILED]), "NV-LH-1-1",
        now=lambda: at,
    )  # fmt: skip

    good, html, failed = added
    assert good.document_kind is DocumentKind.OTHER and good.file_format is FileFormat.OTHER
    assert (good.source_category_label, good.house_type, good.source_label) == (
        "평면도",
        "31A(청년)",
        "31A.jpg",
    )
    assert good.s3_key is not None and good.s3_key.endswith(".jpg")
    assert store.objects[good.s3_key] == JPG
    assert good.document_id == f"DOC-{good.content_hash[:16]}"
    # 받지 못한 장은 주소만 남긴다(HTML 응답·404)
    for document in (html, failed):
        assert document.s3_key is None and document.content_hash is None
        assert document.document_id.startswith("DOC-URL-")
    assert counts == Counter(
        added=3,
        downloaded=1,
        download_failed=2,
        complexes=2,
        complexes_matched=1,
        errors=1,
        keyed=1,  # 더한 뒤 주택형 키를 채운다(799)
    )


def test_update_keeps_floor_plans_when_keys_fail(monkeypatch: pytest.MonkeyPatch) -> None:
    added = _patch_store(monkeypatch)

    def _fail(conn: object, version: str) -> None:
        raise RuntimeError("DB 끊김")

    monkeypatch.setattr(floor_plans, "save_floor_plan_keys", _fail)

    counts = floor_plans.update_notice_floor_plans(
        _fake_connect, FakeStore(), FakeClient(), FakeFinder([GOOD]), "NV-LH-1-1"
    )

    assert len(added) == 1 and counts["added"] == 1 and counts["keyed"] == 0


def test_update_skips_version_with_floor_plans(monkeypatch: pytest.MonkeyPatch) -> None:
    added = _patch_store(monkeypatch, existing=2)
    finder = FakeFinder([GOOD])

    counts = floor_plans.update_notice_floor_plans(
        _fake_connect, FakeStore(), FakeClient(), finder, "NV-LH-1-1"
    )

    assert counts == Counter(skipped=1) and finder.targets == [] and added == []


def test_batch_floor_plan_failure_does_not_raise() -> None:
    counts: Counter[str] = Counter()

    def _fail(version: str) -> Counter[str]:
        raise RuntimeError("DB 끊김")

    batch._save_floor_plans("NV-LH-1-1", _fail, counts)
    batch._save_floor_plans(
        "NV-LH-1-1", lambda v: Counter(added=2, errors=1, download_failed=1), counts
    )
    batch._save_floor_plans("NV-LH-1-1", None, counts)

    assert counts == Counter(floor_plan_failed=1, floor_plans=2, floor_plan_errors=2)


def test_refresh_updates_known_rows_and_adds_new(monkeypatch: pytest.MonkeyPatch) -> None:
    added = _patch_store(monkeypatch, existing=3)
    updates: list[tuple[int, dict[str, Any], str | None]] = []
    known = {
        GOOD.image_url: StoredFloorPlan(row_id=1, has_file=True),
        HTML.image_url: StoredFloorPlan(row_id=2, has_file=False),
    }
    monkeypatch.setattr(floor_plans, "list_floor_plan_documents", lambda conn, v: known)

    def _update(conn: object, row_id: int, payload: dict[str, Any], **values: Any) -> None:
        updates.append((row_id, payload, values["s3_key"]))

    monkeypatch.setattr(floor_plans, "update_floor_plan_document", _update)
    with_complex = replace(GOOD, complex_name="정선사북 행복주택")

    counts = floor_plans.update_notice_floor_plans(
        _fake_connect, FakeStore(), FakeClient(), FakeFinder([with_complex, HTML, FAILED]),
        "NV-LH-1-1", refresh=True,
    )  # fmt: skip

    # 받아 둔 행은 칸만 고치고 다시 받지 않는다. 못 받았던 행은 다시 받아 본다(여기서도 HTML 응답)
    assert updates == [
        (1, {"house_type": "31A(청년)", "complex_name": "정선사북 행복주택"}, None),
        (2, {"house_type": "39A", "complex_name": None}, None),
    ]
    assert [d.source_url for d in added] == [FAILED.image_url]  # 없던 행은 더한다
    assert (counts["updated"], counts["added"], counts["download_failed"]) == (2, 1, 2)
