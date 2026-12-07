"""추출 모델 비교(546 2부). 같은 지시문·같은 파싱으로 추출 모델만 GPT·Gemini로 바꿔 다시 추출한다.

추출 호출(`extract/rules.py` `_Caller`)은 Anthropic SDK의 `messages.parse(...)` 모양을 쓴다.
여기 어댑터는 같은 모양을 받아 GMS의 OpenAI 호환 주소·Gemini `generateContent`로 부르고,
`stop_reason`·`parsed_output`(같은 pydantic 출력 모델로 검증)·`usage`를 돌려준다.
운영 배치(`core/llm.py`)는 그대로다.

서버에서 공개 차수 + S3 원본·파싱 기록으로 파이프라인을 다시 돌고(`reextract.rerun_notice`),
결과를 파일로만 남긴다. DB·S3에는 쓰지 않는다(`ReadOnlyStore`, 읽기 전용 연결).
Upstage는 부르지 않는다.

    python -m oinkoink_ai.evaluation.extract_compare --model gpt-5.6-sol --out /work/out \\
        --ids NV-282-LH02-1 [--credit-limit 8000]

- 결과: `<out>/<모델>/<공고 버전>/extraction-result.json`, `report.json`(묶음별 호출·크레딧·시간)
- 응답은 `<out>/<모델>/cache/`에 남겨, 다시 돌리면 같은 요청을 부르지 않는다.
- HTTP 오류는 다시 보내지 않고(중복 과금 방지) 그 공고를 실패로 남긴다. 출력 형식 불통과는
  추출이 지금처럼 재추출 1회로 다룬다.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from typing import Any

logger = logging.getLogger(__name__)

type Post = Callable[[str, dict[str, Any], dict[str, str]], tuple[int, dict[str, Any]]]

_OPENAI_STOP = {"stop": "end_turn", "length": "max_tokens", "content_filter": "refusal"}
_GEMINI_STOP = {"STOP": "end_turn", "MAX_TOKENS": "max_tokens", "SAFETY": "refusal"}


class GMSError(RuntimeError):
    """GMS HTTP 오류. 추출 재시도(`_Caller`)가 잡지 않아 다시 보내지 않는다."""


def post_json(
    url: str, body: dict[str, Any], headers: dict[str, str], timeout: float = 900.0
) -> tuple[int, dict[str, Any]]:  # pragma: no cover - 네트워크
    request = urllib.request.Request(
        url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        text = error.read().decode("utf-8", "replace")[:500]
        return error.code, {"message": text}


def _response(stop_reason: str, parsed: Any, input_tokens: int, output_tokens: int) -> Any:
    usage = SimpleNamespace(
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cache_creation_input_tokens=0,
        cache_read_input_tokens=0,
    )
    return SimpleNamespace(
        stop_reason=stop_reason, parsed_output=parsed, usage=usage, _request_id=None
    )


def _parse_text(output_format: type, text: str, stop_reason: str) -> Any:
    """잘렸으면 None(추출이 출력 없음으로 센다). 아니면 출력 모델로 검증한다(불통과는 예외)."""
    if stop_reason in ("max_tokens", "refusal"):
        return None
    return output_format.model_validate_json(text)


class GMSOpenAILLM:
    """GMS OpenAI 호환 chat completions(JSON Schema 출력)."""

    def __init__(self, base_url: str, api_key: str, *, post: Post | None = None):
        self._url = base_url.rstrip("/") + "/api.openai.com/v1/chat/completions"
        self._key = api_key
        self._post = post or post_json
        self.messages = self

    def parse(self, **kwargs: Any) -> Any:
        output_format = kwargs["output_format"]
        body = {
            "model": kwargs["model"],
            "max_completion_tokens": kwargs["max_tokens"],
            "messages": [
                {"role": "developer", "content": kwargs["system"]},
                *kwargs["messages"],
            ],
            "response_format": {
                "type": "json_schema",
                "json_schema": {
                    "name": output_format.__name__,
                    "strict": False,
                    "schema": output_format.model_json_schema(),
                },
            },
        }
        status, data = self._post(
            self._url,
            body,
            {"Content-Type": "application/json", "Authorization": f"Bearer {self._key}"},
        )
        if status != 200:
            raise GMSError(f"HTTP {status}: {str(data)[:300]}")
        choice = data["choices"][0]
        stop = _OPENAI_STOP.get(choice.get("finish_reason"), choice.get("finish_reason"))
        usage = data.get("usage") or {}
        parsed = _parse_text(output_format, choice["message"].get("content") or "", stop)
        return _response(
            stop, parsed, usage.get("prompt_tokens") or 0, usage.get("completion_tokens") or 0
        )


class GMSGeminiLLM:
    """GMS Gemini generateContent(JSON Schema 출력). 출력 토큰은 답 + 생각."""

    def __init__(self, base_url: str, api_key: str, *, post: Post | None = None):
        self._root = base_url.rstrip("/") + "/generativelanguage.googleapis.com/v1beta/models"
        self._key = api_key
        self._post = post or post_json
        self.messages = self

    def parse(self, **kwargs: Any) -> Any:
        output_format = kwargs["output_format"]
        body = {
            "systemInstruction": {"parts": [{"text": kwargs["system"]}]},
            "contents": [
                {"role": "user", "parts": [{"text": m["content"]}]} for m in kwargs["messages"]
            ],
            "generationConfig": {
                "maxOutputTokens": kwargs["max_tokens"],
                "responseMimeType": "application/json",
                "responseJsonSchema": output_format.model_json_schema(),
            },
        }
        url = f"{self._root}/{kwargs['model']}:generateContent?key={self._key}"
        status, data = self._post(url, body, {"Content-Type": "application/json"})
        if status != 200:
            raise GMSError(f"HTTP {status}: {str(data)[:300]}".replace(self._key, "***"))
        candidate = (data.get("candidates") or [{}])[0]
        stop = _GEMINI_STOP.get(candidate.get("finishReason"), candidate.get("finishReason"))
        meta = data.get("usageMetadata") or {}
        output_tokens = (meta.get("candidatesTokenCount") or 0) + (
            meta.get("thoughtsTokenCount") or 0
        )
        text = "".join(p.get("text", "") for p in (candidate.get("content") or {}).get("parts", []))
        parsed = _parse_text(output_format, text, stop)
        return _response(stop, parsed, meta.get("promptTokenCount") or 0, output_tokens)


class FileCachedLLM:
    """응답을 폴더에 남기고 같은 요청이면 다시 쓴다(실험을 이어 돌릴 때 중복 과금을 막는다)."""

    def __init__(self, llm: Any, cache_dir: Path):
        self._llm = llm
        self._dir = cache_dir
        self.messages = self
        self.reused = 0

    def parse(self, **kwargs: Any) -> Any:
        output_format = kwargs["output_format"]
        key = hashlib.sha256(
            json.dumps(
                [kwargs["model"], kwargs["system"], kwargs["messages"], output_format.__name__],
                ensure_ascii=False,
            ).encode()
        ).hexdigest()
        path = self._dir / f"{key}.json"
        if path.exists():
            record = json.loads(path.read_text(encoding="utf-8"))
            self.reused += 1
            parsed = output_format.model_validate(record["output"])
            return _response(
                record["stop_reason"], parsed, record["input_tokens"], record["output_tokens"]
            )
        response = self._llm.messages.parse(**kwargs)
        if response.parsed_output is not None:
            self._dir.mkdir(parents=True, exist_ok=True)
            record = {
                "stop_reason": response.stop_reason,
                "input_tokens": response.usage.input_tokens,
                "output_tokens": response.usage.output_tokens,
                "output": response.parsed_output.model_dump(mode="json"),
            }
            path.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        return response


def main(argv: list[str] | None = None) -> int:  # pragma: no cover - 서버 실행
    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection
    from oinkoink_ai.store.notice_store import get_extraction_result
    from oinkoink_ai.store.object_store import S3ObjectStore
    from oinkoink_ai.worker.pipeline import ReadOnlyStore
    from oinkoink_ai.worker.reextract import rerun_notice
    from oinkoink_ai.worker.reextract_commands import build_rerun_deps

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--model", required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--ids", nargs="+", required=True)
    parser.add_argument("--credit-limit", type=int, help="공고당 크레딧 상한(없으면 쪽수 기준)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    settings = get_settings()
    if settings.gms_api_key is None:
        logger.error("GMS_API_KEY가 없다")
        return 1
    base_url = (settings.gms_base_url or "").strip()
    if not base_url:
        logger.error("GMS_BASE_URL이 없다")
        return 1
    key = settings.gms_api_key.get_secret_value()
    adapter = GMSGeminiLLM if args.model.startswith("gemini") else GMSOpenAILLM
    model_dir = args.out / args.model
    llm = FileCachedLLM(adapter(base_url, key), model_dir / "cache")
    store = ReadOnlyStore(S3ObjectStore(settings))
    failed = 0
    for version_id in args.ids:
        with open_connection(settings) as conn:
            conn.read_only = True
            public = get_extraction_result(conn, version_id)
        pages = sum(d.page_count or 0 for d in public.document)
        limit = args.credit_limit or 2000 + 500 * pages
        deps = replace(
            build_rerun_deps(store, settings, llm, public, credit_limit=limit), model=args.model
        )
        started = time.monotonic()
        try:
            result, report = rerun_notice(
                public, deps, rule_revision=public.notice_version[0].rule_revision
            )
        except Exception as error:  # 공고 하나의 실패를 남기고 다음 공고를 본다
            logger.error("%s %s 실패: %s: %s", args.model, version_id, type(error).__name__, error)
            failed += 1
            continue
        out = model_dir / version_id
        out.mkdir(parents=True, exist_ok=True)
        (out / "extraction-result.json").write_text(
            result.model_dump_json(by_alias=True), encoding="utf-8"
        )
        report["elapsed_seconds"] = round(time.monotonic() - started, 1)
        (out / "report.json").write_text(
            json.dumps(report, ensure_ascii=False, default=str), encoding="utf-8"
        )
        logger.info(
            "%s %s: %s, 규칙 %d, %.1f초, 재사용 %d",
            args.model,
            version_id,
            result.notice_version[0].processing_status,
            len(result.rule),
            report["elapsed_seconds"],
            llm.reused,
        )
    return 1 if failed else 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
