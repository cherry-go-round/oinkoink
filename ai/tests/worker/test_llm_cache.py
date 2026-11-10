"""GMS 응답 기록(230, 360): 같은 요청은 0크레딧으로 다시 쓰고, 잘린 응답은 남기지 않는다."""

import json
from types import SimpleNamespace

import pytest

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.extract.llm_models import LLMDataExtraction, LLMExtraction
from oinkoink_ai.store.object_store import FileObjectStore, MemoryObjectStore
from oinkoink_ai.worker.llm_cache import (
    LOCAL_CACHE_PREFIX,
    SERVER_CACHE_PREFIX,
    CachedLLM,
    RecordedLLM,
)

EMPTY = LLMDataExtraction(
    recruit_units=[], supply_allocations=[], rent_conditions=[], schedule_items=[], unextracted=[]
)


class _GMS:
    def __init__(self, stop_reason: str = "end_turn"):
        self.calls = 0
        self.stop_reason = stop_reason
        self.messages = self

    def parse(self, **kwargs):
        self.calls += 1
        return SimpleNamespace(
            parsed_output=EMPTY,
            stop_reason=self.stop_reason,
            usage=SimpleNamespace(input_tokens=4000, output_tokens=800),
            _request_id="req_gms",
        )


def _request(content: str = "묶음 본문", output_format: type = LLMDataExtraction) -> dict:
    return dict(
        model="claude-sonnet-5-5",
        max_tokens=16000,
        system="지시",
        messages=[{"role": "user", "content": content}],
        output_config={"effort": "medium"},
        output_format=output_format,
    )


class _BrokenStore:
    """S3가 일시적으로 안 되는 저장소."""

    def _fail(self):
        raise ExternalServiceError("S3", "HTTP 503", status_code=503, retryable=True)

    def has_object(self, key: str) -> bool:
        self._fail()

    def get_object(self, key: str) -> bytes:
        self._fail()

    def save_object(self, key: str, body: bytes, content_type: str) -> None:
        self._fail()


def test_same_request_is_reused_with_zero_usage() -> None:
    gms = _GMS()
    store = MemoryObjectStore()
    llm = CachedLLM(gms, store, SERVER_CACHE_PREFIX)

    first = llm.messages.parse(**_request())
    again = llm.messages.parse(**_request())

    assert gms.calls == 1 and llm.reused == 1
    assert first.usage.input_tokens == 4000
    assert (again.usage.input_tokens, again.usage.output_tokens) == (0, 0)
    assert again._request_id == "cached:req_gms"
    assert again.parsed_output == EMPTY
    [key] = store.objects
    assert key.startswith("llm/") and key.endswith(".json")
    record = json.loads(store.objects[key])
    assert record["usage"] == {  # 실제 과금 추적용(캐시 토큰·배치 여부는 515)
        "input_tokens": 4000,
        "output_tokens": 800,
        "cache_creation_input_tokens": 0,
        "cache_read_input_tokens": 0,
        "batch": False,
    }


def test_new_instance_reuses_stored_record() -> None:
    """배치가 멈춘 뒤 새 프로세스에서도 같은 저장소의 기록을 쓴다."""
    store = MemoryObjectStore()
    CachedLLM(_GMS(), store, SERVER_CACHE_PREFIX).messages.parse(**_request())
    gms = _GMS()

    CachedLLM(gms, store, SERVER_CACHE_PREFIX).messages.parse(**_request())

    assert gms.calls == 0


def test_local_cache_stays_in_the_same_folder(tmp_path) -> None:
    gms = _GMS()
    store = FileObjectStore(tmp_path)

    CachedLLM(gms, store, LOCAL_CACHE_PREFIX).messages.parse(**_request())
    [path] = (tmp_path / "llm-cache").iterdir()
    CachedLLM(gms, store, LOCAL_CACHE_PREFIX).messages.parse(**_request())

    assert gms.calls == 1 and path.suffix == ".json"


def test_broken_store_falls_back_to_gms_without_failing() -> None:
    gms = _GMS()
    llm = CachedLLM(gms, _BrokenStore(), SERVER_CACHE_PREFIX)

    first = llm.messages.parse(**_request())
    second = llm.messages.parse(**_request())

    assert gms.calls == 2 and llm.reused == 0
    assert first.parsed_output == EMPTY and second.usage.input_tokens == 4000


