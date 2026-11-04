"""평가 실행기(171): 평가셋을 추출 결과 + 판정 엔진으로 채점하고 상품별 판정 개방 합격 여부를 낸다.

입력은 평가셋 폴더(`ai/eval`의 `cases/`·`self_checks/`)와 추출 결과(`extraction-result.json`)다.
채점 칸·지표는 232 평가셋, 자가 확인 답은 233, 합격 기준은 AI 평가 계획 v1.3 임시 합격선을
171에서 다듬은 것이다(`ai/eval/README.md` "판정 개방" 절). 판정 엔진은 import만 한다.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from oinkoink_ai.judgment import ENGINE_VERSION, NoticeBundle, judge
from oinkoink_ai.judgment.contract import DetailRequest, DetailResponse, Track
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.codes import JudgmentMethod

# ai/eval (src/oinkoink_ai/evaluation/runner.py 기준). 이미지에는 없다(.dockerignore)
DEFAULT_EVAL_DIR = Path(__file__).parents[3] / "eval"
ORDER = {"ELIGIBLE": 0, "NEEDS_INPUT": 1, "NEEDS_REVIEW": 2, "INELIGIBLE": 3}
# 합격 기준(171). 1차는 상품당 공고 1건도 판단한다(공고 3건 기준은 2차)
MIN_CASES = 8


@dataclass(frozen=True)
class OpenDecision:
    """상품 하나의 판정 개방 합격 여부. 떨어지면 이유를 모두 적는다."""

    passed: bool
    reasons: tuple[str, ...]


def run_evaluation(
    extraction_dir: Path, eval_dir: Path = DEFAULT_EVAL_DIR, product_key: str | None = None
) -> dict[str, Any]:
    """평가 한 번. 보고서(실행 id·공고 버전·상품별 지표와 합격 여부·케이스별 채점)를 돌려준다."""
    extractions = load_extractions(extraction_dir)
    cases = [c for c in list_cases(eval_dir) if product_key in (None, c["product_key"])]
    rows = [
        score_case(
            case,
            extractions.get(case["notice_version_id"]),
            load_self_check_answers(eval_dir, case["notice_version_id"]),
        )
        for case in cases
    ]
    stats = summarize_scores(cases, rows)
    products: dict[str, Any] = {}
    for key, counts in stats.items():
        decision = decide_judgment_open(counts)
        products[key] = {
            "notice_version_ids": sorted(
                {c["notice_version_id"] for c in cases if c["product_key"] == key}
            ),
            "stats": counts,
            "passed": decision.passed,
            "reasons": list(decision.reasons),
        }
    used = sorted({c["notice_version_id"] for c in cases} & set(extractions))
    created_at = datetime.now(UTC)
    return {
        "run_id": f"eval-{created_at:%Y%m%dT%H%M%SZ}",
        "created_at": created_at.isoformat(),
        "engine_version": ENGINE_VERSION,
        "criteria": {"min_cases": MIN_CASES},
        "notices": {nv: _describe_extraction(extractions[nv]) for nv in used},
        "products": products,
        "cases": rows,
    }


def decide_judgment_open(counts: dict[str, int]) -> OpenDecision:
    """합격 기준(171): 케이스 8건 이상(지원 가능 정답·함정 각 1건 이상), 처리 실패 0,
    잘못된 "지원 가능" 0(공고·경로·순위 묶음), 경로 일치 100%."""
    reasons = []
    if counts["cases"] < MIN_CASES:
        reasons.append(f"케이스 {counts['cases']}건(최소 {MIN_CASES}건)")
    if not counts["cases_eligible"]:
        reasons.append("지원 가능 정답 케이스 없음")
    if not counts["cases_trap"]:
        reasons.append("함정 케이스 없음")
    if counts["failed"]:
        reasons.append(f"처리 실패 {counts['failed']}건")
    wrong = [counts[f"wrong_eligible_{unit}"] for unit in ("notice", "track", "rank")]
    if any(wrong):
        reasons.append("잘못된 '지원 가능' 공고·경로·순위 묶음 {}·{}·{}건".format(*wrong))
    if counts["track_exact"] != counts["tracks"] or counts["track_unmatched"]:
        reasons.append(f"경로 일치 {counts['track_exact']}/{counts['tracks']}")
    return OpenDecision(not reasons, tuple(reasons))


# ---- 입력 --------------------------------------------------------------------


def load_extractions(root: Path) -> dict[str, ExtractionResult]:
    """`root` 아래 `extraction-result.json`을 모두 읽어 공고 버전 id로 맞춘다."""
    found: dict[str, ExtractionResult] = {}
    for path in sorted(root.rglob("extraction-result.json")):
        extraction = ExtractionResult.model_validate_json(path.read_text(encoding="utf-8"))
        found[extraction.notice_version[0].notice_version_id] = extraction
    return found


def list_cases(eval_dir: Path) -> list[dict[str, Any]]:
    return [
        json.loads(p.read_text(encoding="utf-8"))
        for p in sorted((eval_dir / "cases").glob("*/*.json"))
    ]


def load_self_check_answers(eval_dir: Path, notice_version_id: str) -> dict[str, str]:
    """사실대로 답 파일(233)의 {규칙 id: 답}. 파일이 없으면 답하지 않아 엔진이 물을 칸으로 낸다."""
    path = eval_dir / "self_checks" / f"{notice_version_id}.json"
    if not path.exists():
        return {}
    answers = json.loads(path.read_text(encoding="utf-8"))["answers"]
    return {rule_id: item["answer"] for rule_id, item in answers.items()}


def resolve_case_answers(case: dict[str, Any], extraction: ExtractionResult) -> dict[str, str]:
    """케이스의 {topic_code: 답}을 자가 확인 규칙 id로 푼다(363). 공고 답 위에 덮어쓴다.

    경로마다 복제되어 질문 문장이 같은 규칙에는 모두 적용한다. 맞는 규칙이 없거나 질문 문장이
    다르면 평가셋을 고쳐야 하므로 처리 실패로 세지 않고 멈춘다.
    """
    resolved: dict[str, str] = {}
    for topic, answer in (case.get("self_check_answers") or {}).items():
        rules = [
            rule
            for rule in extraction.rule
            if rule.method == JudgmentMethod.SELF_CHECK and _find_topic(rule) == topic
        ]
        where = f"{case['case_id']} topic {topic}"
        if not rules:
            raise ValueError(f"{where}: 맞는 자가 확인 규칙이 없다")
        questions = sorted({(rule.self_check_question or "").strip() for rule in rules})
        if len(questions) > 1:
            raise ValueError(f"{where}: 질문 문장이 다른 규칙이 있다 {questions}")
        resolved |= {rule.rule_id: answer for rule in rules}
    return resolved


def _find_topic(rule: Any) -> str:
    """칸이 생기기 전에 저장한 규칙은 natural_key 마지막 조각이다."""
    return rule.topic_code or rule.natural_key.rsplit("|", 1)[-1]


def _describe_extraction(extraction: ExtractionResult) -> dict[str, Any]:
    return {
        "rule_count": len(extraction.rule),
        "rule_revisions": sorted({r.rule_revision for r in extraction.rule}),
    }


# ---- 채점 --------------------------------------------------------------------


def score_case(
    case: dict[str, Any], extraction: ExtractionResult | None, answers: dict[str, str]
) -> dict[str, Any]:
    """케이스 하나를 판정하고 정답 칸과 비교한다. 비교하지 않는 칸(None)은 건너뛴다."""
    row: dict[str, Any] = {"case_id": case["case_id"], "trap": case.get("trap"), "diffs": []}
    if extraction is None:
        row["failed"] = "추출 결과 없음"
        return row
    case_answers = resolve_case_answers(case, extraction)
    request = DetailRequest.model_validate(
        {
            "request_id": f"eval-{case['case_id']}",
            "judge_date": case["judge_date"],
            "person": case["person"],
            "notice_version_id": case["notice_version_id"],
            "self_check_answers": answers | case_answers,
        }
    )
    try:
        response = judge(NoticeBundle.create(extraction), request)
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
        "fields_to_ask": (sorted(exp["fields_to_ask"]), _list_asked_fields(track, members))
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
    # 식별이 사람을 잘못 뺀 경로(336). 판정 개방 기준에는 넣지 않는다
    out["wrong_no_match_track"] = (
        track.identification.id_status == "NO_MATCH" and exp["result"] != "INELIGIBLE"
    )
    out["exact"] = out["result"] and out.get("best_rank", True)
    return out


def _rank_value(track: Track) -> int | None:
    if track.result == "INELIGIBLE" or track.best_scope_unit is None:
        return None
    if track.best_scope_unit.kind != "RANK":
        return None
    return int(track.best_scope_unit.value)


def _list_asked_fields(track: Track, members: dict[str, str]) -> list[str]:
    asked = set()
    for ask in track.fields_to_ask:
        if ask.kind == "FIELD":
            asked.add(str(ask.field))
        elif ask.kind == "MEMBER_FIELD":
            asked.add(f"{members.get(str(ask.member_id), ask.member_id)}.{ask.field}")
        else:
            asked.add(f"{ask.kind}:{ask.field or ask.rule_id}")
    return sorted(asked)


def summarize_scores(
    cases: list[dict[str, Any]], rows: list[dict[str, Any]]
) -> dict[str, dict[str, int]]:
    """상품별 지표. 케이스 구성(지원 가능 정답·함정 수)도 센다(합격 기준 ④)."""
    keys = (
        "cases cases_eligible cases_trap failed notice_match wrong_eligible_notice tracks "
        "track_exact track_unmatched wrong_eligible_track wrong_eligible_rank "
        "wrong_no_match_track case_all_match"
    ).split()
    by_product: dict[str, Counter] = defaultdict(lambda: Counter(dict.fromkeys(keys, 0)))
    for case, row in zip(cases, rows, strict=True):
        c = by_product[case["product_key"]]
        c["cases"] += 1
        c["cases_eligible"] += case["expected"]["notice"]["result"] == "ELIGIBLE"
        c["cases_trap"] += case.get("trap") is not None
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
        c["wrong_no_match_track"] += sum(bool(t.get("wrong_no_match_track")) for t in tracks)
        for key in ("ranks", "fields_to_ask", "expected_rank", "main_reason"):
            scored = [t[key] for t in tracks if key in t]
            c[f"{key}_scored"] += len(scored)
            c[f"{key}_match"] += sum(scored)
        c["case_all_match"] += not row["diffs"]
    return {product: dict(counter) for product, counter in by_product.items()}
