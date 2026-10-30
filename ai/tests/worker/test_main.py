"""ai-worker 진입점: 시작 검사(환경 변수·DB)와 대기 배치 가져가기, run-local 목록 파일."""

import json
import threading
from contextlib import nullcontext
from pathlib import Path

import pytest

from oinkoink_ai.core.config import Settings
from oinkoink_ai.schema.codes import DocumentKind, FileFormat
from oinkoink_ai.store.jobs import BatchJobKind, create_batch_job
from oinkoink_ai.worker.__main__ import (
    EXIT_CONFIG,
    EXIT_DB,
    list_missing_settings,
    load_manifest,
    serve,
)


def _settings(**values) -> Settings:
    full = dict(
        gms_api_key="test-gms-key",
        upstage_api_key="test-upstage-key",
        postgres_password="test-only-password",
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
        def execute(self, *_):
            calls.append("ok")

    def connect(settings):
        if calls:  # 시작 검사 다음부터 실패
            raise OSError("db down")
        return nullcontext(_Conn())

    assert serve(_settings(), stop=threading.Event(), connect=connect, max_ticks=2) == 0


@pytest.mark.db
def test_serve_finishes_queued_job(conn) -> None:
    job = create_batch_job(conn, BatchJobKind.DAILY, "DAILY:2026-10-30")
    code = serve(
        _settings(), stop=threading.Event(), connect=lambda _: nullcontext(conn), max_ticks=1
    )
    row = conn.execute(
        "SELECT status, summary_json FROM batch_job WHERE batch_job_id = %s", (job.batch_job_id,)
    ).fetchone()

    assert code == 0
    assert row["status"] == "DONE" and row["summary_json"]["processed"] == 0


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
