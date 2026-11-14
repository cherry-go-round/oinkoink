"""재추출 명령(S15P31A303-500). 서버 ai-worker 컨테이너에서 돈다(DB·S3·GMS 키).

- `reextract-plan`: 공개 차수에서 문제 모양에 맞는 묶음과 예상 크레딧. 읽기만 하고 부르지 않는다.
- `reextract --plan FILE [--apply]`: 계획한 묶음만 GMS로 다시 부르고 나머지는 처리 기록을 재생한다.
  `--apply`가 아니면 GMS 없이 전부 재생해 공개 차수와 같은지만 본다(0크레딧).
- `reextract-backfill NV --records DIR [--apply]`: 손으로 적재한 차수에 로컬 처리 기록을 채운다.
- `reextract-docs --ids NV… [--apply]`: 서류 묶음만 GMS로 부른다(652). 처리 기록이 없어도 된다.
  `--apply`가 아니면 서류 묶음 수·글자 수·어림 크레딧만 낸다(0크레딧).
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager
from dataclasses import replace
from pathlib import Path
from typing import Any

import psycopg

from oinkoink_ai.core.config import Settings
from oinkoink_ai.extract import create_extract_client
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.clause_remap import remap_result_clause_ids
from oinkoink_ai.store.complex_links import save_complex_links
from oinkoink_ai.store.notice_store import (
    get_extraction_result,
    get_latest_rule_revision,
    list_clause_hashes,
    save_notice_revision,
)
from oinkoink_ai.store.object_store import ObjectStore, S3ObjectStore
from oinkoink_ai.worker.convert_pdf import build_pdf_converter
from oinkoink_ai.worker.llm_cache import SERVER_CACHE_PREFIX, CachedLLM, RecordedLLM
from oinkoink_ai.worker.pipeline import PipelineDeps, ReadOnlyStore, build_upstage_parse
from oinkoink_ai.worker.reextract import (
    NoUpstage,
    PlannedNotice,
    build_record_key,
    diff_llm_objects,
    list_changed_bundles,
    plan_notice,
    read_record,
    rerun_notice,
)
from oinkoink_ai.worker.reextract_docs import rerun_docs

logger = logging.getLogger(__name__)
type Connect = Callable[[Settings], AbstractContextManager[psycopg.Connection]]


def list_public_version_ids(conn: psycopg.Connection) -> list[str]:
    """현재 버전이면서 공개 차수가 있는 공고 버전 id."""
    rows = conn.execute(
        """
        SELECT v.source_notice_version_id AS id
        FROM notice n JOIN notice_version v ON v.notice_version_id = n.current_notice_version_id
        WHERE v.rule_revision IS NOT NULL
        ORDER BY 1
        """
    ).fetchall()
    return [row["id"] for row in rows]


def run_reextract_plan(
    settings: Settings,
    connect: Connect,
    *,
    shapes: Sequence[str] | None,
    ids: Sequence[str],
    out: Path | None,
) -> int:
    """공개 차수에서 모양에 맞는 묶음과 예상 크레딧을 낸다. DB·S3를 읽기만 한다."""
    store = S3ObjectStore(settings)
    plans: list[PlannedNotice] = []
    with connect(settings) as conn:
        conn.read_only = True
        for version_id in ids or list_public_version_ids(conn):
            planned = plan_notice(get_extraction_result(conn, version_id), store, shapes)
            if planned is not None:
                plans.append(planned)
    ready = [p for p in plans if p.has_records]
    for p in plans:
        mark = "기록 있음" if p.has_records else f"기록 없음 {p.missing_records}"
        logger.info(
            "reextract-plan %s 차수 %d 묶음 %s 규칙 %d 예상 %d크레딧 (%s)",
            p.notice_version_id,
            p.rule_revision,
            ",".join(p.bundles),
            len(p.hits),
            p.est_credits,
            mark,
        )
    logger.info(
        "reextract-plan 공고 %d(기록 있음 %d), 묶음 %d, 예상 %d크레딧",
        len(plans),
        len(ready),
        sum(len(p.bundles) for p in ready),
        sum(p.est_credits for p in ready),
    )
    body = json.dumps([p.to_json() for p in plans], ensure_ascii=False, indent=2)
    if out is None:
        print(body)
    else:
        out.write_text(body, encoding="utf-8")
    return 0


def run_reextract(
    settings: Settings,
    connect: Connect,
    plan: Sequence[dict[str, Any]],
    *,
    apply: bool,
    credit_limit: int,
) -> int:
    """계획의 공고마다 처리 기록을 재생하고, `apply`면 계획한 묶음만 GMS로 다시 불러 저장한다.

    `apply`가 아니면 GMS를 부르지 않고 전부 재생해 공개 차수와 LLM 객체가 같은지만 본다(0크레딧).
    `apply`면 새 차수를 저장·공개하고 처리 기록·보고를 `runs/{공고 버전}/{새 차수}/`에 둔다.
    비교·저장 전에 조항 id를 DB 조항 글에 맞춰 다시 매긴다(683, 공개 차수 뒤 파싱이 바뀌면 같은
    id에 다른 글이 와서 저장이 막힌다). 기록이 없는 공고는 건너뛴다. 한 공고의 재생·저장 실패는
    남기고 다음 공고를 본다. 하나라도 못 하면 1.
    """
    s3 = S3ObjectStore(settings)
    store: ObjectStore = s3 if apply else ReadOnlyStore(s3)
    gms = CachedLLM(create_extract_client(settings), s3, SERVER_CACHE_PREFIX) if apply else None
    failed = 0
    for item in plan:
        version_id = item["notice_version_id"]
        if not item.get("has_records", True):
            logger.warning("reextract %s: 처리 기록 없음, 건너뜀", version_id)
            continue
        with connect(settings) as conn:
            conn.read_only = not apply
            public = get_extraction_result(conn, version_id)
            base = public.notice_version[0].rule_revision
            if base != item["rule_revision"]:
                logger.warning("reextract %s: 공개 차수가 %d로 바뀜, 건너뜀", version_id, base)
                failed += 1
                continue
            revision = get_latest_rule_revision(conn, version_id) + 1 if apply else base
            live = frozenset(item["bundles"]) if apply else frozenset()
            try:
                result, changed, missing = rerun_from_records(
                    public,
                    store,
                    settings,
                    live=live,
                    fallback=gms,
                    revision=revision,
                    credit_limit=credit_limit,
                )
                hashes = list_clause_hashes(conn, version_id)
                result, remapped = remap_result_clause_ids(result, hashes, revision)
            except Exception as error:  # 공고 하나의 실패를 남기고 다음 공고를 본다
                logger.error("reextract %s 실패: %s: %s", version_id, type(error).__name__, error)
                failed += 1
                continue
            logger.info(
                "reextract %s: 조항 id 그대로 %d, DB id 다시 씀 %d, 새 id %d",
                version_id,
                remapped.kept,
                remapped.reused,
                remapped.added,
            )
            diffs = diff_llm_objects(public, result)
            logger.info(
                "reextract %s: 기록 없는 묶음 %s, 글 바뀐 묶음 %s, 공개 차수와 다른 객체 %d %s",
                version_id,
                missing,
                changed,
                len(diffs),
                diffs[:20],
            )
            if not apply:
                continue
            try:
                saved = save_notice_revision(conn, result)
            except Exception as error:  # 저장 트랜잭션은 되돌아간다. 다음 공고를 본다
                logger.error(
                    "reextract %s 저장 실패: %s: %s", version_id, type(error).__name__, error
                )
                failed += 1
                continue
            logger.info(
                "reextract %s: 차수 %d 저장, 공개=%s", version_id, revision, saved.published
            )
            if saved.published:
                _save_complex_links(conn, version_id)
    return 1 if failed else 0


def run_reextract_backfill(
    settings: Settings, connect: Connect, version_id: str, records_dir: Path, *, apply: bool
) -> int:
    """손으로 적재한 공개 차수에 로컬 처리 기록을 채운다.

    기록을 전부 재생한 결과가 공개 차수와 LLM 객체까지 같을 때만 `apply`로 올린다. 다르면 1.
    """
    s3 = S3ObjectStore(settings)
    with connect(settings) as conn:
        conn.read_only = True
        public = get_extraction_result(conn, version_id)
    revision = public.notice_version[0].rule_revision
    llm = RecordedLLM(records_dir, on_missing="empty")
    deps = build_rerun_deps(ReadOnlyStore(s3), settings, llm, public, credit_limit=10**9)
    result, _ = rerun_notice(public, deps, rule_revision=revision)
    diffs = diff_llm_objects(public, result)
    logger.info(
        "reextract-backfill %s 차수 %d: 기록 없는 묶음 %s, 다른 객체 %d %s",
        version_id,
        revision,
        llm.missing,
        len(diffs),
        diffs[:20],
    )
    if diffs:
        return 1
    if apply:
        paths = sorted(records_dir.glob("*.json"))
        for path in paths:
            key = build_record_key(version_id, revision, path.stem)
            s3.save_object(key, path.read_bytes(), "application/json")
        logger.info("reextract-backfill %s: 기록 %d개 올림", version_id, len(paths))
    return 0


def rerun_from_records(
    public: ExtractionResult,
    store: ObjectStore,
    settings: Settings,
    *,
    live: frozenset[str],
    fallback: Any,
    revision: int,
    credit_limit: int,
) -> tuple[ExtractionResult, list[str], list[str]]:
    """공개 차수의 S3 처리 기록을 재생하고 `live` 묶음만 `fallback`(GMS)으로 부른다.

    돌려주는 값은 (결과, 묶음 글이 처리 기록과 달라진 묶음, 기록이 없는 묶음)이다. 글 비교는
    해시가 있는 기록만 한다(514 같은 묶기 변경을 알린다). 기록이 없는 묶음(그 차수 뒤에 코드가
    새로 만든 묶음, 497 LEASE 등)은 `fallback`이 있으면 GMS로 부르고, 없으면 빈 출력으로 둔다.
    """
    version = public.notice_version[0]
    records: dict[str, dict[str, Any]] = {}

    def load(bundle_id: str) -> dict[str, Any] | None:
        record = read_record(store, version.notice_version_id, version.rule_revision, bundle_id)
        if record is not None:
            records[bundle_id] = record
        return record

    on_missing = "live" if fallback is not None else "empty"
    llm = RecordedLLM(live=live, fallback=fallback, load_record=load, on_missing=on_missing)
    deps = build_rerun_deps(store, settings, llm, public, credit_limit=credit_limit)
    result, _ = rerun_notice(public, deps, rule_revision=revision)
    dry = replace(deps, dry_run=True, store=ReadOnlyStore(store))
    _, dry_report = rerun_notice(public, dry, rule_revision=revision)
    return result, list_changed_bundles(dry_report, records), llm.missing


def build_rerun_deps(
    store: ObjectStore, settings: Settings, llm: Any, public: ExtractionResult, *, credit_limit: int
) -> PipelineDeps:
    """재추출용 의존. 파싱은 S3 기록만 쓴다. 523 뒤 문서는 보기용 PDF로 파싱해 그때만 바꾼다."""
    converted = any(d.converted_s3_key for d in public.document)
    return PipelineDeps(
        store=store,
        llm=llm,
        model=settings.gms_extract_model,
        parse=build_upstage_parse(NoUpstage(), store),
        credit_limit=credit_limit,
        max_attempts=settings.gms_retry_attempts,
        convert_pdf=build_pdf_converter(store) if converted else None,
    )


# 서류 묶음 글자당 어림 크레딧(652 실측: 서류 묶음 23,500자에 약 8,400크레딧, 출력이 길다)
DOC_CREDITS_PER_CHAR = 0.36


def run_reextract_docs(
    settings: Settings,
    connect: Connect,
    ids: Sequence[str],
    *,
    apply: bool,
    credit_limit: int,
) -> int:
    """공고마다 서류 묶음만 다시 부른다(652). `apply`가 아니면 묶음표와 어림 크레딧만 낸다(0크레딧).

    `apply`면 서류 묶음만 GMS로 부르고(캐시를 쓴다) 새 차수를 저장·공개한다. 하나라도 못 하면 1.
    """
    s3 = S3ObjectStore(settings)
    store: ObjectStore = s3 if apply else ReadOnlyStore(s3)
    gms = CachedLLM(create_extract_client(settings), s3, SERVER_CACHE_PREFIX) if apply else None
    failed = 0
    total_chars = 0
    for version_id in ids:
        with connect(settings) as conn:
            conn.read_only = not apply
            public = get_extraction_result(conn, version_id)
            revision = get_latest_rule_revision(conn, version_id) + 1 if apply else 0
            deps = replace(
                build_rerun_deps(store, settings, gms, public, credit_limit=credit_limit),
                dry_run=not apply,
            )
            try:
                result, report = rerun_docs(public, deps, rule_revision=revision)
            except Exception as error:  # 공고 하나의 실패를 남기고 다음 공고를 본다
                logger.error(
                    "reextract-docs %s 실패: %s: %s", version_id, type(error).__name__, error
                )
                failed += 1
                continue
            chars = sum(b["chars"] for b in report["bundles"])
            total_chars += chars
            logger.info(
                "reextract-docs %s 차수 %d: 서류 묶음 %d %d자 어림 %d크레딧 %s",
                version_id,
                public.notice_version[0].rule_revision,
                len(report["bundles"]),
                chars,
                round(chars * DOC_CREDITS_PER_CHAR),
                [b["bundle_id"] for b in report["bundles"]],
            )
            if not apply:
                continue
            logger.info(
                "reextract-docs %s: 서류 단계 %s → %s, 순위 연결 %d → %d, 추정 %d크레딧",
                version_id,
                _count_stages(public),
                _count_stages(result),
                _count_rank_links(public),
                _count_rank_links(result),
                report.get("est_credits", 0),
            )
            try:
                saved = save_notice_revision(conn, result)
            except Exception as error:  # 저장 트랜잭션은 되돌아간다. 다음 공고를 본다
                logger.error(
                    "reextract-docs %s 저장 실패: %s: %s", version_id, type(error).__name__, error
                )
                failed += 1
                continue
            logger.info(
                "reextract-docs %s: 차수 %d 저장, 공개=%s", version_id, revision, saved.published
            )
            if saved.published:
                _save_complex_links(conn, version_id)
    logger.info(
        "reextract-docs 공고 %d, 서류 묶음 %d자, 어림 %d크레딧",
        len(ids),
        total_chars,
        round(total_chars * DOC_CREDITS_PER_CHAR),
    )
    return 1 if failed else 0


def _count_stages(result: ExtractionResult) -> dict[str, int]:
    counts: dict[str, int] = {}
    for doc in result.doc_requirement:
        counts[str(doc.doc_stage)] = counts.get(str(doc.doc_stage), 0) + 1
    return counts


def _count_rank_links(result: ExtractionResult) -> int:
    """서류가 이어진 순위 규칙 수."""
    ranks = {r.rule_id for r in result.rule if r.effect.kind == "ASSIGN_RANK"}
    linked = {rid for d in result.doc_requirement for rid in d.supports_rule_ids or []}
    return len(ranks & linked)


def _save_complex_links(conn: psycopg.Connection, version_id: str) -> None:
    """새로 공개한 차수의 모집단위·주택형을 단지에 잇는다(784). 실패해도 저장한 차수는 그대로다."""
    try:
        with conn.transaction():
            summary = save_complex_links(conn, version_id)
    except Exception as error:  # 연결 트랜잭션만 되돌아간다
        logger.error("%s 단지 연결 실패: %s: %s", version_id, type(error).__name__, error)
        return
    if summary is not None:
        logger.info(
            "%s 단지 연결: 모집단위 %d, 주택형 %d",
            version_id,
            len(summary.unit_links),
            len(summary.house_type_links),
        )
