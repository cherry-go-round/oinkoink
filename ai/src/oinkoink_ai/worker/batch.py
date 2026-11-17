"""배치 한 번의 흐름(294): 기관 수집 → 상품 분류 → 공고별 처리·저장 → 수집시도·요약.

worker `serve`가 대기 배치를 가져오면 `run_batch`를 부른다. 기관 수집기 목록(LH·SH·GH)을 차례로
돈다.

- 목록 단계에서 이미 저장한 게시글(기관·게시글 id)과 상품을 못 정한 게시글(UNCLASSIFIED)을 거르고,
  남은 게시글 중 기관 처리 공고 수만큼만 상세·첨부를 받는다. 처리하지 않을 공고의 첨부를 매 배치
  다시 받지 않게 하려는 것이다.
- 남은 게시글의 처리 순서(518, `collect/ordering.py`): 접수가 끝난 글(목록 상태 「마감」·지난
  마감일)은 맨 뒤, 정정 글은 앞, 나머지는 게시일 최신순. 처리 수가 모자라 새 공고를 먼저 처리한다.
- 정정 게시글(LH `[정정공고]`, SH `[수정]` 등)은 공고명·상품이 같은 저장 공고가 하나뿐이면
  그 공고의 새 버전으로 저장하고, 이전 버전은 SUPERSEDED로 바꾼다. 못 찾으면 새 공고로 저장하고
  정정 여부를 남긴다. 같은 목록에 정정·취소 글이 있는 원공고는 처리하지 않는다. 취소 게시글은
  처리하지 않고 저장된 원공고를 CANCELLED로 바꾼다(367·368, `collect/corrections.py`).
- GH는 같은 글의 첨부를 바꿔 끼워 정정한다. GH 차례 맨 앞에 저장한 공고 중 접수 마감 전인 것을
  최대 `recheck_limit`건 상세만 다시 받아(크레딧 없음) 첨부 주소(`v=` 갱신 시각 포함)를 비교한다.
  바뀌었으면 첨부를 받아 같은 공고의 새 버전(SAME_POST)으로 처리한다. 처리는 기관 상한 안에서
  새 글보다 먼저 하고, 몫이 없으면 `recollect_deferred`로 세고 다음 배치가 다시 찾는다(366).
- 수집상태가 COMPLETE인 공고만 처리한다. 상세 실패·첨부 누락은 저장하지 않아 다음 배치가 다시
  받는다.
- 처리 공고 수는 기관마다 센다. 배치 크레딧은 기관마다 몫(남은 크레딧 ÷ 남은 기관 수)을 나눈다.
  앞 기관이 덜 쓴 몫은 뒤 기관으로 넘어간다. 몫을 다 쓴 기관의 남은 공고는 처리하지 않는다(다음
  배치가 다시 만난다). 크레딧은 공고를 시작하기 전에만 보므로 공고 한 건만큼 넘을 수 있다(503).
- 공고 하나의 처리 오류는 그 공고만 실패로 세고 계속한다. 다시 보내도 같은 외부 오류(GMS·Upstage
  400·401 등)는 다른 공고도 같으므로 배치를 FAILED로 끝낸다. 목록 실패도 배치 FAILED다.
- 공고 한 건 = DB 트랜잭션 한 개(저장은 `save_notice_revision`). 처리는 한 번에 한 공고씩.
- Claude API 직접 호출(`deps.batch`, 529): 공고를 그 자리에서 처리하지 않고 처리 목록에 모은다.
  세 기관을 다 돈 뒤 목록 전체의 Message Batch 회차를 한꺼번에 채우고(`fill_notice_batches`),
  목록 순서대로 공고마다 처리·저장한다. 회차를 기다리는 시간이 공고 수와 상관없이 회차 수만큼만
  든다. 실제 크레딧은 회차가 끝나야 알 수 있어, 모을 때는 공고마다 예상 크레딧
  (`notice_credit_estimate`)으로 기관 몫을 센다. 수집시도는 처리 뒤에 남긴다. 회차 중 크레딧이
  떨어지면 남은 목록을 GMS로 처리하며, 이때는 실제 크레딧으로 배치 상한을 본다.
- 저장한 공고에 기관 단지 목록(LH, GH 507)이 있으면 위치·주변 시설을 찾아 따로 저장한다(505).
  기관 단지가 없고 위치 클라이언트가 있으면 SH는 SH주택정보 단지(507)를, 그래도 없으면 주택목록
  주택의 건물(506, 매입임대)을 단지로 찾는다. 이 단계의 오류는 공고 처리 결과를 바꾸지 않고
  `complex_failed`로만 센다.
"""

from __future__ import annotations

