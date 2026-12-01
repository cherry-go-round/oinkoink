"""두 벌 붙은 배점 규칙의 항목 코드를 하나로 맞춘다(S15P31A303-873). LLM을 부르지 않는다.

엔진(`judgment/points.py`)은 배점 규칙을 항목 코드(`points_item`)로 묶어 묶음 안에서
가장 높은 점수 하나만 더한다. 그런데 한 공고 안에서 두 묶음(「배점기준」·「배점」)이
같은 배점표를 각각 뽑으면, 조건·점수가 같은 규칙이 다른 코드로 두 번 붙어 점수가
두 번 더해진다(국민임대 21102 ④ 유자녀혼인가구 3점이 6점).

경로마다(공통 규칙은 모든 경로에 걸리므로 함께) 조건·효과·점수·순위·방법이 같은데
코드가 다른 가점·감점 규칙을 찾아 코드를 하나로 맞춘다. 규칙은 지우지 않는다(근거·서류
연결이 남는다). 맞출 코드는 그 경로에서 규칙이 더 많은 코드, 같으면 원문 순서가 앞선
규칙의 코드다. 조건이 없거나 늘 참인 자리표시 규칙은 서로 다른 항목일 수 있어 비교하지
않는다.
"""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field

from oinkoink_ai.extract.convert import ALWAYS_TRUE
from oinkoink_ai.schema.codes import EffectKind
from oinkoink_ai.schema.models import ApplyTrack, Rule

_POINTS_EFFECTS = (EffectKind.ADD_POINTS, EffectKind.SUBTRACT_POINTS)


@dataclass
class PointsDuplicateAlignment:
    rules: list[Rule]
    marks: list[str] = field(default_factory=list)


def align_points_duplicates(
    rules: Sequence[Rule], tracks: Sequence[ApplyTrack]
) -> PointsDuplicateAlignment:
    """두 벌 붙은 배점 규칙의 항목 코드를 맞춘다. 해당 없으면 그대로 둔다."""
    result = PointsDuplicateAlignment(rules=list(rules))
    points = [r for r in rules if r.effect.kind in _POINTS_EFFECTS]
    targets: dict[str, str] = {}
    for track_id in [t.apply_track_id for t in tracks] or [None]:
        mine = [r for r in points if r.apply_track_id in (None, track_id)]
        counts = Counter(_get_item_code(r) for r in mine)
        same: dict[str, list[Rule]] = defaultdict(list)
        for rule in mine:
            body = _describe_body(rule)
            if body is not None:
                same[body].append(rule)
        for group in same.values():
            if len({_get_item_code(r) for r in group}) < 2:
                continue
            target = _pick_target(group, counts)
            for rule in group:
                if _get_item_code(rule) != target and rule.rule_id not in targets:
                    targets[rule.rule_id] = target
    if not targets:
        return result
    result.rules = []
    for rule in rules:
        target = targets.get(rule.rule_id)
        if target is None:
            result.rules.append(rule)
            continue
        result.rules.append(rule.model_copy(update={"points_item": target}))
        result.marks.append(
            f"873 {rule.rule_id}: 같은 배점이 두 벌이라 항목 코드 {rule.points_item} → {target}"
        )
    return result


def _describe_body(rule: Rule) -> str | None:
    """조건·효과·점수·순위·방법을 한 글자열로. 조건이 없거나 늘 참이면 None(비교하지 않음)."""
    if rule.condition is None:
        return None
    condition = rule.condition.model_dump(mode="json", by_alias=True, exclude_none=True)
    if condition == ALWAYS_TRUE:
        return None
    scope = rule.scope_unit.model_dump(mode="json") if rule.scope_unit else None
    body = [condition, rule.effect.kind, rule.effect.value, scope, rule.method]
    return json.dumps(body, ensure_ascii=False, sort_keys=True, default=str)


def _pick_target(group: list[Rule], counts: Counter[str]) -> str:
    """그 경로에서 규칙이 더 많은 코드, 같으면 원문 순서가 앞선 규칙의 코드."""
    first = min(group, key=lambda r: (-counts[_get_item_code(r)], r.source_order, r.rule_id))
    return _get_item_code(first)


def _get_item_code(rule: Rule) -> str:
    """엔진과 같은 항목 코드(`judgment/points.py`): points_item, 없으면 rule_id."""
    return rule.points_item or rule.rule_id
