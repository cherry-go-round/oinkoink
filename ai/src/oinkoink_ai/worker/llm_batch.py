"""Claude API 직접 호출: Message Batches로 LLM 응답 기록을 미리 채운다(515).

파이프라인은 묶음마다 `messages.parse`를 차례로 부른다. 그 흐름은 그대로 두고, 아래를 반복해
`CachedLLM` 기록(S3 `llm/`)을 채운다. 서버 배치는 그날 처리할 공고를 모두 한 회차에 넣는다
(`fill_many`, 529). 회차를 기다리는 시간이 공고 수와 상관없이 회차 수만큼만 든다.

1. 모으기: 파이프라인을 저장 없이 돌린다(`CollectingLLM`). 기록에 없는 요청은 부르지 않고 모은 뒤
   「출력 없음」을 돌려준다. 앞 결과에 기대는 요청은 모으지 않는다.
   - 같은 묶음의 두 번째 요청(재추출)은 첫 요청 결과를 봐야 한다.
   - 서류 묶음(`DOC-`)은 그 공고의 규칙 결과(배점 항목)를 봐야 한다(398). 같은 회차에 다른 묶음
     요청이 모였으면 서류 요청은 다음 회차로 미룬다.
2. 모은 요청을 Message Batch 하나로 보내고(입출력 50% 할인), 끝나면 성공한 결과를 `CachedLLM`과
   같은 키·모양으로 기록한다. 회차마다 최대 `wait_seconds` 기다리고, 넘으면 배치를 취소해 끝난
   결과만 쓴다. 실패한 요청은 다시 모으지 않는다.
3. 새로 모인 요청이 없거나, 한 회차에서 하나도 기록하지 못했거나, 회차 상한이면 멈춘다.

여러 공고를 채울 때(529):
- 모으기는 공고마다 따로 한다(공고마다 `CollectingLLM`). 서류 순서·재추출 대기는 공고별로 본다.
- 모든 공고의 요청을 Batch 하나로 보낸다. 같은 요청 키는 한 번만 보내고 처음 모은 공고에 센다.
- 크레딧은 요청을 모은 공고에 센다. 공고 크레딧 상한을 넘은 공고는 다음 회차부터 빠진다.
- 한 회차에서 하나도 기록하지 못했거나 대기 상한으로 취소했으면 모든 공고가 멈춘다.
- 한 공고의 모으기에서 예외가 나면 그 공고만 뺀다. 처리 때 같은 예외가 다시 난다.

그다음 파이프라인을 평소처럼 돌리면 모두 기록을 읽는다. 기록에 없는 요청(배치 실패·취소·회차 상한)은
그때 `DirectLLM`이 바로 부른다(할인 없음, 지시문 캐시는 적용).

- 지시문에는 1시간 프롬프트 캐시를 붙인다(`cache_control`). 묶음 종류마다 지시문이 같아 한 공고의
  요청끼리 캐시를 나눈다. 기록 키는 지시문 글만 보므로 캐시 표시와 상관없다.
- 크레딧(카드 없는 월 크레딧)이 떨어지면 `CreditExhaustedError`를 올린다. 파이프라인이 GMS로 넘긴다.
- 배치 만들기·조회 실패는 `ExternalServiceError`다(401·403은 다시 해도 같다, 그 밖은 다음 배치에).
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Callable, Mapping
from dataclasses import asdict, dataclass, field
from types import SimpleNamespace
from typing import Any

import anthropic
from pydantic import TypeAdapter, ValidationError

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract.bundles import DOC_BUNDLE_PREFIX
from oinkoink_ai.extract.rules import estimate_credits
from oinkoink_ai.store.object_store import ObjectStore
from oinkoink_ai.worker.llm_cache import (
    NO_OUTPUT,
    build_cache_key,
    build_record,
    find_bundle_id,
    read_cached,
    system_text,
    write_cached,
)

logger = logging.getLogger(__name__)

SERVICE = "Anthropic"
SYSTEM_CACHE = {"type": "ephemeral", "ttl": "1h"}
PENDING_STOP_REASON = "batch_pending"  # 모으기 회차의 가짜 응답(출력 없음)
_CANCEL_WAIT_SECONDS = 600.0  # 취소 뒤 배치가 끝나기를 기다리는 시간
_CREDIT_MESSAGE = "credit balance"  # 잔액 부족 400의 오류 글
_ONE = "notice"  # `fill`(공고 1건)이 `fill_many`에 넘기는 이름


class CreditExhaustedError(RuntimeError):
    """Claude API 크레딧이 떨어졌다. 그날 남은 처리는 GMS로 넘긴다."""


def with_system_cache(kwargs: dict[str, Any]) -> dict[str, Any]:
    """지시문을 1시간 캐시 블록으로 바꾼 요청."""
    blocks = [
        {"type": "text", "text": system_text(kwargs["system"]), "cache_control": SYSTEM_CACHE}
    ]
    return {**kwargs, "system": blocks}


class DirectLLM:
    """직접 호출 클라이언트를 `messages.parse` 모양으로 감싼다. 지시문에 1시간 캐시를 붙인다."""

    def __init__(self, client: anthropic.Anthropic):
        self._client = client
        self.messages = self

    def parse(self, **kwargs: Any) -> Any:
        try:
            return self._client.messages.parse(**with_system_cache(kwargs))
        except anthropic.BadRequestError as error:
            if _is_credit_exhausted(error):
                raise CreditExhaustedError(str(error)) from None
            raise


@dataclass
class PendingRequest:
    key: str  # 기록 객체 키
    custom_id: str
    kwargs: dict[str, Any]


class CollectingLLM:
    """모으기 회차: 기록이 있으면 돌려주고, 없으면 요청을 모아 「출력 없음」을 돌려준다."""

    def __init__(self, store: ObjectStore, prefix: str, *, skip: frozenset[str] = frozenset()):
        self._store = store
        self._prefix = prefix
        self._skip = (
            skip  # 앞 회차에서 실패한 요청 키. 다시 모으지 않는다(마지막 실행이 바로 부른다)
        )
        self.messages = self
        self.pending: dict[str, PendingRequest] = {}
        self._missed_bundles: set[str] = set()
        self._other_missed = False  # 서류가 아닌 묶음에서 기록이 없었다

    def parse(self, **kwargs: Any) -> Any:
        key = build_cache_key(self._prefix, kwargs)
        cached = read_cached(self._store, key, kwargs["output_format"])
        if cached is not None:
            return cached
        bundle_id = find_bundle_id(kwargs["messages"][0]["content"])
        is_doc = bundle_id.startswith(DOC_BUNDLE_PREFIX)
        depends = bundle_id in self._missed_bundles or (is_doc and self._other_missed)
        if not depends and key not in self._skip and key not in self.pending:
            custom_id = key.rsplit("/", 1)[-1].removesuffix(".json")[:64]
            self.pending[key] = PendingRequest(key, custom_id, kwargs)
        if bundle_id:
            self._missed_bundles.add(bundle_id)
        if not is_doc:
            self._other_missed = True
        return SimpleNamespace(
            parsed_output=None,
            stop_reason=PENDING_STOP_REASON,
            usage=SimpleNamespace(input_tokens=0, output_tokens=0),
            _request_id=None,
        )


@dataclass
class BatchRound:
    round_no: int
    batch_id: str
    requested: int
    recorded: int = 0  # 기록한 결과(검증 통과)
    failed: int = 0  # errored·expired·canceled·출력 없음·형식 불통과
    canceled_for_wait: bool = False  # 대기 상한으로 취소했다
    seconds: float = 0.0
    input_tokens: int = 0
    output_tokens: int = 0
    cache_creation_input_tokens: int = 0
    cache_read_input_tokens: int = 0
    est_credits: int = 0


@dataclass
class BatchFill:
    rounds: list[BatchRound] = field(default_factory=list)
    est_credits: int = 0
    stopped: str = ""  # 멈춘 이유(새 요청 없음·기록 없음·회차 상한·크레딧 상한·모으기 실패)
    credit_limit: int | None = None
    collect_error: Exception | None = field(default=None, repr=False)  # 모으기에서 난 예외

    @property
    def is_over_limit(self) -> bool:
        return self.credit_limit is not None and self.est_credits >= self.credit_limit

    def to_report(self) -> dict[str, Any]:
        return {
            "rounds": [asdict(r) for r in self.rounds],
            "est_credits": self.est_credits,
            "stopped": self.stopped,
        }


type CollectRun = Callable[[CollectingLLM], int | None]  # 모으기 1회. 공고 크레딧 상한을 돌려준다


class BatchFiller:
    """공고의 LLM 기록을 Message Batch 회차로 채운다. 여러 공고면 회차를 합친다(`fill_many`)."""

    def __init__(
        self,
        client: anthropic.Anthropic,
        store: ObjectStore,
        prefix: str,
        *,
        poll_seconds: float = 30.0,
        wait_seconds: float = 1800.0,
        max_rounds: int = 5,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._client = client
        self._store = store
        self._prefix = prefix
        self._poll_seconds = poll_seconds
        self._wait_seconds = wait_seconds
        self._max_rounds = max_rounds
        self._sleep = sleep
        self._clock = clock

    def fill(self, collect: CollectRun) -> BatchFill:
        """공고 1건. 모으기에서 난 예외는 그대로 올린다."""
        fill = self.fill_many({_ONE: collect})[_ONE]
        if fill.collect_error is not None:
            raise fill.collect_error
        return fill

    def fill_many(self, collects: Mapping[str, CollectRun]) -> dict[str, BatchFill]:
        """여러 공고를 회차마다 Batch 하나로 채운다(529). 공고 이름 → 그 공고의 결과."""
        fills = {name: BatchFill(stopped="회차 상한") for name in collects}
        failed: set[str] = set()  # 기록하지 못한 요청 키. 어느 공고도 다시 모으지 않는다
        active = list(collects)
        for round_no in range(1, self._max_rounds + 1):
            pending: dict[str, tuple[str, PendingRequest]] = {}  # 요청 키 → (모은 공고, 요청)
            for name in list(active):
                fill = fills[name]
                collector = CollectingLLM(self._store, self._prefix, skip=frozenset(failed))
                try:
                    fill.credit_limit = collects[name](collector)
                except Exception as error:  # 이 공고만 뺀다. 처리 때 같은 예외가 다시 난다
                    logger.warning("%s 모으기 실패, 회차에서 뺀다 (%s)", name, type(error).__name__)
                    fill.stopped, fill.collect_error = "모으기 실패", error
                    active.remove(name)
                    continue
                if not collector.pending:
                    fill.stopped = "새 요청 없음"
                    active.remove(name)
                    continue
                for key, request in collector.pending.items():
                    pending.setdefault(key, (name, request))
            if not pending:
                break
            rounds, missing = self._run_round(round_no, list(pending.values()))
            failed |= missing
            for name, batch_round in rounds.items():
                fills[name].rounds.append(batch_round)
                fills[name].est_credits += batch_round.est_credits
            first = next(iter(rounds.values()))
            logger.info(
                "batch %d회차 %s: 공고 %d 요청 %d 기록 %d 실패 %d %.0f초 추정 %d크레딧",
                round_no,
                first.batch_id,
                len(rounds),
                len(pending),
                sum(r.recorded for r in rounds.values()),
                sum(r.failed for r in rounds.values()),
                first.seconds,
                sum(r.est_credits for r in rounds.values()),
            )
            if first.canceled_for_wait or all(r.recorded == 0 for r in rounds.values()):
                # 남은 요청은 마지막 실행에서 바로 부른다(같은 요청을 다시 기다리지 않는다)
                stopped = "대기 상한" if first.canceled_for_wait else "기록 없음"
                for name in active:
                    fills[name].stopped = stopped
                break
            for name in list(active):
                if fills[name].is_over_limit:
                    fills[name].stopped = "크레딧 상한"
                    active.remove(name)
        for name in active:  # 크레딧 상한은 기록 없음·대기 상한보다 먼저 남긴다
            if fills[name].is_over_limit:
                fills[name].stopped = "크레딧 상한"
        return fills

    def _run_round(
        self, round_no: int, pending: list[tuple[str, PendingRequest]]
    ) -> tuple[dict[str, BatchRound], set[str]]:
        """배치 1회. 요청을 모은 공고별 회차 결과와 기록하지 못한 요청 키를 돌려준다."""
        started = self._clock()
        requests = [
            {"custom_id": p.custom_id, "params": build_batch_params(p.kwargs)} for _, p in pending
        ]
        batch = self._call(lambda: self._client.messages.batches.create(requests=requests))
        batch_id = batch.id
        rounds: dict[str, BatchRound] = {}
        for name, _ in pending:
            rounds.setdefault(name, BatchRound(round_no, batch_id, 0)).requested += 1
        canceled = False
        deadline = started + self._wait_seconds
        while batch.processing_status != "ended":
            if self._clock() >= deadline and not canceled:
                logger.warning("batch %s 대기 상한, 취소하고 끝난 결과만 쓴다", batch_id)
                self._call(lambda: self._client.messages.batches.cancel(batch_id))
                canceled = True
                deadline = self._clock() + _CANCEL_WAIT_SECONDS
            elif self._clock() >= deadline:
                message = f"batch {batch_id} 취소 뒤에도 끝나지 않음"
                raise ExternalServiceError(SERVICE, message, status_code=None, retryable=True)
            self._sleep(self._poll_seconds)
            batch = self._call(lambda: self._client.messages.batches.retrieve(batch_id))
        by_id = {p.custom_id: (name, p) for name, p in pending}
        recorded: set[str] = set()
        for item in self._call(lambda: list(self._client.messages.batches.results(batch_id))):
            if item.custom_id not in by_id:
                continue
            name, request = by_id[item.custom_id]
            batch_round = rounds[name]
            if self._store_result(request, item.result, batch_round):
                recorded.add(request.key)
                batch_round.recorded += 1
        seconds = round(self._clock() - started, 1)
        for batch_round in rounds.values():
            batch_round.failed = batch_round.requested - batch_round.recorded
            batch_round.canceled_for_wait = canceled
            batch_round.seconds = seconds
        return rounds, {p.key for _, p in pending} - recorded

    def _store_result(self, request: PendingRequest, result: Any, batch_round: BatchRound) -> bool:
        if result.type != "succeeded":
            logger.warning("batch 요청 %s: %s", request.custom_id, result.type)
            return False
        message = result.message
        usage = message.usage
        model = request.kwargs["model"]
        batch_round.input_tokens += usage.input_tokens or 0
        batch_round.output_tokens += usage.output_tokens or 0
        cache_write = getattr(usage, "cache_creation_input_tokens", 0) or 0
        cache_read = getattr(usage, "cache_read_input_tokens", 0) or 0
        batch_round.cache_creation_input_tokens += cache_write
        batch_round.cache_read_input_tokens += cache_read
        batch_round.est_credits += estimate_credits(
            model,
            usage.input_tokens or 0,
            usage.output_tokens or 0,
            cache_write_tokens=cache_write,
            cache_read_tokens=cache_read,
            batch=True,
        )
        if message.stop_reason in NO_OUTPUT:
            logger.warning("batch 요청 %s 출력 없음(%s)", request.custom_id, message.stop_reason)
            return False
        output_format = request.kwargs["output_format"]
        text = next((b.text for b in message.content if b.type == "text"), "")
        try:
            parsed = output_format.model_validate(json.loads(text))
        except (ValidationError, json.JSONDecodeError) as error:
            logger.warning(
                "batch 요청 %s 출력이 형식에 맞지 않음(%s)", request.custom_id, type(error).__name__
            )
            return False
        record = build_record(
            request.kwargs,
            stop_reason=message.stop_reason,
            request_id=message.id,
            usage=usage,
            output=parsed.model_dump(mode="json"),
            batch=True,
        )
        write_cached(self._store, request.key, record)
        return True

    def _call(self, action: Callable[[], Any]) -> Any:
        try:
            return action()
        except anthropic.BadRequestError as error:
            if _is_credit_exhausted(error):
                raise CreditExhaustedError(str(error)) from None
            raise ExternalServiceError(
                SERVICE, f"HTTP {error.status_code}", status_code=error.status_code, retryable=False
            ) from None
        except anthropic.APIStatusError as error:
            status = error.status_code
            retryable = status == 429 or status >= 500
            raise ExternalServiceError(
                SERVICE, f"HTTP {status}", status_code=status, retryable=retryable
            ) from None
        except (anthropic.APITimeoutError, anthropic.APIConnectionError) as error:
            raise ExternalServiceError(
                SERVICE, type(error).__name__, status_code=None, retryable=True
            ) from None


def build_batch_params(kwargs: dict[str, Any]) -> dict[str, Any]:
    """`messages.parse` 인자 → 배치 요청 params. 구조화 출력은 SDK `parse`와 같은 JSON 스키마다."""
    output_format = kwargs["output_format"]
    schema = anthropic.transform_schema(TypeAdapter(output_format).json_schema())
    output_config = {
        **(kwargs.get("output_config") or {}),
        "format": {"type": "json_schema", "schema": schema},
    }
    params = {k: v for k, v in with_system_cache(kwargs).items() if k != "output_format"}
    params["output_config"] = output_config
    return params


def _is_credit_exhausted(error: anthropic.APIStatusError) -> bool:
    return error.status_code == 400 and _CREDIT_MESSAGE in str(error).lower()