import hashlib
import logging
import re
from collections import Counter
from collections.abc import Callable, Sequence
from contextlib import AbstractContextManager
from dataclasses import dataclass, replace
from datetime import date, timedelta
from functools import partial
from urllib.parse import parse_qsl, urlsplit

import psycopg

from oinkoink_ai.collect import AgencyCollector, CollectedFile, CollectedNotice, collect_notices
from oinkoink_ai.collect.attachments import guess_file_format
from oinkoink_ai.collect.base import recheck_notice
from oinkoink_ai.collect.corrections import (
    PostKind,
    find_original,
    is_same_notice,
    read_post_kind,
)
from oinkoink_ai.collect.models import AttachmentUse, ListedNotice
from oinkoink_ai.collect.ordering import order_candidates
from oinkoink_ai.collect.products import classify_product
from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract.change_summary import build_change_summary, create_failed_change_summary
from oinkoink_ai.floor_plan.sh_houseinfo import SHHouseInfoFinder
from oinkoink_ai.geo.client import GeoClient
from oinkoink_ai.schema.codes import (
    Agency,
    CollectStatus,
    DocumentKind,
    FileFormat,
    GroupingBasis,
    PostStatus,
)
from oinkoink_ai.schema.models import Document
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.collect_store import (
    CollectAttempt,
    RecheckNotice,
    SavedNotice,
    SupplyTypeMapping,
    append_collect_attempt,
    list_recheck_notices,
    list_saved_notices,
    list_saved_source_notice_ids,
    list_supply_type_mappings,
    update_post_status,
)
from oinkoink_ai.store.complex_links import save_complex_links
from oinkoink_ai.store.jobs import BatchJob, finish_batch_job
from oinkoink_ai.store.notice_store import (
    SavedRevision,
    get_extraction_result,
    save_notice_revision,
)
from oinkoink_ai.store.rows import KST
from oinkoink_ai.store.source_response_store import save_source_responses
from oinkoink_ai.worker.complexes import (
    update_house_complexes,
    update_notice_complexes,
    update_sh_complexes,
)
from oinkoink_ai.worker.llm_batch import BatchFill, CreditExhaustedError
from oinkoink_ai.worker.pipeline import (
    NoticeSource,
    PipelineDeps,
    RunStatus,
    SourceFile,
    fill_notice_batches,
    run_notice,
)

logger = logging.getLogger(__name__)

type OpenConnection = Callable[[], AbstractContextManager[psycopg.Connection]]
# 공고 버전 하나의 평면도 채우기(623). 건수(added·errors·download_failed …)를 돌려준다
type FloorPlanUpdate = Callable[[str], Counter[str]]

# 파싱하는 첨부. 양식(FORM)은 받지만 파싱하지 않는다(완료 기준)
_PARSE_USES = (AttachmentUse.ANALYZE, AttachmentUse.NOTICE_FALLBACK)
# 정정 여부를 남기는 게시글(368 D4). 취소 글은 처리하지 않는다
_REVISION_KINDS = (PostKind.CORRECTION, PostKind.MARKED)
# 같은 글을 고쳐 쓰는 기관. 저장한 공고를 다시 본다(366)
_RECHECK_AGENCIES = frozenset({Agency.GH})
# 공고 버전 id 끝의 버전 번호(`NV-LH-…-1`의 `-1`)
_VERSION_SUFFIX = re.compile(r"-\d+$")


@dataclass(frozen=True)
class BatchLimits:
    collect_days: int = 14  # 오늘 - collect_days ~ 오늘 게시 공고
    max_notices: int = 5  # 기관당 처리 공고 수(503)
    credit_limit: int = 100_000  # 배치당 추정 크레딧. 기관마다 몫을 나눈다
    recheck_limit: int = 20  # 기관당 다시 볼 저장 공고 수(상세만, 크레딧 없음, 366)
    notice_credit_estimate: int = 2500  # 직접 호출(529): 공고를 모을 때 미리 세는 크레딧


@dataclass(frozen=True)
class _Work:
    """처리할 공고 하나. `same_post`면 저장한 공고의 다음 버전(SAME_POST, 366)."""

    notice: CollectedNotice
    mapping: SupplyTypeMapping
    same_post: tuple[SavedNotice, str] | None = None


@dataclass(frozen=True)
class _Queued:
    """직접 호출(529)로 모아 둔 공고. 처리 뒤 그 기관의 수집시도 연결에 버전 id를 남긴다."""

    work: _Work
    links: CorrectionLinks
    version_ids: dict[str, str]


