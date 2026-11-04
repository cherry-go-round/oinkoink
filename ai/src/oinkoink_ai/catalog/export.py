"""BE 복사본을 만든다. BE 이미지는 `backend/`만 빌드하므로 카탈로그를 resources에 복사해 둔다.

원본(`column_catalog.json`)을 고친 뒤 다시 만든다: `uv run python -m oinkoink_ai.catalog.export`
`tests/catalog/test_column_catalog.py`가 커밋된 복사본과 원본이 다르면 실패한다.
"""

import json
from pathlib import Path

from oinkoink_ai.catalog import get_column_catalog, read_catalog_json

GENERATED_FROM = "ai/src/oinkoink_ai/catalog/column_catalog.json"
BACKEND_COPY_PATH = (
    Path(__file__).resolve().parents[4]
    / "backend"
    / "src"
    / "main"
    / "resources"
    / "catalog"
    / "column-catalog.json"
)


def dump_backend_copy() -> str:
    """BE 복사본 글자. 맨 앞에 원본 위치를 적어 직접 고치지 않게 한다."""
    get_column_catalog()  # 문제 있는 원본은 내보내지 않는다
    content = {"generated_from": GENERATED_FROM, **read_catalog_json()}
    return json.dumps(content, ensure_ascii=False, indent=2) + "\n"


def run() -> None:
    BACKEND_COPY_PATH.parent.mkdir(parents=True, exist_ok=True)
    BACKEND_COPY_PATH.write_text(dump_backend_copy(), encoding="utf-8", newline="\n")
    print(BACKEND_COPY_PATH)


if __name__ == "__main__":
    run()
