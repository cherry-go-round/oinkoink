"""조건식(expr) 문법. 스키마 ver1.2 4.4다.

조건식은 참/거짓을 내는 JSON 트리이고 판정 엔진(`judgment/`, 결정 82)과 AI 추출이 같은 문법을 쓴다.
노드·피연산자는 들어 있는 키 이름으로 종류를 고른다(판별 유니온).
문법에 없는 키·노드·피연산자는 거절한다. 검증(227)의 SCHEMA_INVALID 근거다.
키 `not`·`in`·`from`은 Python 예약어라 필드 이름 뒤에 `_`를 붙이고 별칭으로 읽고 쓴다.
"""

from __future__ import annotations

from typing import Annotated, Any, ClassVar, Literal

from pydantic import BaseModel, ConfigDict, Discriminator, Field, Tag, model_validator


class SchemaModel(BaseModel):
    """스키마 모델 공통 바탕. 모르는 필드는 거절하고, 별칭(JSON 키)으로 내보낸다."""

    model_config = ConfigDict(
        extra="forbid",
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
    )


type ConstValue = bool | int | float | str


def _find_tag(value: Any, tags: tuple[str, ...]) -> str | None:
    """JSON 객체면 처음 맞는 키, 모델이면 그 클래스의 TAG. 못 고르면 None(오류)."""
    if isinstance(value, dict):
        return next((tag for tag in tags if tag in value), None)
    return getattr(value, "TAG", None)


# 피연산자. agg는 member 키도 가지므로 member보다 먼저 본다
_OPERAND_TAGS = (
    "agg",
    "derived",
    "lookup",
    "const",
    "notice",
    "context",
    "unit_attr",
    "date_diff",
    "points_selected",
    "doc_state",
    "selected",
    "user",
    "member",
)
_NODE_TAGS = ("all", "any", "not", "cmp", "between", "in", "contains", "quantify")


def _find_operand_tag(value: Any) -> str | None:
    return _find_tag(value, _OPERAND_TAGS)


def _find_node_tag(value: Any) -> str | None:
    return _find_tag(value, _NODE_TAGS)


class UserOperand(SchemaModel):
    """사용자 값. {"user": "<U1 컬럼>"}"""

    TAG: ClassVar[str] = "user"
    user: str


class MemberOperand(SchemaModel):
    """세대원 값(한정자 안). {"member": "<U1 세대원 컬럼>"}"""

    TAG: ClassVar[str] = "member"
    member: str


class AggOperand(SchemaModel):
    """값 집계. {"agg": "sum", "member": "<세대원 컬럼>", "scope": household_scope_id}

    `count`는 세대범위에 든 사람 수다(-401, 출생자녀 수). 거르는 일은 세대범위의 구성원 조건이
    하고, `member`는 그 사람을 세는 데 쓰지 않는다.
    """

    TAG: ClassVar[str] = "agg"
    agg: Literal["sum", "max", "min", "count"]
    member: str
    scope: str


class DerivedOperand(SchemaModel):
    """파생값. {"derived": "household_size", "scope": household_scope_id}"""

    TAG: ClassVar[str] = "derived"
    derived: str
    scope: str


class LookupOperand(SchemaModel):
    """표 조회. {"lookup": lookup_table_id, "key": {"<축 이름>": operand}}"""

    TAG: ClassVar[str] = "lookup"
    lookup: str
    key: dict[str, Operand]


class ConstOperand(SchemaModel):
    """상수. unit은 숫자 값에만 붙인다."""

    TAG: ClassVar[str] = "const"
    const: ConstValue
    unit: Literal["KRW", "KRW/month", "percent", "years", "months", "days"] | None = None

    @model_validator(mode="after")
    def _check_unit_on_number(self) -> ConstOperand:
        is_number = isinstance(self.const, int | float) and not isinstance(self.const, bool)
        if self.unit is not None and not is_number:
            raise ValueError("unit은 숫자 상수에만 쓴다")
        return self


class NoticeOperand(SchemaModel):
    """공고 값. {"notice": "notice_date"}"""

    TAG: ClassVar[str] = "notice"
    notice: Literal["notice_date"]


class ContextOperand(SchemaModel):
    """판정 맥락 값. {"context": "apply_date"} = 판정하는 날(KST)(결정 60)."""

    TAG: ClassVar[str] = "context"
    context: Literal["apply_date"]


class UnitAttrOperand(SchemaModel):
    """모집단위 속성. {"unit_attr": "gu"}"""

    TAG: ClassVar[str] = "unit_attr"
    unit_attr: str


