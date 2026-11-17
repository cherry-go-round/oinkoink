"""배치 한 번의 흐름(294): 수집 → 상품 분류 → 공고별 처리 → 수집시도·요약. 크레딧 0.

기관 사이트·Upstage·GMS를 부르지 않는다. 수집기는 녹화 모양의 가짜 LH(목록 칸은 LH API 이름),
파싱·GMS는 제주 기록(`fixtures/upstage_responses`·`fixtures/llm_outputs`)이다.
DB 없는 테스트는 저장 함수를 가짜로 바꾸고, `-m db`는 실제 PostgreSQL에 저장까지 본다.
"""

import io
import json
import zipfile
from collections import Counter
from contextlib import nullcontext
from dataclasses import replace
from datetime import UTC, date, datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from oinkoink_ai.collect.models import (
    AttachmentRef,
    AttachmentUse,
    CollectedFile,
    CollectedNotice,
    ComplexInfo,
    ListedNotice,
    NoticeDetail,
)
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract import SourceDocument, build_bundles
from oinkoink_ai.parse import build_clauses
from oinkoink_ai.parse.document import ParseResult
from oinkoink_ai.schema.codes import (
    Agency,
    ChangeSummaryStatus,
    CollectStatus,
    DocumentKind,
    FileFormat,
    GroupingBasis,
    LegalType,
    PostStatus,
    SupplyFrame,
)
from oinkoink_ai.schema.models import Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.collect_store import (
    RecheckNotice,
    SavedNotice,
    SupplyTypeMapping,
    list_recheck_notices,
)
from oinkoink_ai.store.floor_plan_store import FLOOR_PLAN_LABEL
from oinkoink_ai.store.jobs import (
    BatchJob,
    BatchJobKind,
    BatchJobStatus,
    create_batch_job,
    start_next_batch_job,
)
from oinkoink_ai.store.notice_store import (
    NoticeRevisionNotFoundError,
    add_notice_documents,
    get_extraction_result,
)
from oinkoink_ai.store.object_store import MemoryObjectStore
from oinkoink_ai.worker import batch
from oinkoink_ai.worker.batch import BatchLimits, build_notice_source, run_batch
from oinkoink_ai.worker.llm_batch import BatchFill
from oinkoink_ai.worker.pipeline import NoticeRunResult, PipelineDeps, RunStatus

FIXTURES = Path(__file__).parents[1] / "fixtures"
NOTICE_HASH = "b40127b8ea0f0d07bff154ad8c1ea41b3496fa59c449278bafe0e471aceae740"
QNA_HASH = "52279bd57fac9b009ec67774aabccc643d4ddd7b5f7859a32fd79f5aaaf8ccf3"
JEJU_ID = "2015122300020842"
TODAY = date(2026, 10, 30)


