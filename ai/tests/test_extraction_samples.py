"""샘플 추출 JSON(S15P31A303-222)이 공고 규칙 추출 결과 데이터 스키마 ver1.1을 따르는지 검사한다.

정식 Pydantic 모델(S15P31A303-152)이 나오기 전까지 쓰는 최소 검사다.
모델이 나오면 모델 검사로 바꾼다.
검사 범위: 필수 필드, 값 목록(4.2), 조건식 문법(4.4), 객체 간 참조,
숫자가 근거 조항 원문에 있음(4.6).
"""

import json
import re
from pathlib import Path

import pytest

SAMPLE_DIR = Path(__file__).parent / "fixtures" / "extraction_samples"
SAMPLE_PATHS = sorted(SAMPLE_DIR.glob("*.json"))

REQUIRED = {
    "notice_version": [
        "notice_version_id",
        "notice_id",
        "version_no",
        "is_current",
        "agency",
        "source_notice_ids",
        "source_post_key",
        "post_status",
        "grouping_basis",
        "title",
        "supply_frame",
        "legal_type",
        "product_key",
        "notice_date",
        "notice_date_certainty",
        "collect_status",
        "processing_status",
        "is_revision",
        "schema_version",
        "rule_revision",
    ],
    "document": [
        "document_id",
        "notice_version_id",
        "document_kind",
        "file_format",
        "source_label",
        "source_url",
        "s3_key",
        "content_hash",
        "collected_at",
    ],
    "clause": [
        "clause_id",
        "document_id",
        "locator_kind",
        "text",
        "section_path",
        "clause_kind",
        "topic",
        "text_hash",
    ],
    "application_route": [
        "application_route_id",
        "notice_version_id",
        "applicant_type",
        "supply_category",
        "criteria_group",
        "apply_unit",
        "source_label",
        "natural_key",
    ],
    "recruitment_unit": [
        "recruitment_unit_id",
        "notice_version_id",
        "unit_kind",
        "name",
        "criteria_group",
        "natural_key",
    ],
    "supply_quota": [
        "supply_quota_id",
        "notice_version_id",
        "housing_type",
        "application_route_id",
        "units",
        "evidence_clause_ids",
        "natural_key",
    ],
    "rule": [
        "rule_id",
        "notice_version_id",
        "evidence_clause_ids",
        "stage",
        "subject_label",
        "base_date",
        "effect",
        "grade",
        "method",
        "certainty",
        "fact_source",
        "validation_status",
        "source_label",
        "natural_key",
    ],
    "selection_method": [
        "selection_method_id",
        "application_route_id",
        "steps",
        "evidence_clause_ids",
    ],
    "household_scope": [
        "household_scope_id",
        "notice_version_id",
        "item",
        "members",
        "source_label",
        "evidence_clause_ids",
    ],
    "lookup_table": [
        "lookup_table_id",
        "notice_version_id",
        "table_kind",
        "source_clause_id",
        "axes",
        "cells",
        "origin",
        "source_label",
        "natural_key",
    ],
    "rent_condition": [
        "rent_condition_id",
        "notice_version_id",
        "attach_kind",
        "applies_if_key",
        "rent_structure",
        "value_status",
        "amount_basis_date",
        "evidence_clause_ids",
        "natural_key",
    ],
    "conversion_rule": [
        "conversion_rule_id",
        "notice_version_id",
        "applies_to",
        "applies_if_key",
        "direction",
        "rounding",
        "evidence_clause_ids",
        "natural_key",
    ],
    "document_requirement": [
        "document_requirement_id",
        "notice_version_id",
        "name",
        "source_label",
        "doc_stage",
        "acquire_types",
        "method",
        "evidence_clause_ids",
        "natural_key",
    ],
    "schedule_item": [
        "schedule_item_id",
        "notice_version_id",
        "event",
        "applies_if_key",
        "date_status",
        "source_label",
        "evidence_clause_ids",
        "natural_key",
    ],
}

