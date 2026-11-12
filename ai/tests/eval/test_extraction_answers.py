"""추출 체크리스트 정답(ai/eval/extraction) 형식 검사(545). 값이 맞는지는 사람이 원문과 대조한다."""

import json
from datetime import date
from pathlib import Path
from typing import Any

import pytest

from oinkoink_ai.evaluation.extraction_check import AMOUNT_UNITS, DEFAULT_ANSWERS_DIR
from oinkoink_ai.schema.codes import DateStatus, DocStage, ScheduleEvent

CASES_DIR = Path(__file__).parents[2] / "eval" / "cases"
ANSWER_PATHS = sorted(DEFAULT_ANSWERS_DIR.glob("*.json"))


def _load(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def test_every_product_has_an_answer() -> None:
    """평가셋 상품(폴더)마다 그 상품의 공고 1건 이상에 정답이 있다."""
    answered = {p.stem for p in ANSWER_PATHS}
    for folder in sorted(p for p in CASES_DIR.iterdir() if p.is_dir()):
        versions = {_load(p)["notice_version_id"] for p in folder.glob("*.json")}
        assert versions & answered, f"{folder.name}: 정답 없음"


@pytest.mark.parametrize("path", ANSWER_PATHS, ids=lambda p: p.stem)
def test_answer_format(path: Path) -> None:
    answer = _load(path)
    assert answer["notice_version_id"] == path.stem
    assert answer["title"]
    assert answer["status"] in ("DRAFT", "CONFIRMED")
    pages = answer["source"]["pages"]
    assert answer["source"]["file"] and pages > 0

    items = [*answer["schedules"], *answer["amounts"], *answer["documents"]]
    ids = [item["id"] for item in items]
    assert len(ids) == len(set(ids)), "id가 겹친다"
    for item in items:
        assert 1 <= item["page"] <= pages, item["id"]

    for item in answer["schedules"]:
        assert item["label"], item["id"]
        assert item["event"] in set(ScheduleEvent), item["id"]
        assert item["date_status"] in set(DateStatus), item["id"]
        if item["date_status"] == DateStatus.FIXED:
            # 「○일까지」처럼 한쪽만 있는 일정도 있다. 둘 다 있으면 순서가 맞아야 한다
            days = [date.fromisoformat(item[k]) for k in ("starts_at", "ends_at") if item[k]]
            assert days and days == sorted(days), item["id"]
        else:
            assert item["starts_at"] is None and item["ends_at"] is None, item["id"]
            assert item["note"], item["id"]

    for item in answer["amounts"]:
        assert item["label"] and item["raw"], item["id"]
        assert item["unit"] == AMOUNT_UNITS[item["kind"]], item["id"]
        if item["unit"] == "KRW":
            assert isinstance(item["value"], int) and item["value"] > 0, item["id"]
        else:
            assert isinstance(item["value"], int | float) and item["value"] > 0, item["id"]

    for item in answer["documents"]:
        assert item["name"].strip(), item["id"]
        assert item["stage"] in set(DocStage), item["id"]
        assert isinstance(item["aliases"], list), item["id"]