def _zip(entries: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        for name, body in entries.items():
            archive.writestr(name, body)
    return buffer.getvalue()


NOTICE_PDF = b"%PDF-1.7\njeju-notice"
QNA_HWPX = _zip({"mimetype": b"application/hwp+zip", "Contents/section0.xml": b"<x/>"})
FORM_PDF = b"%PDF-1.7\nform"
IMAGE_JPG = b"\xff\xd8\xff\xe0fake-jpeg"
RESPONSES = {
    NOTICE_PDF: ("jeju-youth-purchase-notice.json", NOTICE_HASH),
    QNA_HWPX: ("jeju-youth-purchase-qna.json", QNA_HASH),
}
JEJU_ATTACHMENTS = [
    AttachmentRef("공고문.pdf", "공고문(PDF)", "https://lh/f/notice"),
    AttachmentRef("QnA.hwpx", "기타", "https://lh/f/qna"),
    AttachmentRef("개인정보 동의서 양식.pdf", "기타", "https://lh/f/form"),
    AttachmentRef("단지조감도.jpg", None, "https://lh/img/1", AttachmentUse.DISPLAY),
    AttachmentRef("홍보 카탈로그.pdf", "카탈로그", "https://lh/f/catalog", AttachmentUse.LINK_ONLY),
]
BODIES = {
    "https://lh/f/notice": NOTICE_PDF,
    "https://lh/f/qna": QNA_HWPX,
    "https://lh/f/form": FORM_PDF,
    "https://lh/img/1": IMAGE_JPG,
}


def _listed(
    post_id: str, title: str, upp: str = "13", ais: str = "26", agency: Agency = Agency.LH
) -> ListedNotice:
    return ListedNotice(
        agency=agency,
        source_notice_id=post_id,
        title=title,
        post_url=f"https://apply.lh.or.kr/x?panId={post_id}",
        posted_on=date(2026, 9, 30),
        listing={"PAN_ID": post_id, "UPP_AIS_TP_CD": upp, "AIS_TP_CD": ais},
    )


JEJU = _listed(JEJU_ID, "[제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고")


class FakeLHCollector:
    """`AgencyCollector` 가짜. 상세가 없는 게시글은 상세 실패(ExternalServiceError)다."""

    agency = Agency.LH
    list_url = "https://apis.example/lhLeaseNoticeInfo1"

    def __init__(self, listings, details=None, *, list_error=None, agency=Agency.LH):
        self.agency = agency
        self.listings = listings
        self.details = details or {}
        self.list_error = list_error
        self.detail_calls: list[str] = []

    def fetch_notices(self, start: date, end: date) -> list[ListedNotice]:
        if self.list_error is not None:
            raise self.list_error
        return list(self.listings)

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        self.detail_calls.append(notice.source_notice_id)
        if notice.source_notice_id not in self.details:
            raise ExternalServiceError("lh", "상세 없음", status_code=500, retryable=True)
        return NoticeDetail(self.details[notice.source_notice_id])

    def fetch_attachment(self, ref: AttachmentRef) -> bytes:
        return BODIES[ref.source_url]


MAPPINGS = [
    SupplyTypeMapping(
        "LH|PURCHASE|청년매입임대",
        LegalType.PURCHASE,
        "청년 매입임대",
        SupplyFrame.UNIT,
        [{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}],
    ),
    SupplyTypeMapping(
        "LH|PURCHASE|일반매입임대",
        LegalType.PURCHASE,
        "일반 매입임대",
        SupplyFrame.UNIT,
        [{"UPP_AIS_TP_CD": "13", "AIS_TP_CD": "26"}],
    ),
]


def _parse(document, content: bytes) -> ParseResult:
    """기록된 Upstage 응답. 조항 id가 GMS 기록과 같도록 기록 때의 원본 해시를 쓴다."""
    name, content_hash = RESPONSES[content]
    response = json.loads((FIXTURES / "upstage_responses" / name).read_text("utf-8"))
    clauses, extras = build_clauses(response, document.document_id, content_hash)
    return ParseResult(
        document_id=document.document_id,
        page_count=29 if content == NOTICE_PDF else 9,
        parse_result_key=f"parsed/{content_hash}/test.json",
        reused=True,
        clauses=clauses,
        extras=extras,
    )


class ReplayLLM:
    """묶음 본문으로 제주 GMS 기록을 찾아 돌려준다. 기록이 없는 묶음은 빈 출력."""

    def __init__(self):
        notice = self._document(NOTICE_PDF, DocumentKind.NOTICE)
        qna = self._document(QNA_HWPX, DocumentKind.QNA)
        texts = {b.bundle_id: b.text for b in build_bundles(notice, [qna])}
        self.records = {}
        for path in sorted((FIXTURES / "llm_outputs").glob("jeju-youth-purchase-*.json")):
            record = json.loads(path.read_text("utf-8"))
            self.records[texts[record["bundle_id"]]] = list(record["attempts"])
        self.messages = self

    @staticmethod
    def _document(content: bytes, kind: DocumentKind) -> SourceDocument:
        name, content_hash = RESPONSES[content]
        response = json.loads((FIXTURES / "upstage_responses" / name).read_text("utf-8"))
        clauses, extras = build_clauses(response, f"DOC-{content_hash[:16]}", content_hash)
        return SourceDocument(kind, clauses, extras)

    def parse(self, **kwargs):
        content = kwargs["messages"][0]["content"]
        output_format = kwargs["output_format"]
        for text, attempts in self.records.items():
            if content.startswith(text) and attempts:
                attempt = attempts.pop(0)
                output = attempt["output"]
                return SimpleNamespace(
                    parsed_output=output_format.model_validate(output) if output else None,
                    stop_reason=attempt["stop_reason"],
                    usage=SimpleNamespace(**attempt["usage"]),
                    _request_id=attempt["request_id"],
                )
        empty = output_format.model_validate({name: [] for name in output_format.model_fields})
        return SimpleNamespace(
            parsed_output=empty,
            stop_reason="end_turn",
            usage=SimpleNamespace(input_tokens=1000, output_tokens=10),
            _request_id="req_empty",
        )


def _deps() -> PipelineDeps:
    return PipelineDeps(
        store=MemoryObjectStore(),
        llm=ReplayLLM(),
        model="claude-sonnet-5-5",
        parse=_parse,
        credit_limit=1_000_000,
        max_attempts=1,
    )


def _job(batch_job_id: int = 7) -> BatchJob:
    now = datetime(2026, 10, 30, 10, tzinfo=UTC)
    return BatchJob(batch_job_id, BatchJobKind.DAILY, "DAILY:2026-10-30", BatchJobStatus.RUNNING,
                    now, now, None)  # fmt: skip


@pytest.fixture
def fake_store(monkeypatch: pytest.MonkeyPatch):
    """DB 없이: 저장한 게시글·공고·매핑을 주고, 수집시도·배치 끝·공고 저장·게시 상태를 기록한다."""
    recorded = SimpleNamespace(
        saved_ids=set(),
        saved_notices=[],
        rechecks=[],
        attempts=[],
        finished=[],
        saved=[],
        post_statuses=[],
    )
    monkeypatch.setattr(
        batch, "list_recheck_notices", lambda c, a, today, limit: recorded.rechecks[:limit]
    )
    monkeypatch.setattr(batch, "list_saved_source_notice_ids", lambda c, a: recorded.saved_ids)
    monkeypatch.setattr(batch, "list_saved_notices", lambda c, a: recorded.saved_notices)
    monkeypatch.setattr(
        batch, "update_post_status", lambda c, v, s: recorded.post_statuses.append((v, s))
    )
    monkeypatch.setattr(batch, "list_supply_type_mappings", lambda c, a: MAPPINGS)
    monkeypatch.setattr(batch, "append_collect_attempt", lambda c, a: recorded.attempts.append(a))
    monkeypatch.setattr(
        batch,
        "finish_batch_job",
        lambda c, job_id, summary, error=None: recorded.finished.append((job_id, summary, error)),
    )
    monkeypatch.setattr(batch, "save_notice_revision", lambda c, r: recorded.saved.append(r))
    return recorded


def _run(collector, limits=None, deps=None):
    """`collector`는 수집기 하나 또는 목록(기관 순서)."""
    return run_batch(
        _job(),
        collectors=collector if isinstance(collector, list) else [collector],
        connect=lambda: nullcontext(object()),
        deps=deps or _deps(),
        limits=limits or BatchLimits(),
        today=TODAY,
    )


def test_batch_processes_classified_notice_and_records_everything(fake_store) -> None:
    unclassified = _listed("2015122300099999", "매입임대주택 입주자 모집")
    detail_failed = _listed("2015122300088888", "일반 매입임대 모집")
    collector = FakeLHCollector(
        [JEJU, unclassified, detail_failed],
        {JEJU_ID: JEJU_ATTACHMENTS, unclassified.source_notice_id: JEJU_ATTACHMENTS[:1]},
    )
    summary = _run(collector)

    assert collector.detail_calls == [JEJU_ID, detail_failed.source_notice_id]  # 미분류는 목록에서
    assert summary["listed"] == 3 and summary["processed"] == 1
    assert summary["unclassified"] == 1 and summary["collect_detail_failed"] == 1
    assert summary["saved_partially_unresolved"] == 1  # 227 제주 결과와 같은 처리 상태
    [result] = fake_store.saved
    version = result.notice_version[0]
    assert version.notice_version_id == f"NV-LH-{JEJU_ID}-1"
    assert version.product_key == "LH|PURCHASE|청년매입임대"
    kinds = Counter((d.document_kind, d.parse_result_s3_key is not None) for d in result.document)
    # 파싱: 공고문·Q&A. 문서 행만: 양식·단지 이미지·카탈로그
    assert kinds == {
        (DocumentKind.NOTICE, True): 1,
        (DocumentKind.QNA, True): 1,
        (DocumentKind.FORM, False): 1,
        (DocumentKind.OTHER, False): 2,
    }
    catalog = next(d for d in result.document if d.source_label == "홍보 카탈로그.pdf")
    assert (catalog.s3_key, catalog.content_hash, catalog.file_format) == (None, None, "PDF")

    [(job_id, finished, error)] = fake_store.finished
    assert job_id == 7 and error is None and finished == summary
    assert {a.batch_job_id for a in fake_store.attempts} == {7}
    jeju_attempts = [a for a in fake_store.attempts if a.source_notice_id == JEJU_ID]
    assert jeju_attempts and {a.notice_version_id for a in jeju_attempts} == {f"NV-LH-{JEJU_ID}-1"}


def test_saved_notice_is_skipped_before_detail(fake_store) -> None:
    fake_store.saved_ids.add(JEJU_ID)
    collector = FakeLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS})
    summary = _run(collector)

    assert collector.detail_calls == []
    assert summary["skipped_saved"] == 1 and summary.get("processed", 0) == 0


def test_limits_defer_remaining_notices(fake_store, monkeypatch) -> None:
    calls = []

    def fake_run_notice(source, deps):
        calls.append(source.notice_version_id)
        return NoticeRunResult(RunStatus.DEFERRED, est_credits=60_000, reason="크레딧 상한")

    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    second = _listed("2015122300077777", "청년 매입임대 2차")
    third = _listed("2015122300066666", "청년 매입임대 3차")
    details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in (JEJU, second, third)}
    summary = _run(
        FakeLHCollector([JEJU, second, third], details), BatchLimits(credit_limit=100_000)
    )

    assert len(calls) == 2  # 두 번째 뒤 120,000 ≥ 100,000
    assert summary["deferred"] == 2 and summary["deferred_by_limit"] == 1
    assert summary["est_credits"] == 120_000


def test_only_max_notices_get_details(fake_store, monkeypatch) -> None:
    monkeypatch.setattr(
        batch, "run_notice", lambda source, deps: NoticeRunResult(RunStatus.DEFERRED)
    )
    listings = [_listed(f"20151223000{n}0000", f"청년 매입임대 {n}차") for n in range(1, 5)]
    collector = FakeLHCollector(
        listings, {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in listings}
    )
    summary = _run(collector, BatchLimits(max_notices=2))

    assert len(collector.detail_calls) == 2 and summary["processed"] == 2
    assert summary["listed"] == 4 and summary["deferred_by_limit"] == 2