ENUMS = {
    ("notice_version", "agency"): {"LH", "SH", "GH"},
    ("notice_version", "supply_frame"): {"construction", "per_unit", "search", "unclassified"},
    ("notice_version", "legal_type"): {
        "permanent",
        "national",
        "happy",
        "integrated",
        "long_jeonse",
        "sale_conversion",
        "purchase",
        "jeonse_lease",
        "public_supported_private",
        "local_program",
        "legacy_public",
        "unmapped",
    },
    ("notice_version", "notice_date_certainty"): {"confirmed", "needs_review"},
    ("notice_version", "collect_status"): {"complete", "attachment_missing", "detail_failed"},
    ("notice_version", "processing_status"): {"complete", "partially_unresolved", "failed"},
    ("notice_version", "post_status"): {"active", "superseded", "cancelled"},
    ("notice_version", "grouping_basis"): {"source_link", "title_keyword", "same_post", "none"},
    ("document", "document_kind"): {
        "notice",
        "appendix",
        "qna",
        "change_note",
        "house_list",
        "form",
        "other",
    },
    ("document", "file_format"): {"pdf", "hwp", "hwpx", "xlsx", "zip", "other"},
    ("clause", "locator_kind"): {"pdf_block", "sheet_row"},
    ("clause", "clause_kind"): {"condition", "data", "guide"},
    ("application_route", "supply_category"): {"priority", "general", "vulnerable", "other"},
    ("application_route", "apply_unit"): {"housing_type", "recruitment_unit", "house", "none"},
    ("recruitment_unit", "unit_kind"): {"complex", "house_group", "region"},
    ("rule", "stage"): {
        "apply",
        "verify",
        "select",
        "contract",
        "move_in",
        "search",
        "renew",
        "sale_conversion",
    },
    ("rule", "grade"): {"required", "auxiliary"},
    ("rule", "method"): {"engine", "self_check", "unsupported"},
    ("rule", "certainty"): {"confirmed", "needs_review"},
    ("rule", "fact_source"): {"user_input", "public_record"},
    ("rule", "validation_status"): {"passed", "unresolved"},
    ("selection_method", "rank_mode"): {"fact", "applicant_choice"},
    ("household_scope", "item"): {"income", "asset", "housing", "common"},
    ("lookup_table", "origin"): {"in_notice", "external"},
    ("rent_condition", "attach_kind"): {"housing_type", "house", "recruitment_unit", "notice"},
    ("rent_condition", "rent_structure"): {
        "deposit_monthly",
        "jeonse",
        "installment",
        "support_limit",
    },
    ("rent_condition", "value_status"): {
        "present",
        "not_applicable",
        "not_stated",
        "individual_notice",
        "unverified",
    },
    ("conversion_rule", "direction"): {"deposit_increase", "deposit_decrease"},
    ("document_requirement", "doc_stage"): {"apply", "review", "contract", "after_housing"},
    ("document_requirement", "requirement_group"): {
        "common",
        "eligibility",
        "extra",
        "post_selection",
    },
    ("document_requirement", "issue_anchor"): {"notice_date", "apply_date", "submit_date"},
    ("document_requirement", "method"): {"engine", "self_check", "unsupported"},
    ("schedule_item", "event"): {
        "notice",
        "apply",
        "doc_target_announce",
        "doc_submit",
        "winner_announce",
        "contract",
        "other",
    },
    ("schedule_item", "date_status"): {"fixed", "tbd", "individual_notice"},
}
EFFECT_KINDS = {
    "eligible",
    "cannot_apply",
    "void",
    "assign_rank",
    "add_points",
    "subtract_points",
    "not_selectable",
    "lose_status",
    "other",
}
ACQUIRE_TYPES = {"notice_form", "post_form", "external_issue", "mymy", "online_sign", "self"}
CMP_OPS = {"==", "!=", "<", "<=", ">", ">="}
OPERAND_KEYS = {
    "user",
    "member",
    "agg",
    "derived",
    "lookup",
    "const",
    "notice",
    "unit_attr",
    "date_diff",
    "points_selected",
    "doc_state",
}
UNITS = {"KRW", "KRW/month", "percent", "years", "months", "days"}
NUMBER = re.compile(
    r"(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(억|만\s*원|만원|천원|백만원|만|%|퍼센트)?"
)


