"""ai-worker 진입점: 시작 검사(환경 변수·DB)와 대기 배치 가져가기, run-local 목록 파일."""

import json
import threading
from collections import Counter
from contextlib import nullcontext
from datetime import date
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import psycopg
import pytest

from oinkoink_ai.collect.models import ListedNotice, NoticeDetail
from oinkoink_ai.core.config import Settings
from oinkoink_ai.schema.codes import Agency, DocumentKind, FileFormat
from oinkoink_ai.store.jobs import (
    INTERRUPTED_ERROR,
    BatchJobKind,
    create_batch_job,
    finish_batch_job,
    start_next_batch_job,
)
from oinkoink_ai.worker.__main__ import (
    EXIT_CONFIG,
    EXIT_DB,
    list_missing_settings,
    load_manifest,
    run_collect,
    run_fill_agency_complexes,
    run_refresh_nearby,
    run_relocate_evidence,
    serve,
)

from .test_relocate_evidence import _load, _Parse, _shifted, _store


def _settings(**values) -> Settings:
    full = dict(
        gms_api_key="test-gms-key",
        upstage_api_key="test-upstage-key",
        postgres_password="test-only-password",
        data_go_kr_key="test-data-go-kr-key",
        aws_access_key_id="test-aws-id",
        aws_secret_access_key="test-aws-secret",
        s3_bucket="test-bucket",
        worker_poll_seconds=0,
    )
    full.update(values)
    return Settings(**full)


def test_missing_settings_are_listed_by_name() -> None:
    assert list_missing_settings(_settings()) == []
    missing = list_missing_settings(_settings(gms_api_key=None, s3_bucket=None))
    assert missing == ["GMS_API_KEY", "S3_BUCKET"]


def test_serve_exits_when_settings_are_missing() -> None:
    code = serve(_settings(upstage_api_key=None), stop=threading.Event(), max_ticks=1)
    assert code == EXIT_CONFIG


def test_serve_exits_when_db_is_unreachable() -> None:
    def connect(settings):
        raise OSError("connection refused")

    assert serve(_settings(), stop=threading.Event(), connect=connect) == EXIT_DB


def test_serve_keeps_running_after_db_error_in_loop() -> None:
    calls = []

    class _Conn:
        cursor = MagicMock()

        def execute(self, *_):
            calls.append("ok")

    def connect(settings):
        if calls:  # 시작 검사 다음부터 실패
            raise OSError("db down")
        return nullcontext(_Conn())

    assert serve(_settings(), stop=threading.Event(), connect=connect, max_ticks=2) == 0


def test_serve_exits_when_interrupted_jobs_cannot_be_closed() -> None:
    """391: 끊긴 배치를 못 닫으면(권한·DB 문제) 시작하지 않는다. 두면 트리거가 409로 막힌다."""
    conn = MagicMock()
    conn.cursor.side_effect = psycopg.errors.InsufficientPrivilege("permission denied")

    code = serve(_settings(), stop=threading.Event(), connect=lambda _: nullcontext(conn))

    assert code == EXIT_DB


@pytest.mark.db
def test_serve_closes_interrupted_job_at_start(conn) -> None:
    """391: 끊겨 RUNNING으로 남은 배치만 닫고, 대기 배치는 이어서 돈다."""
    done = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-27")
    start_next_batch_job(conn)
    finish_batch_job(conn, done.batch_job_id, {"processed": 0})
    interrupted = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-28")
    start_next_batch_job(conn)
    queued = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-29")
    seen = []

    def run_job(settings, started, connect):
        seen.append(started.batch_job_id)
        with connect(settings) as c:
            finish_batch_job(c, started.batch_job_id, {"processed": 0})

    code = serve(
        _settings(),
        stop=threading.Event(),
        connect=lambda _: nullcontext(conn),
        run_job=run_job,
        max_ticks=1,
    )
    rows = {
        row["batch_job_id"]: row
        for row in conn.execute("SELECT batch_job_id, status, error, finished_at FROM batch_job")
    }

    assert code == 0 and seen == [queued.batch_job_id]
    assert rows[interrupted.batch_job_id]["status"] == "FAILED"
    assert rows[interrupted.batch_job_id]["error"] == INTERRUPTED_ERROR
    assert rows[interrupted.batch_job_id]["finished_at"] is not None
    assert rows[done.batch_job_id]["status"] == "DONE" and rows[done.batch_job_id]["error"] is None
    assert rows[queued.batch_job_id]["status"] == "DONE"


