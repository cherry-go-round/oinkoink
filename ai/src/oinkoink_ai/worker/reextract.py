"""공개 차수의 일부 묶음만 다시 부르기(S15P31A303-500).

지시를 고친 뒤 공고 전체를 다시 돌리지 않고, 문제 모양(`validate/shapes.py`)에 맞는 묶음만 GMS로
다시 부른다. 나머지 묶음은 공개 차수를 만든 처리 기록(`runs/{공고 버전}/{차수}/llm/`)을 재생한다.

- 계획(`plan_notice`): 공개 차수에서 모양에 맞는 묶음, 처리 기록 유무, 예상 크레딧. 부르지 않는다.
- 다시 만들기(`rerun_notice`): DB의 공고 버전·문서 행과 S3 원본·파싱으로 입력을 다시 만들어
  파이프라인을 돈다. 파싱은 S3 기록만 쓴다(Upstage를 부르지 않는다). 결과의 공고 버전·문서 칸은
  공개 차수 값을 쓴다(정정 여부·받지 않은 문서 행은 입력에서 다시 만들 수 없다, 622·633·639).
- 비교(`diff_llm_objects`): LLM에서 나온 객체(규칙·값참조표·세대범위)만 비교한다. 검증 상태처럼
  코드가 바뀌면 달라지는 칸은 보지 않는다.
- 기록 채우기: 손으로 적재한 차수는 처리 기록이 S3에 없다. 로컬 기록을 전부 재생한 결과가 공개
  차수와 같으면 그 기록을 공개 차수 자리에 올린다(`__main__.run_reextract_backfill`).
"""

from __future__ import annotations

import json
import math
from collections.abc import Sequence
from dataclasses import dataclass, field, replace
from typing import Any

from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.store.object_store import ObjectNotFoundError, ObjectStore
from oinkoink_ai.validate.shapes import ShapeHit, find_shape_hits, list_hit_bundles
from oinkoink_ai.worker.pipeline import (
    NoticeSource,
    PipelineDeps,
    RunStatus,
    SourceFile,
    build_text_hash,
    run_notice,
)

# GMS 1k 토큰당 크레딧(입력·출력, Sonnet 5.5 실측, shim/model-test). 잘리면 다시 불러 여유를 둔다
INPUT_CREDITS_PER_KTOK = 20
OUTPUT_CREDITS_PER_KTOK = 100
RETRY_ALLOWANCE = 1.5
# 새 차수를 달지 않는 결과 칸(664): 공고 버전·문서는 공개 차수 값, 조항은 처음 생긴 차수,
# 정정 요약은 차수 칸 대신 from·to 차수가 있다
_UNSTAMPED_FIELDS = frozenset({"notice_version", "document", "clause", "change_summary"})
# 기록에 토큰이 없을 때(배치 회차·캐시 재사용 기록은 0이다) 묶음 하나 어림(500 티켓: 1천~2천5백)
DEFAULT_BUNDLE_CREDITS = 2500
_COMPARED_RULE_FIELDS = (
    "stage",
    "scope_unit",
    "subject_label",
    "household_scope_id",
    "condition",
    "base_date",
    "effect",
    "method",
    "topic_code",
)


def build_record_key(notice_version_id: str, rule_revision: int, bundle_id: str) -> str:
    return f"runs/{notice_version_id}/{rule_revision}/llm/{bundle_id}.json"


def read_record(
    store: ObjectStore, notice_version_id: str, rule_revision: int, bundle_id: str
) -> dict[str, Any] | None:
    """처리 기록 1개. 없으면 None."""
    try:
        body = store.get_object(build_record_key(notice_version_id, rule_revision, bundle_id))
    except ObjectNotFoundError:
        return None
    return json.loads(body)


def estimate_record_credits(record: dict[str, Any]) -> int:
    """처리 기록의 마지막 시도 토큰으로 다시 부를 때 크레딧을 어림한다(잘림 여유 포함).

    토큰이 0인 기록(배치 회차·캐시 재사용)은 묶음 하나 기본값이다.
    """
    attempts = record.get("attempts") or []
    usage = (attempts[-1].get("usage") if attempts else None) or {}
    credits = (
        (usage.get("input_tokens") or 0) * INPUT_CREDITS_PER_KTOK
        + (usage.get("output_tokens") or 0) * OUTPUT_CREDITS_PER_KTOK
    ) / 1000
    if not credits:
        return DEFAULT_BUNDLE_CREDITS
    return math.ceil(credits * RETRY_ALLOWANCE)