def test_corrections_first_closed_last_then_newest(fake_store, monkeypatch) -> None:
    """처리 몫 2건은 정정 글과 가장 새 글이 가져가고, 접수 끝난 글은 맨 뒤다(518)."""
    monkeypatch.setattr(
        batch, "run_notice", lambda source, deps: NoticeRunResult(RunStatus.DEFERRED)
    )
    newest = replace(_listed("20151223000110000", "청년 매입임대 새 글"), posted_on=TODAY)
    closed = replace(
        _listed("20151223000120000", "청년 매입임대 마감"), posted_on=TODAY, is_closed=True
    )
    older = replace(
        _listed("20151223000130000", "청년 매입임대 지난 글"), posted_on=date(2026, 10, 20)
    )
    fix = replace(
        _listed("20151223000140000", "[정정공고]청년 매입임대 다른 글"),
        posted_on=date(2026, 10, 19),
    )
    listings = [closed, older, newest, fix]
    collector = FakeLHCollector(
        listings, {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in listings}
    )
    _run(collector, BatchLimits(max_notices=2))

    assert collector.detail_calls == [fix.source_notice_id, newest.source_notice_id]


# ---- 정정·취소 게시글(367) ----

ORIGINAL_ID, CORRECTION_ID = "2015122300020900", "2015122300020945"
ORIGINAL_TITLE = "[인천지역본부] 일반 매입임대주택 입주자 모집 공고(인천,부천)"
ORIGINAL = _listed(ORIGINAL_ID, ORIGINAL_TITLE)
CORRECTION = _listed(CORRECTION_ID, f"[정정공고]{ORIGINAL_TITLE}")
CANCELLATION = _listed("2015122300020999", f"[취소공고]{ORIGINAL_TITLE}")
SAVED_ORIGINAL = SavedNotice(
    service_notice_id=f"N-LH-{ORIGINAL_ID}",
    original_source_notice_id=ORIGINAL_ID,
    title=ORIGINAL_TITLE,
    product_key="LH|PURCHASE|일반매입임대",
    current_version_id=f"NV-LH-{ORIGINAL_ID}-1",
    current_post_status=PostStatus.ACTIVE,
    max_version_no=1,
)


def _record_sources(monkeypatch) -> list:
    sources = []

    def fake_run_notice(source, deps):
        sources.append(source)
        return NoticeRunResult(RunStatus.SAVED, est_credits=10)

    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    return sources


def test_correction_becomes_next_version_of_saved_original(fake_store, monkeypatch) -> None:
    fake_store.saved_notices.append(SAVED_ORIGINAL)
    sources = _record_sources(monkeypatch)
    summary = _run(FakeLHCollector([CORRECTION], {CORRECTION_ID: JEJU_ATTACHMENTS[:2]}))

    [source] = sources
    assert (source.notice_id, source.notice_version_id) == (
        f"N-LH-{ORIGINAL_ID}",
        f"NV-LH-{ORIGINAL_ID}-2",
    )
    assert (source.version_no, source.previous_version_id) == (2, f"NV-LH-{ORIGINAL_ID}-1")
    assert source.grouping_basis is GroupingBasis.TITLE_KEYWORD
    assert source.revision_reason == CORRECTION.title
    assert source.source_notice_ids == [ORIGINAL_ID, CORRECTION_ID]
    assert source.source_post_key == f"LH:{CORRECTION_ID}"
    assert fake_store.post_statuses == [(f"NV-LH-{ORIGINAL_ID}-1", PostStatus.SUPERSEDED)]
    assert summary["linked_corrections"] == 1


def test_second_correction_in_one_batch_follows_the_first(fake_store, monkeypatch) -> None:
    fake_store.saved_notices.append(SAVED_ORIGINAL)
    sources = _record_sources(monkeypatch)
    again = _listed("2015122300020950", f"[정정공고][정정공고]{ORIGINAL_TITLE}")
    details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in (CORRECTION, again)}
    _run(FakeLHCollector([CORRECTION, again], details))

    assert [(s.notice_version_id, s.previous_version_id) for s in sources] == [
        (f"NV-LH-{ORIGINAL_ID}-2", f"NV-LH-{ORIGINAL_ID}-1"),
        (f"NV-LH-{ORIGINAL_ID}-3", f"NV-LH-{ORIGINAL_ID}-2"),
    ]


def test_latest_correction_becomes_current_version(fake_store, monkeypatch) -> None:
    """목록에 새 정정이 먼저 있어도 오래된 정정부터 저장해 가장 늦은 정정이 현재 버전이다(549)."""
    fake_store.saved_notices.append(SAVED_ORIGINAL)
    sources = _record_sources(monkeypatch)
    first = replace(CORRECTION, posted_on=date(2026, 10, 28))
    latest = replace(
        _listed("2015122300020950", f"[정정공고][정정공고]{ORIGINAL_TITLE}"),
        posted_on=date(2026, 11, 3),
    )
    details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in (first, latest)}
    _run(FakeLHCollector([latest, first], details))

    assert [(s.source_post_key, s.notice_version_id) for s in sources] == [
        (f"LH:{CORRECTION_ID}", f"NV-LH-{ORIGINAL_ID}-2"),
        (f"LH:{latest.source_notice_id}", f"NV-LH-{ORIGINAL_ID}-3"),
    ]
    assert fake_store.post_statuses[-1] == (f"NV-LH-{ORIGINAL_ID}-2", PostStatus.SUPERSEDED)


def test_correction_without_saved_original_is_a_new_notice(fake_store, monkeypatch) -> None:
    other = replace(SAVED_ORIGINAL, product_key="LH|PURCHASE|청년매입임대")  # 상품이 다르다
    fake_store.saved_notices.append(other)
    sources = _record_sources(monkeypatch)
    summary = _run(FakeLHCollector([CORRECTION], {CORRECTION_ID: JEJU_ATTACHMENTS[:2]}))

    [source] = sources
    assert (source.notice_version_id, source.version_no) == (f"NV-LH-{CORRECTION_ID}-1", 1)
    assert source.grouping_basis is GroupingBasis.NONE and source.previous_version_id is None
    # 묶지 못해도 정정 여부는 남긴다(368 D4)
    assert (source.is_revision, source.revision_reason) == (True, CORRECTION.title)
    assert fake_store.post_statuses == [] and "linked_corrections" not in summary
    assert summary["unlinked_corrections"] == 1


def test_original_is_not_marked_as_revision(fake_store, monkeypatch) -> None:
    sources = _record_sources(monkeypatch)
    _run(FakeLHCollector([ORIGINAL], {ORIGINAL_ID: JEJU_ATTACHMENTS[:2]}))
    [source] = sources
    assert (source.is_revision, source.revision_reason) == (False, None)


# SH 모양 제목(368). 제목 규칙은 기관과 상관없어 LH 가짜 수집기로 본다
SH_NAME = "2026년 일반 매입임대주택 잔여세대 입주자모집공고"
SH_SAVED = replace(SAVED_ORIGINAL, title=f"{SH_NAME}(26. 1.30.)")


def test_sh_style_correction_with_same_notice_date_is_linked(fake_store, monkeypatch) -> None:
    fake_store.saved_notices.append(SH_SAVED)
    sources = _record_sources(monkeypatch)
    fixed = _listed(CORRECTION_ID, f"[수정] {SH_NAME}(26. 1.30.)")
    summary = _run(FakeLHCollector([fixed], {CORRECTION_ID: JEJU_ATTACHMENTS[:2]}))

    [source] = sources
    assert source.notice_version_id == f"NV-LH-{ORIGINAL_ID}-2" and source.is_revision
    assert summary["linked_corrections"] == 1


def test_sh_style_correction_with_other_notice_date_is_new(fake_store, monkeypatch) -> None:
    fake_store.saved_notices.append(SH_SAVED)
    sources = _record_sources(monkeypatch)
    fixed = _listed(CORRECTION_ID, f"(수정) {SH_NAME}(26. 6.26.)")
    summary = _run(FakeLHCollector([fixed], {CORRECTION_ID: JEJU_ATTACHMENTS[:2]}))

    [source] = sources
    assert source.notice_version_id == f"NV-LH-{CORRECTION_ID}-1" and source.is_revision
    assert fake_store.post_statuses == [] and summary["unlinked_corrections"] == 1