@pytest.mark.db
def test_serve_runs_queued_job(conn) -> None:
    job = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-30")
    seen = []

    def run_job(settings, started, connect):
        seen.append(started.batch_job_id)
        with connect(settings) as c:
            finish_batch_job(c, started.batch_job_id, {"processed": 0})

    code = serve(
        _settings(),
        stop=threading.Event(),
        connect=lambda _: nullcontext(conn),
        run_job=run_job,
        max_ticks=1,
    )
    row = conn.execute(
        "SELECT status FROM batch_job WHERE batch_job_id = %s", (job.batch_job_id,)
    ).fetchone()

    assert code == 0 and seen == [job.batch_job_id]
    assert row["status"] == "DONE"


@pytest.mark.db
def test_serve_closes_job_that_raised(conn) -> None:
    """배치가 예외로 끝나도 RUNNING으로 남기지 않고 FAILED(예외 이름만)로 닫는다."""
    job = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-31")

    def run_job(settings, started, connect):
        raise RuntimeError("secret-looking message")

    serve(
        _settings(),
        stop=threading.Event(),
        connect=lambda _: nullcontext(conn),
        run_job=run_job,
        max_ticks=1,
    )
    row = conn.execute(
        "SELECT status, error FROM batch_job WHERE batch_job_id = %s", (job.batch_job_id,)
    ).fetchone()

    assert row["status"] == "FAILED" and row["error"] == "RuntimeError"


def test_load_manifest(tmp_path: Path) -> None:
    (tmp_path / "notice.pdf").write_bytes(b"%PDF-test")
    manifest = {
        "notice_id": "N-M08",
        "notice_version_id": "NV-M08-1",
        "agency": "LH",
        "source_notice_ids": ["2015122300020842"],
        "source_post_key": "LH:2015122300020842",
        "post_url": "https://apply.lh.or.kr/x",
        "title": "청년 매입임대주택 예비입주자 모집 공고",
        "posted_on": "2026-09-30",
        "collected_at": "2026-10-30T19:00:00+09:00",
        "supply_frame": "UNIT",
        "legal_type": "PURCHASE",
        "product_key": "LH|PURCHASE|청년매입임대",
        "files": [
            {
                "path": "notice.pdf",
                "document_kind": "NOTICE",
                "file_format": "PDF",
                "source_label": "공고문.pdf",
                "source_url": "https://apply.lh.or.kr/f1",
            }
        ],
    }
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

    source = load_manifest(path)
    assert source.notice_version_id == "NV-M08-1" and source.rule_revision == 0
    file = source.files[0]
    assert (file.document_kind, file.file_format, file.content) == (
        DocumentKind.NOTICE,
        FileFormat.PDF,
        b"%PDF-test",
    )


class _TwoNotices:
    """목록 2건짜리 가짜 수집기. 상세를 받은 게시글을 센다."""

    agency = Agency.GH
    list_url = "https://gh/list"

    def __init__(self):
        self.details: list[str] = []

    def fetch_notices(self, start, end):
        return [ListedNotice(Agency.GH, i, f"공고 {i}", None, start) for i in ("1", "2")]

    def fetch_detail(self, notice):
        self.details.append(notice.source_notice_id)
        return NoticeDetail(attachments=[])

    def fetch_attachment(self, ref):
        raise AssertionError("첨부가 없다")


def test_collect_ids_fetches_only_those_posts(tmp_path: Path, monkeypatch) -> None:
    fake = _TwoNotices()
    monkeypatch.setattr("oinkoink_ai.worker.__main__.create_collector", lambda *_: fake)
    out = tmp_path / "out.json"

    run_collect(Agency.GH, date(2026, 11, 1), date(2026, 11, 7), settings=_settings(),
                types=[], store_dir=tmp_path, out_path=out, ids=["2"])  # fmt: skip

    data = json.loads(out.read_text(encoding="utf-8"))
    assert fake.details == ["2"]
    assert [n["source_notice_id"] for n in data["notices"]] == ["2"]
    assert data["skipped_notice_ids"] == ["1"]


@pytest.mark.parametrize(
    ("counts", "code"), [({"refreshed": 2}, 0), ({"refreshed": 1, "failed": 1}, 1)]
)
def test_refresh_nearby_exits_1_when_some_rows_failed(monkeypatch, counts, code) -> None:
    seen = {}

    def fake_refresh(connect, geo):
        seen["has_nearby"] = geo.has_nearby
        return Counter(counts)

    monkeypatch.setattr("oinkoink_ai.worker.__main__.refresh_nearby", fake_refresh)
    settings = _settings(juso_api_key="j", vworld_api_key="v", kakao_rest_api_key="k")

    assert run_refresh_nearby(settings, lambda _: nullcontext()) == code
    assert seen == {"has_nearby": True}


