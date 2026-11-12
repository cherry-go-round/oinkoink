"""추출 개발셋(499): 표본 고르기 → 수집·`run-local` 목록 파일 → 묶음표·문구 검사 요약.

GMS를 부르지 않는다. 파싱은 `run-local --dry-run`이 한다. 절차는 `ai/eval/devset/README.md`.

    cd ai
    uv run python -m oinkoink_ai.evaluation.devset select --mappings M --from D --to D \\
        --latest LH=70,SH=15,GH=15 --out eval/devset/devset.json
    uv run python -m oinkoink_ai.evaluation.devset collect --devset eval/devset/devset.json \\
        --mappings M --store-dir S --out-dir O
    uv run python -m oinkoink_ai.evaluation.devset summarize --runs-dir R --out F

공고 원본·파싱·처리 기록은 Git 밖에 둔다. 표본 목록(`devset.json`)만 Git에 둔다.
"""

from __future__ import annotations

import argparse
import json
import logging
import re
import sys
from collections.abc import Iterable, Mapping, Sequence
from contextlib import ExitStack
from dataclasses import asdict, dataclass
from datetime import date
from pathlib import Path
from typing import Any

from pypdf import PdfReader

from oinkoink_ai.collect import CollectedNotice, ListedNotice, collect_notices
from oinkoink_ai.collect.products import classify_product
from oinkoink_ai.collect.sh import DEFAULT_SUPPLY_TYPES
from oinkoink_ai.core.config import get_settings
from oinkoink_ai.core.logging import configure_logging
from oinkoink_ai.schema.codes import Agency, FileFormat, LegalType, SupplyFrame
from oinkoink_ai.store.collect_store import SupplyTypeMapping
from oinkoink_ai.store.object_store import FileObjectStore

logger = logging.getLogger(__name__)

# 모집공고가 아닌 글(결과·명단·발표). 배치는 이런 글도 상품으로 분류하지만 개발셋에서는 뺀다
_NOT_RECRUITING = re.compile(r"결과|명단|발표|당첨자|계약\s*안내|서류\s*제출\s*대상")
_REVISION_WORDS = re.compile(r"정정|변경|수정|재공고")
# 알려진 문제 모양(원문 문구). 이름은 결과표 열 이름이다
SCAN_PATTERNS: dict[str, re.Pattern[str]] = {
    "앞순위_아님": re.compile(r"순위에\s*해당(?:되|하)지\s*(?:않|아니)"),  # 501 「나머지 순위」
    "사회초년생": re.compile(r"사회\s*초년생"),  # 495
    "소득업무_종사기간": re.compile(r"소득\s*(?:이\s*있는\s*)?업무에?\s*종사"),  # 495
    "예비신혼": re.compile(r"예비\s*신혼"),  # 501
    "한부모": re.compile(r"한\s*부모"),  # 495
    "취업준비생": re.compile(r"취업\s*준비생"),  # 494
    "대학생": re.compile(r"대학생"),
    "고령자": re.compile(r"고령자"),
    "주거급여": re.compile(r"주거\s*급여"),
    "장애인": re.compile(r"장애인"),
}
# 묶음 하나가 이보다 길면 출력이 커서 형식을 못 맞출 수 있다(494 B14 첫 호출 실패)
LARGE_BUNDLE_CHARS = 20_000
# 쪽당 GMS 추정(338 표본 평균 315크레딧). 묶음 몫은 글자 수 비율로 나눈다
CREDITS_PER_PAGE = 315


@dataclass(frozen=True)
class Sample:
    """개발셋 표본 하나."""

    agency: Agency
    source_notice_id: str
    product_key: str
    title: str
    posted_on: str
    reason: str  # LATEST(최신순) · PRODUCT(상품 채우기)

    @property
    def notice_version_id(self) -> str:
        return f"NV-{self.agency}-{self.source_notice_id}-1"  # 배치 build_notice_source와 같다