@pytest.mark.parametrize(
    "body",
    [
        b"{not json",
        b'{"output": {"no_such_field": 1}, "stop_reason": "end_turn", "request_id": "r"}',
        b'{"stop_reason": "end_turn"}',
        b"[1, 2]",
    ],
    ids=["broken-json", "old-output-shape", "missing-field", "not-object"],
)
def test_unreadable_record_calls_gms_and_is_replaced(body: bytes) -> None:
    gms = _GMS()
    store = MemoryObjectStore()
    llm = CachedLLM(gms, store, SERVER_CACHE_PREFIX)
    llm.messages.parse(**_request())
    [key] = store.objects
    store.objects[key] = body

    response = llm.messages.parse(**_request())

    assert gms.calls == 2 and response.usage.input_tokens == 4000
    assert json.loads(store.objects[key])["request_id"] == "req_gms"


def test_changed_input_or_format_calls_gms() -> None:
    gms = _GMS()
    llm = CachedLLM(gms, MemoryObjectStore(), SERVER_CACHE_PREFIX)

    llm.messages.parse(**_request())
    llm.messages.parse(**_request(content="바뀐 본문"))
    try:
        llm.messages.parse(**_request(output_format=LLMExtraction))
    except Exception:  # 가짜 GMS가 다른 형식을 돌려줘도 호출 수만 본다
        pass

    assert gms.calls == 3 and llm.reused == 0


def test_cut_output_is_not_recorded() -> None:
    gms = _GMS(stop_reason="max_tokens")
    store = MemoryObjectStore()
    llm = CachedLLM(gms, store, SERVER_CACHE_PREFIX)

    llm.messages.parse(**_request())
    llm.messages.parse(**_request())

    assert gms.calls == 2 and not store.objects


def test_recorded_llm_replays_by_bundle_id(tmp_path) -> None:
    record = {"attempts": [{"stop_reason": "end_turn", "request_id": "req_1", "output": None}]}
    record["attempts"][0]["output"] = EMPTY.model_dump(mode="json")
    (tmp_path / "B08-2.json").write_text(json.dumps(record), encoding="utf-8")
    llm = RecordedLLM(tmp_path)

    response = llm.messages.parse(**_request(content="## B08-2 임대 대상 (쪽 12)\n[C-…] 본문"))
    again = llm.messages.parse(**_request(content="## B08-2 임대 대상 (쪽 12)\n재추출"))

    assert response.parsed_output == EMPTY and response.usage.input_tokens == 0
    assert again._request_id == "replay:req_1"  # 기록보다 많이 부르면 마지막 시도를 다시 쓴다
    with pytest.raises(KeyError):
        llm.messages.parse(**_request(content="## B09 없는 묶음"))


def test_live_bundle_calls_fallback_only(tmp_path) -> None:
    record = {"attempts": [{"stop_reason": "end_turn", "request_id": "req_1", "output": None}]}
    record["attempts"][0]["output"] = EMPTY.model_dump(mode="json")
    (tmp_path / "B08-2.json").write_text(json.dumps(record), encoding="utf-8")
    gms = _GMS()
    llm = RecordedLLM(tmp_path, live=frozenset({"SELECTION"}), fallback=gms)

    llm.messages.parse(**_request(content="## B08-2 임대 대상\n본문"))
    live = llm.messages.parse(**_request(content="## SELECTION 선정에 관한 조항\n본문"))

    assert gms.calls == 1 and live._request_id == "req_gms"  # 지정한 묶음만 실제 호출


def test_missing_record_is_empty_or_live_and_listed() -> None:
    """-500: 그 차수 뒤에 코드가 새로 만든 묶음(497 LEASE 등)은 기록이 없다. 점검은 빈 출력,
    실행은 GMS로 부르고 어느 쪽이든 `missing`에 남긴다. S3 기록은 묶음 id로 그때그때 읽는다."""
    record = {"attempts": [{"stop_reason": "end_turn", "request_id": "req_1", "output": None}]}
    record["attempts"][0]["output"] = EMPTY.model_dump(mode="json")
    loaded: list[str] = []

    def load(bundle_id: str):
        loaded.append(bundle_id)
        return record if bundle_id == "B08-2" else None

    empty = RecordedLLM(load_record=load, on_missing="empty")
    assert empty.messages.parse(**_request(content="## B08-2 본문"))._request_id == "replay:req_1"
    response = empty.messages.parse(**_request(content="## LEASE 임대기간\n본문"))
    assert response.parsed_output == EMPTY and response._request_id == "replay:missing"
    assert empty.missing == ["LEASE"] and loaded == ["B08-2", "LEASE"]

    gms = _GMS()
    live = RecordedLLM(load_record=load, on_missing="live", fallback=gms)
    assert live.messages.parse(**_request(content="## LEASE 본문"))._request_id == "req_gms"
    assert gms.calls == 1 and live.missing == ["LEASE"]