def run_batch(
    job: BatchJob,
    *,
    collectors: Sequence[AgencyCollector],
    connect: OpenConnection,
    deps: PipelineDeps,
    limits: BatchLimits,
    today: date,
    geo: GeoClient | None = None,
    floor_plans: FloorPlanUpdate | None = None,
    sh_finder: SHHouseInfoFinder | None = None,
) -> dict[str, object]:
    """배치 하나를 끝까지 돌고 `batch_job`을 DONE·FAILED로 끝낸다. 요약을 돌려준다.

    `geo`가 없으면 단지는 위치 없이(SKIPPED) 저장한다. `floor_plans`가 있으면 저장한 공고마다
    평면도를 찾아 문서 행을 더한다(623). `sh_finder`가 있으면 SH 공고의 단지를 SH주택정보에서
    찾는다(507).
    """
    counts: Counter[str] = Counter()
    credits = 0  # 직접 호출이면 모을 때 미리 센 예상 크레딧
    error: str | None = None
    start = today - timedelta(days=limits.collect_days)
    # 직접 호출이면 처리할 공고를 모았다가 회차를 합쳐 채운다(529). 수집시도도 처리 뒤에 남긴다
    queue: list[_Queued] | None = [] if deps.batch is not None and not deps.dry_run else None
    held_attempts: list[tuple[list[CollectAttempt], dict[str, str]]] = []
    for index, collector in enumerate(collectors):
        with connect() as conn:
            saved = list_saved_source_notice_ids(conn, collector.agency)
            mappings = list_supply_type_mappings(conn, collector.agency)
            links = CorrectionLinks(list_saved_notices(conn, collector.agency), mappings)
        # 기관 크레딧 몫 = 남은 크레딧 ÷ 남은 기관 수. 배치 누적이 credit_ceiling에 닿으면 멈춘다
        share = max(limits.credit_limit - credits, 0) // (len(collectors) - index)
        credit_ceiling = credits + share
        processed_before = counts["processed"]
        version_ids: dict[str, str] = {}
        recheck_attempts: list[CollectAttempt] = []
        if collector.agency in _RECHECK_AGENCIES and limits.recheck_limit > 0:
            with connect() as conn:
                targets = list_recheck_notices(conn, collector.agency, today, limits.recheck_limit)
            for target in targets:
                if error is not None:
                    break
                has_room = (
                    counts["processed"] - processed_before < limits.max_notices
                    and credits < credit_ceiling
                )
                work = _recheck_saved_notice(
                    collector, target, mappings, deps, counts, recheck_attempts, has_room=has_room
                )
                if work is None:
                    continue
                if queue is not None:
                    credits += _enqueue(queue, _Queued(work, links, version_ids), counts, limits)
                    continue
                spent, saved_id, error = _process_notice(work, connect, deps, counts, links)
                credits += spent
                if saved_id is not None:
                    version_ids[target.saved.original_source_notice_id] = saved_id
        room = max(limits.max_notices - (counts["processed"] - processed_before), 0)
        before = counts["candidates"]
        result = collect_notices(
            collector,
            deps.store,
            start,
            today,
            limit=room if credits < credit_ceiling else 0,
            skip=_create_listing_filter(saved, mappings, counts, links),
            on_listed=links.read_listings,
            order=partial(order_candidates, today=today),
        )
        counts["listed"] += counts["candidates"] - before + len(result.skipped_notice_ids)
        # 처리 공고 수 상한으로 상세를 받지 않은 게시글(다음 배치가 다시 만난다)
        counts["deferred_by_limit"] += counts["candidates"] - before - len(result.notices)
        if result.is_list_failed:
            error = f"{collector.agency} 목록 수집 실패"
        _mark_cancelled(links, connect, counts)
        for notice in result.notices:
            if error is not None:
                break
            is_over_limit = (
                counts["processed"] - processed_before >= limits.max_notices
                or credits >= credit_ceiling
            )
            outcome = _decide_notice(notice, mappings, counts, is_over_limit)
            if outcome is None:
                continue
            work = _Work(notice, outcome)
            if queue is not None:
                credits += _enqueue(queue, _Queued(work, links, version_ids), counts, limits)
                continue
            spent, saved_id, error = _process_notice(work, connect, deps, counts, links)
            credits += spent
            if saved_id is not None:
                version_ids[notice.source_notice_id] = saved_id
                _save_complexes(notice, saved_id, connect, geo, sh_finder, counts)
                _save_floor_plans(saved_id, floor_plans, counts)
        attempts = [*recheck_attempts, *result.attempts]
        if queue is not None:
            held_attempts.append((attempts, version_ids))
        else:
            _append_attempts(connect, job, attempts, version_ids)
        if error is not None:
            break
    if queue is not None:
        credits, queue_error = _process_queue(
            queue,
            connect,
            deps,
            counts,
            geo,
            floor_plans,
            sh_finder,
            credit_limit=limits.credit_limit,
        )
        error = error or queue_error
        for attempts, version_ids in held_attempts:
            _append_attempts(connect, job, attempts, version_ids)

    summary: dict[str, object] = {**counts, "est_credits": credits}
    with connect() as conn:
        finish_batch_job(conn, job.batch_job_id, summary, error=error)
    logger.info("배치 %d 끝: %s error=%s", job.batch_job_id, summary, error)
    return summary


