"""추출 정확도 체크리스트 채점(545): 원문 정답(일정·금액·서류)과 추출 결과를 맞춰 본다. 크레딧 0.

    cd ai
    uv run python -m oinkoink_ai.evaluation.extraction_check \
        --extraction-dir <추출 결과 폴더> [--answers-dir ai/eval/extraction] [--out 표.md] [--json]

`--extraction-dir` 아래 `extraction-result.json`을 모두 찾아 공고 버전 id로 정답과 맞춘다.
정답 형식과 범위는 `ai/eval/extraction/README.md`에 있다. 파일만 읽는다(LLM·DB 없음).

- 일정: 정답 일정마다 같은 `event`의 추출 일정과 1:1로 짝짓는다(날짜가 많이 맞는 쌍부터). 같은
  종류에서 짝이 없으면 날짜가 모두 같은 다른 종류의 일정과 짝짓고 「종류 다름」으로 센다. 공고일은
  일정 행이 없어도 공고 버전의 `notice_date`로 본다.
- 금액: 정답 값이 그 종류의 추출 칸에 있으면 일치다(`_PRIMARY`). 다른 칸에만 있으면 「다른 칸」으로
  따로 센다. 행(가구원수·주택형)까지는 맞추지 않는다.
- 서류: 서류명에서 공백·기호를 뺀 글이 같거나 서로 포함되면 대응이다. 1:1로 짝짓는다. 짝이 없는
  정답 서류는 추출 서류의 설명 칸(`_DOC_TEXT_KEYS`)에 이름이 있으면 「묶음 안」으로 센다. 추출은
  「A 또는 B」 칸을 서류 하나로 두고 이름들을 설명에 적기 때문이다.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

# ai/eval/extraction (src/oinkoink_ai/evaluation/extraction_check.py 기준)
DEFAULT_ANSWERS_DIR = Path(__file__).parents[3] / "eval" / "extraction"
# 정답 금액의 종류 → 단위
AMOUNT_UNITS = {
    "INCOME": "KRW",
    "ASSET": "KRW",
    "CAR": "KRW",
    "DEPOSIT": "KRW",
    "MONTHLY_RENT": "KRW",
    "AREA": "M2",
    "SUPPORT_LIMIT": "KRW",
}
# 정답 금액의 종류 → 그 값을 찾을 추출 칸(숫자 모음 이름, `list_extracted_numbers`)
_PRIMARY = {
    "INCOME": ("lookup:INCOME_THRESHOLD", "rule"),
    "ASSET": ("lookup:ASSET_THRESHOLD", "lookup:LIMIT", "rule"),
    "CAR": ("lookup:ASSET_THRESHOLD", "lookup:LIMIT", "rule"),
    "DEPOSIT": ("rent:deposit",),
    "MONTHLY_RENT": ("rent:monthly_rent",),
    "AREA": ("area",),
    "SUPPORT_LIMIT": ("lookup:SUPPORT_LIMIT", "lookup:LIMIT", "rule", "rent:deposit"),
}
AREA_TOLERANCE = 0.005
# 서류명 대응에서 포함 관계를 볼 최소 글자 수
MIN_CONTAINED_LENGTH = 2
# 추출 서류에서 묶인 서류 이름이 적히는 칸
_DOC_TEXT_KEYS = ("name", "source_label", "issue_notes", "per_member", "reason_text")
_NAME_NOISE = re.compile(r"[\s·･ㆍ․‧.,()\[\]{}「」『』<>'\"‘’“”:;~∼/\\\-–—_*※]")


def run_extraction_check(extraction_dir: Path, answers_dir: Path) -> dict[str, Any]:
    """정답이 있는 공고를 모두 채점한다. 추출 결과가 없는 공고는 `missing`에 적는다."""
    extractions = load_extractions(extraction_dir)
    notices = []
    missing = []
    for answer in list_answers(answers_dir):
        extraction = extractions.get(answer["notice_version_id"])
        if extraction is None:
            missing.append(answer["notice_version_id"])
            continue
        notices.append(score_notice(answer, extraction))
    total: Counter[str] = Counter()
    for notice in notices:
        total.update(notice["counts"])
    return {"notices": notices, "total": dict(total), "missing": missing}


def score_notice(answer: dict[str, Any], extraction: dict[str, Any]) -> dict[str, Any]:
    """공고 하나의 일정·금액·서류 채점. `counts`는 합산할 수 있는 건수다."""
    schedules = score_schedules(answer["schedules"], list_extracted_schedules(extraction))
    amounts = score_amounts(answer["amounts"], list_extracted_numbers(extraction))
    documents = score_documents(answer["documents"], extraction.get("doc_requirement", []))
    return {
        "notice_version_id": answer["notice_version_id"],
        "title": answer["title"],
        "status": answer["status"],
        "counts": {**schedules["counts"], **amounts["counts"], **documents["counts"]},
        "schedule_misses": schedules["misses"],
        "amount_misses": amounts["misses"],
        "amount_elsewhere": amounts["elsewhere"],
        "document_misses": documents["misses"],
        "document_extras": documents["extras"],
    }


# ---- 입력 --------------------------------------------------------------------


def load_extractions(root: Path) -> dict[str, dict[str, Any]]:
    """`root` 아래 `extraction-result.json`을 모두 읽어 공고 버전 id로 맞춘다."""
    found = {}
    for path in sorted(root.rglob("extraction-result.json")):
        extraction = json.loads(path.read_text(encoding="utf-8"))
        found[extraction["notice_version"][0]["notice_version_id"]] = extraction
    return found


def list_answers(answers_dir: Path) -> list[dict[str, Any]]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(answers_dir.glob("*.json"))]


# ---- 일정 --------------------------------------------------------------------


def list_extracted_schedules(extraction: dict[str, Any]) -> list[dict[str, Any]]:
    """추출 일정. 공고일 일정 행이 없으면 공고 버전의 `notice_date`를 공고일 일정으로 더한다."""
    items = list(extraction.get("schedule_item", []))
    notice_date = extraction["notice_version"][0].get("notice_date")
    if notice_date and not any(item.get("event") == "NOTICE" for item in items):
        items.append({"event": "NOTICE", "date_status": "FIXED", "starts_at": notice_date})
    return items


def score_schedules(expected: list[dict[str, Any]], extracted: list[dict[str, Any]]) -> dict:
    """날짜 일치(정답의 시작일·종료일 가운데 맞은 수), 날짜 상태 일치, 종류 일치."""
    pairs = []
    for i, exp in enumerate(expected):
        for j, ext in enumerate(extracted):
            dates = _count_same_dates(exp, ext)
            same_event = exp["event"] == ext.get("event")
            same_status = exp["date_status"] == ext.get("date_status")
            if same_event or (dates and dates == _count_dates(exp)):
                pairs.append((same_event, dates, same_status, -i, -j))
    matched: dict[int, int] = {}
    used: set[int] = set()
    for _same_event, _dates, _same_status, i, j in sorted(pairs, reverse=True):
        if -i not in matched and -j not in used:
            matched[-i] = -j
            used.add(-j)

    counts = Counter(dict.fromkeys(_SCHEDULE_KEYS, 0))
    misses = []
    for i, exp in enumerate(expected):
        ext = extracted[matched[i]] if i in matched else None
        dates = _count_same_dates(exp, ext) if ext else 0
        same_status = bool(ext) and exp["date_status"] == ext.get("date_status")
        same_event = bool(ext) and exp["event"] == ext.get("event")
        counts["schedules"] += 1
        counts["schedule_dates"] += _count_dates(exp)
        counts["schedule_dates_match"] += dates
        counts["schedule_status_match"] += same_status
        counts["schedule_event_match"] += same_event
        counts["schedule_unmatched"] += ext is None
        counts[f"schedule_{exp['event']}"] += 1
        counts[f"schedule_{exp['event']}_paired"] += ext is not None
        if ext is None or dates < _count_dates(exp) or not same_status or not same_event:
            misses.append(
                {
                    "id": exp["id"],
                    "label": exp["label"],
                    "page": exp["page"],
                    "expected": _describe_schedule(exp),
                    "actual": _describe_schedule(ext) if ext else None,
                }
            )
    counts["schedule_extras"] = len(extracted) - len(used)
    return {"counts": dict(counts), "misses": misses}


_SCHEDULE_KEYS = (
    "schedules schedule_dates schedule_dates_match schedule_status_match schedule_event_match "
    "schedule_unmatched schedule_extras"
).split()


def _count_dates(item: dict[str, Any]) -> int:
    return sum(1 for key in ("starts_at", "ends_at") if item.get(key))


def _count_same_dates(exp: dict[str, Any], ext: dict[str, Any]) -> int:
    """정답의 시작일·종료일 가운데 추출과 같은 날짜 수. 시각은 빼고 날짜만 본다."""
    ext_start, ext_end = _to_date(ext.get("starts_at")), _to_date(ext.get("ends_at"))
    same = 0
    if exp.get("starts_at"):
        # 「○일까지」만 적힌 일정은 추출이 종료일만 채운다
        same += exp["starts_at"] in (ext_start, ext_end if ext_start is None else None)
    if exp.get("ends_at"):
        # 하루짜리 일정은 추출이 시작일만 채운다
        same += exp["ends_at"] == (ext_end or ext_start)
    return same


def _to_date(value: str | None) -> str | None:
    return value[:10] if value else None


def _describe_schedule(item: dict[str, Any]) -> str:
    dates = "~".join(_to_date(item.get(key)) or "" for key in ("starts_at", "ends_at"))
    return f"{item.get('event')} {item.get('date_status')} {dates}".rstrip("~ ")


# ---- 금액 --------------------------------------------------------------------


def list_extracted_numbers(extraction: dict[str, Any]) -> dict[str, list[float]]:
    """추출 결과의 숫자를 칸 종류별로 모은다. 금액 채점이 정답 값을 여기서 찾는다."""
    pools: dict[str, list[float]] = {}

    def add(name: str, value: Any) -> None:
        if isinstance(value, int | float) and not isinstance(value, bool):
            pools.setdefault(name, []).append(value)

    for table in extraction.get("lookup_table", []):
        for value in table.get("cells", {}).values():
            add(f"lookup:{table.get('table_kind')}", value)
    for rule in extraction.get("rule", []):
        for value in _list_constants(rule):
            add("rule", value)
    for rent in extraction.get("rent_condition", []):
        add("rent:deposit", rent.get("deposit"))
        add("rent:deposit", rent.get("installment_initial"))
        for value in (rent.get("deposit_breakdown") or {}).values():
            add("rent:deposit", value)
        add("rent:monthly_rent", rent.get("monthly_rent"))
        add("rent:other", rent.get("max_conversion_deposit"))
        add("rent:other", rent.get("max_conversion_rent"))
        add("rent:other", rent.get("min_conversion_deposit"))
        add("rent:other", rent.get("min_conversion_rent"))
        add("area", rent.get("exclusive_area_m2"))
    for house in extraction.get("house", []):
        add("area", house.get("exclusive_area_m2"))
    return pools


def score_amounts(expected: list[dict[str, Any]], pools: dict[str, list[float]]) -> dict:
    """정답 값이 그 종류의 칸에 있으면 일치, 다른 칸에만 있으면 `elsewhere`."""
    counts = Counter(dict.fromkeys(("amounts", "amounts_match", "amounts_elsewhere"), 0))
    misses, elsewhere = [], []
    for item in expected:
        counts["amounts"] += 1
        counts[f"amounts_{item['kind']}"] += 1
        primary = [v for name in _PRIMARY[item["kind"]] for v in pools.get(name, [])]
        if _has_value(item, primary):
            counts["amounts_match"] += 1
            counts[f"amounts_{item['kind']}_match"] += 1
            continue
        found_in = sorted(name for name, values in pools.items() if _has_value(item, values))
        row = {k: item[k] for k in ("id", "kind", "label", "value", "page")}
        if found_in:
            counts["amounts_elsewhere"] += 1
            elsewhere.append({**row, "found_in": found_in})
        else:
            misses.append(row)
    return {"counts": dict(counts), "misses": misses, "elsewhere": elsewhere}


def _has_value(item: dict[str, Any], values: list[float]) -> bool:
    if item["unit"] == "M2":
        return any(abs(v - item["value"]) < AREA_TOLERANCE for v in values)
    return item["value"] in values


def _list_constants(node: Any) -> list[float]:
    """규칙 안의 숫자 상수(`{"const": n}`)를 모두 찾는다."""
    if isinstance(node, dict):
        found = [] if isinstance(node.get("const"), bool) else [node.get("const")]
        return [v for v in found if isinstance(v, int | float)] + [
            v for child in node.values() for v in _list_constants(child)
        ]
    if isinstance(node, list):
        return [v for child in node for v in _list_constants(child)]
    return []


# ---- 서류 --------------------------------------------------------------------


def score_documents(expected: list[dict[str, Any]], extracted: list[dict[str, Any]]) -> dict:
    """recall(대응된 정답 서류)과 과잉(정답과 대응되지 않은 추출 서류)."""
    exp_names = [{_squash(n) for n in (e["name"], *e.get("aliases", []))} for e in expected]
    ext_names = [{_squash(d.get("name") or ""), _squash(d.get("source_label") or "")} - {""}
                 for d in extracted]  # fmt: skip
    pairs = []
    for i, names in enumerate(exp_names):
        for j, others in enumerate(ext_names):
            score = max((_get_name_overlap(a, b) for a in names for b in others), default=0)
            if score:
                pairs.append((score, -i, -j))
    matched: dict[int, int] = {}
    used: set[int] = set()
    for _score, i, j in sorted(pairs, reverse=True):
        if -i not in matched and -j not in used:
            matched[-i] = -j
            used.add(-j)
    # 짝이 없는 정답 서류: 추출 서류의 설명 칸에 이름이 있으면 「묶음 안」
    blobs = [_squash(" ".join(str(d.get(k) or "") for k in _DOC_TEXT_KEYS)) for d in extracted]
    bundled: set[int] = set()
    for i, names in enumerate(exp_names):
        if i in matched:
            continue
        holders = [
            j
            for j, blob in enumerate(blobs)
            if any(len(n) >= MIN_CONTAINED_LENGTH and n in blob for n in names)
        ]
        if holders:
            bundled.add(i)
            used.update(holders)
    misses = [
        {"id": e["id"], "name": e["name"], "page": e["page"]}
        for i, e in enumerate(expected)
        if i not in matched and i not in bundled
    ]
    extras = [d.get("name") for j, d in enumerate(extracted) if j not in used]
    counts = {
        "documents": len(expected),
        "documents_match": len(matched) + len(bundled),
        "documents_bundled": len(bundled),
        "documents_extracted": len(extracted),
        "documents_extra": len(extras),
    }
    return {"counts": counts, "misses": misses, "extras": extras}


def _squash(name: str) -> str:
    return _NAME_NOISE.sub("", name)


def _get_name_overlap(a: str, b: str) -> float:
    """같으면 2, 한쪽이 다른 쪽에 들어 있으면 짧은 쪽 ÷ 긴 쪽(0~1), 아니면 0."""
    if a == b:
        return 2.0
    short, long = sorted((a, b), key=len)
    if len(short) >= MIN_CONTAINED_LENGTH and short in long:
        return len(short) / len(long)
    return 0.0


# ---- 출력 --------------------------------------------------------------------


def build_markdown(report: dict[str, Any]) -> str:
    lines = [
        "| 공고 버전 | 일정 날짜 | 날짜 상태 | 일정 종류 | 금액 | 서류 recall | 서류 과잉 |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    rows = [(n["notice_version_id"], n["counts"]) for n in report["notices"]]
    for name, c in [*rows, ("**합계**", report["total"])]:
        lines.append(
            f"| {name} | {_frac(c, 'schedule_dates_match', 'schedule_dates')} "
            f"| {_frac(c, 'schedule_status_match', 'schedules')} "
            f"| {_frac(c, 'schedule_event_match', 'schedules')} "
            f"| {_frac(c, 'amounts_match', 'amounts')} "
            f"| {_frac(c, 'documents_match', 'documents')} "
            f"| {c.get('documents_extra', 0)}/{c.get('documents_extracted', 0)} |"
        )
    total = report["total"]
    kinds = ", ".join(
        f"{kind} {_frac(total, f'amounts_{kind}_match', f'amounts_{kind}')}"
        for kind in AMOUNT_UNITS
        if total.get(f"amounts_{kind}")
    )
    lines += [
        "",
        f"- 일정: 날짜 {_pct(total, 'schedule_dates_match', 'schedule_dates')}, "
        f"날짜 상태 {_pct(total, 'schedule_status_match', 'schedules')}, "
        f"종류 {_pct(total, 'schedule_event_match', 'schedules')}. "
        f"짝 없는 정답 일정 {total.get('schedule_unmatched', 0)}, "
        f"정답에 없는 추출 일정 {total.get('schedule_extras', 0)}",
        "  - 종류별 짝지어진 정답 일정: "
        + ", ".join(
            f"{key[9:]} {_frac(total, f'{key}_paired', key)}"
            for key in sorted(total)
            if key.startswith("schedule_") and key[9:].isupper()
        ),
        f"- 금액: {_pct(total, 'amounts_match', 'amounts')}"
        f"(다른 칸에서 찾은 값 {total.get('amounts_elsewhere', 0)}은 일치로 세지 않았다). {kinds}",
        f"- 서류: recall {_pct(total, 'documents_match', 'documents')}"
        f"(그중 묶음 안에서 찾은 서류 {total.get('documents_bundled', 0)}), "
        f"과잉 {total.get('documents_extra', 0)}/{total.get('documents_extracted', 0)}",
    ]
    if report["missing"]:
        lines.append(f"- 추출 결과가 없어 채점하지 않은 공고: {', '.join(report['missing'])}")
    for notice in report["notices"]:
        lines += _build_miss_lines(notice)
    return "\n".join(lines) + "\n"


def _build_miss_lines(notice: dict[str, Any]) -> list[str]:
    lines = ["", f"### {notice['notice_version_id']} — 맞지 않은 항목"]
    for m in notice["schedule_misses"]:
        lines.append(
            f"- 일정 {m['id']}(p.{m['page']}) {m['label']}: "
            f"{m['expected']} ≠ {m['actual'] or '없음'}"
        )
    for m in notice["amount_misses"]:
        lines.append(
            f"- 금액 {m['id']}(p.{m['page']}) {m['kind']} {m['label']}: {m['value']:,} 없음"
        )
    for m in notice["amount_elsewhere"]:
        lines.append(
            f"- 금액 {m['id']}(p.{m['page']}) {m['kind']} {m['label']}: {m['value']:,} "
            f"다른 칸({', '.join(m['found_in'])})"
        )
    for m in notice["document_misses"]:
        lines.append(f"- 서류 {m['id']}(p.{m['page']}) {m['name']}: 없음")
    if notice["document_extras"]:
        lines.append(f"- 정답에 없는 추출 서류: {', '.join(notice['document_extras'])}")
    return lines if len(lines) > 2 else []


def _frac(counts: dict[str, int], part: str, whole: str) -> str:
    return f"{counts.get(part, 0)}/{counts[whole]}" if counts.get(whole) else "—"


def _pct(counts: dict[str, int], part: str, whole: str) -> str:
    if not counts.get(whole):
        return "—"
    return f"{counts.get(part, 0)}/{counts[whole]}({counts.get(part, 0) / counts[whole]:.1%})"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--extraction-dir", type=Path, required=True)
    parser.add_argument("--answers-dir", type=Path, default=DEFAULT_ANSWERS_DIR)
    parser.add_argument("--json", action="store_true", help="Markdown 대신 JSON")
    parser.add_argument("--out", type=Path, help="파일로 쓴다(없으면 표준 출력)")
    args = parser.parse_args(argv)

    report = run_extraction_check(args.extraction_dir, args.answers_dir)
    if args.json:
        text = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    else:
        text = build_markdown(report)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text, encoding="utf-8")
    else:
        # Windows 콘솔(cp949)은 표의 「—」를 쓰지 못한다
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")
        sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
