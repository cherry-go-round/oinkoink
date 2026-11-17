"""새 공고 자동 품질 지표(544). 정답 없이 처리 기록(S3 report.json)과 DB만 읽는다. 크레딧 0.

    # 서버: sudo docker exec oinkoink-ai-worker python -m … (아래 한 줄)
    python -m oinkoink_ai.evaluation.notice_quality --batch-job <id>

공개 중(`post_status = ACTIVE`)인 공고 버전의 현재 차수마다 지표를 내고, 기준선(공개 차수 전체의
중앙값)보다 많이 나쁜 공고만 「사람이 볼 공고」로 표시한다. `--batch-job`이면 그 배치가 저장한
공고 버전만 표에 싣는다. 기준선은 그때도 전체로 잡는다. DB는 `read_only`로 연다.
"""

from __future__ import annotations

import argparse
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

# 기준선(중앙값)보다 이만큼 나쁘면 표시한다. 비율은 0~1
FIRST_PASS_DROP = 0.20
UNSUPPORTED_RISE = 0.15
EMPTY_RISE = 0.30
EVIDENCE_DROP = 0.10
# 같은 상품이 이만큼 있을 때만 규칙·일정·서류 수 이상치를 센다
OUTLIER_MIN_GROUP = 3
OUTLIER_LOW = 0.5
OUTLIER_HIGH = 2.0
OK_STATUSES = ("COMPLETE", "PARTIALLY_UNRESOLVED")
EMPTY_FIELDS = {
    "schedule": "일정",
    "rent": "임대조건",
    "area": "면적",
    "region": "지역",
}
COUNT_FIELDS = {"rules": "규칙", "schedules": "일정", "docs": "서류"}
EVIDENCE_KINDS = ("rule", "schedule_item", "rent_condition", "doc_requirement")
RENT_STATED_ABSENT = ("NOT_STATED", "INDIVIDUAL_NOTICE")
_FAILURE_CODE = re.compile(r"\b[A-Z][A-Z]+(?:_[A-Z]+)+\b")


@dataclass
class NoticeRows:
    """공고 버전 하나의 지표 재료. DB 행과 report 묶음을 그대로 담는다."""

    notice_version_id: str
    agency: str
    supply_type_key: str | None
    processing_status: str | None
    rule_methods: list[str] = field(default_factory=list)
    schedule_statuses: list[str] = field(default_factory=list)
    rent_payloads: list[dict[str, Any]] = field(default_factory=list)
    recruit_unit_regions: list[bool] = field(default_factory=list)
    doc_count: int = 0
    # owner_kind → (근거가 있는 수, 전체 수)
    evidence: dict[str, tuple[int, int]] = field(default_factory=dict)
    # report.json의 bundles. report가 없으면 None
    bundles: list[dict[str, Any]] | None = None


@dataclass
class NoticeMetrics:
    notice_version_id: str
    agency: str
    supply_type_key: str | None
    processing_status: str | None
    has_report: bool
    first_pass: float | None
    unsupported: float | None
    empty: dict[str, float | None]
    evidence: float | None
    counts: dict[str, int]
    failure_reasons: dict[str, int]


@dataclass
class FlaggedNotice:
    notice_version_id: str
    reasons: list[str]


@dataclass
class QualityReport:
    target_count: int
    baseline_count: int
    missing_report_count: int
    batch_job_id: int | None
    status_counts: dict[str, int]
    baseline: dict[str, float | None]
    failure_reasons: dict[str, int]
    notices: list[NoticeMetrics]
    flagged: list[FlaggedNotice]


