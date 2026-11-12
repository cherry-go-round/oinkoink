"""정정 요약(change_summary, 스키마 4.8·결정 9·3.2 P20, 607).

정정으로 생긴 새 버전과 직전 버전의 추출 결과를 `natural_key`로 맞춰 코드로 비교한다. LLM은 쓰지
않는다(크레딧 0).

- 같은 행: 객체 종류별로 `natural_key`가 같으면 같은 행. 한쪽에만 있으면 추가·삭제다.
- 비교 칸: id·근거·원문 표기·순서·검증 상태 칸은 뺀다. 다른 객체를 가리키는 id는 그 객체의
  `natural_key`로 바꿔 비교한다(버전마다 id가 다르다).
- 노이즈: 근거 조항의 `text_hash`가 모두 상대 버전 조항에 있으면 값이 달라도 바뀐 항목으로 세지
  않고 `excluded_noise`에 둔다(LLM 재추출 흔들림, 120 Q5).
- 일정·임대조건·공급 배정·전환 기준은 값 전후를 보이고(`before`·`after`는 바뀐 칸만 담은 객체),
  신청자격(등급 필수 규칙과 그 값참조표·세대범위)·서류는 개수와 근거만 보인다.
- 조항 해시는 바뀐 조항 수를 세는 데만 쓴다.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from oinkoink_ai.schema.codes import (
    ChangeItemKind,
    ChangeKind,
    ChangeSummaryStatus,
    Grade,
    ProcessingStatus,
)
from oinkoink_ai.schema.models import (
    ChangeEvidence,
    ChangeItem,
    ChangeSummary,
    ChangeSummaryCounts,
)
from oinkoink_ai.schema.result import ExtractionResult

# (결과 칸 = 객체 이름, 요약 항목 종류). 이 순서로 항목을 둔다
_COMPARED: tuple[tuple[str, ChangeItemKind], ...] = (
    ("schedule_item", ChangeItemKind.SCHEDULE),
    ("rent_condition", ChangeItemKind.RENT),
    ("supply_allocation", ChangeItemKind.SUPPLY),
    ("conversion_rule", ChangeItemKind.CONVERSION),
    ("rule", ChangeItemKind.ELIGIBILITY),
    ("lookup_table", ChangeItemKind.ELIGIBILITY),
    ("household_scope", ChangeItemKind.ELIGIBILITY),
    ("doc_requirement", ChangeItemKind.DOC),
)
# id를 natural_key로 바꿔 줄 객체(다른 객체가 가리키는 것)
_REFERENCED = (
    "apply_track",
    "recruit_group",
    "recruit_unit",
    "house",
    "supply_allocation",
    "rule",
    "household_scope",
    "lookup_table",
    "rent_condition",
    "conversion_rule",
    "doc_requirement",
    "schedule_item",
    "notice_action",
    "duplicate_restriction",
)
# 값 전후를 보이는 종류와, 추가·삭제일 때 보일 칸
_SHOWN_FIELDS: dict[ChangeItemKind, tuple[str, ...]] = {
    ChangeItemKind.SCHEDULE: ("date_status", "starts_at", "ends_at"),
    ChangeItemKind.RENT: ("value_status", "deposit", "monthly_rent", "exclusive_area_m2"),
    ChangeItemKind.SUPPLY: ("units", "waitlist_units"),
    ChangeItemKind.CONVERSION: ("annual_rate", "step_amount", "limit"),
}
# 뜻이 아니라 원문 표기·순서·근거·검증 상태인 칸. 비교하지 않는다
_IGNORED_FIELDS = frozenset(
    {
        "notice_version_id",
        "rule_revision",
        "natural_key",
        "evidence_clause_ids",
        "source_clause_ids",
        "source_label",
        "source_text",
        "subject_label",
        "source_order",
        "display_order",
        "reason_text",
        "amount_basis_note",
        "formula_text",
        "self_check_question",
        "conflict_group",
        "validation_status",
        "failure_reasons",
    }
)
NOISE_REASON = "SAME_EVIDENCE_TEXT"


def build_change_summary(previous: ExtractionResult, current: ExtractionResult) -> ChangeSummary:
    """직전 버전 → 새 버전 정정 요약. 한쪽이라도 처리에 실패한 버전이면 NOT_COMPUTED다."""
    before_version, after_version = previous.notice_version[0], current.notice_version[0]
    base = {
        "change_summary_id": _create_change_summary_id(previous, current),
        "notice_id": after_version.notice_id,
        "from_version_id": before_version.notice_version_id,
        "to_version_id": after_version.notice_version_id,
        "from_rule_revision": before_version.rule_revision,
        "to_rule_revision": after_version.rule_revision,
    }
    failed = ProcessingStatus.FAILED
    if failed in (before_version.processing_status, after_version.processing_status):
        return ChangeSummary(**base, status=ChangeSummaryStatus.NOT_COMPUTED)
    before_hashes = {c.text_hash for c in previous.clause}
    after_hashes = {c.text_hash for c in current.clause}
    old, new = _Side(previous, after_hashes), _Side(current, before_hashes)
    items: list[ChangeItem] = []
    noise: list[dict[str, Any]] = []
    for object_kind, item_kind in _COMPARED:
        old_rows, new_rows = old.list_rows(object_kind), new.list_rows(object_kind)
        for key in sorted(old_rows.keys() | new_rows.keys()):
            item = _compare_row(
                object_kind, item_kind, key, old_rows.get(key), new_rows.get(key), old, new
            )
            if item is None:
                continue
            side, row = (
                (old, old_rows[key]) if item.change is ChangeKind.REMOVED else (new, new_rows[key])
            )
            if side.is_noise(row):
                noise.append(
                    {
                        "object_kind": object_kind,
                        "natural_key": key,
                        "change": item.change,
                        "reason": NOISE_REASON,
                    }  # fmt: skip
                )
                continue
            items.append(item)
    return ChangeSummary(
        **base,
        status=ChangeSummaryStatus.COMPUTED if items else ChangeSummaryStatus.NO_DIFF,
        changed_clause_count=sum(1 for c in current.clause if c.text_hash not in before_hashes),
        counts=_count_items(items),
        items=items,
        excluded_noise=noise,
    )


def create_failed_change_summary(
    previous: ExtractionResult, current: ExtractionResult
) -> ChangeSummary:
    """비교에 실패한 버전 쌍. 항목 없이 FAILED로 남긴다(공고 처리 결과는 그대로)."""
    before_version, after_version = previous.notice_version[0], current.notice_version[0]
    return ChangeSummary(
        change_summary_id=_create_change_summary_id(previous, current),
        notice_id=after_version.notice_id,
        from_version_id=before_version.notice_version_id,
        to_version_id=after_version.notice_version_id,
        from_rule_revision=before_version.rule_revision,
        to_rule_revision=after_version.rule_revision,
        status=ChangeSummaryStatus.FAILED,
    )


def _create_change_summary_id(previous: ExtractionResult, current: ExtractionResult) -> str:
    to_id = current.notice_version[0].notice_version_id.removeprefix("NV-")
    return f"CS-{to_id}-{previous.notice_version[0].version_no}"


class _Side:
    """비교 한쪽 버전: 객체 종류별 natural_key → 행(비교용 칸), 조항 해시, 상대 버전 해시."""

    def __init__(self, result: ExtractionResult, other_hashes: set[str]):
        self.version_id = result.notice_version[0].notice_version_id
        self._result = result
        self._other_hashes = other_hashes
        self._clause_hashes = {c.clause_id: c.text_hash for c in result.clause}
        self.track_labels = {t.apply_track_id: t.source_label for t in result.apply_track}
        # 공고 버전 자신을 가리키는 칸(전환 기준 applies_to.ref 등)도 버전과 상관없게 맞춘다
        self.keys_by_id: dict[str, str] = {self.version_id: "notice_version"}
        for name in _REFERENCED:
            for obj in getattr(result, name):
                self.keys_by_id[getattr(obj, f"{name}_id")] = f"{name}:{obj.natural_key}"

    def list_rows(self, object_kind: str) -> dict[str, Any]:
        objects = getattr(self._result, object_kind)
        if object_kind == "rule":  # 신청자격은 등급 필수 규칙만(4.8)
            objects = [r for r in objects if r.grade is Grade.REQUIRED]
        return {obj.natural_key: obj for obj in objects}

    def to_values(self, object_kind: str, obj: Any) -> dict[str, Any]:
        """비교할 칸만, id는 natural_key로 바꾼 값."""
        dumped = obj.model_dump(mode="json")
        own_id = f"{object_kind}_id"
        return {
            name: self._replace_ids(value)
            for name, value in dumped.items()
            if name != own_id and name not in _IGNORED_FIELDS
        }

    def is_noise(self, obj: Any) -> bool:
        hashes = {self._clause_hashes.get(c) for c in obj.evidence_clause_ids}
        return bool(hashes) and None not in hashes and hashes <= self._other_hashes

    def list_rules_using(self, target_id: str) -> list[str]:
        """이 id(값참조표·세대범위)를 조건이나 범위로 쓰는 규칙 id."""
        return [
            r.rule_id
            for r in self._result.rule
            if r.household_scope_id == target_id or target_id in _iter_strings(r.model_dump())
        ]

    def _replace_ids(self, value: Any) -> Any:
        if isinstance(value, str):
            return self.keys_by_id.get(value, value)
        if isinstance(value, list):
            return [self._replace_ids(v) for v in value]
        if isinstance(value, dict):
            return {k: self._replace_ids(v) for k, v in value.items()}
        return value


def _compare_row(
    object_kind: str,
    item_kind: ChangeItemKind,
    key: str,
    before: Any | None,
    after: Any | None,
    old: _Side,
    new: _Side,
) -> ChangeItem | None:
    if before is not None and after is not None:
        old_values = old.to_values(object_kind, before)
        new_values = new.to_values(object_kind, after)
        changed = [k for k in new_values.keys() | old_values.keys()
                   if old_values.get(k) != new_values.get(k)]  # fmt: skip
        if not changed:
            return None
        changed.sort()
        shown = item_kind in _SHOWN_FIELDS
        return ChangeItem(
            item_kind=item_kind,
            object_kind=object_kind,
            natural_key=key,
            from_object_id=getattr(before, f"{object_kind}_id"),
            to_object_id=getattr(after, f"{object_kind}_id"),
            change=ChangeKind.CHANGED,
            label=_create_label(object_kind, after, new),
            value_shown=shown,
            before={k: old_values.get(k) for k in changed} if shown else None,
            after={k: new_values.get(k) for k in changed} if shown else None,
            changed_fields=changed,
            recheck=item_kind is ChangeItemKind.ELIGIBILITY,
            affected_rule_ids=_list_affected_rules(object_kind, after, new),
            evidence=ChangeEvidence(
                version_id=new.version_id, clause_ids=after.evidence_clause_ids
            ),
        )
    obj, side = (after, new) if after is not None else (before, old)
    change = ChangeKind.ADDED if after is not None else ChangeKind.REMOVED
    shown_fields = _SHOWN_FIELDS.get(item_kind)
    shown_values = (
        {k: v for k, v in side.to_values(object_kind, obj).items() if k in shown_fields}
        if shown_fields
        else None
    )
    # 공급 배정은 한쪽에 행이 없으면 0이다(P19)
    absent = {"units": 0} if item_kind is ChangeItemKind.SUPPLY else None
    return ChangeItem(
        item_kind=item_kind,
        object_kind=object_kind,
        natural_key=key,
        from_object_id=getattr(before, f"{object_kind}_id") if before is not None else None,
        to_object_id=getattr(after, f"{object_kind}_id") if after is not None else None,
        change=change,
        label=_create_label(object_kind, obj, side),
        value_shown=shown_fields is not None,
        before=shown_values if change is ChangeKind.REMOVED else absent,
        after=shown_values if change is ChangeKind.ADDED else absent,
        recheck=item_kind is ChangeItemKind.ELIGIBILITY,
        affected_rule_ids=_list_affected_rules(object_kind, obj, side),
        evidence=ChangeEvidence(version_id=side.version_id, clause_ids=obj.evidence_clause_ids),
    )


def _list_affected_rules(object_kind: str, obj: Any, side: _Side) -> list[str] | None:
    if object_kind == "rule":
        return [obj.rule_id]
    if object_kind in ("lookup_table", "household_scope"):
        return side.list_rules_using(getattr(obj, f"{object_kind}_id")) or None
    return None


def _create_label(object_kind: str, obj: Any, side: _Side) -> str:
    """화면에 보일 이름. 원문 표기가 있으면 그것을 쓴다."""
    if object_kind == "doc_requirement":
        return obj.name
    if object_kind == "rule":
        return obj.subject_label
    if hasattr(obj, "source_label"):
        return obj.source_label
    parts = [getattr(obj, "house_type", None)]
    track = getattr(obj, "apply_track_id", None)
    if track is not None:
        parts.append(side.track_labels.get(track))
    if object_kind == "conversion_rule":
        parts = ["전환 기준", str(obj.direction)]
    elif object_kind == "rent_condition":
        parts.append("임대조건")
    return " ".join(p for p in parts if p) or obj.natural_key


def _count_items(items: list[ChangeItem]) -> ChangeSummaryCounts:
    docs = [i.change for i in items if i.item_kind is ChangeItemKind.DOC]
    return ChangeSummaryCounts(
        eligibility_changed=sum(1 for i in items if i.item_kind is ChangeItemKind.ELIGIBILITY),
        doc_added=docs.count(ChangeKind.ADDED),
        doc_removed=docs.count(ChangeKind.REMOVED),
        doc_changed=docs.count(ChangeKind.CHANGED),
    )


def _iter_strings(value: Any) -> Iterable[str]:
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for v in value:
            yield from _iter_strings(v)
    elif isinstance(value, dict):
        for v in value.values():
            yield from _iter_strings(v)
