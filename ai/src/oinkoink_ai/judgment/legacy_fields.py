"""옛 칸 이름(임시 목록 `extract/columns.py`) → 카탈로그 식별자(S15P31A303-414 D1·D2). 임시 코드다.

- 규칙 쪽(D1): 개발 DB에 공개된 규칙과 샘플 추출은 옛 이름이다. `judge()`가 번들을 받으면 조건식의
  `user`·`member`·`agg` 피연산자 이름을 바꾼 사본으로 판정한다. 모양이 바뀐 칸은 `칸 == 상수`·
  `칸 in [상수 …]` 꼴만 같은 뜻의 카탈로그 조건으로 바꾸고, 대응 칸이 없는 옛 칸은 판정 불가로
  표시한다(`context.UNSUPPORTED_FIELD_PREFIX`).
- 요청 쪽(D2): -402 전까지 Java가 보내는 개발용 프로필(`minsu.json`)은 옛 이름이다. 사실값·모름 칸을
  카탈로그 이름으로 바꾼다. 이미 카탈로그 이름으로 온 값은 그대로 둔다.

-415 재추출로 공개 규칙이 카탈로그 이름이 되고 -402가 DB 프로필을 보내면 이 파일과 테스트를 지운다.
대응 근거는 `catalog/README.md` 「임시 목록 → 카탈로그」와 계획서
`docs/plan/ai/S15P31A303-414-engine-catalog-input.md` D1이다.
"""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from oinkoink_ai.judgment.context import UNSUPPORTED_FIELD_PREFIX
from oinkoink_ai.judgment.contract import DetailRequest, Member
from oinkoink_ai.schema import ExtractionResult
from oinkoink_ai.schema.expr import (
    AggOperand,
    AllNode,
    AnyNode,
    CmpNode,
    ConstOperand,
    Expr,
    InNode,
    MemberOperand,
    NotNode,
    UserOperand,
)

# 본인 칸: 이름만 바뀐 것. 계산 칸(`has_dual_income` 등)은 -416이 계산하기 전까지 요청 값을 쓴다
USER_RENAMES = {
    "monthly_income": "applicant_monthly_income",
    "total_asset": "applicant_total_assets",
    "car_value": "applicant_car_value",
    "owns_house_self": "owns_house",
    "is_householder": "is_household_head",
    "graduation_or_dropout_date": "graduation_date",
    "school_sido": "university_location_sido",
    "school_sigungu": "university_location_sigungu",
    "dual_income": "has_dual_income",
    "is_basic_livelihood": "is_basic_livelihood_recipient",
    "is_near_poverty": "is_near_poor",
    "single_parent_certified": "is_single_parent_support_target",
}
# 세대원 칸(세대원 행 칼럼, -455·-456): 이름만 바뀐 것. `monthly_income`·`car_value`·`owns_house`·
# `birth_date`는 이름이 같다
MEMBER_RENAMES = {
    "same_registry": "is_resident_together",
    "total_asset": "total_assets",
}
# `study_work_status` 값 → 카탈로그 예/아니오 칸. 다른 값(EMPLOYED·GRADUATE·NONE)은 대응 칸이 없다
STUDY_WORK_FIELDS = {
    "UNIVERSITY": "is_university_student",
    "JOB_SEEKER": "is_job_seeker",
}
# `family_type` 값 → (`is_married_or_engaged`, `is_engaged`). 미혼은 예비혼 칸을 묻지 않는다(None).
# SINGLE_PARENT는 계산 칸 `is_single_parent`(-416)로 읽는다
FAMILY_TYPES = {
    "COUPLE": (True, False),
    "ENGAGED": (True, True),
    "SINGLE": (False, None),
    "SINGLE_PARENT": (False, None),
}
# 대응 칸이 없거나 목록 포함 비교가 필요한 옛 칸. 위 꼴로 바꾸지 못하면 판정 불가로 표시한다
USER_UNSUPPORTED = frozenset(
    {
        "study_work_status",
        "is_married",
        "family_type",
        "is_housing_benefit",
        "is_education_benefit",
        "is_disabled",
        "income_base_sido",
        "income_base_sigungu",
    }
)
MEMBER_UNSUPPORTED = frozenset(
    {
        "alive",
        "parents_divorced",
        "lived_with_before_split",
        "is_householder",
        "is_basic_livelihood",
        "is_housing_benefit",
        "is_education_benefit",
        "is_near_poverty",
        "single_parent_certified",
        "is_disabled",
    }
)
_EQUALITY = ("==", "!=")