def load_mappings(path: Path) -> list[SupplyTypeMapping]:
    """`supply_type_mapping` 행 JSON(DB에서 읽기만 해 내보낸 것) → 매핑 목록."""
    return [
        SupplyTypeMapping(
            supply_type_key=row["supply_type_key"],
            legal_type=LegalType(row["legal_type"]),
            supply_type_name=row["supply_type_name"],
            supply_frame=SupplyFrame(row["supply_frame"]),
            source_codes=list(row["source_codes"] or []),
        )
        for row in json.loads(path.read_text(encoding="utf-8"))
    ]


def select_latest_samples(
    listings: Iterable[ListedNotice],
    mappings: Sequence[SupplyTypeMapping],
    counts: Mapping[Agency, int],
) -> list[Sample]:
    """기관마다 매핑된 모집공고를 게시일 최신순으로 `counts`건씩 고른다."""
    picked: list[Sample] = []
    by_agency: dict[Agency, list[tuple[ListedNotice, SupplyTypeMapping]]] = {}
    for listed in listings:
        mapping = classify_product(listed, mappings)
        if mapping is None or _NOT_RECRUITING.search(listed.title):
            continue
        by_agency.setdefault(listed.agency, []).append((listed, mapping))
    for agency, want in counts.items():
        rows = sorted(
            by_agency.get(agency, []),
            key=lambda pair: (pair[0].posted_on or date.min, pair[0].source_notice_id),
            reverse=True,
        )
        picked += [_to_sample(listed, mapping, "LATEST") for listed, mapping in rows[:want]]
    return picked


def build_manifest(notice: CollectedNotice, mapping: SupplyTypeMapping, store_dir: Path) -> dict:
    """수집한 공고 → `run-local` 목록 파일 내용. 파싱할 파일은 배치와 같다(양식·표시용 뺌).

    파일 경로는 `store_dir` 기준 절대 경로다(목록 파일은 Git 밖 폴더에 둔다).
    """
    from oinkoink_ai.worker.batch import build_notice_source  # worker → evaluation 순환 피함

    source = build_notice_source(notice, mapping, lambda _key: b"")
    keys = {f.source_url: f.s3_key for f in notice.files}
    return {
        "notice_id": source.notice_id,
        "notice_version_id": source.notice_version_id,
        "agency": str(source.agency),
        "source_notice_ids": source.source_notice_ids,
        "source_post_key": source.source_post_key,
        "post_url": source.post_url,
        "title": source.title,
        "posted_on": source.posted_on.isoformat(),
        "collected_at": source.collected_at.isoformat(),
        "supply_frame": str(source.supply_frame),
        "legal_type": str(source.legal_type),
        "product_key": source.product_key,
        "files": [
            {
                "path": str((store_dir / str(keys[f.source_url])).resolve()),
                "document_kind": str(f.document_kind),
                "file_format": str(f.file_format),
                "source_label": f.source_label,
                "source_url": f.source_url,
                "source_category_label": f.source_category_label,
            }
            for f in source.files
        ],
    }


def count_manifest_pages(manifest: Mapping[str, Any]) -> int | None:
    """목록 파일 PDF의 쪽 수 합. HWP·HWPX·XLSX는 세지 않는다(Upstage가 센다). 못 읽으면 None."""
    pages = 0
    for item in manifest["files"]:
        if item["file_format"] != FileFormat.PDF:
            continue
        try:
            pages += len(PdfReader(item["path"]).pages)
        except Exception:  # 암호·깨진 PDF는 파싱 때 판정한다
            return None
    return pages


def scan_text(text: str) -> list[str]:
    """`SCAN_PATTERNS` 중 글에 나온 이름."""
    return [name for name, pattern in SCAN_PATTERNS.items() if pattern.search(text)]


