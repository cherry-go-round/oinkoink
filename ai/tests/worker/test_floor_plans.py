"""평면도 채우기 단계(623). DB 대신 가짜 연결과 저장 함수를 쓴다."""

from collections import Counter
from contextlib import contextmanager
from datetime import datetime
from typing import Any

import pytest

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.floor_plan import FloorPlanRef, FloorPlanSearch, FloorPlanSource, FloorPlanTarget
from oinkoink_ai.schema.codes import Agency, DocumentKind, FileFormat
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
        added=3, downloaded=1, download_failed=2, complexes=2, complexes_matched=1, errors=1
    )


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
