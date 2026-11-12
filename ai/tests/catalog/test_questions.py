"""카탈로그 추가 질문 정의(S15P31A303-454): 개수·결정 반영과 칼럼-질문 대응 검사."""

from collections import Counter
from typing import Any

from oinkoink_ai.catalog import ColumnCatalog, get_column_catalog, read_catalog_json
from oinkoink_ai.catalog.checks import list_question_problems
from oinkoink_ai.catalog.models import InputType, SaveScope


def test_question_counts() -> None:
    # 엑셀 123행 - 2-4 검토 후보 7행 - 시·도 질문의 둘째 칸(시·군·구) 3행 = 113
    # (FE Figma 목록과 같음)
    # + -495 Q17-3(소득 있는 업무 종사기간) = 114
    questions = get_column_catalog().questions
    gates = [q for q in questions if q.code.endswith("p")]

    assert len(questions) == 114
    assert len(gates) == 12
    # -456에서 Q22 칼럼을 만들어 칼럼 대기 질문이 없다
    assert not [q for q in questions if q.pending]
    assert all(not q.field_keys for q in gates)
    assert Counter(q.save_scope for q in questions)[SaveScope.NOTICE_ONLY] == 10


def test_review_candidates_have_no_questions() -> None:
    # 티켓 33번: 2-4 검토 후보(Q05-3, Q10-1, Q20-1~4)는 묻지 않는다.
    # Q17-3(income_work_period)은 -495에서 필요할 때 받는 정보로 옮겨 묻는다
    catalog = get_column_catalog()
    asked = {key for q in catalog.questions for key in q.field_keys}
    candidates = {c.key for c in catalog.columns if c.category == "REVIEW_CANDIDATE"}

    assert len(candidates) == 6
    assert not asked & candidates
    assert not {"Q05-3", "Q10-1", "Q20-1"} & {q.code for q in catalog.questions}


def test_region_question_has_two_fields() -> None:
    question = _question("Q02-1")

    assert question.input_type == InputType.REGION
    assert question.field_keys == ("workplace_sido", "workplace_sigungu")
    assert [f.region_level for f in question.fields] == ["SIDO", "SIGUNGU"]
    assert question.shown_when.model_dump() == {
        "column": "applicant_monthly_income",
        "op": "GT",
        "value": 0,
    }


def test_gate_and_notice_region_condition() -> None:
    gate = _question("Q06-1p")
    assert gate.field_keys == ()
    assert gate.gate.dependents == ("Q06-1",)
    assert _question("Q06-1").gate_of == "Q06-1p"
    # 티켓 13번: Q11-1p는 결격 칼럼과 잇지 않는 선행이다
    assert _question("Q11-1p").field_keys == ()
    # 「BE 확인 필요」 40번: 공고 지역에 사는 사람에게만 연속거주 시작일을 묻는다
    assert _question("Q01-1").shown_when.model_dump() == {
        "column": "residence_sigungu",
        "op": "EQ_NOTICE_REGION",
        "value": "SIGUNGU",
    }
    assert "{공고 시·군}" in _question("Q01-1").title
    assert _question("Q10-2").gate.opens_on == ("RECIPIENT",)


def test_list_question_needs_list_column() -> None:
    # 티켓 예: LIST 질문 ↔ 정수 칼럼은 실패. 공고 전용 기간 목록은 LIST로 바꿨다(D5)
    assert _question("Q21-6").input_type == InputType.LIST
    column = get_column_catalog().get_column("district_residence_periods")
    assert column.value.type == "LIST"

    problems = _problems(
        lambda d: _column(d, "district_residence_periods").update(value={"type": "INT"})
    )
    assert any("Q21-6" in p and "받을 수 없다" in p for p in problems)


