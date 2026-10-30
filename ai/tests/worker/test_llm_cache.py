"""run-local GMS 응답 기록(230): 같은 요청은 0크레딧으로 다시 쓰고, 잘린 응답은 남기지 않는다."""

import json
from types import SimpleNamespace

import pytest

from oinkoink_ai.extract.llm_models import LLMDataExtraction, LLMExtraction
from oinkoink_ai.worker.llm_cache import CachedLLM, RecordedLLM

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


def test_same_request_is_reused_with_zero_usage(tmp_path) -> None:
    gms = _GMS()
    llm = CachedLLM(gms, tmp_path)

    first = llm.messages.parse(**_request())
    again = llm.messages.parse(**_request())

    assert gms.calls == 1 and llm.reused == 1
    assert first.usage.input_tokens == 4000
    assert (again.usage.input_tokens, again.usage.output_tokens) == (0, 0)
    assert again._request_id == "cached:req_gms"
    assert again.parsed_output == EMPTY


def test_changed_input_or_format_calls_gms(tmp_path) -> None:
    gms = _GMS()
    llm = CachedLLM(gms, tmp_path)

    llm.messages.parse(**_request())
    llm.messages.parse(**_request(content="바뀐 본문"))
    try:
        llm.messages.parse(**_request(output_format=LLMExtraction))
    except Exception:  # 가짜 GMS가 다른 형식을 돌려줘도 호출 수만 본다
        pass

    assert gms.calls == 3 and llm.reused == 0


def test_cut_output_is_not_recorded(tmp_path) -> None:
    gms = _GMS(stop_reason="max_tokens")
    llm = CachedLLM(gms, tmp_path)

    llm.messages.parse(**_request())
    llm.messages.parse(**_request())

    assert gms.calls == 2 and not list(tmp_path.iterdir())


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
