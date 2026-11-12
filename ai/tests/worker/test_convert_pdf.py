"""HWP·HWPX 보기용 PDF 변환(S15P31A303-523). soffice 없이 변환 함수를 바꿔 끼운다."""

import hashlib
from contextlib import contextmanager
from datetime import datetime

from oinkoink_ai.schema.codes import DocumentKind, FileFormat
from oinkoink_ai.schema.models import Document
from oinkoink_ai.store.converted_documents import UnconvertedFile
from oinkoink_ai.store.object_store import MemoryObjectStore
from oinkoink_ai.worker import convert_pdf
from oinkoink_ai.worker.convert_pdf import (
    attach_converted_pdfs,
    backfill_converted_pdfs,
    build_pdf_converter,
    convert_to_pdf,
    ensure_converted_pdf,
)


def _document(content: bytes, file_format: FileFormat, *, s3_key: bool = True) -> Document:
    content_hash = hashlib.sha256(content).hexdigest()
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id="NV-X-1",
        document_kind=DocumentKind.FORM,
        file_format=file_format,
        source_label="양식",
        source_url="https://x/1",
        s3_key=f"raw/{content_hash}.bin" if s3_key else None,
        content_hash=content_hash if s3_key else None,
        collected_at=datetime.fromisoformat("2026-11-08T19:00:00+09:00"),
    )


class _Converter:
    def __init__(self, result: bytes | None = b"%PDF-1.7 x") -> None:
        self.calls: list[tuple[bytes, str]] = []
        self.result = result

    def __call__(self, content: bytes, extension: str) -> bytes | None:
        self.calls.append((content, extension))
        return self.result


def test_hwpx_is_converted_once_and_saved() -> None:
    store, convert = MemoryObjectStore(), _Converter()
    document = _document(b"hwpx", FileFormat.HWPX)

    first = ensure_converted_pdf(document, b"hwpx", store, convert)
    second = ensure_converted_pdf(document, b"hwpx", store, convert)

    assert first == second == b"%PDF-1.7 x"
    assert convert.calls == [(b"hwpx", "hwpx")]
    assert store.get_object(f"converted/{document.content_hash}.pdf") == b"%PDF-1.7 x"


def test_pdf_and_failed_conversion_are_not_saved() -> None:
    store = MemoryObjectStore()

    pdf = ensure_converted_pdf(_document(b"pdf", FileFormat.PDF), b"pdf", store, _Converter())
    failed = ensure_converted_pdf(
        _document(b"hwp", FileFormat.HWP), b"hwp", store, _Converter(None)
    )

    assert pdf is None and failed is None
    assert not store.has_object(f"converted/{hashlib.sha256(b'hwp').hexdigest()}.pdf")


def test_extra_documents_get_the_key_only_when_converted() -> None:
    store = MemoryObjectStore()
    hwpx, xlsx = _document(b"hwpx", FileFormat.HWPX), _document(b"xlsx", FileFormat.XLSX)
    store.save_object(hwpx.s3_key, b"hwpx", "application/octet-stream")
    not_collected = _document(b"catalog", FileFormat.HWPX, s3_key=False)

    attached = attach_converted_pdfs(
        [hwpx, xlsx, not_collected], store, build_pdf_converter(store, _Converter())
    )
    fresh = MemoryObjectStore()
    fresh.save_object(hwpx.s3_key, b"hwpx", "application/octet-stream")
    failed = attach_converted_pdfs([hwpx], fresh, build_pdf_converter(fresh, _Converter(None)))
    empty = MemoryObjectStore()
    missing_raw = attach_converted_pdfs([hwpx], empty, build_pdf_converter(empty, _Converter()))

    assert attached[0].converted_s3_key == f"converted/{hwpx.content_hash}.pdf"
    assert attached[1].converted_s3_key is None and attached[2].converted_s3_key is None
    assert failed == missing_raw == [hwpx]


def test_backfill_counts_without_apply_and_marks_with_apply(monkeypatch) -> None:
    store, convert = MemoryObjectStore(), _Converter()
    done = UnconvertedFile("a" * 64, FileFormat.HWPX, "raw/a.hwpx", 2)
    new = UnconvertedFile("b" * 64, FileFormat.HWP, "raw/b.hwp", 1)
    broken = UnconvertedFile("c" * 64, FileFormat.HWPX, "raw/c.hwpx", 1)
    store.save_object("converted/" + "a" * 64 + ".pdf", b"%PDF-old", "application/pdf")
    store.save_object("raw/b.hwp", b"hwp", "application/octet-stream")
    store.save_object("raw/c.hwpx", b"broken", "application/octet-stream")
    marked: list[tuple[str, str]] = []
    monkeypatch.setattr(convert_pdf, "list_unconverted_files", lambda conn: [done, new, broken])
    monkeypatch.setattr(
        convert_pdf,
        "mark_converted",
        lambda conn, content_hash, key: marked.append((content_hash, key)) or 1,
    )
    convert.result = None  # c는 바꾸지 못한다. b는 아래에서 따로 성공시킨다
    convert_map = {b"hwp": b"%PDF-new"}

    @contextmanager
    def connect():
        yield None

    counts = backfill_converted_pdfs(connect, store, convert, apply=False)
    assert (counts["files"], counts["documents"], counts["files_hwpx"]) == (3, 4, 2)
    assert marked == [] and convert.calls == []

    counts = backfill_converted_pdfs(
        connect, store, lambda content, extension: convert_map.get(content), apply=True
    )
    assert (counts["converted"], counts["failed"], counts["marked"]) == (2, 1, 2)
    assert [h[0] for h, _ in marked] == ["a", "b"]
    assert store.get_object("converted/" + "b" * 64 + ".pdf") == b"%PDF-new"


def test_missing_soffice_gives_none(monkeypatch) -> None:
    monkeypatch.setattr(convert_pdf, "_SOFFICE", "oinkoink-no-such-soffice")

    assert convert_to_pdf(b"hwpx", "hwpx") is None
