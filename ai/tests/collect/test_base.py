"""공통 수집 흐름을 가짜 어댑터로 시험한다(기관과 무관한 규칙)."""

from dataclasses import dataclass, field
from datetime import UTC, date, datetime

from oinkoink_ai.collect.base import collect_notices, recheck_notice, redact_url
from oinkoink_ai.collect.models import AttachmentRef, AttachmentUse, ListedNotice, NoticeDetail
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.schema.codes import (
    Agency,
    CollectAttemptResult,
    CollectStatus,
    CollectTarget,
    DocumentKind,
    FileFormat,
)
from oinkoink_ai.store.object_store import MemoryObjectStore

from .conftest import HTML, HWPX, JPG, PDF, XLSX

NOW = datetime(2026, 11, 1, 12, tzinfo=UTC)


def _ref(
    name: str, label: str | None = "기타 첨부파일", use=AttachmentUse.ANALYZE
) -> AttachmentRef:
    return AttachmentRef(
        source_label=name, category_label=label, source_url=f"https://f/{name}", use=use
    )


@dataclass
class FakeCollector:
    """첨부 이름 → 바이트(또는 예외)를 돌려주는 가짜 어댑터."""

    attachments: list[AttachmentRef]
    bodies: dict[str, bytes | Exception]
    agency: Agency = Agency.SH
    list_url: str = "https://fake/list"
    list_error: Exception | None = None
    detail_error: Exception | None = None
    fetched: list[str] = field(default_factory=list)

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]:
        if self.list_error:
            raise self.list_error
        return [ListedNotice(Agency.SH, "N1", "공고", "https://fake/post/N1", date(2026, 10, 30))]

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        if self.detail_error:
            raise self.detail_error
        return NoticeDetail(attachments=self.attachments)

    def fetch_attachment(self, ref: AttachmentRef) -> bytes:
        self.fetched.append(ref.source_label)
        body = self.bodies[ref.source_label]
        if isinstance(body, Exception):
            raise body
        return body


def _collect(collector: FakeCollector, store: MemoryObjectStore | None = None):
    return collect_notices(
        collector,
        store or MemoryObjectStore(),
        date(2026, 10, 1),
        date(2026, 10, 31),
        now=lambda: NOW,
    )


def test_order_runs_after_skip_and_before_limit() -> None:
    """순서 함수는 거른 뒤의 후보에만 적용되고, limit은 정한 순서의 앞에서 자른다(518)."""
    collector = FakeCollector([_ref("공고문.pdf", "공고문(PDF)")], {"공고문.pdf": PDF})
    listed = [
        ListedNotice(Agency.SH, post_id, "공고", f"https://fake/post/{post_id}", date(2026, 10, 30))
        for post_id in ("A", "B", "C")
    ]
    collector.fetch_notices = lambda start, end: listed  # type: ignore[method-assign]
    seen: list[list[str]] = []

    def reverse(items):  # noqa: ANN001, ANN202
        seen.append([n.source_notice_id for n in items])
        return list(reversed(items))

    result = collect_notices(
        collector,
        MemoryObjectStore(),
        date(2026, 10, 1),
        date(2026, 10, 31),
        limit=1,
        skip=lambda n: n.source_notice_id == "C",
        order=reverse,
        now=lambda: NOW,
    )
    assert seen == [["A", "B"]]
    assert [n.source_notice_id for n in result.notices] == ["B"]


def _server_error() -> ExternalServiceError:
    return ExternalServiceError("sh", "HTTP 500", status_code=500, retryable=True)


def test_complete_notice_saves_raw_files_once() -> None:
    store = MemoryObjectStore()
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문"), _ref("주택목록.xlsx")],
        {"모집공고문.pdf": PDF, "주택목록.xlsx": XLSX},
    )

    first = _collect(collector, store)
    second = _collect(collector, store)

    notice = first.notices[0]
    assert notice.collect_status is CollectStatus.COMPLETE
    assert notice.collected_at == NOW
    kinds = {f.source_label: (f.document_kind, f.file_format) for f in notice.files}
    assert kinds == {
        "모집공고문.pdf": (DocumentKind.NOTICE, FileFormat.PDF),
        "주택목록.xlsx": (DocumentKind.HOUSE_LIST, FileFormat.XLSX),
    }
    assert sorted(store.objects) == sorted(f.s3_key for f in notice.files)
    assert all(key.startswith("raw/") for key in store.objects)
    assert [f.s3_key for f in second.notices[0].files] == [f.s3_key for f in notice.files]
    assert [(a.target, a.result) for a in first.attempts] == [
        (CollectTarget.LIST, CollectAttemptResult.SUCCESS),
        (CollectTarget.DETAIL, CollectAttemptResult.SUCCESS),
        (CollectTarget.ATTACHMENT, CollectAttemptResult.SUCCESS),
        (CollectTarget.ATTACHMENT, CollectAttemptResult.SUCCESS),
    ]