def _enqueue(
    queue: list[_Queued], queued: _Queued, counts: Counter[str], limits: BatchLimits
) -> int:
    """처리 목록에 넣고 예상 크레딧을 돌려준다. 기관 처리 공고 수는 넣을 때 센다."""
    counts["processed"] += 1
    queue.append(queued)
    return limits.notice_credit_estimate


def _append_attempts(
    connect: OpenConnection,
    job: BatchJob,
    attempts: Sequence[CollectAttempt],
    version_ids: dict[str, str],
) -> None:
    with connect() as conn:
        for attempt in attempts:
            append_collect_attempt(
                conn,
                replace(
                    attempt,
                    batch_job_id=job.batch_job_id,
                    notice_version_id=version_ids.get(attempt.source_notice_id or ""),
                ),
            )


def _process_queue(
    queue: Sequence[_Queued],
    connect: OpenConnection,
    deps: PipelineDeps,
    counts: Counter[str],
    geo: GeoClient | None,
    floor_plans: FloorPlanUpdate | None,
    sh_finder: SHHouseInfoFinder | None,
    *,
    credit_limit: int,
) -> tuple[int, str | None]:
    """모은 공고의 회차를 한꺼번에 채우고 차례로 처리한다(529). (실제 추정 크레딧, 배치 오류)."""
    if not queue or deps.batch is None:
        return 0, None
    logger.info("Claude API 직접 호출: 공고 %d건의 회차를 합쳐 채운다", len(queue))
    sources = {
        str(i): lambda q=q: _build_source(q.work, deps, q.links)[0] for i, q in enumerate(queue)
    }
    fills: dict[str, BatchFill] = {}
    try:
        fills = fill_notice_batches(sources, deps, deps.batch)
    except CreditExhaustedError as exhausted:
        if deps.fallback_llm is not None:
            logger.warning("Claude API 크레딧 부족, 남은 공고는 GMS로 한다: %s", exhausted)
            deps.llm, deps.batch, deps.fallback_llm = deps.fallback_llm, None, None
        # GMS가 없으면 공고마다 다시 채우려다 크레딧 부족으로 미룬다(515와 같다)
    except ExternalServiceError as failure:
        if not failure.retryable:  # 다시 보내도 같다. 다른 공고도 같으므로 배치를 멈춘다
            logger.error("Message Batch 회차 오류로 배치를 멈춘다: %s", failure)
            return 0, f"Message Batch: {failure}"
        logger.warning("Message Batch 회차 일시 오류, 모은 공고 %d건을 미룬다: %s",
                       len(queue), failure)  # fmt: skip
        counts["deferred"] += len(queue)
        return 0, None
    credits = 0
    for i, queued in enumerate(queue):
        fill = fills.get(str(i))
        # GMS로 넘어갔으면 실제 크레딧으로 배치 상한을 본다(GMS는 공고당 크레딧이 훨씬 크다)
        if fill is None and deps.batch is None and credits >= credit_limit:
            counts["processed"] -= 1
            counts["deferred_by_limit"] += 1
            continue
        spent, saved_id, error = _run_and_save(
            queued.work, connect, deps, counts, queued.links, fill=fill
        )
        credits += spent
        if error is not None:
            return credits, error
        if saved_id is None:
            continue
        work = queued.work
        if work.same_post is not None:
            queued.version_ids[work.same_post[0].original_source_notice_id] = saved_id
        else:
            queued.version_ids[work.notice.source_notice_id] = saved_id
            _save_complexes(work.notice, saved_id, connect, geo, sh_finder, counts)
            _save_floor_plans(saved_id, floor_plans, counts)
    return credits, None


