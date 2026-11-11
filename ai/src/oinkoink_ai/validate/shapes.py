"""재추출 계획의 문제 모양(S15P31A303-500).

지시를 고친 뒤 이미 저장한 추출 결과에서 다시 부를 묶음을 찾는다. 모양 하나는 「이름·설명·찾기」다.
찾기는 추출 결과(공개 차수)를 받아 맞는 규칙과 그 묶음을 돌려준다. 묶음 id는 규칙 id
(`R-{해시}-{묶음}-{nn}`)에서 읽는다.

같은 모양을 새 추출의 묶음 검사에도 쓴다(`checks.validate_unsupported_placeholder`).
"""

from __future__ import annotations

import re
from collections.abc import Callable, Iterable, Iterator, Sequence
from dataclasses import dataclass
from typing import Any

from oinkoink_ai.schema.codes import EffectKind, JudgmentMethod
from oinkoink_ai.schema.models import Rule
from oinkoink_ai.schema.result import ExtractionResult

# 엔진이 판정 불가로 읽는 칸 앞붙이(`judgment/context.py`). 칸 없는 요건 자리표시(-639)와 옛 칸 표시
NO_COLUMN_PREFIX = "NO_COLUMN|"
_UNJUDGEABLE_PREFIXES = (NO_COLUMN_PREFIX, "UNSUPPORTED|")
_BLOCKING_OR_UNDEFINED = (
    EffectKind.CANNOT_APPLY,
    EffectKind.VOID,
    EffectKind.NOT_SELECTABLE,
    EffectKind.OTHER,
)
# 「재추출까지 출력 없음」으로 만든 미등록 규칙(`finalize._build_unsupported_rules`)
OUTPUT_MISSING_LABEL = "재추출까지 출력 없음"
_RULE_ID = re.compile(r"^R-[0-9A-Za-z]+-(?P<bundle>.+)-U?\d+$")


@dataclass(frozen=True)
class ShapeHit:
    shape: str
    bundle_id: str
    rule_id: str
    detail: str


@dataclass(frozen=True)
class ProblemShape:
    name: str
    description: str
    find: Callable[[ExtractionResult], list[ShapeHit]]


def read_bundle_id(rule_id: str) -> str | None:
    """`R-dc65ddce-B12-07` → `B12`. 규칙 id 모양이 아니면 None."""
    match = _RULE_ID.match(rule_id)
    return match.group("bundle") if match else None


def is_unsupported_without_placeholder(rule: Rule) -> bool:
    """미등록 통과 규칙이 아는 칸을 읽는데 칸 없는 요건 자리표시가 없다(-639 지시 전 모양).

    표현되는 대안만 썼을 수 있어 엔진이 아는 조건으로 거르지 못한다. 아는 칸을 하나도 읽지 않는
    규칙(항상 참)은 표현할 요건이 없는 것이라 맞지 않는다. 막는 효과는 엔진이 직접 확인으로 둔다.
    """
    if rule.method != JudgmentMethod.UNSUPPORTED or rule.effect.kind in _BLOCKING_OR_UNDEFINED:
        return False
    names = list(_iter_field_names(rule.model_dump(mode="json", by_alias=True)["condition"]))
    if not names:
        return False
    return not any(name.startswith(_UNJUDGEABLE_PREFIXES) for name in names)


def is_unsupported_rank_always(rule: Rule) -> bool:
    """미등록 순위 부여 규칙이 아무 칸도 읽지 않는다(항상 참 자리표시).

    657 GH 경기행복주택 청년 1순위: 단지마다 다른 1순위 지역을 담지 못해 순위를 통째로 확인 필요로
    두었다. 지시 657-v1은 계층 모집 단지 지역의 합집합으로 쓴다.
    """
    if rule.method != JudgmentMethod.UNSUPPORTED or rule.effect.kind != EffectKind.ASSIGN_RANK:
        return False
    if (rule.source_label or "").startswith(OUTPUT_MISSING_LABEL):
        return False  # 출력 없음은 그 모양이 잡는다
    return not list(_iter_field_names(rule.model_dump(mode="json", by_alias=True)["condition"]))


