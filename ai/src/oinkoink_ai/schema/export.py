"""ExtractionResult의 JSON Schema를 파일로 내보낸다.

BE(엔진 정답 JSON 182·231)와 지영님이 Python 없이 읽는 계약 파일이다.
모델을 고치면 다시 만든다: `uv run python -m oinkoink_ai.schema.export`
"""

import json
from pathlib import Path
from typing import Any

from oinkoink_ai.schema.models import SCHEMA_VERSION
from oinkoink_ai.schema.result import ExtractionResult

JSON_SCHEMA_DIR = Path(__file__).resolve().parents[3] / "schema"
JSON_SCHEMA_PATH = JSON_SCHEMA_DIR / f"extraction-result-{SCHEMA_VERSION}.schema.json"


def build_json_schema() -> dict[str, Any]:
    """JSON 키(별칭) 기준의 JSON Schema."""
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        **ExtractionResult.model_json_schema(by_alias=True),
    }


def dump_json_schema() -> str:
    """파일에 쓰는 글자. 커밋된 파일과 같은지 테스트가 이 값으로 비교한다."""
    return json.dumps(build_json_schema(), ensure_ascii=False, indent=2) + "\n"


def run() -> None:
    JSON_SCHEMA_DIR.mkdir(exist_ok=True)
    JSON_SCHEMA_PATH.write_text(dump_json_schema(), encoding="utf-8", newline="\n")
    print(JSON_SCHEMA_PATH)


if __name__ == "__main__":
    run()
