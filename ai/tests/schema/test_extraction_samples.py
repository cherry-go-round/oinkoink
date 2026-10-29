"""샘플 추출 JSON(S15P31A303-222)이 공고 규칙 추출 결과 데이터 스키마 ver1.5를 따르는지 검사한다.

필수 필드·값 목록(4.2)·조건식 문법(4.4)은 스키마 모델(ExtractionResult, S15P31A303-152)이 검사한다.
여기 남은 객체 간 참조·natural_key 중복·숫자 원문 대조(4.6)는 검증 모듈(S15P31A303-227)로 옮긴다.
"""

import json
import re
from pathlib import Path

import pytest

from oinkoink_ai.schema import ExtractionResult

SAMPLE_DIR = Path(__file__).parents[1] / "fixtures" / "extraction_samples"
SAMPLE_PATHS = sorted(SAMPLE_DIR.glob("*.json"))
# 조건식 안에서 다른 객체를 가리키는 키 → 그 객체
EXPR_REF_KINDS = {
    "scope": "household_scope",
    "lookup": "lookup_table",
    "doc_state": "doc_requirement",
}
EXPR_FIELDS = ("condition", "exception", "applies_if", "type_condition", "points_condition")

NUMBER = re.compile(
    r"(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(억|만\s*원|만원|천원|백만원|만|%|퍼센트)?"
)