def build_notice_metrics(rows: NoticeRows) -> NoticeMetrics:
    """공고 버전 하나의 지표. 분모가 0이면 그 지표는 None(해당 없음)이다."""
    called = [b for b in rows.bundles or [] if b.get("calls")]
    first_pass = _ratio(
        sum(1 for b in called if b.get("attempts") == 1 and not b.get("failures")), len(called)
    )
    reasons = Counter(
        _get_failure_code(text) for b in rows.bundles or [] for text in b.get("failures") or []
    )
    rents = rows.rent_payloads
    linked = sum(pair[0] for pair in rows.evidence.values())
    total = sum(pair[1] for pair in rows.evidence.values())
    return NoticeMetrics(
        notice_version_id=rows.notice_version_id,
        agency=rows.agency,
        supply_type_key=rows.supply_type_key,
        processing_status=rows.processing_status,
        has_report=rows.bundles is not None,
        first_pass=first_pass if rows.bundles is not None else None,
        unsupported=_ratio(
            sum(1 for m in rows.rule_methods if m == "UNSUPPORTED"), len(rows.rule_methods)
        ),
        empty={
            "schedule": _ratio(
                sum(1 for s in rows.schedule_statuses if s != "FIXED"), len(rows.schedule_statuses)
            ),
            "rent": _ratio(sum(1 for p in rents if _is_rent_blank(p)), len(rents)),
            "area": _ratio(sum(1 for p in rents if _is_blank(p, "exclusive_area_m2")), len(rents)),
            "region": _ratio(
                sum(1 for has in rows.recruit_unit_regions if not has),
                len(rows.recruit_unit_regions),
            ),
        },
        evidence=_ratio(linked, total),
        counts={
            "rules": len(rows.rule_methods),
            "schedules": len(rows.schedule_statuses),
            "docs": rows.doc_count,
        },
        failure_reasons=dict(reasons),
    )


def build_quality_report(
    metrics: Sequence[NoticeMetrics],
    target_ids: Iterable[str] | None = None,
    batch_job_id: int | None = None,
) -> QualityReport:
    """전체 `metrics`로 기준선을 잡고 `target_ids`(없으면 전체)만 표·표시 대상으로 삼는다."""
    wanted = set(target_ids) if target_ids is not None else None
    targets = [m for m in metrics if wanted is None or m.notice_version_id in wanted]
    baseline = {
        "first_pass": _median(m.first_pass for m in metrics),
        "unsupported": _median(m.unsupported for m in metrics),
        "evidence": _median(m.evidence for m in metrics),
        **{f"empty.{k}": _median(m.empty[k] for m in metrics) for k in EMPTY_FIELDS},
    }
    product_medians = _build_product_medians(metrics)
    flagged = []
    for m in targets:
        reasons = _list_flag_reasons(m, baseline, product_medians)
        if reasons:
            flagged.append(FlaggedNotice(m.notice_version_id, reasons))
    reasons_total: Counter[str] = Counter()
    for m in targets:
        reasons_total.update(m.failure_reasons)
    return QualityReport(
        target_count=len(targets),
        baseline_count=len(metrics),
        missing_report_count=sum(1 for m in targets if not m.has_report),
        batch_job_id=batch_job_id,
        status_counts=dict(Counter(m.processing_status or "없음" for m in targets)),
        baseline=baseline,
        failure_reasons=dict(reasons_total.most_common()),
        notices=targets,
        flagged=flagged,
    )


