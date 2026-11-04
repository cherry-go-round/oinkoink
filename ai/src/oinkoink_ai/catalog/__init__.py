"""컬럼 카탈로그(S15P31A303-413). 추출·판정 엔진·BE가 같은 칼럼 목록을 읽는 기준 파일이다.

원본은 이 패키지의 `column_catalog.json` 하나다. BE 복사본은 `export.py`가 만든다.
"""

import json
from functools import lru_cache
from importlib.resources import files
from typing import Any

from oinkoink_ai.catalog.checks import list_catalog_problems
from oinkoink_ai.catalog.models import (
    AutoJudgment,
    CatalogColumn,
    Category,
    ColumnCatalog,
)

CATALOG_FILE_NAME = "column_catalog.json"


class InvalidCatalogError(ValueError):
    """카탈로그 파일에 참조·일관성 문제가 있다."""


def read_catalog_json() -> dict[str, Any]:
    """패키지 안 원본 파일을 JSON 그대로 읽는다(내보내기·비교용)."""
    text = files(__package__).joinpath(CATALOG_FILE_NAME).read_text(encoding="utf-8")
    return json.loads(text)


@lru_cache
def get_column_catalog() -> ColumnCatalog:
    """원본 카탈로그. 문제가 있으면 InvalidCatalogError. 한 번 읽으면 캐시한다."""
    catalog = ColumnCatalog.model_validate(read_catalog_json())
    problems = list_catalog_problems(catalog)
    if problems:
        raise InvalidCatalogError("\n".join(problems))
    return catalog


__all__ = [
    "CATALOG_FILE_NAME",
    "AutoJudgment",
    "CatalogColumn",
    "Category",
    "ColumnCatalog",
    "InvalidCatalogError",
    "get_column_catalog",
    "list_catalog_problems",
    "read_catalog_json",
]
