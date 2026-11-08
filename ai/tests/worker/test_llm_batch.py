"""Message Batch로 LLM 기록 채우기(515). 가짜 Batches 클라이언트로 본다(과금 없음)."""

import json
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import pytest
from pydantic import BaseModel

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.store.object_store import MemoryObjectStore
from oinkoink_ai.worker.llm_batch import (
    PENDING_STOP_REASON,
    SYSTEM_CACHE,
    BatchFiller,
    CollectingLLM,
    CreditExhaustedError,
    DirectLLM,
    build_batch_params,
)
from oinkoink_ai.worker.llm_cache import SERVER_CACHE_PREFIX, CachedLLM, build_cache_key

MODEL = "claude-sonnet-5-5"


class Out(BaseModel):
    items: list[str]


def _kwargs(content: str, system: str = "지시") -> dict[str, Any]:
    return {
        "model": MODEL,
        "max_tokens": 32000,
        "system": system,
        "messages": [{"role": "user", "content": content}],
        "output_config": {"effort": "medium"},
        "output_format": Out,
    }


def _usage(**values: int) -> SimpleNamespace:
    base = dict(
        input_tokens=1000,
        output_tokens=100,
        cache_creation_input_tokens=0,
        cache_read_input_tokens=0,
    )
    return SimpleNamespace(**{**base, **values})


def _succeeded(custom_id: str, output: dict | str, *, stop_reason: str = "end_turn", **usage):
    text = output if isinstance(output, str) else json.dumps(output)
    message = SimpleNamespace(
        id=f"msg_{custom_id[:6]}",
        stop_reason=stop_reason,
        usage=_usage(**usage),
        content=[SimpleNamespace(type="text", text=text)],
    )
    return SimpleNamespace(
        custom_id=custom_id, result=SimpleNamespace(type="succeeded", message=message)
    )


class FakeBatches:
    """`client.messages.batches` 가짜. `answer(요청)`이 결과를 만들고 `polls_to_end`번 보면 끝."""

    def __init__(self, answer, *, polls_to_end: int = 1, create_error: Exception | None = None):
        self.answer = answer
        self.polls_to_end = polls_to_end
        self.create_error = create_error
        self.created: list[list[dict]] = []
        self.canceled: list[str] = []
        self._polls: dict[str, int] = {}
        self._results: dict[str, list] = {}

    def create(self, requests):
        if self.create_error is not None:
            raise self.create_error
        batch_id = f"msgbatch_{len(self.created) + 1}"
        self.created.append(list(requests))
        self._polls[batch_id] = 0
        self._results[batch_id] = [self.answer(r) for r in requests]
        return SimpleNamespace(id=batch_id, processing_status="in_progress")

    def retrieve(self, batch_id):
        self._polls[batch_id] += 1
        ended = self._polls[batch_id] >= self.polls_to_end or batch_id in self.canceled
        return SimpleNamespace(id=batch_id, processing_status="ended" if ended else "in_progress")

    def cancel(self, batch_id):
        self.canceled.append(batch_id)
        # 취소하면 끝나지 않은 요청은 canceled가 된다. 여기서는 앞 절반만 끝났다고 본다
        results = self._results[batch_id]
        half = len(results) // 2 or 1
        self._results[batch_id] = results[:half] + [
            SimpleNamespace(custom_id=r.custom_id, result=SimpleNamespace(type="canceled"))
            for r in results[half:]
        ]
        return SimpleNamespace(id=batch_id, processing_status="canceling")

    def results(self, batch_id):
        return iter(self._results[batch_id])


def _client(batches: FakeBatches) -> SimpleNamespace:
    return SimpleNamespace(messages=SimpleNamespace(batches=batches))


