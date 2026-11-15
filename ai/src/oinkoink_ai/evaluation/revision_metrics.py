"""발표 지표(817): 첫 자동 추출(차수 0)과 운영 반영 뒤(현재 공개 차수)를 같은 잣대로 잰다. 크레딧 0.

    python -m oinkoink_ai.evaluation.revision_metrics export --revision first --out DIR NV-…
    python -m oinkoink_ai.evaluation.revision_metrics history
    python -m oinkoink_ai.evaluation.revision_metrics judgment --first A.json --current B.json
    python -m oinkoink_ai.evaluation.revision_metrics extraction RECORDS.jsonl

- `export`: 공고 버전마다 `<공고 버전>/extraction-result.json`(평가 실행기 입력). DB는 읽기만 한다.
- `history`: 공고별 차수 이력. 처리 기록(`runs/<공고>/<차수>/report.json`)이 있으면 재추출·재생,
  없으면 LLM 없이 코드 도구로 고친 차수로 센다.
- `judgment`: 평가 보고서(171) 두 개를 기관별 TP·TN·FP·FN·보류로 합친다. 「지원 가능」이 양성이다.
- `extraction`: 원문 대조 기록(JSON 줄)을 영역·기관·단계별 TP·TN·FP·FN으로 합친다.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Sequence
from pathlib import Path
from typing import Any

from oinkoink_ai.evaluation.runner import DEFAULT_EVAL_DIR, list_cases

POSITIVE = "ELIGIBLE"
NEGATIVE = "INELIGIBLE"
ABSTAIN = frozenset({"NEEDS_INPUT", "NEEDS_REVIEW"})
# 원문 대조 판정. 값이 다른 것(VALUE_ERROR)은 엄격 기준에서 FP 1·FN 1이다
VERDICTS = ("TP", "FP", "FN", "TN", "VALUE_ERROR")
STAGES = ("first", "current", "screen")


def build_confusion(counts: Mapping[str, int]) -> dict[str, Any]:
    """TP·FP·FN·TN(·보류) 수에서 정밀도·재현율·F1·정확도·FP율을 낸다. 분모가 0이면 None."""
    tp, fp, fn, tn = (counts.get(k, 0) for k in ("TP", "FP", "FN", "TN"))
    abstain = counts.get("ABSTAIN", 0)

    def ratio(part: int, whole: int) -> float | None:
        return round(part / whole, 4) if whole else None

    precision = ratio(tp, tp + fp)
    recall = ratio(tp, tp + fn)
    f1 = (
        round(2 * precision * recall / (precision + recall), 4)
        if precision is not None and recall is not None and precision + recall
        else None
    )
    total = tp + fp + fn + tn
    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "abstain": abstain,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "accuracy": ratio(tp + tn, total) if tn else None,
        "fp_rate": ratio(fp, fp + tn),
        "abstain_rate": ratio(abstain, total + abstain),
    }


def count_judgments(
    report: Mapping[str, Any], case_agency: Mapping[str, str]
) -> dict[str, Counter]:
    """평가 보고서 → 기관(·전체)별 경로 판정 TP·FP·FN·TN·보류·정답 보류·실패 수.

    경로 하나가 한 건이다. 정답이 지원 가능·불가인 경로만 넷으로 나누고, 판정이 「확인 필요」·
    「입력 필요」면 보류로 센다. 정답 자체가 보류인 경로는 `EXPECTED_ABSTAIN`, 맞는 경로가 없거나
    처리에 실패한 케이스는 `MISSING`·`FAILED`로 따로 센다.
    """
    counts: dict[str, Counter] = defaultdict(Counter)
    for row in report.get("cases", []):
        agency = case_agency.get(row["case_id"], "UNKNOWN")
        groups = (agency, "ALL")
        if row.get("failed"):
            for group in groups:
                counts[group]["FAILED"] += 1
            continue
        for track in row.get("tracks", []):
            verdict = _classify_track(track)
            for group in groups:
                counts[group][verdict] += 1
    return dict(counts)


def _classify_track(track: Mapping[str, Any]) -> str:
    if not track.get("matched"):
        return "MISSING"
    expected, actual = track["expected_result"], track["actual_result"]
    if expected not in (POSITIVE, NEGATIVE):
        return "EXPECTED_ABSTAIN"
    if actual in ABSTAIN:
        return "ABSTAIN"
    if expected == POSITIVE:
        return "TP" if actual == POSITIVE else "FN"
    return "FP" if actual == POSITIVE else "TN"


def build_judgment_table(
    first: Mapping[str, Any], current: Mapping[str, Any], case_agency: Mapping[str, str]
) -> dict[str, dict[str, Any]]:
    """기관 → {"first": 지표, "current": 지표}. 보류·정답 보류·맞는 경로 없음·실패 수도 넣는다."""
    table: dict[str, dict[str, Any]] = {}
    for stage, report in (("first", first), ("current", current)):
        for group, counts in count_judgments(report, case_agency).items():
            metrics = build_confusion(counts)
            metrics.update(
                expected_abstain=counts["EXPECTED_ABSTAIN"],
                missing=counts["MISSING"],
                failed=counts["FAILED"],
            )
            table.setdefault(group, {})[stage] = metrics
    return table


def count_extraction_records(
    records: Iterable[Mapping[str, Any]],
) -> dict[tuple[str, str], Counter]:
    """원문 대조 기록 → (묶음, 단계)별 TP·FP·FN·TN 수. 묶음은 `ALL`, 영역, 기관, `기관/영역`이다.

    기록 한 줄: {"notice_version_id", "agency", "area", "item", "verdict": {단계: 판정}}.
    단계는 first·current·screen, 판정은 TP·FP·FN·TN·VALUE_ERROR다. null(해당 없음)은 세지 않는다.
    """
    counts: dict[tuple[str, str], Counter] = defaultdict(Counter)
    for record in records:
        groups = ("ALL", record["area"], record["agency"], f"{record['agency']}/{record['area']}")
        for stage in STAGES:
            verdict = (record.get("verdict") or {}).get(stage)
            if verdict is None:
                continue
            if verdict not in VERDICTS:
                raise ValueError(f"모르는 판정 {verdict!r}: {record}")
            for group in groups:
                if verdict == "VALUE_ERROR":
                    counts[(group, stage)].update({"FP": 1, "FN": 1, "VALUE_ERROR": 1})
                else:
                    counts[(group, stage)][verdict] += 1
    return dict(counts)


def build_extraction_table(records: Iterable[Mapping[str, Any]]) -> dict[str, dict[str, Any]]:
    """묶음 → 단계 → 지표(값 오류 수 포함)."""
    table: dict[str, dict[str, Any]] = {}
    for (group, stage), counts in sorted(count_extraction_records(records).items()):
        metrics = build_confusion(counts)
        metrics["value_error"] = counts["VALUE_ERROR"]
        table.setdefault(group, {})[stage] = metrics
    return table


def list_case_agencies(eval_dir: Path = DEFAULT_EVAL_DIR) -> dict[str, str]:
    """평가셋 케이스 id → 기관(상품 키 앞부분, LH·SH·GH)."""
    return {c["case_id"]: c["product_key"].split("|")[0] for c in list_cases(eval_dir)}


def summarize_history(rows: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    """공고별 차수 이력 → 전체·기관별 건수. `rows`는 `list_revision_history` 결과다."""
    summary: dict[str, Counter] = defaultdict(Counter)
    for row in rows:
        for group in (row["agency"], "ALL"):
            counts = summary[group]
            counts["notices"] += 1
            counts["unchanged"] += row["current_revision"] == 0
            counts["revisions_after_first"] += len(row["revisions"]) - 1
            counts["rerun_revisions"] += sum(
                1 for r in row["revisions"] if r["rule_revision"] > 0 and r["has_report"]
            )
            counts["tool_revisions"] += sum(
                1 for r in row["revisions"] if r["rule_revision"] > 0 and not r["has_report"]
            )
    return {group: dict(counts) for group, counts in summary.items()}


def list_revision_history(conn: Any, store: Any) -> list[dict[str, Any]]:
    """공개 중인 LH·SH·GH 공고 버전마다 차수 이력(공개 여부·처리 기록 유무)."""
    with conn.cursor() as cur:
        cur.execute(_HISTORY)
        rows = cur.fetchall()
    history: dict[str, dict[str, Any]] = {}
    for row in rows:
        item = history.setdefault(
            row["vid"],
            {
                "notice_version_id": row["vid"],
                "agency": row["agency"],
                "current_revision": row["current_revision"],
                "revisions": [],
            },
        )
        key = f"runs/{row['vid']}/{row['rule_revision']}/report.json"
        item["revisions"].append(
            {
                "rule_revision": row["rule_revision"],
                "published": row["published_at"] is not None,
                "extracted_at": row["extracted_at"].isoformat(),
                "has_report": store.has_object(key),
            }
        )
    return list(history.values())


def export_extractions(
    conn: Any, notice_version_ids: Sequence[str], out_dir: Path, *, first: bool
) -> list[str]:
    """추출 결과를 `<out_dir>/<공고 버전>/extraction-result.json`으로 쓰고 못 읽은 것을 돌려준다."""
    from oinkoink_ai.store.notice_store import get_extraction_result

    failures = []
    for version_id in notice_version_ids:
        try:
            result = get_extraction_result(conn, version_id, 0 if first else None)
        except Exception as error:  # 차수 0이 지금 스키마에 안 맞으면 평가에서 「처리 실패」로 센다
            failures.append(f"{version_id}: {type(error).__name__}: {error}"[:300])
            continue
        target = out_dir / version_id
        target.mkdir(parents=True, exist_ok=True)
        (target / "extraction-result.json").write_text(
            result.model_dump_json(by_alias=True), encoding="utf-8"
        )
    return failures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export", help="차수 0·현재 추출 결과 내보내기")
    export.add_argument("notice_version_ids", nargs="*")
    export.add_argument("--revision", choices=["first", "current"], required=True)
    export.add_argument("--out", type=Path, required=True)
    export.add_argument("--eval-cases", action="store_true", help="평가셋 케이스의 공고 버전 전부")
    export.add_argument("--eval-dir", type=Path, default=DEFAULT_EVAL_DIR)
    commands.add_parser("history", help="공고별 차수 이력과 재추출·도구 보정 건수")
    judgment = commands.add_parser("judgment", help="평가 보고서 두 개 → 기관별 판정 지표")
    judgment.add_argument("--first", type=Path, required=True)
    judgment.add_argument("--current", type=Path, required=True)
    judgment.add_argument("--eval-dir", type=Path, default=DEFAULT_EVAL_DIR)
    extraction = commands.add_parser("extraction", help="원문 대조 기록 → 영역별 추출 지표")
    extraction.add_argument("records", type=Path)
    args = parser.parse_args(argv)

    if args.command == "judgment":
        agencies = list_case_agencies(args.eval_dir)
        first = json.loads(args.first.read_text(encoding="utf-8"))
        current = json.loads(args.current.read_text(encoding="utf-8"))
        _write(build_judgment_table(first, current, agencies))
        return 0
    if args.command == "extraction":
        lines = args.records.read_text(encoding="utf-8").splitlines()
        _write(build_extraction_table(json.loads(line) for line in lines if line.strip()))
        return 0

    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection

    settings = get_settings()
    with open_connection(settings) as conn:
        conn.read_only = True
        if args.command == "history":
            from oinkoink_ai.store.object_store import S3ObjectStore

            rows = list_revision_history(conn, S3ObjectStore(settings))
            _write({"summary": summarize_history(rows), "notices": rows})
            return 0
        ids = list(args.notice_version_ids)
        if args.eval_cases:
            ids += sorted({c["notice_version_id"] for c in list_cases(args.eval_dir)} - set(ids))
        failures = export_extractions(conn, ids, args.out, first=args.revision == "first")
    _write({"exported": len(ids) - len(failures), "failures": failures})
    return 0


def _write(data: Any) -> None:
    sys.stdout.write(json.dumps(data, ensure_ascii=False, indent=2, default=str) + "\n")


_HISTORY = """
    select v.source_notice_version_id as vid, n.agency, v.rule_revision as current_revision,
           r.rule_revision, r.published_at, r.extracted_at
    from housing.notice n
    join housing.notice_version v on v.notice_version_id = n.current_notice_version_id
    join housing.notice_revision r on r.notice_version_id = v.notice_version_id
    where n.hidden_at is null and v.rule_revision is not null
      and v.source_notice_version_id ~ '^NV-(LH|SH|GH)-'
    order by v.source_notice_version_id, r.rule_revision"""


if __name__ == "__main__":
    raise SystemExit(main())
