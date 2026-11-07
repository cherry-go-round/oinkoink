"""parse_document: 해시 재사용(S3), 열람 암호, 쪽 나누기, 외부 오류.

가짜 Upstage·메모리 저장소로 본다.
"""

import hashlib
import io
import json
from datetime import UTC, datetime

import pytest
from pypdf import PdfWriter

import oinkoink_ai.parse.document as document_module
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.parse import OPTIONS_HASH, UPSTAGE_FORM, DocumentParseError, parse_document
from oinkoink_ai.parse.pdf import split_pdf
from oinkoink_ai.schema.codes import DocumentKind, FileFormat, ProcessingFailureDetail
from oinkoink_ai.schema.models import Document
from oinkoink_ai.store.object_store import MemoryObjectStore


def _pdf(pages: int, *, user_password: str | None = None) -> bytes:
    writer = PdfWriter()
    for _ in range(pages):
        writer.add_blank_page(width=595, height=842)
    if user_password is not None:
        writer.encrypt(user_password=user_password, owner_password="owner-only")
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def _document(content: bytes) -> Document:
    content_hash = hashlib.sha256(content).hexdigest()
    return Document(
        document_id=f"DOC-{content_hash[:16]}",
        notice_version_id="NV-TEST-1",
        document_kind=DocumentKind.NOTICE,
        file_format=FileFormat.PDF,
        source_label="notice.pdf",
        source_url="https://example.com/notice.pdf",
        s3_key=f"raw/{content_hash}.pdf",
        content_hash=content_hash,
        collected_at=datetime(2026, 10, 28, tzinfo=UTC),
    )


