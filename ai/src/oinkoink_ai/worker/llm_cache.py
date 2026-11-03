"""GMS 응답 기록(230, 360). 같은 요청이면 GMS를 다시 부르지 않고 기록을 쓴다.

같은 요청 = 모델·지시문·입력·출력 형식·effort가 모두 같다. 지시문이나 묶음 본문이 바뀐 묶음만
다시 과금되므로, 지시를 고치고 공고를 다시 돌려도 바뀌지 않은 묶음은 0크레딧이다.
- 쓴 기록은 usage를 0으로 돌려준다(공고당 크레딧 상한·처리 기록에 실제로 쓴 크레딧만 남는다).
  request_id는 `cached:` + 원래 id다.
- 출력이 없거나(거절·길이 초과·형식 불통과) 오류인 응답은 기록하지 않는다.
- 서버 배치(serve)는 S3 `llm/`에, `run-local`은 Git에 올라가지 않는 `--store-dir/llm-cache/`에 둔다.
  배치가 멈춰 공고를 처음부터 다시 해도 끝난 묶음은 0크레딧이다(360).
- 저장소 오류로 공고가 실패하지 않는다. 읽기 실패·깨진 기록은 GMS 호출로 대체하고, 쓰기 실패는
  이미 과금한 응답을 그대로 돌려준다. 같은 키를 두 스레드가 써도 같은 요청의 출력이라 마지막 쓰기가
  남는다.
공개 공고문을 구조화한 출력이라 개인정보가 없다.
"""

from __future__ import annotations

import hashlib
import json
import logging
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from oinkoink_ai.core.errors import ExternalServiceError
from oinkoink_ai.store.object_store import ObjectNotFoundError, ObjectStore

logger = logging.getLogger(__name__)

SERVER_CACHE_PREFIX = "llm/"
LOCAL_CACHE_PREFIX = "llm-cache/"
_NO_OUTPUT = ("refusal", "max_tokens")


class CachedLLM:
    """`messages.parse`만 감싼다. 추출(`extract/rules.py`)이 쓰는 모양과 같다."""

    def __init__(self, llm: Any, store: ObjectStore, prefix: str):
        self._llm = llm
        self._store = store
        self._prefix = prefix
        self.messages = self
        self.reused = 0

    def parse(self, **kwargs: Any) -> Any:
        output_format = kwargs["output_format"]
        key = f"{self._prefix}{_build_key(kwargs)}.json"
        cached = self._read(key, output_format)
        if cached is not None:
            self.reused += 1
            return cached
        response = self._llm.messages.parse(**kwargs)
        parsed = getattr(response, "parsed_output", None)
        if parsed is not None and response.stop_reason not in _NO_OUTPUT:
            usage = response.usage
            record = {
                "model": kwargs["model"],
                "output_format": output_format.__name__,
                "stop_reason": response.stop_reason,
                "request_id": getattr(response, "_request_id", None),
                "usage": {"input_tokens": usage.input_tokens, "output_tokens": usage.output_tokens},
                "output": parsed.model_dump(mode="json"),
            }
            self._write(key, record)
        return response

    def _read(self, key: str, output_format: type) -> SimpleNamespace | None:
        """기록을 응답 모양으로. 없거나 못 읽으면 None(GMS를 부른다)."""
        try:
            record = json.loads(self._store.get_object(key))
            return SimpleNamespace(
                parsed_output=output_format.model_validate(record["output"]),
                stop_reason=record["stop_reason"],
                usage=SimpleNamespace(input_tokens=0, output_tokens=0),
                _request_id=f"cached:{record['request_id']}",
            )
        except ObjectNotFoundError:
            return None
        except (ExternalServiceError, OSError, ValueError, KeyError, TypeError) as error:
            # 출력 형식은 키에 이름만 들어가므로 칸이 바뀐 옛 기록도 여기로 온다(ValidationError)
            logger.warning("GMS 응답 기록 %s를 못 읽어 다시 부른다: %s", key, type(error).__name__)
            return None

    def _write(self, key: str, record: dict[str, Any]) -> None:
        body = json.dumps(record, ensure_ascii=False, indent=2).encode("utf-8")
        try:
            self._store.save_object(key, body, "application/json")
        except (ExternalServiceError, OSError) as error:
            logger.warning("GMS 응답 기록 %s를 못 남겼다: %s", key, type(error).__name__)


class RecordedLLM:
    """`run-local --replay DIR`: 앞 실행의 처리 기록(`runs/…/llm/{묶음}.json`)을 묶음 id로 돌려준다.

    GMS를 부르지 않는다(0크레딧). P2c·검증·P6b처럼 GMS 뒤의 코드를 고친 뒤 결과만 다시 만들 때
    쓴다. 지시나 입력(경로 목록 등)이 바뀌어도 기록을 그대로 쓰므로, LLM 출력은 그때 것이다.
    `live`로 지정한 묶음만 `fallback`(실제 GMS)을 부른다(230: SH 선정방식 묶음만 새로). 기록이
    없는 다른 묶음은 오류로 멈춘다(모르게 GMS를 부르지 않는다). 재추출이 기록보다 많으면
    마지막 시도를 다시 쓴다.
    """

    def __init__(
        self, records_dir: Path, *, live: frozenset[str] = frozenset(), fallback: Any = None
    ):
        self._records = {
            path.stem: json.loads(path.read_text(encoding="utf-8"))["attempts"]
            for path in records_dir.glob("*.json")
        }
        self._used: dict[str, int] = {}
        self._live = live
        self._fallback = fallback
        self.messages = self
        self.reused = 0

    def parse(self, **kwargs: Any) -> Any:
        content: str = kwargs["messages"][0]["content"]
        bundle_id = content.split(maxsplit=2)[1] if content.startswith("## ") else ""
        if bundle_id in self._live and self._fallback is not None:
            return self._fallback.messages.parse(**kwargs)
        attempts = self._records.get(bundle_id)
        if not attempts:
            raise KeyError(f"처리 기록에 묶음 {bundle_id!r}의 GMS 출력이 없다")
        n = self._used.get(bundle_id, 0)
        self._used[bundle_id] = n + 1
        attempt = attempts[min(n, len(attempts) - 1)]
        self.reused += 1
        output = attempt["output"]
        return SimpleNamespace(
            parsed_output=kwargs["output_format"].model_validate(output) if output else None,
            stop_reason=attempt["stop_reason"],
            usage=SimpleNamespace(input_tokens=0, output_tokens=0),
            _request_id=f"replay:{attempt['request_id']}",
        )


def _build_key(kwargs: dict[str, Any]) -> str:
    request = {
        "model": kwargs["model"],
        "system": kwargs["system"],
        "messages": kwargs["messages"],
        "output_config": kwargs.get("output_config"),
        "output_format": kwargs["output_format"].__name__,
        "max_tokens": kwargs.get("max_tokens"),
    }
    text = json.dumps(request, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