def test_failed_analysis_attachment_marks_missing() -> None:
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문"), _ref("Q&A.hwpx"), _ref("별표.pdf")],
        {"모집공고문.pdf": PDF, "Q&A.hwpx": _server_error(), "별표.pdf": HTML},
    )

    notice = _collect(collector).notices[0]

    assert notice.collect_status is CollectStatus.ATTACHMENT_MISSING
    failed = {
        f.source_label: (f.document_kind, f.failure_reason)
        for f in notice.files
        if f.failure_reason
    }
    assert failed == {
        "Q&A.hwpx": (DocumentKind.QNA, "sh: HTTP 500"),
        "별표.pdf": (DocumentKind.APPENDIX, "파일 대신 HTML 응답"),
    }
    assert all(f.s3_key is None for f in notice.files if f.failure_reason)


def test_failed_house_list_does_not_block_notice() -> None:
    """285: 주택목록을 못 받아도 공고는 처리한다. 실패는 파일과 수집시도에 남는다."""
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문"), _ref("주택목록.xlsx")],
        {"모집공고문.pdf": PDF, "주택목록.xlsx": _server_error()},
    )

    result = _collect(collector)
    notice = result.notices[0]

    assert notice.collect_status is CollectStatus.COMPLETE
    [failed] = [f for f in notice.files if f.failure_reason]
    assert failed.document_kind is DocumentKind.HOUSE_LIST and failed.s3_key is None
    assert [a.result for a in result.attempts if a.reason == failed.failure_reason] == [
        CollectAttemptResult.FAILED
    ]


def test_no_notice_document_marks_missing() -> None:
    collector = FakeCollector([_ref("안내.pdf")], {"안내.pdf": PDF})

    assert _collect(collector).notices[0].collect_status is CollectStatus.ATTACHMENT_MISSING


def test_display_failure_does_not_change_status() -> None:
    collector = FakeCollector(
        [
            _ref("모집공고문.pdf", "공고문"),
            _ref("조감도.jpg", "단지조감도", AttachmentUse.DISPLAY),
            _ref("배치도.jpg", "단지배치도", AttachmentUse.DISPLAY),
        ],
        {"모집공고문.pdf": PDF, "조감도.jpg": JPG, "배치도.jpg": PDF},
    )

    notice = _collect(collector).notices[0]

    assert notice.collect_status is CollectStatus.COMPLETE
    images = {f.source_label: f for f in notice.files if f.display_only}
    assert images["조감도.jpg"].s3_key is not None and images["조감도.jpg"].s3_key.endswith(".jpg")
    assert images["조감도.jpg"].document_kind is DocumentKind.OTHER
    assert images["배치도.jpg"].failure_reason == "이미지가 아님"


def test_link_only_is_not_fetched() -> None:
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문"), _ref("팸플릿.pdf", "카탈로그", AttachmentUse.LINK_ONLY)],
        {"모집공고문.pdf": PDF},
    )

    result = _collect(collector)

    catalog = result.notices[0].files[1]
    assert collector.fetched == ["모집공고문.pdf"]
    assert catalog.display_only and not catalog.is_downloaded
    assert catalog.source_url == "https://f/팸플릿.pdf"
    assert len([a for a in result.attempts if a.target is CollectTarget.ATTACHMENT]) == 1


def test_notice_fallback_only_without_notice_pdf() -> None:
    hwp = _ref("모집공고문.hwpx", "공고문(hwp)", AttachmentUse.NOTICE_FALLBACK)
    with_pdf = FakeCollector(
        [hwp, _ref("모집공고문.pdf", "공고문(PDF)")],
        {"모집공고문.pdf": PDF, "모집공고문.hwpx": HWPX},
    )
    without_pdf = FakeCollector([hwp], {"모집공고문.hwpx": HWPX})

    skipped = _collect(with_pdf).notices[0]
    used = _collect(without_pdf).notices[0]

    assert with_pdf.fetched == ["모집공고문.pdf"]
    assert next(f for f in skipped.files if f.source_label == "모집공고문.hwpx").s3_key is None
    assert used.collect_status is CollectStatus.COMPLETE
    assert used.files[0].file_format is FileFormat.HWPX
    assert used.files[0].document_kind is DocumentKind.NOTICE