def summarize_dry_run(report: Mapping[str, Any]) -> dict[str, Any]:
    """`run-local --dry-run` 처리 기록 → 공고 한 줄 요약과 묶음별 신호."""
    pages = sum(d.get("pages") or 0 for d in report["documents"])
    targets = [b for b in report["bundles"] if b["skip_reason"] is None]
    total_chars = sum(b["chars"] for b in targets) or 1
    est = CREDITS_PER_PAGE * pages
    bundles = [
        {
            "bundle_id": b["bundle_id"],
            "clause_kind": b["clause_kind"],
            "title": " > ".join(b["section_path"]),
            "chars": b["chars"],
            "est_credits": round(est * b["chars"] / total_chars),
            "large": b["chars"] > LARGE_BUNDLE_CHARS,
            "unresolved_refs": b["unresolved_refs"],
            "hits": scan_text(b["text"]),
        }
        for b in targets
    ]
    failed = [d for d in report["documents"] if d.get("failure")]
    return {
        "notice_version_id": report["notice_version_id"],
        "pages": pages,
        "failed_documents": [d["failure"] for d in failed],
        "tracks": len(report.get("tracks", [])),
        "missing_tiers": report.get("missing_tiers", []),  # 510 경로 붕괴 검사
        "bundles": len(report["bundles"]),
        "extract_bundles": len(targets),
        "large_bundles": sum(b["large"] for b in bundles),
        "unresolved_refs": sum(b["unresolved_refs"] for b in bundles),
        "est_credits": est,
        "hits": sorted({h for b in bundles for h in b["hits"]}),
        "bundle_rows": bundles,
    }


def _to_sample(listed: ListedNotice, mapping: SupplyTypeMapping, reason: str) -> Sample:
    return Sample(
        agency=listed.agency,
        source_notice_id=listed.source_notice_id,
        product_key=mapping.supply_type_key,
        title=listed.title,
        posted_on=listed.posted_on.isoformat() if listed.posted_on else "",
        reason=reason,
    )


def _parse_counts(text: str) -> dict[Agency, int]:
    pairs = (item.split("=") for item in text.split(",") if item)
    return {Agency(name.strip().upper()): int(n) for name, n in pairs}


def _read_samples(path: Path) -> list[Sample]:
    rows = json.loads(path.read_text(encoding="utf-8"))["samples"]
    return [Sample(**{**row, "agency": Agency(row["agency"])}) for row in rows]


def _run_select(args: argparse.Namespace) -> int:
    from oinkoink_ai.worker.__main__ import create_collector

    settings = get_settings()
    mappings = load_mappings(args.mappings)
    counts = _parse_counts(args.latest)
    listings: list[ListedNotice] = []
    with ExitStack() as stack:
        for agency in counts:
            collector = create_collector(agency, settings, stack, _list_types(agency))
            listings += collector.fetch_notices(args.start, args.end)
    samples = select_latest_samples(listings, mappings, counts)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    data = {
        "listed_from": args.start.isoformat(),
        "listed_to": args.end.isoformat(),
        "samples": [{**asdict(s), "agency": str(s.agency)} for s in samples],
    }
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for agency in counts:
        mine = [s for s in samples if s.agency is agency]
        dates = sorted(s.posted_on for s in mine)
        revisions = sum(bool(_REVISION_WORDS.search(s.title)) for s in mine)
        print(f"{agency} {len(mine)}건 {dates[:1]}~{dates[-1:]} 정정류 {revisions}")
    return 0


