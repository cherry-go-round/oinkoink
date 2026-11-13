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

from oinkoink_ai.schema.codes import (
    ConversionDirection,
    ConversionLimitKind,
    EffectKind,
    JudgmentMethod,
    ValueStatus,
)
from oinkoink_ai.schema.models import RentCondition, Rule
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
# 데이터 묶음 임대 조건 id(`convert_data`의 `RC-{해시}-{묶음}-{nn}`).
# 주택별 임대 조건(`RC-{조항}`)은 묶음이 없다
_RENT_ID = re.compile(r"^RC-[0-9A-Za-z]+-(?P<bundle>.+)-\d+$")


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


def has_conversion_endpoint(rent: RentCondition, direction: ConversionDirection) -> bool:
    """그 방향의 「최대 전환 시」 보증금 끝점이 기본 보증금 반대쪽에 있다(754).

    옛 결과는 끝점 한 칸(`max_conversion_deposit`)에 증액·감액 끝이 섞여 있어 칸 이름이 아니라
    기본 보증금과의 크기로 본다.
    """
    deposit = rent.deposit
    if deposit is None:
        return True
    ends = (rent.max_conversion_deposit, rent.min_conversion_deposit)
    if direction == ConversionDirection.DEPOSIT_INCREASE:
        return any(end is not None and end > deposit for end in ends)
    return any(end is not None and end < deposit for end in ends)


def find_conversion_endpoint_gaps(result: ExtractionResult) -> list[ShapeHit]:
    """한도가 표(TABLE)인 전환 방향이 있는데 그 방향 끝점이 없는 데이터 묶음 임대 조건(754)."""
    table_directions = {
        rule.direction
        for rule in result.conversion_rule
        if rule.limit is not None and rule.limit.kind == ConversionLimitKind.TABLE
    }
    hits = []
    for rent in result.rent_condition:
        match = _RENT_ID.match(rent.rent_condition_id)
        if match is None or rent.value_status != ValueStatus.PRESENT:
            continue
        missing = [d for d in sorted(table_directions) if not has_conversion_endpoint(rent, d)]
        if missing:
            detail = f"{rent.house_type or '-'} 끝점 없음: {','.join(missing)}"
            hits.append(
                ShapeHit(
                    "conversion_endpoint_split", match["bundle"], rent.rent_condition_id, detail
                )
            )
    return hits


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
            "conversion_endpoint_split",
            "전환 한도가 표(TABLE)인 방향의 「최대 전환 시」 끝점이 임대 조건에 없다"
            "(증액·감액 끝점이 한 칸에 섞임)."
            " 지시 754-v1로 다시 부르면 증액(max)·감액(min) 끝점을 나눠 쓴다",
            find_conversion_endpoint_gaps,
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
