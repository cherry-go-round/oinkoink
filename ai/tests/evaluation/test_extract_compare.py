"""추출 모델 비교(546 2부). 가짜 HTTP로 어댑터가 `messages.parse` 모양을 지키는지 본다."""

import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import BaseModel, ValidationError

from oinkoink_ai.evaluation.extract_compare import (
    FileCachedLLM,
    GMSError,
    GMSGeminiLLM,
    GMSOpenAILLM,
)
from oinkoink_ai.extract.rules import estimate_credits


class Out(BaseModel):
    rules: list[str]


class FakePost:
    def __init__(self, status: int, body: dict[str, Any]):
        self.status = status
        self.body = body
        self.sent: list[tuple[str, dict[str, Any]]] = []

    def __call__(self, url: str, body: dict[str, Any], headers: dict[str, str]):
        self.sent.append((url, body))
        return self.status, self.body


def _parse(llm: Any) -> Any:
    return llm.messages.parse(
        model="m",
        max_tokens=32000,
        system="지시",
        messages=[{"role": "user", "content": "묶음"}],
        output_config={"effort": "medium"},
        output_format=Out,
    )


def _openai(content: str, finish: str = "stop") -> dict[str, Any]:
    return {
        "choices": [{"message": {"content": content}, "finish_reason": finish}],
        "usage": {"prompt_tokens": 100, "completion_tokens": 20},
    }


def _gemini(text: str, finish: str = "STOP") -> dict[str, Any]:
    return {
        "candidates": [{"content": {"parts": [{"text": text}]}, "finishReason": finish}],
        "usageMetadata": {
            "promptTokenCount": 100,
            "candidatesTokenCount": 15,
            "thoughtsTokenCount": 5,
        },
    }


def test_openai_adapter_returns_parsed_output_and_usage() -> None:
    post = FakePost(200, _openai('{"rules": ["R1"]}'))
    response = _parse(GMSOpenAILLM("https://gms/x", "k", post=post))

    assert response.parsed_output == Out(rules=["R1"]) and response.stop_reason == "end_turn"
    assert (response.usage.input_tokens, response.usage.output_tokens) == (100, 20)
    url, body = post.sent[0]
    assert url == "https://gms/x/api.openai.com/v1/chat/completions"
    assert body["messages"][0] == {"role": "developer", "content": "지시"}
    assert body["response_format"]["json_schema"]["schema"] == Out.model_json_schema()
    assert body["max_completion_tokens"] == 32000


def test_gemini_adapter_counts_thoughts_and_maps_stop() -> None:
    post = FakePost(200, _gemini('{"rules": []}', "MAX_TOKENS"))
    response = _parse(GMSGeminiLLM("https://gms/x", "k", post=post))

    assert response.stop_reason == "max_tokens" and response.usage.output_tokens == 20
    url, body = post.sent[0]
    assert url.startswith("https://gms/x/generativelanguage.googleapis.com/v1beta/models/m:")
    assert body["systemInstruction"] == {"parts": [{"text": "지시"}]}
    assert body["generationConfig"]["maxOutputTokens"] == 32000


def test_invalid_output_raises_validation_error_like_sdk() -> None:
    post = FakePost(200, _openai('{"rules": [1, 2'))
    with pytest.raises((ValidationError, json.JSONDecodeError, ValueError)):
        _parse(GMSOpenAILLM("https://gms/x", "k", post=post))


def test_http_error_is_not_retried_by_extractor() -> None:
    post = FakePost(400, {"message": "bad"})
    with pytest.raises(GMSError, match="400"):
        _parse(GMSOpenAILLM("https://gms/x", "k", post=post))


def test_file_cache_reuses_same_request(tmp_path: Path) -> None:
    post = FakePost(200, _openai('{"rules": ["R1"]}'))
    cached = FileCachedLLM(GMSOpenAILLM("https://gms/x", "k", post=post), tmp_path)

    first, second = _parse(cached), _parse(cached)

    assert len(post.sent) == 1 and cached.reused == 1
    assert second.parsed_output == first.parsed_output and second.usage.input_tokens == 100


def test_credit_rates_for_compared_models() -> None:
    assert estimate_credits("gpt-5.6-sol", 1000, 1000) == estimate_credits(
        "claude-sonnet-5-5", 1000, 1000
    )
    assert estimate_credits("gemini-2.5-pro", 1000, 1000) == 90