def test_weak_mark_is_not_linked_but_marked(fake_store, monkeypatch) -> None:
    """「주택정보 추가」는 약한 표시라 원공고가 있어도 묶지 않고 정정 여부만 남긴다(368 D1)."""
    fake_store.saved_notices.append(SH_SAVED)
    sources = _record_sources(monkeypatch)
    marked = _listed(CORRECTION_ID, f"{SH_NAME}(26. 1.30.) 주택정보 추가")
    collector = FakeLHCollector([marked], {CORRECTION_ID: JEJU_ATTACHMENTS[:2]})
    _run(collector)

    [source] = sources
    assert source.notice_version_id == f"NV-LH-{CORRECTION_ID}-1"
    assert (source.is_revision, source.revision_reason) == (True, marked.title)
    assert fake_store.post_statuses == []


def test_original_listed_with_its_correction_is_not_processed(fake_store, monkeypatch) -> None:
    sources = _record_sources(monkeypatch)
    details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in (ORIGINAL, CORRECTION)}
    collector = FakeLHCollector([ORIGINAL, CORRECTION], details)
    summary = _run(collector)

    assert collector.detail_calls == [CORRECTION_ID]
    assert [s.notice_version_id for s in sources] == [f"NV-LH-{CORRECTION_ID}-1"]
    assert summary["skipped_superseded"] == 1 and summary["candidates"] == 1


def test_cancellation_marks_saved_original_and_is_not_processed(fake_store, monkeypatch) -> None:
    fake_store.saved_notices.append(SAVED_ORIGINAL)
    sources = _record_sources(monkeypatch)
    collector = FakeLHCollector([CANCELLATION], {CANCELLATION.source_notice_id: JEJU_ATTACHMENTS})
    summary = _run(collector)

    assert collector.detail_calls == [] and sources == []
    assert fake_store.post_statuses == [(f"NV-LH-{ORIGINAL_ID}-1", PostStatus.CANCELLED)]
    assert summary["skipped_cancelled"] == 1 and summary["cancelled"] == 1


def test_cancellation_leaves_already_cancelled_or_missing_original(fake_store) -> None:
    fake_store.saved_notices.append(
        replace(SAVED_ORIGINAL, current_post_status=PostStatus.CANCELLED)
    )
    summary = _run(FakeLHCollector([CANCELLATION]))
    assert fake_store.post_statuses == [] and "cancelled" not in summary

    fake_store.saved_notices.clear()
    summary = _run(FakeLHCollector([CANCELLATION]))
    assert fake_store.post_statuses == [] and summary["skipped_cancelled"] == 1


# ---- GH 같은 글 다시 보기(366) ----

GH_ID = "685"
GH_SAVED = replace(
    SAVED_ORIGINAL,
    service_notice_id=f"N-GH-{GH_ID}",
    original_source_notice_id=GH_ID,
    current_version_id=f"NV-GH-{GH_ID}-1",
)
GH_URL = "https://apply.gh.or.kr/sb/sr/sr7150/selectPbancRentHouseInfoView.do?pbancNo=685"
GH_URLS = frozenset(ref.source_url for ref in JEJU_ATTACHMENTS[:2])
FIXED_NOTICE = AttachmentRef("정정 공고문.pdf", "공고문(PDF)", "https://lh/f/notice-v2")


def _gh_recheck(urls: frozenset[str] = GH_URLS) -> RecheckNotice:
    return RecheckNotice(saved=GH_SAVED, post_url=GH_URL, title="녹화 글", document_urls=urls)


def test_unchanged_saved_gh_notice_is_only_looked_at(fake_store, monkeypatch) -> None:
    fake_store.rechecks.append(_gh_recheck())
    sources = _record_sources(monkeypatch)
    collector = FakeLHCollector([], {GH_ID: JEJU_ATTACHMENTS[:2]}, agency=Agency.GH)
    summary = _run(collector)

    assert collector.detail_calls == [GH_ID] and sources == []
    assert summary["rechecked"] == 1 and "recollected" not in summary
    [attempt] = [a for a in fake_store.attempts if a.source_notice_id == GH_ID]  # 상세 한 번
    assert attempt.notice_version_id is None


def test_changed_saved_gh_notice_is_next_version_before_new_posts(fake_store, monkeypatch) -> None:
    monkeypatch.setitem(BODIES, FIXED_NOTICE.source_url, NOTICE_PDF)
    fake_store.rechecks.append(_gh_recheck())
    sources = _record_sources(monkeypatch)
    gh_happy = SupplyTypeMapping(
        "GH|HAPPY|경기행복주택", LegalType.HAPPY, "경기행복주택", SupplyFrame.COMPLEX,
        [{"bizTyNm": "행복주택"}],
    )  # fmt: skip
    monkeypatch.setattr(batch, "list_supply_type_mappings", lambda c, a: [*MAPPINGS, gh_happy])
    new_post = ListedNotice(
        Agency.GH, "777", "행복주택 모집", None, date(2026, 10, 20), {"bizTyNm": "행복주택"}
    )
    details = {GH_ID: [*JEJU_ATTACHMENTS[:2], FIXED_NOTICE], "777": JEJU_ATTACHMENTS[:2]}
    collector = FakeLHCollector([new_post], details, agency=Agency.GH)
    summary = _run(collector, BatchLimits(max_notices=1))

    [source] = sources  # 상한 1건을 정정 글이 먼저 쓴다
    assert (source.notice_id, source.notice_version_id) == (f"N-GH-{GH_ID}", f"NV-GH-{GH_ID}-2")
    assert source.grouping_basis is GroupingBasis.SAME_POST
    assert source.revision_reason == "첨부 갱신: 정정 공고문.pdf"
    assert source.source_notice_ids == [GH_ID] and source.source_post_key == f"GH:{GH_ID}"
    assert fake_store.post_statuses == [(f"NV-GH-{GH_ID}-1", PostStatus.SUPERSEDED)]
    assert summary["recollected"] == 1 and summary["deferred_by_limit"] == 1
    assert collector.detail_calls == [GH_ID]  # 새 글은 상세도 받지 않았다


def test_changed_gh_notice_without_room_is_deferred(fake_store, monkeypatch) -> None:
    fake_store.rechecks.append(_gh_recheck())
    sources = _record_sources(monkeypatch)
    details = {GH_ID: [*JEJU_ATTACHMENTS[:2], FIXED_NOTICE]}
    collector = FakeLHCollector([], details, agency=Agency.GH)
    summary = _run(collector, BatchLimits(max_notices=0))

    assert sources == [] and summary["recollect_deferred"] == 1
    assert fake_store.post_statuses == []


def test_other_agencies_are_not_rechecked(fake_store, monkeypatch) -> None:
    fake_store.rechecks.append(_gh_recheck())
    collector = FakeLHCollector([], {GH_ID: JEJU_ATTACHMENTS[:2]})  # LH
    summary = _run(collector)
    assert collector.detail_calls == [] and "rechecked" not in summary


def _agency_collectors(count: int) -> list[FakeLHCollector]:
    """LH·SH·GH 가짜 수집기. 기관마다 후보 `count`건(상품은 테스트가 분류를 바꿔 정한다)."""
    collectors = []
    for agency in (Agency.LH, Agency.SH, Agency.GH):
        listings = [
            _listed(f"{agency}-{n}", f"청년 매입임대 {n}차", agency=agency) for n in range(count)
        ]
        details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in listings}
        collectors.append(FakeLHCollector(listings, details, agency=agency))
    return collectors