# ---- 규칙 쪽(D1) -----------------------------------------------------------


def replace_legacy_rule_fields(extraction: ExtractionResult) -> ExtractionResult:
    """추출 결과 안 모든 조건식의 옛 칸 이름을 바꾼 사본. 바꿀 것이 없으면 그대로 돌려준다."""
    return _replace_value(extraction)


def _replace_value(value: Any) -> Any:
    match value:
        case CmpNode() | InNode():
            replaced = _replace_structural(value)
            return replaced if replaced is not None else _replace_model(value)
        case UserOperand(user=name):
            new = _rename_user(name)
            return value if new == name else value.model_copy(update={"user": new})
        case MemberOperand(member=name):
            new = _rename_member(name)
            return value if new == name else value.model_copy(update={"member": new})
        case AggOperand(member=name):
            new = _rename_member(name)
            return value if new == name else value.model_copy(update={"member": new})
        case BaseModel():
            return _replace_model(value)
        case list():
            items = [_replace_value(v) for v in value]
            return value if all(a is b for a, b in zip(items, value, strict=True)) else items
        case dict():
            pairs = {k: _replace_value(v) for k, v in value.items()}
            return value if all(pairs[k] is value[k] for k in value) else pairs
    return value


def _replace_model(model: BaseModel) -> BaseModel:
    updates = {}
    for name in type(model).model_fields:
        old = getattr(model, name)
        new = _replace_value(old)
        if new is not old:
            updates[name] = new
    return model.model_copy(update=updates) if updates else model


def _rename_user(name: str) -> str:
    if name in USER_RENAMES:
        return USER_RENAMES[name]
    if name in USER_UNSUPPORTED:
        return UNSUPPORTED_FIELD_PREFIX + name
    return name


def _rename_member(name: str) -> str:
    if name in MEMBER_RENAMES:
        return MEMBER_RENAMES[name]
    if name in MEMBER_UNSUPPORTED:
        return UNSUPPORTED_FIELD_PREFIX + name
    return name


def _replace_structural(node: CmpNode | InNode) -> Expr | None:
    """모양이 바뀐 본인 칸의 비교를 카탈로그 조건으로. 꼴이 맞지 않으면 None."""
    if isinstance(node, InNode):
        if not isinstance(node.in_, UserOperand):
            return None
        build = _STRUCTURAL_BUILDERS.get(node.in_.user)
        parts = [build(v) for v in node.set] if build else [None]
        if any(p is None for p in parts):
            return None
        return parts[0] if len(parts) == 1 else AnyNode(any=parts)
    if node.cmp not in _EQUALITY:
        return None
    pair = _split_user_const(node)
    if pair is None:
        return None
    name, const = pair
    wanted = node.cmp == "=="
    if name == "study_work_status" and const in STUDY_WORK_FIELDS:
        return _build_is_true(STUDY_WORK_FIELDS[str(const)], wanted)
    if name == "family_type":
        family = _build_family_type(const)
        if family is None or wanted:
            return family
        return NotNode(not_=family)
    if name == "is_married" and isinstance(const, bool):
        married = const == wanted
        if married:
            return AllNode(
                all=[
                    _build_is_true("is_married_or_engaged", True),
                    _build_is_true("is_engaged", False),
                ]
            )
        return AnyNode(
            any=[
                _build_is_true("is_married_or_engaged", False),
                _build_is_true("is_engaged", True),
            ]
        )
    return None