def test_label_mismatch_is_recorded_but_not_failure() -> None:
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문(PDF)"), _ref("공급대상주택목록.xlsx", "공고문(PDF)")],
        {"모집공고문.pdf": PDF, "공급대상주택목록.xlsx": XLSX},
    )

    result = _collect(collector)

    mismatch = [a for a in result.attempts if a.result is CollectAttemptResult.LABEL_MISMATCH]
    assert [a.reason for a in mismatch] == ["라벨 PDF, 실제 XLSX"]
    assert result.notices[0].collect_status is CollectStatus.COMPLETE


def test_detail_failure() -> None:
    collector = FakeCollector([], {}, detail_error=_server_error())

    result = _collect(collector)

    assert result.notices[0].collect_status is CollectStatus.DETAIL_FAILED
    assert result.attempts[-1].target is CollectTarget.DETAIL
    assert result.attempts[-1].result is CollectAttemptResult.FAILED


def test_list_failure_returns_attempt_only() -> None:
    collector = FakeCollector([], {}, list_error=_server_error())

    result = _collect(collector)

    assert result.notices == []
    assert result.is_list_failed
    assert result.attempts[0].reason == "sh: HTTP 500"


# ---- 저장한 게시글 다시 보기(366) ----

LISTED = ListedNotice(Agency.GH, "685", "정정 장기전세", "https://fake/post/685", None)


def _recheck(collector: FakeCollector, known: set[str], *, download: bool = True):
    attempts: list = []
    outcome = recheck_notice(
        collector, MemoryObjectStore(), LISTED, frozenset(known), attempts,
        download=download, now=lambda: NOW,
    )  # fmt: skip
    return outcome, attempts


def test_recheck_unchanged_fetches_detail_only() -> None:
    collector = FakeCollector([_ref("모집공고문.pdf", "공고문")], {"모집공고문.pdf": PDF})
    outcome, attempts = _recheck(collector, {"https://f/모집공고문.pdf"})

    assert (outcome.changed, outcome.failed, outcome.notice) == (False, False, None)
    assert collector.fetched == []
    assert [a.target for a in attempts] == [CollectTarget.DETAIL]


def test_recheck_compares_urls_in_saved_form() -> None:
    """저장한 주소는 `redact_url`로 쿼리가 다시 인코딩돼 있다. 같은 첨부면 바뀌지 않았다(548)."""
    url = "https://f/down?name=모집 공고.pdf&v=1"
    ref = AttachmentRef("모집 공고.pdf", "공고문", url, AttachmentUse.ANALYZE)
    collector = FakeCollector([ref], {})
    assert redact_url(url) != url  # 공백·한글이 다시 인코딩된다

    outcome, _ = _recheck(collector, {redact_url(url)}, download=False)
    assert not outcome.changed

    newer = _recheck(collector, {redact_url(url.replace("v=1", "v=0"))}, download=False)[0]
    assert newer.changed and newer.changed_labels == ("모집 공고.pdf",)


def test_recheck_changed_downloads_and_names_new_files() -> None:
    collector = FakeCollector(
        [_ref("모집공고문.pdf", "공고문"), _ref("정정공고문.pdf", "공고문")],
        {"모집공고문.pdf": PDF, "정정공고문.pdf": PDF},
    )
    outcome, _ = _recheck(collector, {"https://f/모집공고문.pdf"})

    assert outcome.changed and outcome.changed_labels == ("정정공고문.pdf",)
    assert outcome.notice is not None and outcome.notice.collect_status is CollectStatus.COMPLETE
    assert sorted(collector.fetched) == ["모집공고문.pdf", "정정공고문.pdf"]


def test_recheck_changed_without_room_does_not_download() -> None:
    collector = FakeCollector([_ref("정정공고문.pdf", "공고문")], {"정정공고문.pdf": PDF})
    outcome, _ = _recheck(collector, {"https://f/모집공고문.pdf"}, download=False)

    assert outcome.changed and outcome.notice is None and collector.fetched == []


def test_recheck_detail_failure() -> None:
    collector = FakeCollector([], {}, detail_error=_server_error())
    outcome, attempts = _recheck(collector, set())

    assert outcome.failed and not outcome.changed
    assert attempts[0].result is CollectAttemptResult.FAILED