class Clock:
    def __init__(self):
        self.now = 0.0

    def __call__(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.now += seconds


def _filler(batches: FakeBatches, store: MemoryObjectStore, **options) -> BatchFiller:
    clock = Clock()
    return BatchFiller(
        _client(batches), store, SERVER_CACHE_PREFIX, sleep=clock.sleep, clock=clock, **options
    )


def _answer_ok(request: dict) -> Any:
    content = request["params"]["messages"][0]["content"]
    return _succeeded(request["custom_id"], {"items": [content.split()[1]]})


def _pipeline(*bundles: str):
    """가짜 파이프라인: 묶음을 차례로 부르고, 서류(DOC-)는 앞 묶음이 다 끝났을 때만 의미 있다."""
    seen: list[list[str]] = []

    def collect(llm) -> int:
        outputs = []
        for bundle_id in bundles:
            response = llm.messages.parse(**_kwargs(f"## {bundle_id} 본문"))
            outputs.append(response.parsed_output)
        seen.append([b for b, o in zip(bundles, outputs, strict=True) if o is not None])
        return 100_000

    return collect, seen


# ---- 모으기 ----


def test_collecting_returns_cached_and_gathers_misses() -> None:
    store = MemoryObjectStore()
    cached = CachedLLM(
        SimpleNamespace(messages=SimpleNamespace(parse=lambda **k: _response())), store, "llm/"
    )
    cached.parse(**_kwargs("## B01 본문"))
    collector = CollectingLLM(store, "llm/")

    hit = collector.parse(**_kwargs("## B01 본문"))
    miss = collector.parse(**_kwargs("## B02 본문"))

    assert hit.parsed_output == Out(items=["x"])
    assert miss.parsed_output is None and miss.stop_reason == PENDING_STOP_REASON
    assert [p.kwargs["messages"][0]["content"] for p in collector.pending.values()] == [
        "## B02 본문"
    ]


def _response() -> SimpleNamespace:
    return SimpleNamespace(
        parsed_output=Out(items=["x"]), stop_reason="end_turn", usage=_usage(), _request_id="req"
    )


def test_collecting_skips_requests_that_need_earlier_results() -> None:
    collector = CollectingLLM(MemoryObjectStore(), "llm/")
    collector.parse(**_kwargs("## B01 본문"))
    collector.parse(**_kwargs("## B01 본문\n\n### 앞 추출의 검증 실패\n- 출력 없음"))  # 재추출
    collector.parse(**_kwargs("## DOC-B10 서류", system="서류 지시"))  # 규칙 결과가 아직 없다

    assert [p.kwargs["messages"][0]["content"] for p in collector.pending.values()] == [
        "## B01 본문"
    ]


def test_docs_are_collected_once_other_bundles_are_recorded() -> None:
    collector = CollectingLLM(MemoryObjectStore(), "llm/")
    collector.parse(**_kwargs("## DOC-B10 서류"))
    assert len(collector.pending) == 1


def test_batch_params_carry_schema_and_hour_cache() -> None:
    params = build_batch_params(_kwargs("## B01 본문"))

    assert "output_format" not in params
    assert params["system"] == [{"type": "text", "text": "지시", "cache_control": SYSTEM_CACHE}]
    assert params["output_config"]["effort"] == "medium"
    schema = params["output_config"]["format"]
    assert schema["type"] == "json_schema" and "items" in schema["schema"]["properties"]
    assert SYSTEM_CACHE == {"type": "ephemeral", "ttl": "1h"}


def test_cache_key_ignores_cache_mark_on_system() -> None:
    plain = _kwargs("## B01 본문")
    marked = {**plain, "system": build_batch_params(plain)["system"]}
    assert build_cache_key("llm/", plain) == build_cache_key("llm/", marked)


# ---- 회차 ----


def test_rounds_fill_records_and_follow_dependencies() -> None:
    store = MemoryObjectStore()
    batches = FakeBatches(_answer_ok)
    collect, seen = _pipeline("B01", "B02", "DOC-B10")

    fill = _filler(batches, store).fill(collect)

    # 1회차 B01·B02, 2회차 서류, 3회차 모으기에서 새 요청 없음
    assert [len(created) for created in batches.created] == [2, 1]
    assert fill.stopped == "새 요청 없음"
    assert seen[-1] == ["B01", "B02", "DOC-B10"]
    record = json.loads(next(v for k, v in store.objects.items() if k.startswith("llm/")))
    assert record["usage"]["batch"] is True
    # 배치는 0.5배: (1000 × 20 + 100 × 100) / 1000 × 0.5 = 15, 3건
    assert fill.est_credits == 45
    assert fill.to_report()["rounds"][0]["recorded"] == 2


def test_cache_tokens_are_counted_with_rates() -> None:
    def answer(request):
        return _succeeded(
            request["custom_id"], {"items": []}, cache_creation_input_tokens=18000, input_tokens=100
        )

    fill = _filler(FakeBatches(answer), MemoryObjectStore()).fill(_pipeline("B01")[0])
    # (100 + 18000 × 2) × 20 / 1000 + 100 × 100 / 1000 = 732, 배치 0.5 → 366
    assert fill.est_credits == 366
    assert fill.rounds[0].cache_creation_input_tokens == 18000


def test_failed_results_are_not_resent() -> None:
    def answer(request):
        content = request["params"]["messages"][0]["content"]
        if "B02" in content:
            error = SimpleNamespace(type="errored", error=SimpleNamespace(type="api_error"))
            return SimpleNamespace(custom_id=request["custom_id"], result=error)
        if "B03" in content:
            return _succeeded(request["custom_id"], "{잘린 JSON")
        return _answer_ok(request)

    batches = FakeBatches(answer)
    fill = _filler(batches, MemoryObjectStore()).fill(_pipeline("B01", "B02", "B03")[0])

    assert [len(created) for created in batches.created] == [3]  # 실패한 두 건을 다시 보내지 않는다
    assert fill.rounds[0].recorded == 1 and fill.rounds[0].failed == 2
    assert fill.stopped == "새 요청 없음"


def test_wait_limit_cancels_and_keeps_finished_results() -> None:
    batches = FakeBatches(_answer_ok, polls_to_end=1000)
    store = MemoryObjectStore()

    fill = _filler(batches, store, poll_seconds=30, wait_seconds=60).fill(
        _pipeline("B01", "B02")[0]
    )

    assert batches.canceled == ["msgbatch_1"]
    assert fill.rounds[0].canceled_for_wait and fill.rounds[0].recorded == 1
    assert fill.stopped == "대기 상한"
    assert len(batches.created) == 1  # 남은 요청은 마지막 실행에서 바로 부른다


def test_credit_limit_stops_rounds() -> None:
    def collect(llm) -> int:
        llm.messages.parse(**_kwargs("## B01 본문"))
        return 10

    fill = _filler(FakeBatches(_answer_ok), MemoryObjectStore()).fill(collect)
    assert fill.is_over_limit and fill.stopped == "크레딧 상한"


# ---- 여러 공고 회차 합치기(529) ----


def _notice(name: str, *bundles: str, limit: int = 100_000, fail: Exception | None = None):
    """공고 `name`의 가짜 파이프라인. 본문에 공고 이름을 넣어 공고마다 요청 키가 다르다."""

    def collect(llm) -> int:
        if fail is not None:
            raise fail
        for bundle_id in bundles:
            llm.messages.parse(**_kwargs(f"## {bundle_id} {name}"))
        return limit

    return collect


def test_many_notices_share_one_batch_per_round() -> None:
    batches = FakeBatches(_answer_ok)
    fills = _filler(batches, MemoryObjectStore()).fill_many(
        {"A": _notice("A", "B01", "DOC-B10"), "B": _notice("B", "B01", "B02")}
    )

    # 1회차 A·B의 규칙 묶음 3건, 2회차 A의 서류(B는 서류 없음), 3회차 새 요청 없음
    assert [len(created) for created in batches.created] == [3, 1]
    assert [r.requested for r in fills["A"].rounds] == [1, 1]
    assert [r.requested for r in fills["B"].rounds] == [2]
    assert fills["A"].rounds[0].batch_id == fills["B"].rounds[0].batch_id == "msgbatch_1"
    # 크레딧은 요청을 모은 공고에 센다(요청 1건 15)
    assert (fills["A"].est_credits, fills["B"].est_credits) == (30, 30)
    assert fills["A"].stopped == fills["B"].stopped == "새 요청 없음"


def test_same_request_is_sent_once() -> None:
    batches = FakeBatches(_answer_ok)
    same = _notice("같은본문", "B01")
    fills = _filler(batches, MemoryObjectStore()).fill_many({"A": same, "B": same})

    assert [len(created) for created in batches.created] == [1]
    assert fills["A"].est_credits == 15 and fills["B"].rounds == []
    assert fills["B"].stopped == "새 요청 없음"  # 2회차 모으기에서 기록을 읽는다


def test_notice_over_its_credit_limit_leaves_the_rounds() -> None:
    batches = FakeBatches(_answer_ok)
    fills = _filler(batches, MemoryObjectStore()).fill_many(
        {"A": _notice("A", "B01", "DOC-B10", limit=10), "B": _notice("B", "B01", "DOC-B10")}
    )

    assert fills["A"].is_over_limit and fills["A"].stopped == "크레딧 상한"
    assert len(fills["A"].rounds) == 1  # A의 서류는 보내지 않는다
    assert [r.requested for r in fills["B"].rounds] == [1, 1]
    assert [len(created) for created in batches.created] == [2, 1]


def test_collect_error_drops_only_that_notice() -> None:
    error = RuntimeError("파싱 실패")
    filler = _filler(FakeBatches(_answer_ok), MemoryObjectStore())
    fills = filler.fill_many({"A": _notice("A", "B01", fail=error), "B": _notice("B", "B01")})

    assert fills["A"].stopped == "모으기 실패" and fills["A"].collect_error is error
    assert fills["B"].stopped == "새 요청 없음" and fills["B"].est_credits == 15
    with pytest.raises(RuntimeError):  # 공고 1건이면 그대로 올린다(515와 같다)
        filler.fill(_notice("A", "B01", fail=error))


def test_wait_limit_stops_every_notice() -> None:
    batches = FakeBatches(_answer_ok, polls_to_end=1000)
    fills = _filler(batches, MemoryObjectStore(), poll_seconds=30, wait_seconds=60).fill_many(
        {"A": _notice("A", "B01", "DOC-B10"), "B": _notice("B", "B01", "DOC-B10")}
    )

    assert batches.canceled == ["msgbatch_1"] and len(batches.created) == 1
    assert fills["A"].stopped == fills["B"].stopped == "대기 상한"
    assert fills["A"].rounds[0].canceled_for_wait and fills["B"].rounds[0].canceled_for_wait


def _status_error(cls, status: int, message: str):
    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages/batches")
    response = httpx2.Response(status, request=request)
    return cls(message, response=response, body=None)


def test_credit_exhausted_on_create() -> None:
    error = _status_error(
        anthropic.BadRequestError, 400, "Your credit balance is too low to access the API"
    )
    filler = _filler(FakeBatches(_answer_ok, create_error=error), MemoryObjectStore())
    with pytest.raises(CreditExhaustedError):
        filler.fill(_pipeline("B01")[0])


def test_other_api_errors_are_external_errors() -> None:
    for status, retryable in [(529, True), (401, False)]:
        cls = anthropic.AuthenticationError if status == 401 else anthropic.APIStatusError
        error = _status_error(cls, status, "x")
        filler = _filler(FakeBatches(_answer_ok, create_error=error), MemoryObjectStore())
        with pytest.raises(ExternalServiceError) as caught:
            filler.fill(_pipeline("B01")[0])
        assert caught.value.retryable is retryable


def test_direct_llm_adds_cache_and_maps_credit_error() -> None:
    sent: list[dict] = []

    def parse(**kwargs):
        sent.append(kwargs)
        return _response()

    DirectLLM(SimpleNamespace(messages=SimpleNamespace(parse=parse))).parse(**_kwargs("## B01"))
    assert sent[0]["system"][0]["cache_control"] == SYSTEM_CACHE
    assert sent[0]["output_format"] is Out

    def broke(**kwargs):
        raise _status_error(anthropic.BadRequestError, 400, "Your credit balance is too low")

    with pytest.raises(CreditExhaustedError):
        DirectLLM(SimpleNamespace(messages=SimpleNamespace(parse=broke))).parse(**_kwargs("## B"))


def test_build_extract_llm_picks_provider(monkeypatch) -> None:
    from oinkoink_ai.core.config import Settings
    from oinkoink_ai.worker.__main__ import build_extract_llm

    for name in Settings.model_fields:
        monkeypatch.delenv(name.upper(), raising=False)
    store = MemoryObjectStore()
    gms_only = Settings(gms_api_key="gms-key")
    llm, batch, fallback = build_extract_llm(gms_only, store, "llm/")
    assert isinstance(llm, CachedLLM) and batch is None and fallback is None

    direct = Settings(gms_api_key="gms-key", llm_provider="anthropic", anthropic_api_key="sk-ant")
    llm, batch, fallback = build_extract_llm(direct, store, "llm/")
    assert isinstance(llm._llm, DirectLLM) and isinstance(batch, BatchFiller)
    assert isinstance(fallback, CachedLLM)