def test_each_agency_gets_max_notices(fake_store, monkeypatch) -> None:
    # 서버에서 있었던 일: 상한 1에 LH 후보 40건쯤 → LH 1건만 처리하고 SH·GH는 버려졌다
    calls = []

    def fake_run_notice(source, deps):
        calls.append(source.notice_version_id)
        return NoticeRunResult(RunStatus.DEFERRED)

    monkeypatch.setattr(batch, "classify_product", lambda notice, mappings: MAPPINGS[0])
    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    lh, sh, gh = _agency_collectors(1)
    lh.listings += [_listed(f"LH-{n}", f"청년 매입임대 {n}차") for n in range(1, 40)]
    summary = _run([lh, sh, gh], BatchLimits(max_notices=1))

    assert calls == ["NV-LH-LH-0-1", "NV-SH-SH-0-1", "NV-GH-GH-0-1"]
    assert [len(c.detail_calls) for c in (lh, sh, gh)] == [1, 1, 1]  # 상한 밖 상세는 받지 않는다
    assert summary["processed"] == 3 and summary["deferred_by_limit"] == 39


def test_credit_share_passes_unused_credit_to_next_agency(fake_store, monkeypatch) -> None:
    calls = []

    def fake_run_notice(source, deps):
        calls.append(source.notice_version_id)
        return NoticeRunResult(RunStatus.DEFERRED, est_credits=30_000)

    monkeypatch.setattr(batch, "classify_product", lambda notice, mappings: MAPPINGS[0])
    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    lh, sh, gh = _agency_collectors(2)
    summary = _run([lh, sh, gh], BatchLimits(max_notices=2, credit_limit=90_000))

    # 몫: LH 90,000/3 → SH 60,000/2 → GH 30,000/1. 기관마다 한 건 뒤 몫을 다 쓴다
    assert calls == ["NV-LH-LH-0-1", "NV-SH-SH-0-1", "NV-GH-GH-0-1"]
    assert summary["deferred_by_limit"] == 3 and summary["est_credits"] == 90_000


def test_spent_batch_credit_skips_later_agency_details(fake_store, monkeypatch) -> None:
    monkeypatch.setattr(batch, "classify_product", lambda notice, mappings: MAPPINGS[0])
    monkeypatch.setattr(
        batch,
        "run_notice",
        lambda source, deps: NoticeRunResult(RunStatus.DEFERRED, est_credits=60_000),
    )
    lh, sh, gh = _agency_collectors(1)
    summary = _run([lh, sh, gh], BatchLimits(max_notices=1, credit_limit=60_000))

    assert summary["processed"] == 1 and summary["deferred_by_limit"] == 2
    assert sh.detail_calls == [] and gh.detail_calls == []


def test_non_retryable_external_error_stops_the_batch(fake_store, monkeypatch) -> None:
    def fake_run_notice(source, deps):
        raise ExternalServiceError("gms", "인증 실패", status_code=401, retryable=False)

    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    second = _listed("2015122300077777", "청년 매입임대 2차")
    details = {n.source_notice_id: JEJU_ATTACHMENTS[:2] for n in (JEJU, second)}
    summary = _run(FakeLHCollector([JEJU, second], details))

    [(_, _, error)] = fake_store.finished
    assert error is not None and error.startswith(f"NV-LH-{JEJU_ID}-1")
    assert summary["processed"] == 1 and summary["failed"] == 1


# ---- Claude API 직접 호출: 세 기관 공고의 회차를 합친다(529) ----


def _direct_batch(monkeypatch, *, fill_error: Exception | None = None, spent: int = 2100):
    """직접 호출 배치. 회차 채우기·공고 처리를 가짜로 바꾸고 부른 기록을 돌려준다."""
    seen = SimpleNamespace(fills=[], runs=[])

    def fake_fill(sources, deps, filler):
        seen.fills.append([build().notice_version_id for build in sources.values()])
        if fill_error is not None:
            raise fill_error
        return {name: BatchFill(est_credits=1000) for name in sources}

    def fake_run_notice(source, deps, fill=None):
        seen.runs.append((source.notice_version_id, fill, deps.llm))
        return NoticeRunResult(RunStatus.SAVED, est_credits=spent)

    monkeypatch.setattr(batch, "classify_product", lambda notice, mappings: MAPPINGS[0])
    monkeypatch.setattr(batch, "fill_notice_batches", fake_fill)
    monkeypatch.setattr(batch, "run_notice", fake_run_notice)
    return seen


def _direct_deps(**changes) -> PipelineDeps:
    return replace(_deps(), batch=SimpleNamespace(), **changes)


def test_direct_call_fills_every_agency_in_one_go(fake_store, monkeypatch) -> None:
    seen = _direct_batch(monkeypatch)
    lh, sh, gh = _agency_collectors(2)
    limits = BatchLimits(max_notices=2, credit_limit=30_000, notice_credit_estimate=2500)
    summary = _run([lh, sh, gh], limits, deps=_direct_deps())

    order = ["NV-LH-LH-0-1", "NV-LH-LH-1-1", "NV-SH-SH-0-1", "NV-SH-SH-1-1",
             "NV-GH-GH-0-1", "NV-GH-GH-1-1"]  # fmt: skip
    assert seen.fills == [order]  # 세 기관 공고를 회차 한 묶음으로
    assert [version for version, _, _ in seen.runs] == order
    assert all(fill is not None and fill.est_credits == 1000 for _, fill, _ in seen.runs)
    assert summary["processed"] == 6 and summary["est_credits"] == 6 * 2100  # 실제 크레딧
    # 수집시도는 처리 뒤에 남겨 저장한 버전 id가 붙는다
    linked = {a.source_notice_id: a.notice_version_id for a in fake_store.attempts}
    assert linked["LH-0"] == "NV-LH-LH-0-1" and linked["GH-1"] == "NV-GH-GH-1-1"


def test_direct_call_shares_credit_by_estimate(fake_store, monkeypatch) -> None:
    seen = _direct_batch(monkeypatch)
    lh, sh, gh = _agency_collectors(2)
    limits = BatchLimits(max_notices=2, credit_limit=30_000, notice_credit_estimate=10_000)
    summary = _run([lh, sh, gh], limits, deps=_direct_deps())

    # 몫 10,000씩, 예상 10,000이라 기관마다 한 건
    assert seen.fills == [["NV-LH-LH-0-1", "NV-SH-SH-0-1", "NV-GH-GH-0-1"]]
    assert summary["processed"] == 3 and summary["deferred_by_limit"] == 3


def test_direct_call_out_of_credit_goes_to_gms_with_real_limit(fake_store, monkeypatch) -> None:
    from oinkoink_ai.worker.llm_batch import CreditExhaustedError

    seen = _direct_batch(
        monkeypatch, fill_error=CreditExhaustedError("credit balance"), spent=20_000
    )
    gms = SimpleNamespace(name="gms")
    deps = _direct_deps(fallback_llm=gms)
    lh, sh, gh = _agency_collectors(2)
    limits = BatchLimits(max_notices=2, credit_limit=30_000, notice_credit_estimate=2500)
    summary = _run([lh, sh, gh], limits, deps=deps)

    # GMS 단가로 20,000씩: 두 건 뒤 40,000 ≥ 30,000이라 나머지 네 건은 다음 배치
    assert [(v, fill, llm) for v, fill, llm in seen.runs] == [
        ("NV-LH-LH-0-1", None, gms),
        ("NV-LH-LH-1-1", None, gms),
    ]
    assert deps.batch is None and deps.llm is gms
    assert summary["processed"] == 2 and summary["deferred_by_limit"] == 4
    assert summary["est_credits"] == 40_000