@dataclass
class PlannedNotice:
    notice_version_id: str
    rule_revision: int
    bundles: list[str]
    hits: list[ShapeHit]
    missing_records: list[str] = field(default_factory=list)
    est_credits: int = 0

    @property
    def has_records(self) -> bool:
        return not self.missing_records

    def to_json(self) -> dict[str, Any]:
        return {
            "notice_version_id": self.notice_version_id,
            "rule_revision": self.rule_revision,
            "bundles": self.bundles,
            "has_records": self.has_records,
            "missing_records": self.missing_records,
            "est_credits": self.est_credits,
            "hits": [
                {
                    "shape": h.shape,
                    "bundle_id": h.bundle_id,
                    "rule_id": h.rule_id,
                    "detail": h.detail,
                }
                for h in self.hits
            ],
        }


def plan_notice(
    result: ExtractionResult, store: ObjectStore, shapes: Sequence[str] | None = None
) -> PlannedNotice | None:
    """공개 차수 하나의 재추출 계획. 맞는 모양이 없으면 None."""
    hits = find_shape_hits(result, shapes)
    if not hits:
        return None
    version = result.notice_version[0]
    bundles = list_hit_bundles(hits)
    planned = PlannedNotice(version.notice_version_id, version.rule_revision, bundles, hits)
    for bundle_id in bundles:
        record = read_record(store, version.notice_version_id, version.rule_revision, bundle_id)
        if record is None:
            planned.missing_records.append(bundle_id)
        else:
            planned.est_credits += estimate_record_credits(record)
    return planned


class NoUpstage:
    """파싱 기록만 쓴다. S3에 없으면 Upstage를 부르지 않고 멈춘다(재추출은 파싱을 하지 않는다)."""

    def parse(self, *args: Any, **kwargs: Any) -> Any:
        raise RuntimeError("파싱 기록이 S3에 없다. 재추출은 Upstage를 부르지 않는다")


def build_source_from_revision(result: ExtractionResult, store: ObjectStore) -> NoticeSource:
    """공개 차수의 공고 버전·문서 행 → 파이프라인 입력. 파싱한 문서만 파일로 다시 읽는다."""
    version = result.notice_version[0]
    parsed = [d for d in result.document if d.parse_result_s3_key and d.s3_key]
    extra = [d for d in result.document if d not in parsed]
    files = [
        SourceFile(
            document_kind=d.document_kind,
            file_format=d.file_format,
            source_label=d.source_label,
            source_url=d.source_url,
            content=store.get_object(d.s3_key),
            source_category_label=d.source_category_label,
            added_by_retry=d.added_by_retry,
        )
        for d in parsed
        if d.s3_key is not None
    ]
    return NoticeSource(
        notice_id=version.notice_id,
        notice_version_id=version.notice_version_id,
        agency=version.agency,
        source_notice_ids=list(version.source_notice_ids),
        source_post_key=version.source_post_key,
        post_url=version.post_url,
        title=version.title,
        posted_on=version.notice_date,
        collected_at=min(d.collected_at for d in result.document),
        supply_frame=version.supply_frame,
        legal_type=version.legal_type,
        product_key=version.product_key,
        files=files,
        version_no=version.version_no,
        previous_version_id=version.previous_version_id,
        revision_reason=version.revision_reason,
        is_revision=version.is_revision,
        post_snapshot_hash=version.post_snapshot_hash,
        post_status=version.post_status,
        grouping_basis=version.grouping_basis,
        house_fixing=version.house_fixing,
        rule_revision=version.rule_revision,
        collect_status=version.collect_status,
        extra_documents=extra,
    )


