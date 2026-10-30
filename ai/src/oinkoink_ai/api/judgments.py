"""판정 API 라우트(결정 82, 계약 183, 실패 처리 249). Java만 내부망에서 부른다.

- `POST /internal/judgments`: 공고 1건 상세
- `POST /internal/judgments/batch`: 최대 100건, 상태는 공고마다
- 공고 하나의 예상하지 못한 예외는 그 공고만 ERROR. 묶음의 나머지 공고는 계속 계산한다
- 동시에 계산 중인 요청이 상한이면 기다리지 않고 503(Java는 503에만 1번 재시도한다)
- 시간 상한(상세 1.5초·묶음 3초)을 넘으면 504. Java도 같은 시간에 끊고 재시도하지 않는다.
  묶음은 공고 사이에서 계산을 멈추고, 상세는 공고 한 건이라 끝난 결과를 버린다
- 로그에는 request_id·건수·상태·소요 시간·예외 클래스 이름만 남긴다. 사람 스냅샷 값이 섞일 수 있는
  예외 메시지도 남기지 않는다(core/README 「로그에 남기지 않는 것」)
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from collections import Counter
from collections.abc import Callable, Iterator
from contextlib import ExitStack, contextmanager
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from oinkoink_ai.api.bundles import BundleFinder, BundleSource, get_bundle_source
from oinkoink_ai.core.config import Settings, get_settings
from oinkoink_ai.judgment import (
    BatchRequest,
    BatchResponse,
    DetailRequest,
    DetailResponse,
    NoticeBundle,
    build_batch_item,
    create_detail_request,
    judge,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/internal/judgments", tags=["judgments"])


class JudgmentLimiter:
    """동시에 계산 중인 요청 수 상한. 자리는 계산 스레드가 끝날 때 돌려준다(시간 상한으로 응답을
    먼저 보내도 스레드가 끝날 때까지 자리를 차지한다)."""

    def __init__(self, max_concurrency: int):
        self._semaphore = threading.BoundedSemaphore(max_concurrency)

    def try_acquire(self) -> bool:
        return self._semaphore.acquire(blocking=False)

    def release(self) -> None:
        self._semaphore.release()


@lru_cache
def get_judgment_limiter() -> JudgmentLimiter:
    return JudgmentLimiter(get_settings().judgment_max_concurrency)


class _StoppedError(Exception):
    """시간 상한이 지나 묶음 계산을 멈췄다."""


@router.post("", response_model=DetailResponse)
async def judge_detail(
    request: DetailRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    open_source: Annotated[BundleSource, Depends(get_bundle_source)],
    limiter: Annotated[JudgmentLimiter, Depends(get_judgment_limiter)],
) -> DetailResponse | Response:
    def compute(_: threading.Event) -> DetailResponse:
        with _open_finder(open_source, request.request_id) as find_bundle:
            return _judge_notice(find_bundle, request)

    started = time.perf_counter()
    response = await _run_limited(
        compute, limiter, settings.judgment_detail_timeout_seconds, request.request_id
    )
    if isinstance(response, DetailResponse):
        logger.info(
            "judgment detail request_id=%s status=%s elapsed_ms=%d",
            request.request_id,
            response.status,
            _elapsed_ms(started),
        )
    return response


@router.post("/batch", response_model=BatchResponse)
async def judge_batch(
    request: BatchRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    open_source: Annotated[BundleSource, Depends(get_bundle_source)],
    limiter: Annotated[JudgmentLimiter, Depends(get_judgment_limiter)],
) -> BatchResponse | Response:
    def compute(stop: threading.Event) -> BatchResponse:
        results = []
        with _open_finder(open_source, request.request_id) as find_bundle:
            for item in request.items:
                if stop.is_set():
                    raise _StoppedError
                detail = _judge_notice(find_bundle, create_detail_request(request, item))
                results.append(build_batch_item(item.notice_version_id, detail))
        return BatchResponse(request_id=request.request_id, results=results)

    started = time.perf_counter()
    response = await _run_limited(
        compute, limiter, settings.judgment_batch_timeout_seconds, request.request_id
    )
    if isinstance(response, BatchResponse):
        counts = Counter(r.status for r in response.results)
        logger.info(
            "judgment batch request_id=%s items=%d statuses=%s elapsed_ms=%d",
            request.request_id,
            len(response.results),
            dict(counts),
            _elapsed_ms(started),
        )
    return response


@contextmanager
def _open_finder(open_source: BundleSource, request_id: str) -> Iterator[BundleFinder]:
    """요청 하나 동안 쓸 찾기 함수. 계산 스레드 안에서 열고 닫는다. 여는 데 실패하면(DB 접속 실패
    등) 요청의 공고마다 ERROR가 되도록 늘 실패하는 함수를 준다(-249)."""
    with ExitStack() as stack:
        try:
            find_bundle = stack.enter_context(open_source())
        except Exception as exc:
            logger.error(
                "judgment bundle source failed request_id=%s error=%s",
                request_id,
                type(exc).__name__,
            )
            find_bundle = _create_failing_finder(exc)
        yield find_bundle


def _create_failing_finder(error: Exception) -> BundleFinder:
    def find(_: str) -> NoticeBundle | None:
        raise error

    return find


def _judge_notice(find_bundle: BundleFinder, request: DetailRequest) -> DetailResponse:
    """공고 1건. 번들을 못 찾으면 공개된 규칙이 없는 것과 같게 NOT_READY, 예상하지 못한 예외는 ERROR
    (재사용 금지, -249)."""
    try:
        bundle = find_bundle(request.notice_version_id)
        if bundle is None:
            return DetailResponse(status="NOT_READY")
        return judge(bundle, request)
    except Exception as exc:
        logger.error(
            "judgment failed request_id=%s notice_version_id=%s error=%s",
            request.request_id,
            request.notice_version_id,
            type(exc).__name__,
        )
        return DetailResponse(status="ERROR")


async def _run_limited[T](
    compute: Callable[[threading.Event], T],
    limiter: JudgmentLimiter,
    timeout_seconds: float,
    request_id: str,
) -> T | Response:
    """계산을 스레드에서 돌린다. 자리가 없으면 503, 시간 상한을 넘으면 멈춤 표시 후 504."""
    if not limiter.try_acquire():
        logger.warning("judgment overloaded request_id=%s", request_id)
        return Response(status_code=503)
    stop = threading.Event()

    def run() -> T:
        try:
            return compute(stop)
        finally:
            limiter.release()

    try:
        return await asyncio.wait_for(asyncio.to_thread(run), timeout_seconds)
    except TimeoutError:
        stop.set()
        logger.warning(
            "judgment timed out request_id=%s timeout_s=%.1f", request_id, timeout_seconds
        )
        return Response(status_code=504)


def _elapsed_ms(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)
