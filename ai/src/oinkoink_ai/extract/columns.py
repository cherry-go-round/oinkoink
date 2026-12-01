"""조건식에 쓸 사용자·세대원 컬럼 후보. 카탈로그에서 만든다(S15P31A303-415)

AI는 이 목록 밖의 컬럼을 만들지 않는다. 목록에 없는 조건은 미등록(method=UNSUPPORTED)이다.
칸 이름 기준은 판정 엔진(S15P31A303-414)과 같다.
본인·배우자·부모 묶음 값은 `user`, 세대범위의 사람은 `member`다.
"""

from oinkoink_ai.catalog import Category, get_column_catalog
from oinkoink_ai.catalog.models import CatalogColumn, ValueType
from oinkoink_ai.judgment.derived import HOUSEHOLD_TOTAL_COLUMNS, NO_MATERIAL_COLUMNS

_USED_CATEGORIES = frozenset(
    {
        Category.ONBOARDING,
        Category.ON_DEMAND,
        Category.NOTICE_SPECIFIC,
        Category.DISQUALIFICATION,
        Category.DERIVED,
        Category.WORKPLACE_DERIVED,
    }
)
# 값 하나로 비교하지 못하는 칸. 목록은 아래 `_LIST_COLUMNS`만 `contains`로 쓴다
_NOT_SINGLE_VALUE = frozenset({ValueType.ENUM_LIST, ValueType.MAP, ValueType.LIST})
# `recipient_benefit_types`는 계산 칸이라 카탈로그에 선택지가 없다(`judgment/derived.py`)
_BENEFIT_OPTIONS = ("LIVELIHOOD", "MEDICAL", "HOUSING", "EDUCATION")
_LIST_COLUMNS = frozenset(
    {
        "recipient_benefit_types",
        "registered_disabled_relations",
        "parents_recipient_status",
        "parents_recipient_benefit_types",
    }
)
# 세대 합계는 세대범위로, 재료 없는 칸은 미등록으로 간다(S15P31A303-416·S15P31A303-460)
_EXCLUDED_KEYS = (
    HOUSEHOLD_TOTAL_COLUMNS
    | NO_MATERIAL_COLUMNS
    | {
        # 5-2 답은 엔진이 세대원 주택으로 채운다
        "household_member_owns_house",
        # 조건식에서는 파생값 {"derived": "household_size", "scope": …}로 쓴다
        "household_size",
    }
)
# 재료가 없어도 LLM에게 주는 칸. 원문이 「본인 또는 배우자」처럼 본인 칸과 any 로 묶을 때만 쓴다.
# 엔진은 묻지 않고 확인 필요로 읽어, 본인 칸이 참이면 통과하고 거짓이면 확인 필요다(S15P31A303-542)
_UNKNOWN_ALTERNATIVE_COLUMNS = {
    "spouse_has_subscription_account": (
        "배우자 청약통장 보유(예·아니오). 묻지 않는 칸이라 본인 칸과 any 로만 씀"
    ),
}
# 카탈로그 이름이 키와 반대로 읽히는 칸. 지시에만 뜻을 덮어쓴다(카탈로그 이름은 직접 확인
# 안내에 그대로 쓴다). 「주민등록 말소·거주불명 여부」는 「예 = 말소」로 읽혀 말소 금지를
# == true 로 뒤집어 냈다(S15P31A303-876)
_MEANING_OVERRIDES = {
    "is_resident_registration_active": (
        "주민등록 유지(예·아니오). 말소·거주불명이 아니면 예. "
        "말소·거주불명이면 신청 불가는 == false"
    ),
}
_TYPE_LABELS = {ValueType.DATE: "날짜", ValueType.LONG: "원", ValueType.BOOL: "예·아니오"}


def _is_user_column(column: CatalogColumn) -> bool:
    if column.category not in _USED_CATEGORIES or column.key in _EXCLUDED_KEYS:
        return False
    if column.key.startswith("children["):
        return False
    if column.key in _LIST_COLUMNS:
        return True
    value = column.value
    if value is None:  # 계산 칸은 값 형식이 비어 있다
        return True
    if value.type in _NOT_SINGLE_VALUE:
        return False
    # 선택지가 없는 코드 칸은 값을 지어내게 된다. 공고가 들어와 선택지를 채울 때까지 미등록이다
    return value.type != ValueType.ENUM or bool(value.options)


def _describe_column(column: CatalogColumn) -> str:
    """지시에 넣는 뜻. 계산 칸은 이름이 없어 계산식을 쓰고, 그것도 없으면 키만 나간다."""
    name = column.name or (column.derived_from.formula if column.derived_from else "")
    value = column.value
    if value is None:
        return name
    if value.options:
        return f"{name}({'·'.join(value.options)})"
    label = _TYPE_LABELS.get(value.type)
    return f"{name}({label})" if label else name


_CATALOG_COLUMNS = get_column_catalog().columns
_USER_CATALOG_COLUMNS = tuple(c for c in _CATALOG_COLUMNS if _is_user_column(c))

# 이름 → 뜻. 값 목록이 있는 컬럼은 뜻에 대문자 코드로 적는다
USER_COLUMNS: dict[str, str] = (
    {c.key: _MEANING_OVERRIDES.get(c.key) or _describe_column(c) for c in _USER_CATALOG_COLUMNS}
    | {"recipient_benefit_types": f"본인 수급 급여 목록({'·'.join(_BENEFIT_OPTIONS)})"}
    | _UNKNOWN_ALTERNATIVE_COLUMNS
)

# 세대원 행(`member_household_person`) 칼럼. 판정 요청 `members[]`의 칸 이름과 같다(S15P31A303-414)
MEMBER_COLUMNS: dict[str, str] = {
    "relation": "본인과의 관계(SELF·SPOUSE·PARENT·CHILD·HOUSEHOLD_MEMBER·OTHER)",
    "birth_date": "생년월일(날짜)",
    "is_resident_together": "본인과 같은 주민등록표에 등재",
    "monthly_income": "월평균소득(세전, 원)",
    "total_assets": "총자산(원)",
    "car_value": "자동차가액(원)",
    "owns_house": "주택 소유",
    "is_adopted": "입양 여부(자녀)",
    "adoption_date": "입양일(자녀, 날짜)",
    "is_from_previous_marriage": "이전 혼인 자녀 여부(자녀)",
    "is_legitimated_out_of_wedlock": "혼인 중 출생자 인정 여부(자녀)",
    "is_fetus": "태아 여부(자녀)",
}

# 파생값 {"derived": …, "scope": 세대범위}
DERIVED_VALUES: dict[str, str] = {
    "household_size": "세대범위에 든 사람 수(본인 포함)",
}

# 결격 칸. 묻지 않고 직접 확인으로 뺀다. 일반 칸과 한 규칙에 섞지 않는다(S15P31A303-392)
DISQUALIFICATION_COLUMNS = frozenset(
    c.key for c in _USER_CATALOG_COLUMNS if c.category == Category.DISQUALIFICATION
)
# 코드 칸의 선택지. 조건식 값이 이 밖이면 그 규칙은 미등록이다
COLUMN_OPTIONS: dict[str, tuple[str, ...]] = {
    c.key: c.value.options for c in _USER_CATALOG_COLUMNS if c.value and c.value.options
} | {"recipient_benefit_types": _BENEFIT_OPTIONS}
# 값이 목록인 칸. `contains`로만 비교한다
LIST_COLUMNS = _LIST_COLUMNS
MEMBER_RELATIONS = ("SELF", "SPOUSE", "PARENT", "CHILD", "HOUSEHOLD_MEMBER", "OTHER")