def _run_collect(args: argparse.Namespace) -> int:
    from oinkoink_ai.worker.__main__ import create_collector

    settings = get_settings()
    mappings = {m.supply_type_key: m for m in load_mappings(args.mappings)}
    samples = _read_samples(args.devset)
    meta = json.loads(args.devset.read_text(encoding="utf-8"))
    store = FileObjectStore(args.store_dir)
    (args.out_dir / "manifests").mkdir(parents=True, exist_ok=True)
    rows = []
    with ExitStack() as stack:
        for agency in sorted({s.agency for s in samples}):
            wanted = {s.source_notice_id: s for s in samples if s.agency is agency}
            collector = create_collector(agency, settings, stack, _list_types(agency))
            result = collect_notices(
                collector,
                store,
                date.fromisoformat(meta["listed_from"]),
                date.fromisoformat(meta["listed_to"]),
                skip=lambda listed, ids=wanted: listed.source_notice_id not in ids,
            )
            (args.out_dir / f"collect-{agency.lower()}.json").write_text(
                json.dumps(result.to_json_dict(), ensure_ascii=False, indent=1, default=str),
                encoding="utf-8",
            )
            for notice in result.notices:
                sample = wanted[notice.source_notice_id]
                manifest = build_manifest(notice, mappings[sample.product_key], args.store_dir)
                path = args.out_dir / "manifests" / f"{sample.notice_version_id}.json"
                path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8")
                rows.append(
                    {
                        "notice_version_id": sample.notice_version_id,
                        "product_key": sample.product_key,
                        "collect_status": str(notice.collect_status),
                        "files": len(manifest["files"]),
                        "pages": count_manifest_pages(manifest),
                    }
                )
            missing = sorted(set(wanted) - {n.source_notice_id for n in result.notices})
            if missing:
                logger.warning("%s 목록에 없어 받지 못한 표본: %s", agency, missing)
    (args.out_dir / "collected.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    pages = sum(r["pages"] or 0 for r in rows)
    unknown = [r["notice_version_id"] for r in rows if r["pages"] is None]
    print(f"수집 {len(rows)}/{len(samples)}건, PDF {pages}쪽, 쪽 수 못 센 공고 {unknown}")
    return 0


def _run_summarize(args: argparse.Namespace) -> int:
    rows = [
        summarize_dry_run(json.loads(path.read_text(encoding="utf-8")))
        for path in sorted(args.runs_dir.glob("*/report.json"))
    ]
    args.out.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"공고 {len(rows)}건, 쪽 {sum(r['pages'] for r in rows)}, "
          f"추정 {sum(r['est_credits'] for r in rows)}크레딧")  # fmt: skip
    for name in SCAN_PATTERNS:
        print(f"  {name}: {sum(name in r['hits'] for r in rows)}건")
    return 0


def _list_types(agency: Agency) -> list[str]:
    """목록을 받을 유형 코드. LH는 행복주택(신혼희망) 39도 받는다. SH·GH는 전체."""
    if agency is Agency.LH:
        return ["06", "13", "39"]
    return list(DEFAULT_SUPPLY_TYPES) if agency is Agency.SH else []


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m oinkoink_ai.evaluation.devset")
    commands = parser.add_subparsers(dest="command", required=True)
    select = commands.add_parser("select", help="목록을 받아 최신 표본을 고른다(상세·첨부 안 받음)")
    select.add_argument("--mappings", type=Path, required=True)
    select.add_argument("--from", dest="start", type=date.fromisoformat, required=True)
    select.add_argument("--to", dest="end", type=date.fromisoformat, required=True)
    select.add_argument("--latest", required=True, help="기관=건수(쉼표). 예: LH=70,SH=15,GH=15")
    select.add_argument("--out", type=Path, required=True)
    collect = commands.add_parser("collect", help="표본만 상세·첨부를 받고 목록 파일을 만든다")
    collect.add_argument("--devset", type=Path, required=True)
    collect.add_argument("--mappings", type=Path, required=True)
    collect.add_argument("--store-dir", type=Path, required=True)
    collect.add_argument("--out-dir", type=Path, required=True)
    summarize = commands.add_parser("summarize", help="dry-run 처리 기록을 문제 신호표로")
    summarize.add_argument("--runs-dir", type=Path, required=True)
    summarize.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    settings = get_settings()
    configure_logging(settings.log_level, settings.list_secret_values())  # LH 키를 가린다
    runners = {"select": _run_select, "collect": _run_collect, "summarize": _run_summarize}
    return runners[args.command](args)


if __name__ == "__main__":
    sys.exit(main())