def _split_user_const(node: CmpNode) -> tuple[str, Any] | None:
    for user, const in ((node.left, node.right), (node.right, node.left)):
        if isinstance(user, UserOperand) and isinstance(const, ConstOperand):
            return user.user, const.const
    return None


def _build_is_true(field: str, value: bool) -> CmpNode:
    return CmpNode(cmp="==", left=UserOperand(user=field), right=ConstOperand(const=value))


def _build_study_work(code: Any) -> Expr | None:
    return _build_is_true(STUDY_WORK_FIELDS[code], True) if code in STUDY_WORK_FIELDS else None


def _build_family_type(code: Any) -> Expr | None:
    if code == "SINGLE_PARENT":
        return _build_is_true("is_single_parent", True)
    if code not in FAMILY_TYPES:
        return None
    married, engaged = FAMILY_TYPES[code]
    if engaged is None:
        return _build_is_true("is_married_or_engaged", married)
    return AllNode(
        all=[
            _build_is_true("is_married_or_engaged", married),
            _build_is_true("is_engaged", engaged),
        ]
    )


_STRUCTURAL_BUILDERS = {"study_work_status": _build_study_work, "family_type": _build_family_type}


# ---- 요청 쪽(D2) -----------------------------------------------------------


def replace_legacy_request_fields(request: DetailRequest) -> DetailRequest:
    """판정 요청의 옛 칸 이름을 바꾼 사본. 옛 이름이 없으면 그대로 돌려준다."""
    person = request.person
    facts = _replace_user_facts(person.facts)
    unknown = _replace_user_names(person.unknown_fields)
    members = [_replace_member(m) for m in person.members]
    unchanged = (
        facts == person.facts
        and unknown == person.unknown_fields
        and all(a is b for a, b in zip(members, person.members, strict=True))
    )
    if unchanged:
        return request
    new_person = person.model_copy(
        update={"facts": facts, "unknown_fields": unknown, "members": members}
    )
    return request.model_copy(update={"person": new_person})


def _replace_user_facts(facts: dict[str, Any]) -> dict[str, Any]:
    out = {k: v for k, v in facts.items() if k not in USER_RENAMES}
    for old, new in USER_RENAMES.items():
        if old in facts and new not in facts:
            out[new] = facts[old]
    status = facts.get("study_work_status")
    if status is not None:
        for code, field in STUDY_WORK_FIELDS.items():
            out.setdefault(field, status == code)
    family = facts.get("family_type")
    if family == "SINGLE_PARENT":
        out.setdefault("is_single_parent", True)
    if "is_married_or_engaged" not in facts:
        if family in FAMILY_TYPES:
            married, engaged = FAMILY_TYPES[family]
            out["is_married_or_engaged"] = married
            if engaged is not None:
                out["is_engaged"] = engaged
        elif isinstance(facts.get("is_married"), bool):
            out["is_married_or_engaged"] = facts["is_married"]
            if facts["is_married"]:
                out["is_engaged"] = False
    return out


def _replace_user_names(names: list[str]) -> list[str]:
    out: list[str] = []
    for name in names:
        if name == "study_work_status":
            out.extend(STUDY_WORK_FIELDS.values())
        elif name == "is_married":
            out.extend(["is_married_or_engaged", "is_engaged"])
        else:
            out.append(USER_RENAMES.get(name, name))
    return list(dict.fromkeys(out))


def _replace_member(member: Member) -> Member:
    facts = {MEMBER_RENAMES.get(k, k): v for k, v in member.facts.items()}
    unknown = [MEMBER_RENAMES.get(n, n) for n in member.unknown_fields]
    if facts == member.facts and unknown == member.unknown_fields:
        return member
    return member.model_copy(update={"facts": facts, "unknown_fields": unknown})