def rerun_notice(
    public: ExtractionResult, deps: PipelineDeps, *, rule_revision: int
) -> tuple[ExtractionResult, dict[str, Any]]:
    """공개 차수의 입력으로 파이프라인을 다시 돈다. `deps.llm`이 재생·실제 호출을 정한다.

    결과의 공고 버전·문서 칸은 공개 차수 값이고(처리 상태만 새 값), 차수는 `rule_revision`이다.
    `deps.dry_run`이면 묶음표만 담은 보고를 돌려준다(결과는 공개 차수 그대로).
    """
    source = replace(build_source_from_revision(public, deps.store), rule_revision=rule_revision)
    run = run_notice(source, deps)
    if run.status == RunStatus.DRY_RUN:
        return public, run.report
    if run.status != RunStatus.SAVED or run.result is None:
        raise RuntimeError(f"{source.notice_version_id} 다시 만들지 못함: {run.reason}")
    return keep_public_fields(run.result, public), run.report


def keep_public_fields(new: ExtractionResult, public: ExtractionResult) -> ExtractionResult:
    """새 결과에 공개 차수의 공고 버전·문서 칸을 얹는다(처리 상태와 차수는 새 값).

    추출 객체는 모두 새 차수를 단다(664). 파이프라인은 조항·주택만 차수를 달고 나머지는 기본값
    0이라, 차수 1 이상이면 저장 검사(`store.rows._check_same_version`)에서 막혔다. 조항은
    「처음 생긴 차수」라 파이프라인 값 그대로 둔다. 정정 요약은 바뀐 쪽 차수를 새 차수로 맞춘다.
    """
    made = new.notice_version[0]
    revision = made.rule_revision
    version = public.notice_version[0].model_copy(
        update={
            "processing_status": made.processing_status,
            "processing_failure_detail": made.processing_failure_detail,
            "rule_revision": revision,
        }
    )
    stamped = {
        name: [obj.model_copy(update={"rule_revision": revision}) for obj in getattr(new, name)]
        for name in type(new).model_fields
        if name not in _UNSTAMPED_FIELDS
    }
    summaries = [s.model_copy(update={"to_rule_revision": revision}) for s in new.change_summary]
    return new.model_copy(
        update={
            **stamped,
            "notice_version": [version],
            "document": public.document,
            "change_summary": summaries,
        }
    )


def list_changed_bundles(report: dict[str, Any], records: dict[str, dict[str, Any]]) -> list[str]:
    """묶음표(dry-run 보고)의 글 해시가 처리 기록과 다른 묶음. 해시가 없는 옛 기록은 뺀다."""
    changed = []
    for bundle in report.get("bundles", []):
        record = records.get(bundle.get("bundle_id", ""))
        expected = (record or {}).get("text_sha256")
        if expected and bundle.get("text") is not None:
            if build_text_hash(bundle["text"]) != expected:
                changed.append(bundle["bundle_id"])
    return changed


def diff_llm_objects(a: ExtractionResult, b: ExtractionResult) -> list[str]:
    """LLM에서 나온 객체가 다른 id(규칙·값참조표·세대범위). 같으면 빈 목록."""
    diffs: list[str] = []
    pairs = (
        ("rule", "rule_id", _COMPARED_RULE_FIELDS),
        ("lookup_table", "lookup_table_id", None),
        ("household_scope", "household_scope_id", None),
    )
    for kind, key, fields in pairs:
        left = _index_objects(getattr(a, kind), key, fields)
        right = _index_objects(getattr(b, kind), key, fields)
        diffs += [
            f"{kind}:{oid}"
            for oid in sorted(set(left) | set(right))
            if left.get(oid) != right.get(oid)
        ]
    return diffs


def _index_objects(
    objects: Sequence[Any], key: str, fields: Sequence[str] | None
) -> dict[str, str]:
    indexed = {}
    for obj in objects:
        dumped = obj.model_dump(mode="json", by_alias=True)
        dumped.pop("rule_revision", None)
        kept = {f: dumped.get(f) for f in fields} if fields else dumped
        indexed[dumped[key]] = json.dumps(kept, sort_keys=True, ensure_ascii=False)
    return indexed


__all__ = [
    "NoUpstage",
    "PlannedNotice",
    "build_record_key",
    "build_source_from_revision",
    "diff_llm_objects",
    "estimate_record_credits",
    "keep_public_fields",
    "list_changed_bundles",
    "plan_notice",
    "read_record",
    "rerun_notice",
]