class DateDiff(SchemaModel):
    from_: Operand = Field(alias="from")
    to: Operand
    unit: Literal["years", "months", "days"]


class DateDiffOperand(SchemaModel):
    """날짜 차. {"date_diff": {"from": operand, "to": operand, "unit": "years"}}"""

    TAG: ClassVar[str] = "date_diff"
    date_diff: DateDiff


class PointsSelectedOperand(SchemaModel):
    """가점 선택. {"points_selected": "<배점 항목 코드>"}(결정 43)."""

    TAG: ClassVar[str] = "points_selected"
    points_selected: str


class DocStateOperand(SchemaModel):
    """서류 상태. {"doc_state": doc_requirement_id}"""

    TAG: ClassVar[str] = "doc_state"
    doc_state: str


class SelectedOperand(SchemaModel):
    """신청 선택값. 이 공고에서 고른 주택형·모집단위·공급유형."""

    TAG: ClassVar[str] = "selected"
    selected: Literal["house_type", "recruit_unit", "supply_class"]


type Operand = Annotated[
    Annotated[UserOperand, Tag("user")]
    | Annotated[MemberOperand, Tag("member")]
    | Annotated[AggOperand, Tag("agg")]
    | Annotated[DerivedOperand, Tag("derived")]
    | Annotated[LookupOperand, Tag("lookup")]
    | Annotated[ConstOperand, Tag("const")]
    | Annotated[NoticeOperand, Tag("notice")]
    | Annotated[ContextOperand, Tag("context")]
    | Annotated[UnitAttrOperand, Tag("unit_attr")]
    | Annotated[DateDiffOperand, Tag("date_diff")]
    | Annotated[PointsSelectedOperand, Tag("points_selected")]
    | Annotated[DocStateOperand, Tag("doc_state")]
    | Annotated[SelectedOperand, Tag("selected")],
    Discriminator(_find_operand_tag),
]


class AllNode(SchemaModel):
    """AND. {"all": [expr, …]}"""

    TAG: ClassVar[str] = "all"
    all: list[Expr] = Field(min_length=1)


class AnyNode(SchemaModel):
    """OR. {"any": [expr, …]}"""

    TAG: ClassVar[str] = "any"
    any: list[Expr] = Field(min_length=1)


class NotNode(SchemaModel):
    """NOT. {"not": expr}"""

    TAG: ClassVar[str] = "not"
    not_: Expr = Field(alias="not")


class CmpNode(SchemaModel):
    """비교. {"cmp": "<=", "left": operand, "right": operand}"""

    TAG: ClassVar[str] = "cmp"
    cmp: Literal["==", "!=", "<", "<=", ">", ">="]
    left: Operand
    right: Operand


class BetweenNode(SchemaModel):
    """범위(양 끝 포함). {"between": operand, "min": operand, "max": operand}"""

    TAG: ClassVar[str] = "between"
    between: Operand
    min: Operand
    max: Operand


class InNode(SchemaModel):
    """포함. {"in": operand, "set": [값, …]}"""

    TAG: ClassVar[str] = "in"
    in_: Operand = Field(alias="in")
    set: list[ConstValue] = Field(min_length=1)


class ContainsNode(SchemaModel):
    """목록 칸 포함. {"contains": operand, "any_of": [코드, …]} 코드가 하나라도 있으면 참(-416).

    `in`은 값 하나가 상수 목록 안에 있는지 본다. 이 노드는 그 반대로 사용자 목록 안의 코드를 본다.
    """

    TAG: ClassVar[str] = "contains"
    contains: Operand
    any_of: list[str] = Field(min_length=1)


class QuantifyNode(SchemaModel):
    """한정자(세대원 전원·하나라도). {"quantify": "all", "scope": …, "where": expr}"""

    TAG: ClassVar[str] = "quantify"
    quantify: Literal["all", "any"]
    scope: str
    where: Expr


type Expr = Annotated[
    Annotated[AllNode, Tag("all")]
    | Annotated[AnyNode, Tag("any")]
    | Annotated[NotNode, Tag("not")]
    | Annotated[CmpNode, Tag("cmp")]
    | Annotated[BetweenNode, Tag("between")]
    | Annotated[InNode, Tag("in")]
    | Annotated[ContainsNode, Tag("contains")]
    | Annotated[QuantifyNode, Tag("quantify")],
    Discriminator(_find_node_tag),
]