def test_fill_complexes_gh_reads_districts_from_detail(monkeypatch) -> None:
    """GH는 저장한 공고의 상세 화면을 다시 받아 지구를 단지로 저장한다(507)."""
    module = "oinkoink_ai.worker.__main__"
    seen: dict[str, Any] = {}

    class FakeGHClient:
        def __init__(self, settings):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return None

        def fetch_notice_detail(self, params):
            seen["params"] = params
            return (
                "<table><tr><th>지구명</th><td>판교2밸리</td></tr>"
                "<tr><th>소재지</th><td>경기도 성남시 수정구 금토동 713 판교이노베이션랩</td></tr>"
                "</table>"
            )

    def fake_update(connect, geo, version_id, complexes):
        seen["saved"] = (version_id, [(c.name, c.address) for c in complexes])
        return Counter({"located": len(complexes)})

    monkeypatch.setattr(f"{module}.GHNoticeClient", FakeGHClient)
    monkeypatch.setattr(f"{module}.GeoClient", lambda settings: nullcontext(object()))
    monkeypatch.setattr(
        f"{module}.find_floor_plan_target",
        lambda conn, version_id: MagicMock(
            source_url="https://apply.gh.or.kr/x.do?previewYn=N&pbancNo=839&pbancKndCd=01"
        ),
    )
    monkeypatch.setattr(f"{module}.update_notice_complexes", fake_update)
    settings = _settings(juso_api_key="j", vworld_api_key="v")

    code = run_fill_agency_complexes(
        settings, lambda _: nullcontext(object()), Agency.GH, ["NV-GH-839-1"]
    )

    assert code == 0
    assert seen["params"] == {"previewYn": "N", "pbancNo": "839", "pbancKndCd": "01"}
    assert seen["saved"] == ("NV-GH-839-1", [("판교2밸리", "경기도 성남시 수정구 금토동 713")])


def test_fill_complexes_needs_geo_keys() -> None:
    assert run_fill_agency_complexes(_settings(), lambda _: nullcontext(), Agency.SH, []) == 1


@pytest.mark.parametrize("apply", [False, True])
def test_relocate_evidence_saves_only_with_apply(monkeypatch, apply) -> None:
    """기본은 보고만 한다. --apply면 새 차수를 저장하고 처리 기록 자리에 보고를 둔다(615)."""
    store, saved = _store(), []
    module = "oinkoink_ai.worker.__main__"
    monkeypatch.setattr(f"{module}.S3ObjectStore", lambda _: store)
    monkeypatch.setattr(f"{module}.UpstageClient", lambda _: nullcontext())
    monkeypatch.setattr(f"{module}.build_upstage_parse", lambda *_: _Parse(_shifted(_load())))
    monkeypatch.setattr(f"{module}.get_extraction_result", lambda *_: _load())
    monkeypatch.setattr(f"{module}.get_latest_rule_revision", lambda *_: 0)

    def fake_save(conn, result):
        saved.append(result.notice_version[0].rule_revision)
        return MagicMock(published=True)

    monkeypatch.setattr(f"{module}.save_notice_revision", fake_save)
    conn = MagicMock()

    code = run_relocate_evidence(
        _settings(), lambda _: nullcontext(conn), ["NV-M08-1"], apply=apply
    )

    assert code == 0
    assert conn.read_only is (not apply)
    assert saved == ([1] if apply else [])
    assert store.has_object("runs/NV-M08-1/1/report.json") is apply


def test_reextract_docs_save_failure_moves_to_next_notice(monkeypatch) -> None:
    """652: 한 공고의 저장 오류(조항 원문 불일치 등)가 나머지 공고를 막지 않는다. 결과 코드는 1."""
    from oinkoink_ai.worker import reextract_commands as commands

    saved: list[str] = []
    public = _load()
    monkeypatch.setattr(commands, "S3ObjectStore", lambda _: _store())
    monkeypatch.setattr(commands, "create_extract_client", lambda _: object())
    monkeypatch.setattr(commands, "get_extraction_result", lambda conn, version_id: public)
    monkeypatch.setattr(commands, "get_latest_rule_revision", lambda *_: 0)
    monkeypatch.setattr(
        commands, "rerun_docs", lambda public, deps, rule_revision: (public, {"bundles": []})
    )

    def fake_save(conn, result):
        if not saved:
            saved.append("failed")
            raise RuntimeError("조항 C-x의 원문이 이전 차수와 다릅니다")
        saved.append("saved")
        return MagicMock(published=True)

    monkeypatch.setattr(commands, "save_notice_revision", fake_save)

    code = commands.run_reextract_docs(
        _settings(),
        lambda _: nullcontext(MagicMock()),
        ["NV-A-1", "NV-B-1"],
        apply=True,
        credit_limit=20000,
    )

    assert code == 1
    assert saved == ["failed", "saved"]