def load_sample(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_condition(node: object, keys: dict[str, set[str]], where: str = "root") -> list[str]:
    """조건식(59 4.4)의 문법과 세대범위·값참조표·서류요건 참조를 검사한다. -> 문제 목록."""
    problems: list[str] = []

    def check_operand(o: object, at: str) -> None:
        if not isinstance(o, dict):
            problems.append(f"{at}: 피연산자가 객체가 아님")
            return
        found = set(o) & OPERAND_KEYS
        if not found or (len(found) > 1 and found != {"agg", "member"}):
            problems.append(f"{at}: 피연산자 형태가 아님 {sorted(o)}")
            return
        if "const" in o and "unit" in o:
            if o["unit"] not in UNITS:
                problems.append(f"{at}: unit 값 {o['unit']}")
            if isinstance(o["const"], bool) or not isinstance(o["const"], (int, float)):
                problems.append(f"{at}: 숫자가 아닌 const 에 unit")
        if "agg" in o:
            if o["agg"] not in ("sum", "max", "min"):
                problems.append(f"{at}: agg 값 {o['agg']}")
            if o.get("scope") not in keys["household_scope"]:
                problems.append(f"{at}: 없는 세대범위 {o.get('scope')}")
        if "derived" in o and o.get("scope") not in keys["household_scope"]:
            problems.append(f"{at}: 없는 세대범위 {o.get('scope')}")
        if "lookup" in o:
            if o["lookup"] not in keys["lookup_table"]:
                problems.append(f"{at}: 없는 값참조표 {o['lookup']}")
            for name, v in (o.get("key") or {}).items():
                check_operand(v, f"{at}.key.{name}")
        if "date_diff" in o:
            dd = o["date_diff"]
            check_operand(dd.get("from"), at + ".from")
            check_operand(dd.get("to"), at + ".to")
            if dd.get("unit") not in ("years", "months", "days"):
                problems.append(f"{at}: date_diff unit {dd.get('unit')}")
        if "doc_state" in o and o["doc_state"] not in keys["document_requirement"]:
            problems.append(f"{at}: 없는 서류요건 {o['doc_state']}")

    def check_node(n: object, at: str) -> None:
        if not isinstance(n, dict):
            problems.append(f"{at}: 노드가 객체가 아님")
            return
        if "all" in n or "any" in n:
            children = n.get("all", n.get("any"))
            if not isinstance(children, list) or not children:
                problems.append(f"{at}: all·any 가 빈 목록")
                return
            for i, child in enumerate(children):
                check_node(child, f"{at}.{i}")
        elif "not" in n:
            check_node(n["not"], at + ".not")
        elif "cmp" in n:
            if n["cmp"] not in CMP_OPS:
                problems.append(f"{at}: cmp 값 {n['cmp']}")
            check_operand(n.get("left"), at + ".left")
            check_operand(n.get("right"), at + ".right")
        elif "between" in n:
            for k in ("between", "min", "max"):
                check_operand(n.get(k), f"{at}.{k}")
        elif "in" in n:
            check_operand(n.get("in"), at + ".in")
            if not isinstance(n.get("set"), list) or not n["set"]:
                problems.append(f"{at}: set 이 빈 목록")
        elif "quantify" in n:
            if n["quantify"] not in ("all", "any"):
                problems.append(f"{at}: quantify 값 {n['quantify']}")
            if n.get("scope") not in keys["household_scope"]:
                problems.append(f"{at}: 없는 세대범위 {n.get('scope')}")
            check_node(n.get("where"), at + ".where")
        else:
            problems.append(f"{at}: 문법에 없는 노드 {sorted(n)[:3]}")

    check_node(node, where)
    return problems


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
        "youth-jeonse.json",
    }


def test_sample_has_known_objects_and_one_notice_version(sample: dict) -> None:
    assert set(sample) <= set(REQUIRED)
    assert len(sample["notice_version"]) == 1
    nv = sample["notice_version"][0]["notice_version_id"]
    for kind, rows in sample.items():
        for row in rows:
            if kind not in ("clause", "selection_method", "notice_version"):
                assert row["notice_version_id"] == nv, (kind, row)