def _save_complexes(
    notice: CollectedNotice,
    notice_version_id: str,
    connect: OpenConnection,
    geo: GeoClient | None,
    sh_finder: SHHouseInfoFinder | None,
    counts: Counter[str],
) -> None:
    try:
        if notice.source_responses:  # 기관 API 응답 원본(783)
            with connect() as conn:
                save_source_responses(conn, notice_version_id, notice.source_responses)
        if notice.complexes:
            found = update_notice_complexes(connect, geo, notice_version_id, notice.complexes)
            found["buildings"] = len(notice.complexes)
        elif geo is not None:  # SH 단지(507)·주택목록 건물(506)은 위치를 찾을 때만 넣는다
            found = Counter[str]()
            if sh_finder is not None and notice.agency is Agency.SH:
                found = update_sh_complexes(connect, geo, sh_finder, notice_version_id)
            if not found["buildings"] and not found["existing"]:
                found = update_house_complexes(connect, geo, notice_version_id)
        else:
            return
    except Exception as error:  # 단지 위치는 부가 정보라 공고 처리 결과를 바꾸지 않는다
        counts["complex_failed"] += 1
        logger.exception("%s 단지 저장 실패 (%s)", notice_version_id, type(error).__name__)
        return
    if found["buildings"]:
        counts["complexes"] += found["buildings"]
        counts["complexes_located"] += found["located"]
    # SH 단지(507·814)도 저장했으면 잇는다. 매입임대 주택목록 건물(506)은 잇지 않는다
    if notice.complexes or (notice.agency is Agency.SH and found["buildings"]):
        _save_complex_links(notice_version_id, connect, counts)


def _save_complex_links(
    notice_version_id: str, connect: OpenConnection, counts: Counter[str]
) -> None:
    """단지를 저장한 뒤 공개 차수의 모집단위·주택형을 단지에 잇는다(784).

    실패해도 공고 처리는 그대로다.
    """
    try:
        with connect() as conn:
            summary = save_complex_links(conn, notice_version_id)
    except Exception as error:  # 연결은 부가 정보라 공고 처리 결과를 바꾸지 않는다
        counts["complex_link_failed"] += 1
        logger.exception("%s 단지 연결 실패 (%s)", notice_version_id, type(error).__name__)
        return
    if summary is not None:
        counts["complex_unit_links"] += len(summary.unit_links)
        counts["complex_house_type_links"] += len(summary.house_type_links)


def _save_floor_plans(
    notice_version_id: str, floor_plans: FloorPlanUpdate | None, counts: Counter[str]
) -> None:
    if floor_plans is None:
        return
    try:
        found = floor_plans(notice_version_id)
    except Exception as error:  # 평면도는 부가 정보라 공고 처리 결과를 바꾸지 않는다
        counts["floor_plan_failed"] += 1
        logger.exception("%s 평면도 저장 실패 (%s)", notice_version_id, type(error).__name__)
        return
    counts["floor_plans"] += found["added"]
    counts["floor_plan_errors"] += found["errors"] + found["download_failed"]


class CorrectionLinks:
    """기관 하나의 정정·취소 게시글과 원공고(367·368). 배치가 기관마다 만든다."""

    def __init__(self, saved: Sequence[SavedNotice], mappings: Sequence[SupplyTypeMapping]):
        self._saved = list(saved)
        self._mappings = mappings
        # 같은 목록의 정정·취소 글(상품 키 → 제목). 이 글이 가리키는 원공고는 처리하지 않는다
        self._replacing: dict[str, list[str]] = {}
        self.cancellations: list[ListedNotice] = []

    def read_listings(self, listings: Sequence[ListedNotice]) -> None:
        for listed in listings:
            mapping = classify_product(listed, self._mappings)
            kind = read_post_kind(listed.title)
            if mapping is not None and kind in (PostKind.CORRECTION, PostKind.CANCELLATION):
                self._replacing.setdefault(mapping.supply_type_key, []).append(listed.title)

    def is_replaced(self, listed: ListedNotice, product_key: str) -> bool:
        """같은 목록에 이 원공고의 정정·취소 글이 있다."""
        if read_post_kind(listed.title) is not PostKind.ORIGINAL:
            return False
        return any(is_same_notice(listed.title, t) for t in self._replacing.get(product_key, []))

    def find_saved_original(self, title: str, product_key: str) -> SavedNotice | None:
        """정정·취소 글의 저장된 원공고. 후보가 없거나 둘 이상이면 None."""
        candidates = [(i, s.title, s.product_key or "") for i, s in enumerate(self._saved)]
        found = find_original(title, product_key, candidates)
        return None if found is None else self._saved[found]

    def list_cancelled_originals(self) -> list[tuple[ListedNotice, SavedNotice]]:
        """목록의 취소 글과 그 저장된 원공고. 원공고를 못 찾은 취소 글은 뺀다."""
        found = []
        for listed in self.cancellations:
            mapping = classify_product(listed, self._mappings)
            if mapping is None:
                continue
            original = self.find_saved_original(listed.title, mapping.supply_type_key)
            if original is not None:
                found.append((listed, original))
        return found

    def record_new_version(self, original: SavedNotice, version_id: str) -> None:
        """같은 배치의 다음 정정 글이 이 버전 뒤에 붙도록 원공고의 현재 버전을 바꿔 둔다."""
        if original not in self._saved:  # 다시 보기로 찾은 공고(366)는 목록 정정과 상관없다
            return
        index = self._saved.index(original)
        self._saved[index] = replace(
            original, current_version_id=version_id, max_version_no=original.max_version_no + 1
        )