def test_checks_catch_broken_questions() -> None:
    def break_question(data: dict) -> None:
        q = _q(data, "Q03-2")
        q["field_keys"] = ["dependent_siblings"]  # 검토 후보 칼럼
        _q(data, "Q06-1")["gate_of"] = None
        _q(data, "Q01-2")["title"] = "{모르는 자리}에 사나요?"

    problems = _problems(break_question)

    assert any("Q03-2" in p and "REVIEW_CANDIDATE" in p for p in problems)
    assert any("Q06-1p" in p and "gate_of" in p for p in problems)
    assert any("Q01-2" in p and "자리 표시자" in p for p in problems)
    assert any("university_school_type: 묻는 칼럼인데 질문이 없다" in p for p in problems)


def test_choice_question_needs_options() -> None:
    problems = _problems(lambda d: _column(d, "university_school_type")["value"].pop("options"))

    assert any("Q03-2" in p for p in problems)


def test_q22_person_and_together_columns() -> None:
    # -456 D1: 따로 사는 가족은 세대원 행 칸, 같은 등본은 본인 표 묶음 칼럼
    parents = _question("Q22-1")
    assert parents.field_keys == ("household_members[].monthly_income",)
    assert parents.together.subject_id == "parents-together"
    assert parents.together.field_keys == ("co_registered_parents_monthly_income",)
    members = _question("Q22-8")
    assert members.field_keys == parents.field_keys
    assert members.together.field_keys == ("co_registered_members_monthly_income",)
    # D3: 같은 등본 세대원 주택도 묶음으로 묻는다(5-2 「예」일 때)
    house = _question("Q22-11")
    assert house.together.field_keys == ("co_registered_members_owns_house",)
    assert house.separate_title == "{세대원} 명의의 주택이 있나요?"
    column = get_column_catalog().get_column("co_registered_members_owns_house")
    assert {"column": "household_member_owns_house", "op": "EQ", "value": True} in (
        column.shown_when.model_dump()["all"]
    )
    # 선행은 칼럼이 없고 묶음만 표시한다
    assert _question("Q22-3p").together.field_keys == ()
    # 배우자는 본인 표, D4: 직계존속 주택은 회원 한 칸
    assert _question("Q22-6").field_keys == ("spouse_total_assets",)
    assert _question("Q22-7").field_keys == ("spouse_car_value",)
    assert _question("Q22-6").together is None
    assert _question("Q22-12").field_keys == ("supported_ascendant_owns_house",)


def test_checks_catch_broken_together() -> None:
    def break_question(data: dict) -> None:
        _q(data, "Q22-1")["together"]["field_keys"] = ["co_registered_members_monthly_income"]
        _q(data, "Q22-2")["together"]["field_keys"] = ["co_registered_parents_owns_house"]
        _q(data, "Q22-6")["together"] = {"subject_id": "parents-together", "field_keys": []}

    problems = _problems(break_question)

    assert any("Q22-1" in p and "subject" in p for p in problems)
    assert any("Q22-2" in p and "받을 수 없다" in p for p in problems)
    assert any("Q22-6" in p and "부모·세대원 질문에만" in p for p in problems)
    assert any("co_registered_parents_monthly_income: 묻는 칼럼인데" in p for p in problems)


def test_member_column_only_for_parent_or_member_questions() -> None:
    problems = _problems(
        lambda d: _q(d, "Q22-6").update(field_keys=["household_members[].total_assets"], fields=[])
    )

    assert any("Q22-6" in p and "부모·세대원 질문만" in p for p in problems)


def _question(code: str) -> Any:
    return next(q for q in get_column_catalog().questions if q.code == code)


def _q(data: dict, code: str) -> dict:
    return next(q for q in data["questions"] if q["code"] == code)


def _column(data: dict, key: str) -> dict:
    return next(c for c in data["columns"] if c["key"] == key)


def _problems(change: Any) -> list[str]:
    data = read_catalog_json()
    change(data)
    try:
        catalog = ColumnCatalog.model_validate(data)
    except ValueError as error:
        return [str(error)]
    return list_question_problems(catalog)
