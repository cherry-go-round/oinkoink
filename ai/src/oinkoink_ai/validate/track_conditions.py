"""신청 경로 식별 조건(P6b, 336). 경로의 필수 규칙에서 유도하고 LLM을 부르지 않는다.

엔진은 경로가 여럿이고 `type_condition`이 비면 모두 NEED_NOTICE_CHECK로 답한다(D22). 유형 요건은
이미 규칙에 있다. 필수 규칙만 합치므로 식별이 NOT_MET이면 그 규칙도 NOT_MET이라 규칙보다 좁아지지
않는다. 못 뽑은 경로는 비워 두고, 추측해서 사용자를 경로에서 빼지 않는다.

- 쓰는 규칙: 경로 전용(공통 규칙 복제본은 경로를 못 가른다), APPLY, 효과 ELIGIBLE, 방법 ENGINE,
  확정도 CONFIRMED, 검증 PASSED, 순위·충돌 묶음 없음, 사람 본인의 식별 칸만 읽는 규칙.
- 우선공급: 원문이 "일반공급대상자의 요건을 모두 갖추고"이면 우선공급 규칙에 유형 요건이 없다.
  이 문장이 경로 근거에 있을 때만 같은 공급대상 일반공급 경로의 조건을 물려받는다.
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from typing import Any

from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    JudgmentMethod,
    RuleStage,
    SupplyClass,
    ValidationStatus,
)
from oinkoink_ai.schema.models import ApplyTrack, Rule

# 소득·자산·주택·거주·세대주는 유형이 아니라 자격이다
IDENTITY_FIELDS = frozenset(
    {
        "birth_date",
        "is_married_or_engaged",
        "is_engaged",
        "marriage_date",
        "is_university_student",
        "is_job_seeker",
        "graduation_date",
        "is_single_parent",
        "is_single_parent_support_target",
        "is_basic_livelihood_recipient",
        "is_near_poor",
    }
)
# 세대원·표·모집단위 값을 읽으면 사람 본인의 유형으로 볼 수 없다
_NOT_PERSON_OPERANDS = frozenset({"member", "agg", "quantify", "derived", "lookup", "unit_attr"})
_GENERAL_REQUIREMENT = re.compile(
    r"일반공급(?:대상자?)?의?(?:요건|자격)(?:을|를)?(?:모두)?(?:갖추|갖춘|충족)"
)


def derive_track_conditions(
    tracks: Sequence[ApplyTrack], rules: Sequence[Rule], clause_texts: Mapping[str, str]
) -> tuple[list[ApplyTrack], list[dict[str, Any]]]:
    """경로마다 `type_condition`과 근거를 채운다. (경로, 처리 기록). 경로가 1개면 엔진이 이미
    MATCH로 답하므로 넣지 않는다. 처리 기록의 `rule_ids`가 비면 못 뽑은 경로다."""
    if len(tracks) < 2:
        return list(tracks), []
    own = {t.apply_track_id: _list_identity_rules(t, rules) for t in tracks}
    derived: list[ApplyTrack] = []
    report: list[dict[str, Any]] = []
    for track in tracks:
        general = _find_inherited_track(track, tracks, clause_texts)
        inherits = general is not None and bool(own[general.apply_track_id])
        used = own[general.apply_track_id] if inherits else own[track.apply_track_id]
        derived.append(_fill_condition(track, used))
        report.append(
            {
                "track": track.natural_key,
                "rule_ids": [r.rule_id for r in used],
                "inherited_from": general.natural_key if inherits else None,
            }
        )
    return derived, report


def find_same_group_general_track(
    track: ApplyTrack, tracks: Sequence[ApplyTrack]
) -> ApplyTrack | None:
    """공급대상이 같은 일반공급 경로. 하나로 정해지지 않으면 None."""
    found = [
        t
        for t in tracks
        if t.supply_class == SupplyClass.GENERAL
        and t.applicant_type == track.applicant_type
        and t.criteria_group == track.criteria_group
        and t.apply_unit == track.apply_unit
    ]
    return found[0] if len(found) == 1 else None


def _find_inherited_track(
    track: ApplyTrack, tracks: Sequence[ApplyTrack], clause_texts: Mapping[str, str]
) -> ApplyTrack | None:
    if track.supply_class != SupplyClass.PRIORITY:
        return None
    texts = (clause_texts.get(cid, "").replace(" ", "") for cid in track.evidence_clause_ids)
    if not any(_GENERAL_REQUIREMENT.search(text) for text in texts):
        return None
    return find_same_group_general_track(track, tracks)


def _list_identity_rules(track: ApplyTrack, rules: Sequence[Rule]) -> list[Rule]:
    return [r for r in rules if r.apply_track_id == track.apply_track_id and _is_identity_rule(r)]


def _is_identity_rule(rule: Rule) -> bool:
    if not (
        rule.stage == RuleStage.APPLY
        and rule.effect.kind == EffectKind.ELIGIBLE
        and rule.method == JudgmentMethod.ENGINE
        and rule.certainty == Certainty.CONFIRMED
        and rule.validation_status == ValidationStatus.PASSED
        and rule.scope_unit is None
        and rule.conflict_group is None
        and rule.household_scope_id is None
    ):
        return False
    condition = rule.model_dump(mode="json", by_alias=True)["condition"]
    fields: set[str] = set()
    return _read_person_fields(condition, fields) and bool(fields) and fields <= IDENTITY_FIELDS


def _read_person_fields(node: Any, fields: set[str]) -> bool:
    """조건식의 사람 칸을 모은다. 세대원·표·모집단위를 읽으면 False."""
    if isinstance(node, list):
        return all(_read_person_fields(item, fields) for item in node)
    if not isinstance(node, dict):
        return True
    if _NOT_PERSON_OPERANDS.intersection(node):
        return False
    if isinstance(node.get("user"), str):
        fields.add(node["user"])
    return all(_read_person_fields(value, fields) for value in node.values())


def _fill_condition(track: ApplyTrack, rules: Sequence[Rule]) -> ApplyTrack:
    if not rules:
        return track
    conditions = [r.model_dump(mode="json", by_alias=True)["condition"] for r in rules]
    evidence = [*track.evidence_clause_ids, *(c for r in rules for c in r.evidence_clause_ids)]
    data = track.model_dump(mode="json", by_alias=True) | {
        "type_condition": conditions[0] if len(conditions) == 1 else {"all": conditions},
        "evidence_clause_ids": list(dict.fromkeys(evidence)),
    }
    return ApplyTrack.model_validate(data)