def build_markdown(report: QualityReport) -> str:
    job = report.batch_job_id
    scope = f"배치 job {job}" if job is not None else "공개 차수 전체"
    lines = [
        "# 새 공고 품질 지표(544)",
        "",
        f"- 대상: {scope} {report.target_count}건",
        f"- 기준선: 공개 차수 전체 {report.baseline_count}건의 중앙값",
        f"- 사람이 볼 공고: {len(report.flagged)}건",
        f"- 처리 기록(report.json)이 없는 차수: {report.missing_report_count}건. "
        "로컬 재추출로 적재한 차수라 첫 시도 통과율·실패 이유가 비고, 표시 이유로 삼지 않는다",
        "",
        "## 처리 상태",
        "",
        "| 상태 | 건수 |",
        "| --- | --- |",
        *(f"| {k} | {v} |" for k, v in sorted(report.status_counts.items())),
        "",
        "## 기준선(중앙값)",
        "",
        "| 지표 | 중앙값 | 표시 기준 |",
        "| --- | --- | --- |",
        f"| 첫 시도 통과율 | {_pct(report.baseline['first_pass'])} "
        f"| {_pp(FIRST_PASS_DROP)} 넘게 낮음 |",
        f"| 직접 확인 비율 | {_pct(report.baseline['unsupported'])} "
        f"| {_pp(UNSUPPORTED_RISE)} 넘게 높음 |",
        *(
            f"| 빈 칸: {label} | {_pct(report.baseline['empty.' + k])} "
            f"| {_pp(EMPTY_RISE)} 넘게 높음 |"
            for k, label in EMPTY_FIELDS.items()
        ),
        f"| 근거 연결률 | {_pct(report.baseline['evidence'])} | {_pp(EVIDENCE_DROP)} 넘게 낮음 |",
        f"| 같은 상품 규칙·일정·서류 수 | 상품 중앙값 | {OUTLIER_LOW}배 미만·{OUTLIER_HIGH}배 초과"
        f"(같은 상품 {OUTLIER_MIN_GROUP}건 이상) |",
        "",
        "## 실패 이유(검증, 대상 전체)",
        "",
        "| 이유 | 건수 |",
        "| --- | --- |",
        *(f"| {k} | {v} |" for k, v in list(report.failure_reasons.items())[:15]),
        "",
        "## 사람이 볼 공고",
        "",
    ]
    if report.flagged:
        lines += ["| 공고 버전 | 이유 |", "| --- | --- |"]
        lines += [f"| {f.notice_version_id} | {'; '.join(f.reasons)} |" for f in report.flagged]
    else:
        lines.append("없음")
    lines += [
        "",
        "## 공고별",
        "",
        "| 공고 버전 | 상품 | 처리 | 첫 시도 | 직접 확인 | 빈 칸 일정·임대·면적·지역 | 근거 "
        "| 규칙·일정·서류 |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for m in report.notices:
        empty = " · ".join(_pct(m.empty[k]) for k in EMPTY_FIELDS)
        counts = " · ".join(str(m.counts[k]) for k in COUNT_FIELDS)
        lines.append(
            f"| {m.notice_version_id} | {m.supply_type_key or '-'} | {m.processing_status or '-'} "
            f"| {_pct(m.first_pass)} | {_pct(m.unsupported)} | {empty} | {_pct(m.evidence)} "
            f"| {counts} |"
        )
    return "\n".join(lines) + "\n"


def list_notice_rows(conn: Any, store: Any, *, first: bool = False) -> list[NoticeRows]:
    """공개 중인 공고 버전의 현재 차수를 읽는다. report가 없으면 `bundles`는 None이다.

    `first`면 현재 차수 대신 첫 자동 추출(차수 0)을 읽는다(-817).
    """
    scope = _FIRST if first else _CURRENT
    from oinkoink_ai.store.object_store import ObjectNotFoundError

    with conn.cursor() as cur:
        cur.execute(
            scope
            + """
            select c.notice_version_id, c.source_notice_version_id, c.rule_revision, c.agency,
                   c.supply_type_key, nr.processing_status
            from cur c
            left join housing.notice_revision nr
              on nr.notice_version_id = c.notice_version_id and nr.rule_revision = c.rule_revision
            order by c.source_notice_version_id"""
        )
        heads = cur.fetchall()
        rows: dict[Any, NoticeRows] = {}
        revisions: dict[Any, int] = {}
        for h in heads:
            rows[h["notice_version_id"]] = NoticeRows(
                notice_version_id=h["source_notice_version_id"],
                agency=h["agency"],
                supply_type_key=h["supply_type_key"],
                processing_status=h["processing_status"],
            )
            revisions[h["notice_version_id"]] = h["rule_revision"]

        ids: dict[str, dict[Any, set[str]]] = {k: defaultdict(set) for k in EVIDENCE_KINDS}
        rule_columns = "source_rule_id, payload_json->>'method' m"
        for key, row in _list_rows(cur, "assessment_rule", rule_columns, scope):
            rows[key].rule_methods.append(row["m"] or "")
            ids["rule"][key].add(row["source_rule_id"])
        for key, row in _list_rows(
            cur, "notice_schedule", "source_schedule_item_id, date_status", scope
        ):
            rows[key].schedule_statuses.append(row["date_status"] or "")
            ids["schedule_item"][key].add(row["source_schedule_item_id"])
        for key, row in _list_rows(
            cur, "rental_terms", "source_rent_condition_id, payload_json", scope
        ):
            rows[key].rent_payloads.append(row["payload_json"] or {})
            ids["rent_condition"][key].add(row["source_rent_condition_id"])
        for key, row in _list_rows(cur, "document_requirement", "source_doc_requirement_id", scope):
            rows[key].doc_count += 1
            ids["doc_requirement"][key].add(row["source_doc_requirement_id"])
        region = (
            "exists(select 1 from housing.recruitment_unit_region r "
            "where r.recruit_unit_id = t.recruit_unit_id) has_region"
        )
        for key, row in _list_rows(cur, "recruitment_unit", region, scope):
            rows[key].recruit_unit_regions.append(bool(row["has_region"]))
        linked: dict[str, dict[Any, set[str]]] = {k: defaultdict(set) for k in EVIDENCE_KINDS}
        for key, row in _list_rows(cur, "evidence_link", "owner_kind, source_owner_id", scope):
            if row["owner_kind"] in linked:
                linked[row["owner_kind"]][key].add(row["source_owner_id"])
        for key, notice in rows.items():
            notice.evidence = {
                kind: (len(ids[kind][key] & linked[kind][key]), len(ids[kind][key]))
                for kind in EVIDENCE_KINDS
            }

    for key, notice in rows.items():
        report_key = f"runs/{notice.notice_version_id}/{revisions[key]}/report.json"
        try:
            notice.bundles = json.loads(store.get_object(report_key)).get("bundles") or []
        except ObjectNotFoundError:
            notice.bundles = None
    return list(rows.values())


def list_batch_notice_version_ids(conn: Any, batch_job_id: int) -> list[str]:
    """배치가 저장한 공고 버전(`collect_attempt.notice_version_id`가 있는 것)."""
    with conn.cursor() as cur:
        cur.execute(
            """select distinct nv.source_notice_version_id
               from housing.collect_attempt ca
               join housing.notice_version nv on nv.notice_version_id = ca.notice_version_id
               where ca.batch_job_id = %s""",
            (batch_job_id,),
        )
        return [r["source_notice_version_id"] for r in cur.fetchall()]


def main(argv: list[str] | None = None) -> int:
    from oinkoink_ai.core.config import get_settings
    from oinkoink_ai.store.db import open_connection
    from oinkoink_ai.store.object_store import S3ObjectStore

    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--batch-job", type=int, help="이 배치가 저장한 공고 버전만 표에 싣는다")
    parser.add_argument("--json", action="store_true", help="Markdown 대신 JSON")
    parser.add_argument("--out", type=Path, help="파일로 쓴다(없으면 표준 출력)")
    parser.add_argument(
        "--revision", choices=["first", "current"], default="current", help="first면 차수 0(-817)"
    )
    args = parser.parse_args(argv)

    settings = get_settings()
    with open_connection(settings) as conn:
        conn.read_only = True
        rows = list_notice_rows(conn, S3ObjectStore(settings), first=args.revision == "first")
        target_ids = list_batch_notice_version_ids(conn, args.batch_job) if args.batch_job else None
    report = build_quality_report(
        [build_notice_metrics(r) for r in rows], target_ids, args.batch_job
    )
    if args.json:
        text = json.dumps(asdict(report), ensure_ascii=False, indent=2) + "\n"
    else:
        text = build_markdown(report)
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    else:
        sys.stdout.write(text)
    return 0


# 공개 중인 공고 버전과 첫 자동 추출(차수 0, -817). 차수 0이 있는 공고 버전만
_FIRST = """
    with cur as (
        select nv.notice_version_id, nv.source_notice_version_id, 0 as rule_revision,
               n.agency, stm.supply_type_key
        from housing.notice_version nv
        join housing.notice n on n.notice_id = nv.notice_id
        left join housing.supply_type_mapping stm
          on stm.supply_type_mapping_id = n.supply_type_mapping_id
        where nv.post_status = 'ACTIVE'
          and exists (select 1 from housing.notice_revision r
                      where r.notice_version_id = nv.notice_version_id and r.rule_revision = 0)
    )"""

# 공개 중인 공고 버전과 현재 차수
_CURRENT = """
    with cur as (
        select nv.notice_version_id, nv.source_notice_version_id, nv.rule_revision,
               n.agency, stm.supply_type_key
        from housing.notice_version nv
        join housing.notice n on n.notice_id = nv.notice_id
        left join housing.supply_type_mapping stm
          on stm.supply_type_mapping_id = n.supply_type_mapping_id
        where nv.post_status = 'ACTIVE'
    )"""


def _list_rows(cur: Any, table: str, columns: str, scope: str) -> list[tuple[Any, dict[str, Any]]]:
    cur.execute(
        scope
        + f"""
        select t.notice_version_id, {columns}
        from housing.{table} t
        join cur c on c.notice_version_id = t.notice_version_id
                  and c.rule_revision = t.rule_revision"""
    )
    return [(r["notice_version_id"], r) for r in cur.fetchall()]


def _list_flag_reasons(
    m: NoticeMetrics,
    baseline: dict[str, float | None],
    product_medians: dict[str, dict[str, float]],
) -> list[str]:
    reasons = []
    if m.processing_status not in OK_STATUSES:
        reasons.append(f"처리 상태 {m.processing_status or '없음'}")
    if _is_worse(m.first_pass, baseline["first_pass"], -FIRST_PASS_DROP):
        base = _pct(baseline["first_pass"])
        reasons.append(f"첫 시도 통과율 {_pct(m.first_pass)}(중앙값 {base})")
    if _is_worse(m.unsupported, baseline["unsupported"], UNSUPPORTED_RISE):
        reasons.append(f"직접 확인 {_pct(m.unsupported)}(중앙값 {_pct(baseline['unsupported'])})")
    for k, label in EMPTY_FIELDS.items():
        base = baseline[f"empty.{k}"]
        if _is_worse(m.empty[k], base, EMPTY_RISE):
            reasons.append(f"빈 칸 {label} {_pct(m.empty[k])}(중앙값 {_pct(base)})")
    if _is_worse(m.evidence, baseline["evidence"], -EVIDENCE_DROP):
        reasons.append(f"근거 연결 {_pct(m.evidence)}(중앙값 {_pct(baseline['evidence'])})")
    medians = product_medians.get(m.supply_type_key or "")
    for k, label in COUNT_FIELDS.items():
        median = (medians or {}).get(k)
        if not median:
            continue
        value = m.counts[k]
        if value < median * OUTLIER_LOW or value > median * OUTLIER_HIGH:
            reasons.append(f"{label} {value}개(같은 상품 중앙값 {median:g})")
    return reasons


def _build_product_medians(metrics: Sequence[NoticeMetrics]) -> dict[str, dict[str, float]]:
    groups: dict[str, list[NoticeMetrics]] = defaultdict(list)
    for m in metrics:
        if m.supply_type_key:
            groups[m.supply_type_key].append(m)
    return {
        key: {k: statistics.median(m.counts[k] for m in group) for k in COUNT_FIELDS}
        for key, group in groups.items()
        if len(group) >= OUTLIER_MIN_GROUP
    }


def _is_worse(value: float | None, base: float | None, delta: float) -> bool:
    """`delta`가 양수면 기준보다 그만큼 넘게 높을 때, 음수면 넘게 낮을 때 True."""
    if value is None or base is None:
        return False
    return value > base + delta if delta > 0 else value < base + delta


def _get_failure_code(text: str) -> str:
    """「S6 NO_EVIDENCE: …」·「C-…-0128 NOT_COVERED: …」에서 이유 코드(NO_EVIDENCE 등)만."""
    head = text.split(":", 1)[0]
    match = _FAILURE_CODE.search(head)
    return match.group(0) if match else head.strip() or "(빈 이유)"


def _is_rent_blank(payload: dict[str, Any]) -> bool:
    """금액이 있다고 한 행(PRESENT)인데 보증금·월임대료가 모두 없으면 빈 칸이다.
    「원문에 없음」(NOT_STATED)·「개별 통지」(INDIVIDUAL_NOTICE)는 추출이 그렇게 읽은 것이라
    세지 않는다.
    """
    if payload.get("value_status", "PRESENT") in RENT_STATED_ABSENT:
        return False
    return _is_blank(payload, "deposit") and _is_blank(payload, "monthly_rent")


def _is_blank(payload: dict[str, Any], key: str) -> bool:
    value = payload.get(key)
    return value is None or value == "" or value == [] or value == {}


def _ratio(part: int, whole: int) -> float | None:
    return part / whole if whole else None


def _median(values: Iterable[float | None]) -> float | None:
    present = [v for v in values if v is not None]
    return statistics.median(present) if present else None


def _pct(value: float | None) -> str:
    return "-" if value is None else f"{value * 100:.0f}%"


def _pp(delta: float) -> str:
    return f"{delta * 100:.0f}%p"


if __name__ == "__main__":
    raise SystemExit(main())
