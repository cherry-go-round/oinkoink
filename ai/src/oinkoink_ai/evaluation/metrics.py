"""평가 지표 집계(543): 판정·비용·시간 표를 낸다. 파일만 읽는다(LLM·DB·S3 없음, 크레딧 0).

    cd ai
    uv run python -m oinkoink_ai.evaluation.metrics --label 11/08 \
        --eval <평가 보고서.json> --reports <report.json이 든 폴더> [--out 표.md] [--json]

- `--eval`: 평가 실행기(`python -m oinkoink_ai.evaluation`)가 쓴 보고서. 판정 표(지표 계획 3-1).
- `--reports`: 아래 `report.json`(처리 기록, run-local `out/`·S3 `runs/`)을 모두 찾는다.
  비용·시간 표(3-4·3-5). 여러 번 줄 수 있다.
- 둘 중 하나만 줘도 된다.

비용은 새로 부른 호출만 센다. 토큰이 0인 호출(기록 재생)은 건수만 따로 적는다. Claude API 배치로
처리한 기록은 묶음별 호출이 모두 재생이고 실제 사용량은 회차(`batch.rounds`)에 있다. 그래서 회차로
세고, 묶음 종류별 비중은 내지 않는다. 금액은 추정 크레딧 × $0.0001이다(실제 청구와 다를 수 있다).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

# 1크레딧 = $0.0001 (`extract/rules.py` 단가표와 같은 기준)
USD_PER_CREDIT = 0.0001
# report 묶음의 `kind`. 규칙 묶음은 kind 칸이 없다
BUNDLE_KINDS = {"RULE": "규칙", "DOC": "서류", "DATA": "데이터", "SELECTION": "선정방식"}
MISMATCH_KINDS = (
    "확인 필요",
    "입력 필요",
    "순위 다름",
    "잘못된 지원 가능",
    "잘못된 지원 불가",
    "맞는 경로 없음",
    "그 밖",
)
# 옛 평가 보고서(경로에 expected_result 칸이 없다)의 diffs 글: "<경로> result: <정답> ≠ <결과>"
_RESULT_DIFF = re.compile(r"^(?P<label>.+) result: (?P<expected>\w+) ≠ (?P<actual>\w+)$")


@dataclass
class NoticeCost:
    """공고 버전 하나의 비용·시간. 배치로 처리했으면 회차 값이다."""

    notice_version_id: str
    processing_status: str | None
    pages: int
    is_batch: bool
    calls: int  # 새로 부른 호출(배치는 회차에 넣은 요청)
    replayed_calls: int  # 토큰 0인 호출(기록 재생). 비용에 넣지 않는다
    failed_requests: int  # 배치 요청 중 기록하지 못한 것
    rounds: int  # 배치 회차 수(직접 호출이면 0)
    input_tokens: int
    output_tokens: int
    cache_write_tokens: int
    cache_read_tokens: int
    credits: int
    retry_credits: int  # 재시도(attempt > 1) 호출. 배치는 2회차부터
    seconds: float  # 호출 시간 합. 배치는 회차 대기 합
    bundles: int  # 호출이 있는 묶음
    first_pass_bundles: int  # 재시도 없이 통과한 묶음
    kind_credits: dict[str, int] = field(default_factory=dict)  # 직접 호출만


def build_judgment_metrics(report: dict[str, Any]) -> dict[str, Any]:
    """평가 보고서 → 상품별·합계 판정 지표와 어긋난 경로 목록."""
    products = []
    for key, product in report["products"].items():
        s = product["stats"]
        products.append(
            {
                "product_key": key,
                "cases": s["cases"],
                "failed": s["failed"],
                "notice_match": s["notice_match"],
                "tracks": s["tracks"],
                "track_exact": s["track_exact"],
                "track_unmatched": s["track_unmatched"],
                "ranks_scored": s.get("ranks_scored", 0),
                "ranks_match": s.get("ranks_match", 0),
                "wrong_eligible_notice": s["wrong_eligible_notice"],
                "wrong_eligible_track": s["wrong_eligible_track"],
                "wrong_eligible_rank": s["wrong_eligible_rank"],
            }
        )
    total = {name: sum(p[name] for p in products) for name in products[0] if name != "product_key"}
    mismatches = [m for row in report["cases"] for m in _list_track_mismatches(row)]
    kinds = Counter(m["kind"] for m in mismatches)
    total["wrong_ineligible_track"] = kinds["잘못된 지원 불가"]
    return {
        "run_id": report.get("run_id"),
        "engine_version": report.get("engine_version"),
        "git_commit": report.get("git_commit"),
        "products": products,
        "total": total,
        "mismatch_kinds": {kind: kinds[kind] for kind in MISMATCH_KINDS if kinds[kind]},
        "mismatches": mismatches,
    }


def build_notice_cost(report: dict[str, Any]) -> NoticeCost:
    """처리 기록(report.json) 하나 → 공고 비용·시간."""
    called = [b for b in report.get("bundles", []) if b.get("calls")]
    live = [(b, c) for b in called for c in b["calls"] if c["input_tokens"] > 0]
    replayed = sum(1 for b in called for c in b["calls"] if c["input_tokens"] == 0)
    rounds = (report.get("batch") or {}).get("rounds") or []
    kind_credits: Counter[str] = Counter()
    for bundle, call in live:
        kind_credits[bundle.get("kind") or "RULE"] += call["est_credits"]
    return NoticeCost(
        notice_version_id=report["notice_version_id"],
        processing_status=report.get("processing_status"),
        pages=sum(d.get("pages", 0) for d in report.get("documents", [])),
        is_batch=bool(rounds),
        calls=len(live) + sum(r["requested"] for r in rounds),
        replayed_calls=replayed,
        failed_requests=sum(r["failed"] for r in rounds),
        rounds=len(rounds),
        input_tokens=_sum(live, rounds, "input_tokens"),
        output_tokens=_sum(live, rounds, "output_tokens"),
        cache_write_tokens=sum(r.get("cache_creation_input_tokens", 0) for r in rounds),
        cache_read_tokens=sum(r.get("cache_read_input_tokens", 0) for r in rounds),
        credits=_sum(live, rounds, "est_credits"),
        retry_credits=sum(c["est_credits"] for _, c in live if c["attempt"] > 1)
        + sum(r["est_credits"] for r in rounds if r["round_no"] > 1),
        seconds=round(_sum(live, rounds, "seconds"), 1),
        bundles=len(called),
        first_pass_bundles=sum(
            1 for b in called if b.get("attempts", 1) == 1 and not b.get("failures")
        ),
        kind_credits=dict(kind_credits),
    )


def build_cost_metrics(reports: list[dict[str, Any]]) -> dict[str, Any]:
    """처리 기록 여러 개 → 공고별 비용과 합계. 같은 배치 회차의 대기 시간은 한 번만 센다."""
    notices = [build_notice_cost(r) for r in reports]
    count = len(notices)
    credits = sum(n.credits for n in notices)
    pages = sum(n.pages for n in notices)
    kind_credits: Counter[str] = Counter()
    for n in notices:
        kind_credits.update(n.kind_credits)
    round_seconds: dict[str, float] = {}
    for report in reports:
        for r in (report.get("batch") or {}).get("rounds") or []:
            round_seconds[r["batch_id"]] = max(round_seconds.get(r["batch_id"], 0.0), r["seconds"])
    return {
        "notices": [asdict(n) for n in notices],
        "total": {
            "notices": count,
            "batch_notices": sum(n.is_batch for n in notices),
            "pages": pages,
            "calls": sum(n.calls for n in notices),
            "replayed_calls": sum(n.replayed_calls for n in notices),
            "failed_requests": sum(n.failed_requests for n in notices),
            "input_tokens": sum(n.input_tokens for n in notices),
            "output_tokens": sum(n.output_tokens for n in notices),
            "cache_write_tokens": sum(n.cache_write_tokens for n in notices),
            "cache_read_tokens": sum(n.cache_read_tokens for n in notices),
            "credits": credits,
            "usd": round(credits * USD_PER_CREDIT, 2),
            "credits_per_notice": _divide(credits, count),
            "credits_per_page": _divide(credits, pages),
            "retry_credits": sum(n.retry_credits for n in notices),
            "bundles": sum(n.bundles for n in notices),
            "first_pass_bundles": sum(n.first_pass_bundles for n in notices),
            "seconds": round(sum(n.seconds for n in notices), 1),
            "seconds_per_notice": _divide(sum(n.seconds for n in notices), count),
            "batch_rounds": len(round_seconds),
            "batch_wait_seconds": round(sum(round_seconds.values()), 1),
        },
        "kind_credits": dict(kind_credits),
    }


def build_markdown(label: str, judgment: dict[str, Any] | None, cost: dict[str, Any] | None) -> str:
    lines = [f"## 지표 {label}".rstrip(), ""]
    if judgment is not None:
        lines += _build_judgment_lines(judgment)
    if cost is not None:
        lines += _build_cost_lines(cost)
    return "\n".join(lines).rstrip() + "\n"


def list_reports(roots: list[Path]) -> list[dict[str, Any]]:
    """`roots` 아래 `report.json`을 모두 읽는다. 공고 버전 id 순서."""
    paths = sorted({p for root in roots for p in root.rglob("report.json")})
    reports = [json.loads(p.read_text(encoding="utf-8")) for p in paths]
    return sorted(reports, key=lambda r: r["notice_version_id"])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--eval", type=Path, dest="eval_report", help="평가 보고서 JSON")
    parser.add_argument("--reports", type=Path, action="append", help="report.json이 든 폴더")
    parser.add_argument("--label", default="", help="표 제목에 붙일 이름(예: 11/08)")
    parser.add_argument("--json", action="store_true", help="Markdown 대신 JSON")
    parser.add_argument("--out", type=Path, help="파일로 쓴다(없으면 표준 출력)")
    args = parser.parse_args(argv)
    if args.eval_report is None and not args.reports:
        parser.error("--eval 또는 --reports 중 하나는 있어야 한다")

    judgment = cost = None
    if args.eval_report is not None:
        judgment = build_judgment_metrics(json.loads(args.eval_report.read_text(encoding="utf-8")))
    if args.reports:
        reports = list_reports(args.reports)
        if not reports:
            parser.error("--reports 아래에 report.json이 없다")
        cost = build_cost_metrics(reports)
    if args.json:
        payload = {"label": args.label, "judgment": judgment, "cost": cost}
        text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    else:
        text = build_markdown(args.label, judgment, cost)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
    else:
        # Windows 콘솔(cp949)은 표의 「—」를 쓰지 못한다
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        sys.stdout.write(text)
    return 0


# ---- 판정 --------------------------------------------------------------------


def _list_track_mismatches(row: dict[str, Any]) -> list[dict[str, Any]]:
    """케이스 하나에서 정답과 다른 경로(`exact`가 아닌 것)와 그 종류."""
    old = {}
    for text in row.get("diffs", []):
        found = _RESULT_DIFF.match(text)
        if found:
            old[found["label"]] = (found["expected"], found["actual"])
    out = []
    for track in row.get("tracks", []):
        if track.get("exact"):
            continue
        expected = track.get("expected_result")
        actual = track.get("actual_result")
        if expected is None and track["label"] in old:
            expected, actual = old[track["label"]]
        out.append(
            {
                "case_id": row["case_id"],
                "label": track["label"],
                "expected": expected,
                "actual": actual,
                "kind": _get_mismatch_kind(track, expected, actual),
            }
        )
    return out


def _get_mismatch_kind(track: dict[str, Any], expected: str | None, actual: str | None) -> str:
    if not track.get("matched", True):
        return "맞는 경로 없음"
    if track.get("result"):  # 결과는 같고 대표 순위만 다르다
        return "순위 다름"
    if actual == "NEEDS_REVIEW":
        return "확인 필요"
    if actual == "NEEDS_INPUT":
        return "입력 필요"
    if actual == "ELIGIBLE":
        return "잘못된 지원 가능"
    if actual == "INELIGIBLE" and expected == "ELIGIBLE":
        return "잘못된 지원 불가"
    return "그 밖"


def _build_judgment_lines(judgment: dict[str, Any]) -> list[str]:
    head = " · ".join(
        str(v)
        for v in (
            judgment["run_id"],
            f"엔진 {judgment['engine_version']}",
            judgment["git_commit"],
        )
        if v
    )
    lines = [
        f"### 판정 ({head})",
        "",
        "| 상품 | 케이스 | 경로 일치 | 순위 묶음 일치 | 공고 대표 일치 "
        "| 잘못된 지원 가능(공고·경로·순위) | 맞는 경로 없음 | 처리 실패 |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for row in [*judgment["products"], {**judgment["total"], "product_key": "**합계**"}]:
        lines.append(
            f"| {row['product_key'].replace('|', '\\|')} | {row['cases']} "
            f"| {_frac(row['track_exact'], row['tracks'])} "
            f"| {_frac(row['ranks_match'], row['ranks_scored'])} "
            f"| {_frac(row['notice_match'], row['cases'])} "
            f"| {row['wrong_eligible_notice']}·{row['wrong_eligible_track']}"
            f"·{row['wrong_eligible_rank']} | {row['track_unmatched']} | {row['failed']} |"
        )
    total = judgment["total"]
    lines += [
        "",
        "- 잘못된 「지원 불가」(정답이 지원 가능인데 지원 불가): "
        f"{total['wrong_ineligible_track']}",
    ]
    kinds = judgment["mismatch_kinds"]
    if kinds:
        text = ", ".join(f"{kind} {count}" for kind, count in kinds.items())
        lines.append(f"- 어긋난 경로 {sum(kinds.values())}개: {text}")
        by_kind: dict[str, list[str]] = {}
        for m in judgment["mismatches"]:
            by_kind.setdefault(m["kind"], []).append(f"{m['case_id']} {m['label']}")
        lines += [f"  - {kind}: {', '.join(by_kind[kind])}" for kind in kinds]
    else:
        lines.append("- 어긋난 경로 없음")
    return [*lines, ""]


# ---- 비용·시간 ----------------------------------------------------------------


def _build_cost_lines(cost: dict[str, Any]) -> list[str]:
    total = cost["total"]
    lines = [
        "### 비용·시간 (처리 기록)",
        "",
        "| 공고 버전 | 방식 | 쪽 | 호출 | 입력 토큰 | 출력 토큰 | 추정 크레딧 | 쪽당 "
        "| 재시도 크레딧 | 첫 시도 통과 | 시간(초) | 상태 |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for n in cost["notices"]:
        mode = f"배치 {n['rounds']}회차" if n["is_batch"] else "직접"
        lines.append(
            f"| {n['notice_version_id']} | {mode} | {n['pages']} | {n['calls']} "
            f"| {n['input_tokens']:,} | {n['output_tokens']:,} | {n['credits']:,} "
            f"| {_num(_divide(n['credits'], n['pages']))} | {n['retry_credits']:,} "
            f"| {_frac(n['first_pass_bundles'], n['bundles'])} | {n['seconds']:,.0f} "
            f"| {n['processing_status'] or '—'} |"
        )
    lines += [
        "",
        f"- 공고 {total['notices']}건, {total['pages']}쪽, 호출 {total['calls']}회"
        + (
            "(배치 요청 포함)"
            if total["batch_notices"]
            else f"(기록 재생 {total['replayed_calls']}회는 비용에서 뺐다)"
        ),
        f"- 추정 크레딧 합 {total['credits']:,}(약 ${total['usd']:,.2f}), "
        f"공고당 {_num(total['credits_per_notice'])}, 쪽당 {_num(total['credits_per_page'])}",
        f"- 토큰: 입력 {total['input_tokens']:,}, 출력 {total['output_tokens']:,}"
        + (
            f", 캐시 쓰기 {total['cache_write_tokens']:,}, 캐시 읽기 {total['cache_read_tokens']:,}"
            if total["batch_notices"]
            else ""
        ),
    ]
    retry = _pct(total["retry_credits"], total["credits"])
    if total["batch_notices"] == total["notices"]:
        lines.append(
            f"- 2회차 이후 크레딧: {total['retry_credits']:,}({retry}). "
            "재시도와 뒤 회차로 미룬 서류 묶음이 함께 들어 있다"
        )
        lines.append("- 묶음 종류별 비중: 해당 없음(배치는 회차 단위로만 사용량이 남는다)")
    else:
        lines.append(f"- 재시도 크레딧: {total['retry_credits']:,}({retry})")
        kinds = cost["kind_credits"]
        share = ", ".join(
            f"{name} {_pct(kinds.get(kind, 0), sum(kinds.values()))}"
            for kind, name in BUNDLE_KINDS.items()
        )
        lines.append(f"- 묶음 종류별 크레딧 비중(직접 호출): {share}")
    lines.append(
        f"- 첫 시도 통과 묶음: {_frac(total['first_pass_bundles'], total['bundles'])}"
        f"({_pct(total['first_pass_bundles'], total['bundles'])})"
    )
    if total["batch_notices"]:
        lines.append(
            f"- 시간: 배치 {total['batch_rounds']}회차, 회차 대기 합 "
            f"{total['batch_wait_seconds']:,.0f}초(같은 회차는 한 번만 셈), "
            f"기록하지 못한 요청 {total['failed_requests']}건"
        )
    else:
        lines.append(
            f"- 시간: LLM 호출 시간 합 {total['seconds']:,.0f}초, "
            f"공고당 {_num(total['seconds_per_notice'])}초(파싱 시간은 처리 기록에 없다)"
        )
    return [*lines, ""]


def _sum(live: list[tuple[dict, dict]], rounds: list[dict[str, Any]], key: str) -> Any:
    return sum(c[key] for _, c in live) + sum(r[key] for r in rounds)


def _divide(part: float, whole: float) -> float | None:
    return round(part / whole, 1) if whole else None


def _num(value: float | None) -> str:
    return "—" if value is None else f"{value:,.0f}"


def _frac(part: int, whole: int) -> str:
    return f"{part}/{whole}" if whole else "—"


def _pct(part: float, whole: float) -> str:
    return f"{part / whole:.1%}" if whole else "—"


if __name__ == "__main__":
    sys.exit(main())