def _create_listing_filter(
    saved: set[str],
    mappings: Sequence[SupplyTypeMapping],
    counts: Counter[str],
    links: CorrectionLinks,
) -> Callable[[ListedNotice], bool]:
    """목록 단계에서 거를 게시글(참이면 상세·첨부를 받지 않음). 거른 이유를 `counts`에 센다."""

    def skip(listed: ListedNotice) -> bool:
        if listed.source_notice_id in saved:
            counts["skipped_saved"] += 1
            return True
        mapping = classify_product(listed, mappings)
        if mapping is None:
            counts["unclassified"] += 1
            logger.info("%s %s 상품 미분류: %s", listed.agency, listed.source_notice_id,
                        listed.title)  # fmt: skip
            return True
        if read_post_kind(listed.title) is PostKind.CANCELLATION:  # 추출할 규칙이 없다
            counts["skipped_cancelled"] += 1
            links.cancellations.append(listed)
            return True
        if links.is_replaced(listed, mapping.supply_type_key):
            counts["skipped_superseded"] += 1
            logger.info("%s %s 같은 목록에 정정·취소 글이 있어 건너뛴다: %s", listed.agency,
                        listed.source_notice_id, listed.title)  # fmt: skip
            return True
        counts["candidates"] += 1
        return False

    return skip


def _mark_cancelled(links: CorrectionLinks, connect: OpenConnection, counts: Counter[str]) -> None:
    """취소 글의 저장된 원공고 현재 버전을 CANCELLED로 바꾼다. 못 찾으면 그대로 둔다."""
    for listed, original in links.list_cancelled_originals():
        if original.current_post_status is PostStatus.CANCELLED:
            continue
        with connect() as conn:
            update_post_status(conn, original.current_version_id, PostStatus.CANCELLED)
        counts["cancelled"] += 1
        logger.info("%s 취소 글 %s로 %s를 CANCELLED로 바꿨다", listed.agency,
                    listed.source_notice_id, original.current_version_id)  # fmt: skip


def _decide_notice(
    notice: CollectedNotice,
    mappings: Sequence[SupplyTypeMapping],
    counts: Counter[str],
    is_over_limit: bool,
) -> SupplyTypeMapping | None:
    """처리할 공고면 상품 매핑을, 아니면 None(이유는 `counts`에 센다)."""
    if notice.collect_status is not CollectStatus.COMPLETE:
        counts[f"collect_{notice.collect_status.lower()}"] += 1
        return None
    mapping = classify_product(notice, mappings)
    if mapping is None:  # 목록 단계에서 이미 걸렀다
        counts["unclassified"] += 1
        return None
    if is_over_limit:  # 기관 처리 공고 수 또는 크레딧 몫을 다 썼다
        counts["deferred_by_limit"] += 1
        return None
    return mapping


def _recheck_saved_notice(
    collector: AgencyCollector,
    target: RecheckNotice,
    mappings: Sequence[SupplyTypeMapping],
    deps: PipelineDeps,
    counts: Counter[str],
    attempts: list[CollectAttempt],
    *,
    has_room: bool,
) -> _Work | None:
    """저장한 공고 하나를 다시 본다(366). 첨부가 바뀌었고 몫이 있으면 새 버전으로 처리할 일."""
    mapping = next((m for m in mappings if m.supply_type_key == target.saved.product_key), None)
    if mapping is None:  # 매핑이 사라진 상품. 처리할 수 없다
        counts["recheck_unmapped"] += 1
        return None
    post_id = target.saved.original_source_notice_id
    listed = ListedNotice(
        agency=collector.agency,
        source_notice_id=post_id,
        title=target.title,
        post_url=target.post_url,
        posted_on=None,
        listing=dict(parse_qsl(urlsplit(target.post_url).query)),
    )
    counts["rechecked"] += 1
    outcome = recheck_notice(
        collector, deps.store, listed, target.document_urls, attempts, download=has_room
    )
    if outcome.failed:
        counts["recheck_failed"] += 1
        return None
    if not outcome.changed:
        return None
    labels = "·".join(outcome.changed_labels)
    logger.info("%s %s 첨부가 바뀌었다: %s", collector.agency, post_id, labels or "(빠진 첨부)")
    if outcome.notice is None:  # 기관 처리 몫이 없다. 다음 배치가 다시 찾는다
        counts["recollect_deferred"] += 1
        return None
    if outcome.notice.collect_status is not CollectStatus.COMPLETE:
        counts[f"collect_{outcome.notice.collect_status.lower()}"] += 1
        return None
    counts["recollected"] += 1
    reason = f"첨부 갱신: {labels}" if labels else "첨부 갱신"
    return _Work(outcome.notice, mapping, (target.saved, reason))