def load_sample(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def list_numbers_in_text(text: str) -> set[float]:
    """원문 숫자를 단위 환산 후보까지 넣어 모은다(천원·만원·백만원·억·% 표기)."""
    values: set[float] = set()
    for m in NUMBER.finditer(text):
        n = float(m.group(1).replace(",", ""))
        unit = (m.group(2) or "").replace(" ", "")
        values.update(
            {n, n * 1000, n * 10000}
        )  # 표 머리의 (천원)·(만원)은 숫자 옆에 없으므로 같이 허용
        if unit == "백만원":
            values.add(n * 1_000_000)
        if unit == "억":
            values.add(n * 100_000_000)
    return values


def list_consts(node: object) -> list[float]:
    if isinstance(node, dict):
        found = []
        if (
            "const" in node
            and isinstance(node["const"], (int, float))
            and not isinstance(node["const"], bool)
        ):
            found.append(node["const"])
        for v in node.values():
            found += list_consts(v)
        return found
    if isinstance(node, list):
        return [c for v in node for c in list_consts(v)]
    return []


@pytest.fixture(params=SAMPLE_PATHS, ids=[p.stem for p in SAMPLE_PATHS])
def sample(request: pytest.FixtureRequest) -> dict:
    return load_sample(request.param)


def test_samples_exist() -> None:
    assert {p.name for p in SAMPLE_PATHS} == {
        "jeju-youth-purchase.json",
        "happy-housing.json",
        "guri-namyangju-happy-housing.json",
        "youth-jeonse.json",
    }


def list_expr_refs(node: object) -> list[tuple[str, str]]:
    """조건식이 가리키는 (객체 이름, id) 목록. 세대원 조건·표 조회 키 안까지 본다."""
    if isinstance(node, dict):
        found = [(EXPR_REF_KINDS[k], v) for k, v in node.items() if k in EXPR_REF_KINDS]
        for v in node.values():
            found += list_expr_refs(v)
        return found
    if isinstance(node, list):
        return [ref for v in node for ref in list_expr_refs(v)]
    return []


def test_sample_passes_schema_model(sample: dict) -> None:
    model = ExtractionResult.model_validate(sample)

    assert model.model_dump(mode="json", exclude_unset=True) == sample


def test_sample_rows_belong_to_notice_version(sample: dict) -> None:
    nv = sample["notice_version"][0]["notice_version_id"]
    for kind, rows in sample.items():
        for row in rows:
            if kind not in ("clause", "selection_method", "notice_version"):
                assert row["notice_version_id"] == nv, (kind, row)


def test_sample_values_match_status(sample: dict) -> None:
    for item in sample.get("schedule_item", []):
        if item["date_status"] == "FIXED":
            assert item.get("starts_at"), item["schedule_item_id"]
    for rc in sample.get("rent_condition", []):
        if rc["value_status"] == "PRESENT":
            assert rc.get("deposit") or rc.get("monthly_rent"), rc["rent_condition_id"]


def test_sample_references_resolve(sample: dict) -> None:
    ids = {kind: {row[f"{kind}_id"] for row in rows} for kind, rows in sample.items()}
    for c in sample["clause"]:
        assert c["document_id"] in ids["document"], c["clause_id"]
    for kind, rows in sample.items():
        for row in rows:
            for cid in row.get("evidence_clause_ids", []):
                assert cid in ids["clause"], (kind, cid)
            for ref_kind in ("apply_track", "recruit_group", "recruit_unit", "household_scope"):
                ref = row.get(f"{ref_kind}_id")
                if ref and kind != ref_kind:
                    assert ref in ids.get(ref_kind, set()), (kind, ref)
            for field in EXPR_FIELDS:
                for ref_kind, ref in list_expr_refs(row.get(field)):
                    assert ref in ids.get(ref_kind, set()), (kind, field, ref)
            for member in row.get("members", []):
                for ref_kind, ref in list_expr_refs(member.get("condition")):
                    assert ref in ids.get(ref_kind, set()), (kind, "members", ref)
            for rid in row.get("supports_rule_ids", []):
                assert rid in ids["rule"], (kind, rid)
    for t in sample.get("lookup_table", []):
        assert set(t["source_clause_ids"]) <= ids["clause"], t["lookup_table_id"]


def test_sample_natural_keys_are_unique(sample: dict) -> None:
    for kind, rows in sample.items():
        keys = [
            row["natural_key"]
            for row in rows
            if "natural_key" in row and not row.get("conflict_group")
        ]
        assert len(keys) == len(set(keys)), (kind, sorted(k for k in keys if keys.count(k) > 1))


def test_sample_numbers_appear_in_evidence(sample: dict) -> None:
    texts = {c["clause_id"]: c["text"] for c in sample["clause"]}
    missing = []
    for r in sample.get("rule", []):
        numbers = set().union(*(list_numbers_in_text(texts[c]) for c in r["evidence_clause_ids"]))
        for value in list_consts(r.get("condition")):
            if value not in numbers and value not in (0, 1, 2, 3):  # 0~3 은 순위·플래그로 흔해 뺀다
                missing.append((r["rule_id"], value))
    for t in sample.get("lookup_table", []):
        numbers = set().union(*(list_numbers_in_text(texts[c]) for c in t["source_clause_ids"]))
        missing += [(t["lookup_table_id"], v) for v in t["cells"].values() if v not in numbers]
    assert not missing, missing


def test_jeju_sample_covers_ticket_acceptance() -> None:
    jeju = load_sample(SAMPLE_DIR / "jeju-youth-purchase.json")
    routes = jeju["apply_track"]
    assert [r["applicant_type"] for r in routes] == ["YOUTH"]
    ranks = {
        r["scope_unit"]["value"]
        for r in jeju["rule"]
        if r.get("scope_unit", {}).get("kind") == "RANK" and r["effect"]["kind"] == "ASSIGN_RANK"
    }
    assert ranks == {1, 2, 3}
    targets = {r["natural_key"].rsplit("|", 1)[1] for r in jeju["rule"]}
    assert "INCOME_ASSET" in targets
    assert all(r.get("base_date") for r in jeju["rule"])
    # 스키마 4.5 예시와 같은 조건
    rank2 = next(r for r in jeju["rule"] if r["rule_id"] == "R-M08-09")
    assert sorted(list_consts(rank2["condition"])) == [45420000, 345000000]
