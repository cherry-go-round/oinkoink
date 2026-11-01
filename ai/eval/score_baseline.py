"""임시(232): 정식 평가 실행기가 생기면 지운다(또는 실행기로 옮긴다).

평가셋(`eval/cases`)을 추출 결과 + 판정 엔진(`oinkoink_ai.judgment.judge`)으로 한 번 채점해
기준선을 잰다. 엔진 코드는 import만 하고 고치지 않는다. 채점 칸·지표는 `eval/README.md`와
AI 평가 계획을 따른다.

    cd ai
    uv run python eval/score_baseline.py --extraction-dir <run-local 결과 폴더> --out <결과.json>

`--extraction-dir` 아래에서 `extraction-result.json`을 모두 찾아 공고 버전 id로 맞춘다.
자가 확인 답은 `eval/self_checks/<공고 버전 id>.json`의 사실대로 답을 쓴다(233). 파일에 없는
질문은 답하지 않아 엔진이 물을 칸으로 낸다.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from oinkoink_ai.judgment import NoticeBundle, judge
from oinkoink_ai.judgment.contract import DetailRequest, DetailResponse, Track
from oinkoink_ai.schema import ExtractionResult

CASES_DIR = Path(__file__).parent / "cases"
SELF_CHECKS_DIR = Path(__file__).parent / "self_checks"
ORDER = {"ELIGIBLE": 0, "NEEDS_INPUT": 1, "NEEDS_REVIEW": 2, "INELIGIBLE": 3}


def load_extractions(root: Path) -> dict[str, ExtractionResult]:
    found: dict[str, ExtractionResult] = {}
    for path in sorted(root.rglob("extraction-result.json")):
        extraction = ExtractionResult.model_validate_json(path.read_text(encoding="utf-8"))
        found[extraction.notice_version[0].notice_version_id] = extraction
    return found


def load_cases() -> list[dict[str, Any]]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(CASES_DIR.glob("*/*.json"))]


def score_case(case: dict[str, Any], extraction: ExtractionResult | None) -> dict[str, Any]:
    """케이스 하나를 판정하고 정답 칸과 비교한다. 비교하지 않는 칸(None)은 건너뛴다."""
    row: dict[str, Any] = {"case_id": case["case_id"], "trap": case.get("trap"), "diffs": []}
    if extraction is None:
        row["failed"] = "추출 결과 없음"
        return row
    try:
        response = judge(NoticeBundle.create(extraction), _build_request(case))
    except Exception as error:  # 처리 실패도 오답으로 센다(평가 계획)
        row["failed"] = f"{type(error).__name__}: {error}"
        return row
    if response.status != "JUDGED" or response.notice is None:
        row["failed"] = f"status {response.status}"
        return row

    expected = case["expected"]
    notice_result = response.notice.result
    row["notice"] = {"expected": expected["notice"]["result"], "actual": notice_result}
    if notice_result != expected["notice"]["result"]:
        row["diffs"].append(f"공고 대표 {expected['notice']['result']} ≠ {notice_result}")
    row["wrong_eligible_notice"] = (
        notice_result == "ELIGIBLE" and expected["notice"]["result"] != "ELIGIBLE"
    )

    members = {m["member_id"]: m["relation"] for m in case["person"]["members"]}
    tracks_meta = {t.apply_track_id: t for t in extraction.apply_track}
    row["tracks"] = [
        _score_track(exp, response, tracks_meta, members, row["diffs"])
        for exp in expected["tracks"]
    ]
    return row


def _build_request(case: dict[str, Any]) -> DetailRequest:
    return DetailRequest.model_validate(
        {
            "request_id": f"eval-{case['case_id']}",
            "judge_date": case["judge_date"],
            "person": case["person"],
            "notice_version_id": case["notice_version_id"],
            "self_check_answers": load_self_check_answers(case["notice_version_id"]),
        }
    )


def load_self_check_answers(notice_version_id: str) -> dict[str, str]:
    """사실대로 답 파일의 {규칙 id: 답}. 파일이 없으면 답하지 않는다."""
    path = SELF_CHECKS_DIR / f"{notice_version_id}.json"
    if not path.exists():
        return {}
    answers = json.loads(path.read_text(encoding="utf-8"))["answers"]
    return {rule_id: item["answer"] for rule_id, item in answers.items()}


def _score_track(
    exp: dict[str, Any],
    response: DetailResponse,
    tracks_meta: dict[str, Any],
    members: dict[str, str],
    diffs: list[str],
) -> dict[str, Any]:
    label = f"{exp['applicant_type']}/{exp['supply_class'] or '*'}"
    candidates = [
        t
        for t in response.tracks
        if tracks_meta[t.apply_track_id].applicant_type == exp["applicant_type"]
        and (
            exp["supply_class"] is None
            or tracks_meta[t.apply_track_id].supply_class == exp["supply_class"]
        )
    ]
    out: dict[str, Any] = {"label": label, "candidates": len(candidates)}
    if not candidates:
        diffs.append(f"{label}: 맞는 경로 없음")
        out["matched"] = False
        return out
    # 같은 유형 경로가 여럿이면(원문 항목마다 경로를 낸 경우) 가장 좋은 결과를 쓴다
    track = min(candidates, key=lambda t: ORDER[t.result])
    out.update(matched=True, apply_track_id=track.apply_track_id)

    actual_rank = _rank_value(track)
    actual_ranks = {
        str(s.scope_unit.value): s.result for s in track.scope_units if s.scope_unit.kind == "RANK"
    }
    checks = {
        "result": (exp["result"], track.result),
        "best_rank": (exp["best_rank"], actual_rank) if exp["ranks"] is not None else None,
        "main_reason": (exp["main_reason"], track.main_reason) if exp["main_reason"] else None,
        "expected_rank": (exp["expected_rank"], track.rank.value if track.rank else None)
        if exp["expected_rank"] is not None
        else None,
        "fields_to_ask": (sorted(exp["fields_to_ask"]), _asked_fields(track, members))
        if exp["fields_to_ask"] is not None
        else None,
    }
    for name, pair in checks.items():
        if pair is None:
            continue
        out[name] = pair[0] == pair[1]
        if not out[name]:
            diffs.append(f"{label} {name}: {pair[0]} ≠ {pair[1]}")
    if exp["ranks"] is not None:
        rank_ok = all(actual_ranks.get(k) == v for k, v in exp["ranks"].items())
        out["ranks"] = rank_ok
        if not rank_ok:
            diffs.append(f"{label} ranks: {exp['ranks']} ≠ {actual_ranks}")
        out["wrong_eligible_rank"] = any(
            actual_ranks.get(k) == "ELIGIBLE" and v != "ELIGIBLE" for k, v in exp["ranks"].items()
        )
    out["wrong_eligible_track"] = track.result == "ELIGIBLE" and exp["result"] != "ELIGIBLE"
    out["exact"] = out["result"] and out.get("best_rank", True)
    return out


def _rank_value(track: Track) -> int | None:
    if track.result == "INELIGIBLE" or track.best_scope_unit is None:
        return None
    if track.best_scope_unit.kind != "RANK":
        return None
    return int(track.best_scope_unit.value)


def _asked_fields(track: Track, members: dict[str, str]) -> list[str]:
    asked = set()
    for ask in track.fields_to_ask:
        if ask.kind == "FIELD":
            asked.add(str(ask.field))
        elif ask.kind == "MEMBER_FIELD":
            asked.add(f"{members.get(str(ask.member_id), ask.member_id)}.{ask.field}")
        else:
            asked.add(f"{ask.kind}:{ask.field or ask.rule_id}")
    return sorted(asked)


def summarize(rows: list[dict[str, Any]], products: dict[str, str]) -> dict[str, Any]:
    by_product: dict[str, Counter] = defaultdict(Counter)
    for row in rows:
        c = by_product[products[row["case_id"]]]
        c["cases"] += 1
        if row.get("failed"):
            c["failed"] += 1
            continue
        c["notice_match"] += row["notice"]["expected"] == row["notice"]["actual"]
        c["wrong_eligible_notice"] += row["wrong_eligible_notice"]
        tracks = row["tracks"]
        c["tracks"] += len(tracks)
        c["track_exact"] += sum(bool(t.get("exact")) for t in tracks)
        c["track_unmatched"] += sum(not t["matched"] for t in tracks)
        c["wrong_eligible_track"] += sum(bool(t.get("wrong_eligible_track")) for t in tracks)
        c["wrong_eligible_rank"] += sum(bool(t.get("wrong_eligible_rank")) for t in tracks)
        for key in ("ranks", "fields_to_ask", "expected_rank", "main_reason"):
            scored = [t[key] for t in tracks if key in t]
            c[f"{key}_scored"] += len(scored)
            c[f"{key}_match"] += sum(scored)
        c["case_all_match"] += not row["diffs"]
    return {product: dict(counter) for product, counter in by_product.items()}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--extraction-dir", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)

    extractions = load_extractions(args.extraction_dir)
    cases = load_cases()
    products = {c["case_id"]: c["product_key"] for c in cases}
    rows = [score_case(c, extractions.get(c["notice_version_id"])) for c in cases]
    summary = summarize(rows, products)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps({"summary": summary, "cases": rows}, ensure_ascii=False, indent=2, default=str),
        encoding="utf-8",
    )
    for product, counts in summary.items():
        print(product, json.dumps(counts, ensure_ascii=False))
    for row in rows:
        if row.get("failed") or row["diffs"]:
            print(row["case_id"], row.get("failed") or " / ".join(row["diffs"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