def test_sample_has_required_fields_and_enum_values(sample: dict) -> None:
    for kind, rows in sample.items():
        for row in rows:
            missing = [f for f in REQUIRED[kind] if f not in row]
            assert not missing, (kind, row.get(f"{kind}_id"), missing)
            for (enum_kind, field), allowed in ENUMS.items():
                if enum_kind == kind and field in row:
                    assert row[field] in allowed, (kind, field, row[field])
    for r in sample.get("rule", []):
        assert r["effect"]["kind"] in EFFECT_KINDS, r["rule_id"]
        if r["method"] == "self_check":
            assert r.get("self_check_question"), r["rule_id"]
            assert "condition" not in r, r["rule_id"]
        else:
            assert "condition" in r, r["rule_id"]
    for d in sample.get("document_requirement", []):
        assert set(d["acquire_types"]) <= ACQUIRE_TYPES, d["document_requirement_id"]
    for item in sample.get("schedule_item", []):
        if item["date_status"] == "fixed":
            assert item.get("starts_at"), item["schedule_item_id"]
    for rc in sample.get("rent_condition", []):
        if rc["value_status"] == "present":
            assert rc.get("deposit") or rc.get("monthly_rent"), rc["rent_condition_id"]


def test_sample_conditions_follow_grammar(sample: dict) -> None:
    keys = {
        "household_scope": {h["household_scope_id"] for h in sample.get("household_scope", [])},
        "lookup_table": {t["lookup_table_id"] for t in sample.get("lookup_table", [])},
        "document_requirement": {
            d["document_requirement_id"] for d in sample.get("document_requirement", [])
        },
    }
    problems = []
    for r in sample.get("rule", []):
        if "condition" in r:
            problems += [f"{r['rule_id']} {p}" for p in validate_condition(r["condition"], keys)]
    for d in sample.get("document_requirement", []):
        for field in ("condition", "exception"):
            if field in d:
                problems += [
                    f"{d['document_requirement_id']} {p}"
                    for p in validate_condition(d[field], keys)
                ]
    for h in sample.get("household_scope", []):
        for m in h["members"]:
            if m.get("condition") is not None:
                problems += [
                    f"{h['household_scope_id']} {p}"
                    for p in validate_condition(m["condition"], keys)
                ]
    assert not problems, problems


def test_sample_references_resolve(sample: dict) -> None:
    ids = {kind: {row[f"{kind}_id"] for row in rows} for kind, rows in sample.items()}
    for c in sample["clause"]:
        assert c["document_id"] in ids["document"], c["clause_id"]
    for kind, rows in sample.items():
        for row in rows:
            for cid in row.get("evidence_clause_ids", []):
                assert cid in ids["clause"], (kind, cid)
            for ref_kind in ("application_route", "recruitment_unit", "household_scope"):
                ref = row.get(f"{ref_kind}_id")
                if ref and kind != ref_kind:
                    assert ref in ids.get(ref_kind, set()), (kind, ref)
            for rid in row.get("supports_rule_ids", []):
                assert rid in ids["rule"], (kind, rid)
    for t in sample.get("lookup_table", []):
        assert t["source_clause_id"] in ids["clause"], t["lookup_table_id"]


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
        numbers = list_numbers_in_text(texts[t["source_clause_id"]])
        missing += [(t["lookup_table_id"], v) for v in t["cells"].values() if v not in numbers]
    assert not missing, missing


def test_jeju_sample_covers_ticket_acceptance() -> None:
    jeju = load_sample(SAMPLE_DIR / "jeju-youth-purchase.json")
    routes = jeju["application_route"]
    assert [r["applicant_type"] for r in routes] == ["youth"]
    ranks = {
        r["scope_unit"]["value"]
        for r in jeju["rule"]
        if r.get("scope_unit", {}).get("kind") == "rank" and r["effect"]["kind"] == "assign_rank"
    }
    assert ranks == {1, 2, 3}
    targets = {r["natural_key"].rsplit("|", 1)[1] for r in jeju["rule"]}
    assert "income_asset" in targets
    assert all(r.get("base_date") for r in jeju["rule"])
    rank2 = next(r for r in jeju["rule"] if r["rule_id"] == "R-M08-09")  # 59 4.5 예시와 같은 조건
    assert sorted(list_consts(rank2["condition"])) == [45420000, 345000000]