class FakeUpstage:
    """보낸 PDF 쪽 수만큼 쪽마다 문단 1개를 돌려준다(page는 1부터)."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, int, dict[str, str]]] = []

    def fetch_parse_result(self, file_name: str, content: bytes, form: dict[str, str]):
        pages = _count(content)
        self.calls.append((file_name, pages, form))
        elements = [
            {
                "id": n,
                "page": n + 1,
                "category": "paragraph",
                "content": {"text": f"{n + 1}쪽 본문", "html": "", "markdown": ""},
                "coordinates": [
                    {"x": 0.1, "y": 0.1},
                    {"x": 0.9, "y": 0.1},
                    {"x": 0.9, "y": 0.2},
                    {"x": 0.1, "y": 0.2},
                ],
            }
            for n in range(pages)
        ]
        return {
            "api": "2.0",
            "model": "document-parse-test",
            "usage": {"pages": pages},
            "elements": elements,
        }


def _count(content: bytes) -> int:
    return sum(c.page_count for c in split_pdf(content, max_pages=10_000))


def test_same_file_is_parsed_once() -> None:
    content = _pdf(3)
    document = _document(content)
    upstage, store = FakeUpstage(), MemoryObjectStore()

    first = parse_document(document, content, upstage=upstage, store=store)
    second = parse_document(document, content, upstage=upstage, store=store)

    assert len(upstage.calls) == 1
    assert upstage.calls[0][2] == UPSTAGE_FORM
    assert UPSTAGE_FORM["words"] == "true"
    key = f"parsed/{document.content_hash}/{OPTIONS_HASH}.json"
    assert first.parse_result_key == second.parse_result_key == key
    assert (first.reused, second.reused) == (False, True)
    assert set(store.objects) == {key, f"parsed/{document.content_hash}/{OPTIONS_HASH}.meta.json"}
    meta = json.loads(store.objects[key.replace(".json", ".meta.json")])
    assert meta["page_count"] == 3 and meta["options_hash"] == OPTIONS_HASH
    assert [c.text for c in second.clauses] == [c.text for c in first.clauses]
    assert first.clauses[0].clause_id == f"C-{document.content_hash[:8]}-0001"
    assert first.page_count == 3


def test_upstage_file_name_does_not_carry_source_name() -> None:
    content = _pdf(1)
    upstage = FakeUpstage()

    parse_document(_document(content), content, upstage=upstage, store=MemoryObjectStore())

    assert upstage.calls[0][0] == f"{hashlib.sha256(content).hexdigest()[:16]}.pdf"


def test_long_pdf_is_split_and_pages_are_restored(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(document_module, "split_pdf", lambda c: split_pdf(c, max_pages=2))
    content = _pdf(5)
    upstage = FakeUpstage()

    result = parse_document(_document(content), content, upstage=upstage, store=MemoryObjectStore())

    assert [pages for _, pages, _ in upstage.calls] == [2, 2, 1]
    assert [c.page_index for c in result.clauses] == [0, 1, 2, 3, 4]
    assert [c.text for c in result.clauses] == [
        "1쪽 본문",
        "2쪽 본문",
        "1쪽 본문",
        "2쪽 본문",
        "1쪽 본문",
    ]


def test_encrypted_pdf_does_not_call_upstage() -> None:
    content = _pdf(1, user_password="secret")
    upstage = FakeUpstage()

    with pytest.raises(DocumentParseError) as error:
        parse_document(_document(content), content, upstage=upstage, store=MemoryObjectStore())

    assert error.value.failure_detail == ProcessingFailureDetail.ENCRYPTED_PDF
    assert upstage.calls == []


def test_permission_only_pdf_is_parsed() -> None:
    content = _pdf(2, user_password="")  # 권한 제한만 있고 빈 암호로 열림(120 Q4)
    upstage = FakeUpstage()

    result = parse_document(_document(content), content, upstage=upstage, store=MemoryObjectStore())

    assert result.page_count == 2 and len(upstage.calls) == 1


def test_broken_file_is_parse_failed() -> None:
    content = b"not a pdf"

    with pytest.raises(DocumentParseError) as error:
        parse_document(
            _document(content), content, upstage=FakeUpstage(), store=MemoryObjectStore()
        )

    assert error.value.failure_detail == ProcessingFailureDetail.PARSE_FAILED


def test_hash_mismatch_is_rejected() -> None:
    document = _document(_pdf(1))

    with pytest.raises(ValueError, match="content_hash"):
        parse_document(document, _pdf(2), upstage=FakeUpstage(), store=MemoryObjectStore())


def test_upstage_error_is_raised_as_is_and_nothing_is_saved() -> None:
    class FailingUpstage:
        def fetch_parse_result(self, file_name, content, form):
            raise ExternalServiceError("upstage", "HTTP 402", status_code=402, retryable=False)

    content = _pdf(1)
    store = MemoryObjectStore()

    with pytest.raises(ExternalServiceError) as error:
        parse_document(_document(content), content, upstage=FailingUpstage(), store=store)

    assert error.value.status_code == 402  # 배치를 멈출지는 worker가 상태 코드로 정한다
    assert store.objects == {}


def test_pdf_bytes_reach_postprocess_only_for_pdf(monkeypatch: pytest.MonkeyPatch) -> None:
    """표 행 괘선(269)은 PDF 원본에서 읽는다. HWP·HWPX는 넘기지 않는다."""
    seen: list[bytes | None] = []

    def fake_build(response, document_id, content_hash, *, pdf=None):  # noqa: ANN001, ANN202
        seen.append(pdf)
        return [], {}

    monkeypatch.setattr(document_module, "build_clauses", fake_build)
    content = _pdf(1)
    parse_document(_document(content), content, upstage=FakeUpstage(), store=MemoryObjectStore())

    hwpx = b"PK\x03\x04 fake hwpx"
    doc = _document(hwpx).model_copy(update={"file_format": FileFormat.HWPX})
    one_page = {"usage": {"pages": 1}, "elements": []}

    class HwpxUpstage:
        def fetch_parse_result(self, file_name: str, content: bytes, form: dict[str, str]):
            return one_page

    parse_document(doc, hwpx, upstage=HwpxUpstage(), store=MemoryObjectStore())
    assert seen == [content, None]