def test_direct_call_round_errors(fake_store, monkeypatch) -> None:
    retry = ExternalServiceError("Anthropic", "HTTP 529", status_code=529, retryable=True)
    seen = _direct_batch(monkeypatch, fill_error=retry)
    collectors = _agency_collectors(1)
    summary = _run(collectors, BatchLimits(max_notices=1), deps=_direct_deps())
    assert seen.runs == [] and summary["deferred"] == 3
    assert fake_store.finished[-1][2] is None  # 일시 오류는 다음 배치에

    denied = ExternalServiceError("Anthropic", "HTTP 401", status_code=401, retryable=False)
    seen = _direct_batch(monkeypatch, fill_error=denied)
    _run(_agency_collectors(1), BatchLimits(max_notices=1), deps=_direct_deps())
    assert seen.runs == [] and fake_store.finished[-1][2].startswith("Message Batch")


def test_list_failure_fails_the_batch(fake_store) -> None:
    error = ExternalServiceError("lh", "목록 실패", status_code=503, retryable=True)
    summary = _run(FakeLHCollector([], list_error=error))

    [(_, _, failure)] = fake_store.finished
    assert failure == "LH 목록 수집 실패" and summary["listed"] == 0
    assert [a.target for a in fake_store.attempts] == ["LIST"]


def test_build_notice_source_filters_parse_inputs() -> None:
    files = [
        CollectedFile("공고문.pdf", "공고문(PDF)", "https://x/1", AttachmentUse.ANALYZE,
                      DocumentKind.NOTICE, FileFormat.PDF, "pdf", "a" * 64, "raw/a.pdf", 10),
        CollectedFile("신청서.hwp", "기타", "https://x/2", AttachmentUse.ANALYZE,
                      DocumentKind.FORM, FileFormat.HWP, "hwp", "b" * 64, "raw/b.hwp", 10),
        CollectedFile("카탈로그.pdf", "카탈로그", "https://x/3", AttachmentUse.LINK_ONLY,
                      DocumentKind.OTHER),
        CollectedFile("카탈로그.pdf", "카탈로그", "https://x/3", AttachmentUse.LINK_ONLY,
                      DocumentKind.OTHER),
    ]  # fmt: skip
    notice = CollectedNotice(
        Agency.LH, JEJU_ID, "청년 매입임대", None, None,
        datetime(2026, 10, 30, tzinfo=UTC), CollectStatus.COMPLETE, files,
    )  # fmt: skip
    source = build_notice_source(notice, MAPPINGS[0], {"raw/a.pdf": b"pdf"}.__getitem__)

    assert [f.source_label for f in source.files] == ["공고문.pdf"]
    assert source.posted_on == date(2026, 10, 30)  # 게시일이 없으면 수집일
    assert [d.source_label for d in source.extra_documents] == ["신청서.hwp", "카탈로그.pdf"]
    assert source.extra_documents[1].document_id.startswith("DOC-URL-")


def test_build_notice_source_uses_kst_date_without_posted_on() -> None:
    # UTC 20:00은 KST로 다음 날 05:00(매일 배치 시각)이다
    notice = CollectedNotice(
        Agency.LH, JEJU_ID, "청년 매입임대", None, None,
        datetime(2026, 10, 30, 20, 0, tzinfo=UTC), CollectStatus.COMPLETE, [],
    )  # fmt: skip

    source = build_notice_source(notice, MAPPINGS[0], {}.__getitem__)

    assert source.posted_on == date(2026, 10, 31)


@pytest.mark.db
def test_batch_saves_rows_and_skips_next_time(conn) -> None:
    """실제 DB: 매핑(-297 시드)으로 분류하고 공고·문서·수집시도를 저장, 두 번째 배치는 건너뛴다."""
    collector = FakeLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS})
    create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-30")
    job = start_next_batch_job(conn)
    summary = run_batch(
        job,
        collectors=[collector],
        connect=lambda: nullcontext(conn),
        deps=_deps(),
        limits=BatchLimits(),
        today=TODAY,
    )

    assert summary["processed"] == 1
    notice = conn.execute(
        "SELECT n.service_notice_id, m.supply_type_key FROM notice n"
        " JOIN supply_type_mapping m USING (supply_type_mapping_id)"
        " WHERE n.original_source_notice_id = %s",
        (JEJU_ID,),
    ).fetchone()
    assert notice == {
        "service_notice_id": f"N-LH-{JEJU_ID}",
        "supply_type_key": "LH|PURCHASE|청년매입임대",
    }
    catalog = conn.execute(
        "SELECT s3_key, content_hash, processing_status FROM notice_document"
        " WHERE payload_json->>'source_label' = '홍보 카탈로그.pdf'"
    ).fetchone()
    assert catalog == {"s3_key": None, "content_hash": None, "processing_status": "COLLECTED"}
    attempts = conn.execute(
        "SELECT target, notice_version_id IS NOT NULL AS linked FROM collect_attempt"
        " WHERE batch_job_id = %s ORDER BY collect_attempt_id",
        (job.batch_job_id,),
    ).fetchall()
    assert attempts[0] == {"target": "LIST", "linked": False}
    assert all(a["linked"] for a in attempts[1:])
    row = conn.execute(
        "SELECT status, summary_json FROM batch_job WHERE batch_job_id = %s", (job.batch_job_id,)
    ).fetchone()
    assert row["status"] == "DONE" and row["summary_json"]["processed"] == 1

    create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-31")
    again = start_next_batch_job(conn)
    collector.detail_calls.clear()
    second = run_batch(
        again,
        collectors=[collector],
        connect=lambda: nullcontext(conn),
        deps=_deps(),
        limits=BatchLimits(),
        today=TODAY,
    )
    assert second["skipped_saved"] == 1 and collector.detail_calls == []


def _run_db_batch(conn, collector, slot: str, today: date = TODAY) -> dict[str, object]:
    create_batch_job(conn, BatchJobKind.DAILY, slot)
    return run_batch(
        start_next_batch_job(conn),
        collectors=[collector],
        connect=lambda: nullcontext(conn),
        deps=_deps(),
        limits=BatchLimits(),
        today=today,
    )


# ---- 정정 요약(607) ----

JEJU_RESULT = FIXTURES / "extraction_samples" / "jeju-youth-purchase.json"


def _next_version_result() -> ExtractionResult:
    data = json.loads(JEJU_RESULT.read_text(encoding="utf-8").replace("-M08-", "-M08X-"))
    data["notice_version"][0].update(version_no=2, previous_version_id="NV-M08-1")
    return ExtractionResult.model_validate(data)


def _save_with_summary(monkeypatch, read) -> tuple[ExtractionResult, Counter[str]]:
    monkeypatch.setattr(batch, "get_extraction_result", read)
    counts: Counter[str] = Counter()
    conn = SimpleNamespace(transaction=nullcontext)
    return batch._add_change_summary(conn, _next_version_result(), counts), counts


def test_new_version_gets_change_summary(monkeypatch) -> None:
    previous = ExtractionResult.model_validate_json(JEJU_RESULT.read_text(encoding="utf-8"))
    result, counts = _save_with_summary(monkeypatch, lambda conn, version_id: previous)

    [summary] = result.change_summary
    assert (summary.from_version_id, summary.status) == ("NV-M08-1", ChangeSummaryStatus.NO_DIFF)
    assert counts["change_summary_no_diff"] == 1


def test_change_summary_problems_do_not_block_saving(monkeypatch) -> None:
    def missing(conn, version_id):
        raise NoticeRevisionNotFoundError(version_id)

    result, counts = _save_with_summary(monkeypatch, missing)
    assert result.change_summary == [] and counts["change_summary_skipped"] == 1

    previous = ExtractionResult.model_validate_json(JEJU_RESULT.read_text(encoding="utf-8"))
    monkeypatch.setattr(batch, "build_change_summary", lambda before, after: 1 / 0)
    result, counts = _save_with_summary(monkeypatch, lambda conn, version_id: previous)
    assert [s.status for s in result.change_summary] == [ChangeSummaryStatus.FAILED]
    assert counts["change_summary_failed"] == 1