def _process_notice(
    work: _Work,
    connect: OpenConnection,
    deps: PipelineDeps,
    counts: Counter[str],
    links: CorrectionLinks,
) -> tuple[int, str | None, str | None]:
    """(추정 크레딧, 저장한 공고 버전 id, 배치를 멈출 오류)."""
    counts["processed"] += 1
    return _run_and_save(work, connect, deps, counts, links)


def _find_original(
    work: _Work, links: CorrectionLinks
) -> tuple[SavedNotice | None, GroupingBasis, str | None]:
    """(원공고, 묶은 근거, 사유). `same_post`(같은 글 다시 받기, 366)면 그 공고의 다음 버전이다."""
    if work.same_post is not None:
        original, reason = work.same_post
        return original, GroupingBasis.SAME_POST, reason
    if read_post_kind(work.notice.title) is PostKind.CORRECTION:
        original = links.find_saved_original(work.notice.title, work.mapping.supply_type_key)
        return original, GroupingBasis.TITLE_KEYWORD, None
    return None, GroupingBasis.TITLE_KEYWORD, None


def _build_source(
    work: _Work, deps: PipelineDeps, links: CorrectionLinks
) -> tuple[NoticeSource, SavedNotice | None]:
    """(처리할 공고의 입력, 원공고). 직접 호출 모으기(529)도 처리와 같은 입력을 쓴다."""
    original, basis, reason = _find_original(work, links)
    source = build_notice_source(
        work.notice, work.mapping, deps.store.get_object, original=original, basis=basis,
        reason=reason,
    )  # fmt: skip
    return source, original


def _run_and_save(
    work: _Work,
    connect: OpenConnection,
    deps: PipelineDeps,
    counts: Counter[str],
    links: CorrectionLinks,
    *,
    fill: BatchFill | None = None,
) -> tuple[int, str | None, str | None]:
    """공고 하나를 처리·저장한다. `fill`은 직접 호출로 미리 채운 회차 결과(529)."""
    source, original = _build_source(work, deps, links)
    if original is None and read_post_kind(work.notice.title) is not PostKind.ORIGINAL:
        counts["unlinked_corrections"] += 1  # 묶지 못한 정정·약한 표시(368 D4)
    try:
        with connect() as conn:

            def save(result: ExtractionResult) -> SavedRevision:
                return save_notice_revision(conn, _add_change_summary(conn, result, counts))

            saving = replace(deps, save=save)
            # 미리 채운 결과가 없으면 515처럼 공고 혼자 채운다
            run = run_notice(source, saving, fill=fill) if fill else run_notice(source, saving)
            if original is not None and run.status is RunStatus.SAVED:
                update_post_status(conn, original.current_version_id, PostStatus.SUPERSEDED)
    except ExternalServiceError as error:  # 다시 보내도 같은 외부 오류
        counts["failed"] += 1
        logger.error("%s 외부 오류로 배치를 멈춘다: %s", source.notice_version_id, error)
        return 0, None, f"{source.notice_version_id}: {error}"
    except Exception as error:  # 이 공고만 실패로 세고 다음 공고로 간다
        counts["failed"] += 1
        logger.exception("%s 처리 실패 (%s)", source.notice_version_id, type(error).__name__)
        return 0, None, None
    if run.status is RunStatus.DEFERRED:
        counts["deferred"] += 1
        return run.est_credits, None, None
    status = run.result.notice_version[0].processing_status if run.result else None
    counts[f"saved_{str(status).lower()}"] += 1
    if original is not None and run.status is RunStatus.SAVED:
        counts["linked_corrections"] += 1
        links.record_new_version(original, source.notice_version_id)
    return run.est_credits, source.notice_version_id, None


def _add_change_summary(
    conn: psycopg.Connection, result: ExtractionResult, counts: Counter[str]
) -> ExtractionResult:
    """새 버전(정정·같은 글 다시 받기)이면 직전 버전과 비교한 정정 요약을 붙인다(607).

    직전 버전을 읽지 못하면 요약 없이, 비교가 실패하면 FAILED 요약으로 저장한다. 어느 쪽도 공고
    처리 결과를 바꾸지 않는다. 같은 버전의 규칙 재추출은 이 저장을 지나지 않아 요약이 없다.
    """
    previous_id = result.notice_version[0].previous_version_id
    if previous_id is None:
        return result
    try:
        with conn.transaction():  # 읽기 실패가 바깥 저장 트랜잭션을 깨지 않게 savepoint로 감싼다
            previous = get_extraction_result(conn, previous_id)
    except Exception as error:
        counts["change_summary_skipped"] += 1
        logger.warning("%s 직전 버전 %s를 읽지 못해 정정 요약을 만들지 않는다: %s",
                       result.notice_version[0].notice_version_id, previous_id, error)  # fmt: skip
        return result
    try:
        summary = build_change_summary(previous, result)
    except Exception:
        logger.exception("%s 정정 요약 비교 실패", result.notice_version[0].notice_version_id)
        summary = create_failed_change_summary(previous, result)
    counts[f"change_summary_{summary.status.lower()}"] += 1
    return result.model_copy(update={"change_summary": [summary]})