def compares_selected_unit(rule: Rule) -> bool:
    """고른 모집단위(`{"selected": "recruit_unit"}`)를 상수와 비교한다.

    657 GH 경기행복주택 신혼부부: LLM이 단지 이름을 상수로 써서 모집단위 id와 맞지 않고, 엔진은
    고른 모집단위를 몰라 입력 필요가 된다.
    """
    return _has_selected_unit_const(rule.model_dump(mode="json", by_alias=True)["condition"])


def _has_selected_unit_const(node: Any) -> bool:
    if isinstance(node, list):
        return any(_has_selected_unit_const(child) for child in node)
    if not isinstance(node, dict):
        return False
    sides = [node.get("left"), node.get("right")]
    if "cmp" in node and any(
        isinstance(s, dict) and s.get("selected") == "recruit_unit" for s in sides
    ):
        if any(isinstance(s, dict) and "const" in s for s in sides):
            return True
    return any(_has_selected_unit_const(value) for value in node.values())


def _iter_field_names(node: Any) -> Iterator[str]:
    if isinstance(node, list):
        for child in node:
            yield from _iter_field_names(child)
    elif isinstance(node, dict):
        for kind in ("user", "member"):
            name = node.get(kind)
            if isinstance(name, str):
                yield name
        for value in node.values():
            yield from _iter_field_names(value)


def _find_by_rule(name: str, test: Callable[[Rule], bool], detail: Callable[[Rule], str]):
    def find(result: ExtractionResult) -> list[ShapeHit]:
        hits = []
        for rule in result.rule:
            bundle_id = read_bundle_id(rule.rule_id)
            if bundle_id is not None and test(rule):
                hits.append(ShapeHit(name, bundle_id, rule.rule_id, detail(rule)))
        return hits

    return find


SHAPES: dict[str, ProblemShape] = {
    shape.name: shape
    for shape in (
        ProblemShape(
            "unsupported_without_placeholder",
            "미등록 통과·순위·배점 규칙이 아는 칸을 읽는데 칸 없는 요건 자리표시(NO_COLUMN)가 없다."
            " 지시 639-v1로 다시 부르면 아는 조건으로 거를 수 있다",
            _find_by_rule(
                "unsupported_without_placeholder",
                is_unsupported_without_placeholder,
                lambda rule: f"{rule.effect.kind} {rule.subject_label}",
            ),
        ),
        ProblemShape(
            "unsupported_rank_always",
            "미등록 순위 부여 규칙이 아무 칸도 읽지 않는다(항상 참 자리표시)."
            " 지시 657-v1로 다시 부르면 단지별 순위 지역을 합집합으로 쓴다",
            _find_by_rule(
                "unsupported_rank_always",
                is_unsupported_rank_always,
                lambda rule: (
                    f"순위 {rule.scope_unit.value if rule.scope_unit else '-'} {rule.subject_label}"
                ),
            ),
        ),
        ProblemShape(
            "selected_unit_const",
            "고른 모집단위를 상수(단지 이름)와 비교하는 규칙."
            " 지시 657-v1로 다시 부르면 합집합으로 쓴다",
            _find_by_rule(
                "selected_unit_const",
                compares_selected_unit,
                lambda rule: f"{rule.effect.kind} {rule.subject_label}",
            ),
        ),
        ProblemShape(
            "output_missing",
            "재추출까지 출력이 없어(잘림·거절·형식 불통과) 조항을 미등록 규칙으로 채운 묶음",
            _find_by_rule(
                "output_missing",
                lambda rule: (rule.source_label or "").startswith(OUTPUT_MISSING_LABEL),
                lambda rule: rule.subject_label,
            ),
        ),
    )
}


def find_shape_hits(result: ExtractionResult, names: Sequence[str] | None = None) -> list[ShapeHit]:
    """추출 결과에서 모양에 맞는 규칙. `names`가 없으면 모든 모양."""
    shapes = [SHAPES[name] for name in names] if names else list(SHAPES.values())
    return [hit for shape in shapes for hit in shape.find(result)]


def list_hit_bundles(hits: Iterable[ShapeHit]) -> list[str]:
    """맞은 규칙의 묶음 id(처음 나온 순서)."""
    return list(dict.fromkeys(hit.bundle_id for hit in hits))