def test_first_version_has_no_change_summary() -> None:
    first = ExtractionResult.model_validate_json(JEJU_RESULT.read_text(encoding="utf-8"))
    assert batch._add_change_summary(None, first, Counter()) is first


@pytest.mark.db
def test_batch_saves_change_summary_for_correction(conn) -> None:
    """실제 DB(607): 정정 글을 원공고의 버전 2로 저장하면 버전 1과 비교한 정정 요약도 저장된다.
    같은 첨부·같은 녹화 추출이라 바뀐 것이 없다(NO_DIFF)."""
    _run_db_batch(conn, FakeLHCollector([ORIGINAL], {ORIGINAL_ID: JEJU_ATTACHMENTS}), "S-1")
    collector = FakeLHCollector([CORRECTION], {CORRECTION_ID: JEJU_ATTACHMENTS})
    summary = _run_db_batch(conn, collector, "S-2")

    [saved] = get_extraction_result(conn, f"NV-LH-{ORIGINAL_ID}-2").change_summary
    assert (saved.from_version_id, saved.to_version_id) == (
        f"NV-LH-{ORIGINAL_ID}-1",
        f"NV-LH-{ORIGINAL_ID}-2",
    )
    assert summary[f"change_summary_{saved.status.lower()}"] == 1
    assert (saved.status, saved.items, saved.changed_clause_count) == (
        ChangeSummaryStatus.NO_DIFF,
        [],
        0,
    )
    assert get_extraction_result(conn, f"NV-LH-{ORIGINAL_ID}-1").change_summary == []


@pytest.mark.db
def test_batch_saves_correction_as_next_version(conn) -> None:
    """실제 DB(367): 원공고 저장 뒤 정정 글은 같은 공고의 버전 2, 이전 버전은 SUPERSEDED, 다음
    배치는 정정 글을 건너뛴다. 취소 글은 현재 버전을 CANCELLED로 바꾼다."""
    _run_db_batch(conn, FakeLHCollector([ORIGINAL], {ORIGINAL_ID: JEJU_ATTACHMENTS}), "S-1")
    collector = FakeLHCollector([CORRECTION], {CORRECTION_ID: JEJU_ATTACHMENTS})
    summary = _run_db_batch(conn, collector, "S-2")

    assert summary["linked_corrections"] == 1
    versions = conn.execute(
        "SELECT v.source_notice_version_id AS id, v.version_no, v.post_status, v.source_notice_id,"
        " v.payload_json->>'grouping_basis' AS basis,"
        " (v.payload_json->>'is_revision')::boolean AS is_revision,"
        " n.current_notice_version_id = v.notice_version_id AS is_current"
        " FROM notice_version v JOIN notice n USING (notice_id)"
        " WHERE n.original_source_notice_id = %s ORDER BY v.version_no",
        (ORIGINAL_ID,),
    ).fetchall()
    assert versions == [
        {"id": f"NV-LH-{ORIGINAL_ID}-1", "version_no": 1, "post_status": "SUPERSEDED",
         "source_notice_id": f"LH:{ORIGINAL_ID}", "basis": "NONE", "is_revision": False,
         "is_current": False},
        {"id": f"NV-LH-{ORIGINAL_ID}-2", "version_no": 2, "post_status": "ACTIVE",
         "source_notice_id": f"LH:{CORRECTION_ID}", "basis": "TITLE_KEYWORD",
         "is_revision": True, "is_current": True},
    ]  # fmt: skip

    # 원공고를 못 찾은 정정 글(368 D4): 새 공고 버전 1이지만 정정 여부를 남긴다
    lone_id = "2015122300020977"
    lone = _listed(lone_id, "[정정공고][부산울산지역본부] 일반 매입임대주택 입주자 모집 공고")
    _run_db_batch(conn, FakeLHCollector([lone], {lone_id: JEJU_ATTACHMENTS}), "S-2b")
    marked = conn.execute(
        "SELECT v.version_no, (v.payload_json->>'is_revision')::boolean AS is_revision,"
        " v.payload_json->>'revision_reason' AS reason FROM notice_version v"
        " WHERE v.source_notice_version_id = %s",
        (f"NV-LH-{lone_id}-1",),
    ).fetchone()
    assert marked == {"version_no": 1, "is_revision": True, "reason": lone.title}
    assert conn.execute(
        "SELECT count(*) AS n FROM notice WHERE original_source_notice_id = %s", (CORRECTION_ID,)
    ).fetchone() == {"n": 0}

    collector.detail_calls.clear()
    again = _run_db_batch(conn, collector, "S-3")
    assert again["skipped_saved"] == 1 and collector.detail_calls == []

    cancelled = _run_db_batch(conn, FakeLHCollector([CANCELLATION]), "S-4")
    assert cancelled["cancelled"] == 1
    status = conn.execute(
        "SELECT post_status FROM notice_version WHERE source_notice_version_id = %s",
        (f"NV-LH-{ORIGINAL_ID}-2",),
    ).fetchone()
    assert status == {"post_status": "CANCELLED"}


@pytest.mark.db
def test_batch_rechecks_saved_gh_notice(conn) -> None:
    """실제 DB(366): GH 공고 저장 → 첨부가 같으면 보기만 → 첨부가 바뀌면 같은 공고의 버전 2."""
    gh = ListedNotice(
        Agency.GH, GH_ID, "화성동탄2 행복주택 입주자 모집공고", GH_URL, date(2026, 10, 20),
        {"bizTyNm": "행복주택", "pbancNo": GH_ID},
    )  # fmt: skip
    _run_db_batch(conn, FakeLHCollector([gh], {GH_ID: JEJU_ATTACHMENTS}, agency=Agency.GH), "G-1")
    # 공개한 추출 행(일정)은 고칠 수 없어, 녹화 처리 기록의 접수 마감보다 이른 날로 다시 본다
    recheck_day = date(2026, 9, 1)
    [target] = list_recheck_notices(conn, Agency.GH, recheck_day, 20)
    assert list_recheck_notices(conn, Agency.GH, date(2027, 6, 1), 20) == []  # 마감 지남
    assert target.document_urls == {ref.source_url for ref in JEJU_ATTACHMENTS}
    assert (target.post_url, target.saved.current_version_id) == (GH_URL, f"NV-GH-{GH_ID}-1")

    same = FakeLHCollector([], {GH_ID: JEJU_ATTACHMENTS}, agency=Agency.GH)
    looked = _run_db_batch(conn, same, "G-2", recheck_day)
    assert looked["rechecked"] == 1 and "recollected" not in looked

    added = AttachmentRef("정정 신구대조표.pdf", None, "https://lh/f/diff", AttachmentUse.LINK_ONLY)
    changed = FakeLHCollector([], {GH_ID: [*JEJU_ATTACHMENTS, added]}, agency=Agency.GH)
    fixed = _run_db_batch(conn, changed, "G-3", recheck_day)
    assert fixed["recollected"] == 1
    versions = conn.execute(
        "SELECT v.version_no, v.post_status, v.payload_json->>'grouping_basis' AS basis,"
        " v.payload_json->>'revision_reason' AS reason,"
        " n.current_notice_version_id = v.notice_version_id AS is_current"
        " FROM notice_version v JOIN notice n USING (notice_id)"
        " WHERE n.original_source_notice_id = %s ORDER BY v.version_no",
        (GH_ID,),
    ).fetchall()
    assert versions == [
        {"version_no": 1, "post_status": "SUPERSEDED", "basis": "NONE", "reason": None,
         "is_current": False},
        {"version_no": 2, "post_status": "ACTIVE", "basis": "SAME_POST",
         "reason": "첨부 갱신: 정정 신구대조표.pdf", "is_current": True},
    ]  # fmt: skip


