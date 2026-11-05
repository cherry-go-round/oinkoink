"""조건식에 쓸 사용자·세대원 컬럼 후보. 카탈로그에서 만든다(S15P31A303-415)

AI는 이 목록 밖의 컬럼을 만들지 않는다. 목록에 없는 조건은 미등록(method=UNSUPPORTED)이다.
칸 이름 기준은 판정 엔진(S15P31A303-414)과 같다.
본인·배우자·부모 묶음 값은 `user`, 세대범위의 사람은 `member`다.
"""

from oinkoink_ai.catalog import Category, get_column_catalog
from oinkoink_ai.catalog.models import CatalogColumn, ValueType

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
# 조건식 비교는 값 하나끼리만 한다. 목록 포함 비교는 S15P31A303-416이 더한다
_NOT_SINGLE_VALUE = frozenset({ValueType.ENUM_LIST, ValueType.MAP, ValueType.LIST})
_EXCLUDED_KEYS = frozenset(
    {
        # 무주택·소득·자산·자동차는 세대범위로만 쓴다. 5-2 답은 엔진이 채운다(S15P31A303-460)
        "household_member_owns_house",
        "is_homeless_household_member",
        "household_monthly_income",
        "household_total_assets",
        "household_car_value",
        "parents_monthly_income",
        "parents_total_assets",
        "parents_car_value",
        "parents_are_homeless",
        "senior_parent_homeless_status",
        # 값 형식이 정해지지 않았거나 목록인 계산 칸
        "youth_type",
        "household_head_relationship",
        "recipient_benefit_types",
        # 조건식에서는 파생값 {"derived": "household_size", "scope": …}로 쓴다
        "household_size",
    }
)
_TYPE_LABELS = {ValueType.DATE: "날짜", ValueType.LONG: "원", ValueType.BOOL: "예·아니오"}


def _is_user_column(column: CatalogColumn) -> bool:
    if column.category not in _USED_CATEGORIES or column.key in _EXCLUDED_KEYS:
        return False
    if column.key.startswith("children["):
        return False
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
USER_COLUMNS: dict[str, str] = {c.key: _describe_column(c) for c in _USER_CATALOG_COLUMNS}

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
}
MEMBER_RELATIONS = ("SELF", "SPOUSE", "PARENT", "CHILD", "HOUSEHOLD_MEMBER", "OTHER")