def build_notice_source(
    notice: CollectedNotice,
    mapping: SupplyTypeMapping,
    read_object: Callable[[str], bytes],
    *,
    original: SavedNotice | None = None,
    basis: GroupingBasis = GroupingBasis.TITLE_KEYWORD,
    reason: str | None = None,
) -> NoticeSource:
    """수집한 공고 → 파이프라인 입력. 식별값은 기관·게시글 id로 만든다(버전 1).

    `original`(정정 글의 원공고, 367)이 있으면 그 공고의 다음 버전이다. 버전 id는 원공고 현재 버전
    id의 끝 번호를 바꾼 것이고, 정정 게시글 id는 버전의 `source_post_key`에 남는다. 원공고를 못
    찾은 정정 글·약한 표시 글은 버전 1이지만 정정 여부(`is_revision`·`revision_reason`)를
    남긴다(368). 같은 글을 다시 받은 새 버전(366)은 `basis`·`reason`을 넘긴다.
    """
    agency, post_id = notice.agency, notice.source_notice_id
    is_revision = original is not None or read_post_kind(notice.title) in _REVISION_KINDS
    notice_id, version_no, source_ids = f"N-{agency}-{post_id}", 1, [post_id]
    version_id = f"NV-{agency}-{post_id}-1"
    if original is not None:
        notice_id, version_no = original.service_notice_id, original.max_version_no + 1
        source_ids = list(dict.fromkeys([original.original_source_notice_id, post_id]))
        version_id = f"{_VERSION_SUFFIX.sub('', original.current_version_id)}-{version_no}"
    parsed = [f for f in notice.files if _is_parsed(f)]
    return NoticeSource(
        notice_id=notice_id,
        notice_version_id=version_id,
        agency=agency,
        source_notice_ids=source_ids,
        source_post_key=f"{agency}:{post_id}",
        post_url=notice.post_url or "",
        title=notice.title,
        posted_on=notice.posted_on or notice.collected_at.astimezone(KST).date(),
        collected_at=notice.collected_at,
        supply_frame=mapping.supply_frame,
        legal_type=mapping.legal_type,
        product_key=mapping.supply_type_key,
        files=[_build_source_file(f, read_object) for f in parsed],
        collect_status=notice.collect_status,
        extra_documents=_build_extra_documents(notice, version_id),
        version_no=version_no,
        previous_version_id=original.current_version_id if original else None,
        revision_reason=(reason or notice.title) if is_revision else None,
        is_revision=is_revision,
        grouping_basis=basis if original else GroupingBasis.NONE,
    )


def _is_parsed(file: CollectedFile) -> bool:
    return (
        file.use in _PARSE_USES
        and file.is_downloaded
        and file.document_kind is not DocumentKind.FORM
        and file.file_format is not None
    )


def _build_source_file(file: CollectedFile, read_object: Callable[[str], bytes]) -> SourceFile:
    assert file.s3_key is not None and file.file_format is not None
    return SourceFile(
        document_kind=file.document_kind,
        file_format=file.file_format,
        source_label=file.source_label,
        source_url=file.source_url,
        content=read_object(file.s3_key),
        source_category_label=file.category_label,
    )


def _build_extra_documents(notice: CollectedNotice, version_id: str) -> list[Document]:
    """파싱하지 않는 첨부의 문서 행. 받지 않은 카탈로그는 S3 키·해시가 비어 있다."""
    documents: dict[str, Document] = {}
    for file in notice.files:
        if _is_parsed(file):
            continue
        if file.content_hash is not None:
            document_id = f"DOC-{file.content_hash[:16]}"
        else:
            document_id = f"DOC-URL-{hashlib.sha256(file.source_url.encode()).hexdigest()[:12]}"
        documents.setdefault(
            document_id,
            Document(
                document_id=document_id,
                notice_version_id=version_id,
                document_kind=file.document_kind,
                file_format=file.file_format
                or guess_file_format(file.source_label)
                or FileFormat.OTHER,
                source_label=file.source_label,
                source_category_label=file.category_label,
                source_url=file.source_url,
                s3_key=file.s3_key,
                content_hash=file.content_hash,
                complex_name=file.complex_name,  # 단지 이미지가 속한 단지(783)
                collected_at=notice.collected_at,
            ),
        )
    return list(documents.values())