class ComplexLHCollector(FakeLHCollector):
    """상세에 LH 단지 목록(505)을 붙인다."""

    def fetch_detail(self, notice: ListedNotice) -> NoticeDetail:
        detail = super().fetch_detail(notice)
        return NoticeDetail(detail.attachments, [COMPLEX])


COMPLEX = ComplexInfo(
    "양산사송 H-1BL 행복주택", "경상남도 양산시 동면 내송큰들로 94", "", "200", ""
)


@pytest.mark.db
def test_recheck_ignores_attachment_with_same_content(conn, monkeypatch) -> None:
    """실제 DB(548): 내용이 같은 첨부 둘은 문서 행이 하나만 남아도 다시 보기에서 바뀌지 않았다."""
    twin = AttachmentRef("단지조감도 2.jpg", None, "https://lh/img/2", AttachmentUse.DISPLAY)
    monkeypatch.setitem(BODIES, twin.source_url, IMAGE_JPG)
    attachments = [*JEJU_ATTACHMENTS, twin]
    gh = ListedNotice(
        Agency.GH, GH_ID, "화성동탄2 행복주택 입주자 모집공고", GH_URL, date(2026, 10, 20),
        {"bizTyNm": "행복주택", "pbancNo": GH_ID},
    )  # fmt: skip
    _run_db_batch(conn, FakeLHCollector([gh], {GH_ID: attachments}, agency=Agency.GH), "G-1")
    documents = conn.execute(
        "SELECT d.source_url FROM notice_document d"
        " JOIN notice_version v ON v.notice_version_id = d.notice_version_id"
        " WHERE v.source_notice_version_id = %s",
        (f"NV-GH-{GH_ID}-1",),
    ).fetchall()
    assert twin.source_url not in {row["source_url"] for row in documents}  # 문서 행은 하나

    recheck_day = date(2026, 9, 1)
    [target] = list_recheck_notices(conn, Agency.GH, recheck_day, 20)
    assert target.document_urls == {ref.source_url for ref in attachments}
    same = FakeLHCollector([], {GH_ID: attachments}, agency=Agency.GH)
    looked = _run_db_batch(conn, same, "G-2", recheck_day)
    assert looked["rechecked"] == 1 and "recollected" not in looked


@pytest.mark.db
def test_recheck_ignores_floor_plan_rows(conn) -> None:
    """실제 DB(792): 다른 화면에서 붙인 평면도 행(623)은 게시글 첨부가 아니라 다시 보기에서 빠진
    첨부로 보지 않는다. 진짜로 빠진 첨부는 그대로 새 버전이 된다."""
    gh = ListedNotice(
        Agency.GH, GH_ID, "화성동탄2 행복주택 입주자 모집공고", GH_URL, date(2026, 10, 20),
        {"bizTyNm": "행복주택", "pbancNo": GH_ID},
    )  # fmt: skip
    _run_db_batch(conn, FakeLHCollector([gh], {GH_ID: JEJU_ATTACHMENTS}, agency=Agency.GH), "G-1")
    version_id = f"NV-GH-{GH_ID}-1"
    plan = Document(
        document_id="DOC-URL-floorplan49a",
        notice_version_id=version_id,
        document_kind=DocumentKind.OTHER,
        file_format=FileFormat.OTHER,
        source_label="평면도 49A",
        source_category_label=FLOOR_PLAN_LABEL,
        source_url="https://gh/complex/image/49A",
        collected_at=datetime(2026, 10, 21, tzinfo=UTC),
    )
    assert add_notice_documents(conn, version_id, [plan]) == 1

    recheck_day = date(2026, 9, 1)
    [target] = list_recheck_notices(conn, Agency.GH, recheck_day, 20)
    assert target.document_urls == {ref.source_url for ref in JEJU_ATTACHMENTS}
    same = FakeLHCollector([], {GH_ID: JEJU_ATTACHMENTS}, agency=Agency.GH)
    looked = _run_db_batch(conn, same, "G-2", recheck_day)
    assert looked["rechecked"] == 1 and "recollected" not in looked

    removed = FakeLHCollector([], {GH_ID: JEJU_ATTACHMENTS[:-1]}, agency=Agency.GH)
    fixed = _run_db_batch(conn, removed, "G-3", recheck_day)
    assert fixed["recollected"] == 1


def test_saved_notice_complexes_are_located(fake_store, monkeypatch) -> None:
    calls = []

    def update(connect, geo, version_id, complexes):
        calls.append((geo, version_id, complexes))
        return Counter({"located": 1})

    monkeypatch.setattr(batch, "update_notice_complexes", update)
    summary = _run(ComplexLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS}))

    assert calls == [(None, f"NV-LH-{JEJU_ID}-1", [COMPLEX])]
    assert summary["complexes"] == 1 and summary["complexes_located"] == 1


def test_notice_without_agency_complexes_locates_house_buildings(fake_store, monkeypatch) -> None:
    calls = []

    def update(connect, geo, version_id):
        calls.append((geo, version_id))
        return Counter({"buildings": 2, "located": 2})

    monkeypatch.setattr(batch, "update_house_complexes", update)
    geo = object()
    summary = run_batch(
        _job(),
        collectors=[FakeLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS})],
        connect=lambda: nullcontext(object()),
        deps=_deps(),
        limits=BatchLimits(),
        today=TODAY,
        geo=geo,
    )

    assert calls == [(geo, f"NV-LH-{JEJU_ID}-1")]
    assert summary["complexes"] == 2 and summary["complexes_located"] == 2


def test_house_buildings_need_geo_client(fake_store, monkeypatch) -> None:
    monkeypatch.setattr(batch, "update_house_complexes", lambda *args: pytest.fail("부르면 안 됨"))

    summary = _run(FakeLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS}))

    assert "complexes" not in summary and "complex_failed" not in summary


@pytest.mark.parametrize(
    ("sh_found", "expected_calls"),
    [
        (Counter({"buildings": 3, "located": 3}), ["sh", "links"]),  # SH 단지를 넣으면 잇는다(814)
        (Counter({"units": 2, "unmatched": 2}), ["sh", "houses"]),  # SH 단지가 없으면 주택목록
    ],
)
def test_sh_notice_locates_houseinfo_complexes(monkeypatch, sh_found, expected_calls) -> None:
    calls = []

    def save_links(conn, version_id):
        calls.append("links")
        return None

    def update_sh(connect, geo, finder, version_id):
        calls.append("sh")
        return sh_found

    def update_houses(connect, geo, version_id):
        calls.append("houses")
        return Counter()

    monkeypatch.setattr(batch, "update_sh_complexes", update_sh)
    monkeypatch.setattr(batch, "update_house_complexes", update_houses)
    monkeypatch.setattr(batch, "save_complex_links", save_links)
    counts: Counter[str] = Counter()
    notice = SimpleNamespace(agency=Agency.SH, complexes=[], source_responses={})

    batch._save_complexes(notice, "NV-SH-1-1", nullcontext, object(), object(), counts)

    assert calls == expected_calls
    assert counts["complexes"] == sh_found["buildings"]
    assert "complex_link_failed" not in counts


def test_complex_failure_does_not_change_notice_result(fake_store, monkeypatch) -> None:
    def update(connect, geo, version_id, complexes):
        raise RuntimeError("DB 오류")

    monkeypatch.setattr(batch, "update_notice_complexes", update)
    summary = _run(ComplexLHCollector([JEJU], {JEJU_ID: JEJU_ATTACHMENTS}))

    assert summary["complex_failed"] == 1
    assert summary["saved_partially_unresolved"] == 1 and len(fake_store.saved) == 1
    [(_, _, error)] = fake_store.finished
    assert error is None