def _patch_reextract(monkeypatch, public, existing) -> dict[str, Any]:
    """`run_reextract`를 DB·S3·GMS 없이 돌린다. 재생 결과는 공개 차수 그대로다."""
    from oinkoink_ai.worker import reextract_commands as commands

    seen: dict[str, Any] = {"saved": []}
    monkeypatch.setattr(commands, "S3ObjectStore", lambda _: _store())
    monkeypatch.setattr(commands, "create_extract_client", lambda _: object())
    monkeypatch.setattr(commands, "get_extraction_result", lambda conn, version_id: public)
    monkeypatch.setattr(commands, "get_latest_rule_revision", lambda *_: 0)
    monkeypatch.setattr(commands, "list_clause_hashes", lambda conn, version_id: existing)
    monkeypatch.setattr(commands, "rerun_from_records", lambda public, *a, **k: (public, [], []))

    def capture_diff(a, b):
        seen["compared"] = b
        return []

    def capture_save(conn, result):
        seen["saved"].append(result)
        return MagicMock(published=True)

    monkeypatch.setattr(commands, "diff_llm_objects", capture_diff)
    monkeypatch.setattr(commands, "save_notice_revision", capture_save)
    return seen


def _plan(public) -> list[dict[str, Any]]:
    version = public.notice_version[0]
    return [
        {
            "notice_version_id": version.notice_version_id,
            "rule_revision": version.rule_revision,
            "bundles": [],
        }
    ]


def test_reextract_apply_remaps_clause_whose_text_changed(monkeypatch) -> None:
    """683: 공개 차수 뒤 파싱이 바뀌어 DB의 같은 조항 id에 다른 글이 있으면 새 id로 옮겨 저장한다.

    다시 매기지 않으면 `save_notice_revision`이 「원문이 이전 차수와 다릅니다」로 막는다(동탄).
    """
    from oinkoink_ai.store.rows import build_result_rows
    from oinkoink_ai.worker import reextract_commands as commands

    public = _load()
    changed = public.rule[0].evidence_clause_ids[0]
    existing = {c.clause_id: c.text_hash for c in public.clause} | {changed: "다른 글"}
    seen = _patch_reextract(monkeypatch, public, existing)

    code = commands.run_reextract(
        _settings(), lambda _: nullcontext(MagicMock()), _plan(public), apply=True, credit_limit=1
    )

    assert code == 0
    [saved] = seen["saved"]
    assert seen["compared"] is saved  # 공개 차수와도 다시 매긴 결과로 비교한다
    clause_ids = [c.clause_id for c in saved.clause]
    assert f"{changed}-n1" in clause_ids and changed not in clause_ids
    assert all(existing.get(c.clause_id) in (None, c.text_hash) for c in saved.clause)
    assert saved.rule[0].evidence_clause_ids[0] == f"{changed}-n1"
    assert build_result_rows(saved).clauses


def test_reextract_check_compares_remapped_result_without_saving(monkeypatch) -> None:
    """683: 점검(`apply` 없음)도 공개 차수로 다시 매긴 결과를 비교하고 저장하지 않는다."""
    from oinkoink_ai.worker import reextract_commands as commands

    public = _load()
    changed = public.rule[0].evidence_clause_ids[0]
    existing = {c.clause_id: c.text_hash for c in public.clause} | {changed: "다른 글"}
    seen = _patch_reextract(monkeypatch, public, existing)
    conn = MagicMock()

    code = commands.run_reextract(
        _settings(), lambda _: nullcontext(conn), _plan(public), apply=False, credit_limit=1
    )

    assert code == 0
    assert conn.read_only is True
    assert seen["saved"] == []
    revision = public.notice_version[0].rule_revision
    assert f"{changed}-n{revision}" in {c.clause_id for c in seen["compared"].clause}


def test_reextract_save_failure_moves_to_next_notice(monkeypatch) -> None:
    """683: 한 공고의 저장 오류가 나머지 공고를 막지 않는다(652와 같다). 결과 코드는 1."""
    from oinkoink_ai.worker import reextract_commands as commands

    public = _load()
    seen = _patch_reextract(monkeypatch, public, {c.clause_id: c.text_hash for c in public.clause})
    tried: list[str] = []

    def fail_first(conn, result):
        tried.append("x")
        if len(tried) == 1:
            raise RuntimeError("조항 C-x의 원문이 이전 차수와 다릅니다")
        seen["saved"].append(result)
        return MagicMock(published=True)

    monkeypatch.setattr(commands, "save_notice_revision", fail_first)

    code = commands.run_reextract(
        _settings(),
        lambda _: nullcontext(MagicMock()),
        _plan(public) * 2,
        apply=True,
        credit_limit=1,
    )

    assert code == 1
    assert len(tried) == 2 and len(seen["saved"]) == 1
