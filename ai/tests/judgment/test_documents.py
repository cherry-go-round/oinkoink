"""서류 선별 `documents`(S15P31A303-385)를 샘플로 검사한다.

제주 청년매입 서류 5개는 모두 서류심사(REVIEW) 단계다. 공통 3개(주민등록표·가족관계증명서·개인정보
동의서)는 조건이 없고, DR-M08-04 청약통장 확인서는 받으려는 배점 항목, DR-M08-05 장애인증명서는
본인 장애 여부가 조건이다. 청년 전세임대 DR-YJ26-04 수급자 증명서는 본인·부모 중 한 명이라도
수급자면 필요하다.
"""

import copy
import json
from pathlib import Path
from typing import Any

from oinkoink_ai.judgment import DetailRequest, NoticeBundle, judge
from oinkoink_ai.judgment.contract import Documents
from oinkoink_ai.schema import ExtractionResult

TESTS_DIR = Path(__file__).parents[1]
CASE_DIR = TESTS_DIR / "fixtures" / "judgment_cases"
SAMPLE_DIR = TESTS_DIR / "fixtures" / "extraction_samples"
JEJU_TRACK = "AT-M08-youth-general"
JEONSE_TRACK = "AT-YJ26-youth-rank1"


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


U4_01 = load_json(CASE_DIR / "U4-01.json")
U4_03 = load_json(CASE_DIR / "U4-03.json")


def jeju_sample() -> dict:
    return use_test_fields(copy.deepcopy(load_json(SAMPLE_DIR / "jeju-youth-purchase.json")))


# 카탈로그에는 사람별 장애·부모 수급 칸이 없어 샘플의 세대원 칸은 판정 불가(`UNSUPPORTED|`)다
# (-414 D1-2). 가점·서류 동작을 보는 이 테스트는 본인 장애(`registered_disabled_relations`에 SELF)를
# 카탈로그 칸 `is_severely_disabled_employment_act`(중증장애인 확인)로, 세대원 칸은 시험용 이름으로
# 바꾼다. 카탈로그에 없는 본인 칸은 확인 필요라(-392) 본인 칸은 카탈로그 키여야 한다. 판정 불가 칸
# (`alive` 등)을 읽는 세대범위 구성원 조건은 뺀다(부모는 늘 세대에 든다)
SELF_DISABLED = {"contains": {"user": "registered_disabled_relations"}, "any_of": ["SELF"]}
TEST_SELF_DISABLED = {
    "cmp": "==",
    "left": {"user": "is_severely_disabled_employment_act"},
    "right": {"const": True},
}
TEST_MEMBER_FIELDS = {
    "UNSUPPORTED|is_disabled": "test_is_disabled",
    "UNSUPPORTED|is_basic_livelihood": "test_is_basic_livelihood",
}


def use_test_fields(sample: dict) -> dict:
    def walk(node: Any) -> None:
        if isinstance(node, dict):
            if node == SELF_DISABLED:
                node.clear()
                node.update(copy.deepcopy(TEST_SELF_DISABLED))
            if node.get("member") in TEST_MEMBER_FIELDS:
                node["member"] = TEST_MEMBER_FIELDS[node["member"]]
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(sample)
    for scope in sample.get("household_scope", []):
        for spec in scope["members"]:
            spec["condition"] = None
    return sample


def find_doc(sample: dict, doc_id: str) -> dict:
    return next(d for d in sample["doc_requirement"] if d["doc_requirement_id"] == doc_id)


def run_documents(
    sample: dict | None = None,
    case: dict = U4_01,
    facts: dict | None = None,
    track_id: str = JEJU_TRACK,
    **request_update: Any,
) -> Documents | None:
    sample = sample or jeju_sample()
    request = copy.deepcopy(case["request"]) | request_update
    request["notice_version_id"] = sample["notice_version"][0]["notice_version_id"]
    request["person"]["facts"] |= facts or {}
    extraction = ExtractionResult.model_validate(sample)
    response = judge(NoticeBundle.create(extraction), DetailRequest.model_validate(request))
    return next(t for t in response.tracks if t.apply_track_id == track_id).documents


def decisions(documents: Documents | None) -> dict[str, tuple[str, str | None, list[str]]]:
    assert documents is not None
    return {i.doc_requirement_id: (i.decision, i.reason, i.missing_fields) for i in documents.items}


# ---- 서류 선별 정답 ---------------------------------------------------------


def test_jeju_default_documents() -> None:
    """정답 1: 제주 U4-01. 공통 서류는 필요, 청약 확인서는 납입 횟수를 모르니 확인 필요라 불필요,
    장애 여부를 모르니 장애인증명서는 확인 필요 + 빠진 칸."""
    documents = run_documents()

    assert documents is not None
    assert (documents.stage, documents.next_stage) == ("REVIEW", None)
    assert decisions(documents) == {
        "DR-M08-01": ("REQUIRED", None, []),
        "DR-M08-02": ("REQUIRED", None, []),
        "DR-M08-03": ("REQUIRED", None, []),
        "DR-M08-04": ("CHECK_NEEDED", "INFO_MISSING", ["subscription_payment_count"]),
        "DR-M08-05": ("CHECK_NEEDED", "INFO_MISSING", ["is_severely_disabled_employment_act"]),
    }
    assert not any(i.preview or i.member_id for i in documents.items)


def test_points_proof_document_follows_points_result() -> None:
    """정답 2: 받으려는 배점 항목은 사용자가 고르지 않고 가점 결과로 정한다. 청약 30회면
    청약 항목이 점수를 받아 확인서가 필요하고, 3회면 해당 없음이라 불필요, 모르면 확인 필요다.
    항목 코드는 A4 itemCode(= 규칙 points_item)다."""
    sample = jeju_sample()

    scored = run_documents(
        sample,
        facts={"subscription_payment_count": 30, "is_severely_disabled_employment_act": True},
    )
    not_met = run_documents(sample, facts={"subscription_payment_count": 3})
    unknown = run_documents(sample)
    other = jeju_sample()
    find_doc(other, "DR-M08-04")["condition"]["left"]["points_selected"] = "OLD_CODE"
    old_code = run_documents(other, facts={"subscription_payment_count": 30})

    assert decisions(scored)["DR-M08-04"] == ("REQUIRED", None, [])
    assert decisions(scored)["DR-M08-05"] == ("REQUIRED", None, [])
    assert decisions(not_met)["DR-M08-04"] == ("NOT_REQUIRED", "POINTS_NOT_SELECTED", [])
    assert decisions(unknown)["DR-M08-04"] == (
        "CHECK_NEEDED",
        "INFO_MISSING",
        ["subscription_payment_count"],
    )
    # 가점 항목 코드와 맞지 않으면 해당 없음으로 본다. 추출이 이런 코드를 막는다(398)
    assert decisions(old_code)["DR-M08-04"][0] == "NOT_REQUIRED"


def test_household_member_condition() -> None:
    """정답 3: 청년 전세임대. 부모 한 명이 수급자면 수급자 증명서가 필요하다."""
    sample = use_test_fields(copy.deepcopy(load_json(SAMPLE_DIR / "youth-jeonse.json")))
    case = copy.deepcopy(U4_01)
    # 세대범위에 본인도 들어서 본인 칸도 같은 이름으로 읽는다
    case["request"]["person"]["facts"]["test_is_basic_livelihood"] = False
    for member in case["request"]["person"]["members"]:
        member["facts"]["test_is_basic_livelihood"] = False
    without = run_documents(sample, case, track_id=JEONSE_TRACK)
    case["request"]["person"]["members"][0]["facts"]["test_is_basic_livelihood"] = True
    with_parent = run_documents(sample, case, track_id=JEONSE_TRACK)

    assert decisions(without)["DR-YJ26-04"] == ("NOT_REQUIRED", None, [])
    assert decisions(with_parent)["DR-YJ26-04"] == ("REQUIRED", None, [])
    assert with_parent is not None and with_parent.stage == "APPLY"


def test_unlisted_parent_document_is_info_missing() -> None:
    """부모 행이 없으면 앱에 없는 사람(-662)이라 수급자 증명서는 정보 부족으로 확인 필요다.
    식 오류(EXPR_ERROR)가 아니다."""
    sample = use_test_fields(copy.deepcopy(load_json(SAMPLE_DIR / "youth-jeonse.json")))
    case = copy.deepcopy(U4_01)
    case["request"]["person"]["facts"]["test_is_basic_livelihood"] = False
    case["request"]["person"]["members"] = []
    documents = run_documents(sample, case, track_id=JEONSE_TRACK)

    assert decisions(documents)["DR-YJ26-04"] == ("CHECK_NEEDED", "INFO_MISSING", [])


# ---- 단계 -------------------------------------------------------------------


def test_stage_follows_submitted_stages() -> None:
    """안 낸 첫 단계가 지금 단계다. 뒤 단계 서류는 미리 보기, 낸 단계 서류는 뺀다."""
    sample = jeju_sample()
    find_doc(sample, "DR-M08-01")["doc_stage"] = "APPLY"

    first = run_documents(sample)
    after_apply = run_documents(sample, submitted_doc_stages=["APPLY"])
    all_done = run_documents(sample, submitted_doc_stages=["APPLY", "REVIEW"])

    assert first is not None and (first.stage, first.next_stage) == ("APPLY", "REVIEW")
    assert {i.doc_requirement_id: i.preview for i in first.items}["DR-M08-01"] is False
    assert all(i.preview for i in first.items if i.doc_requirement_id != "DR-M08-01")
    assert after_apply is not None and after_apply.stage == "REVIEW"
    assert "DR-M08-01" not in decisions(after_apply)
    # 다 냈으면 마지막 단계를 보여 준다
    assert all_done is not None and all_done.stage == "REVIEW"


def test_ineligible_track_has_no_documents() -> None:
    """지원 불가(U4-03 나이 초과) 신청 구분은 서류를 비운다."""
    assert run_documents(case=U4_03) is None


# ---- 세대원 펼치기·방법·doc_state -------------------------------------------


def test_per_member_document_is_expanded() -> None:
    """세대범위와 「세대원 각각」이 있으면 구성원마다 한 줄이다. 부모 두 명(M1·M2)."""
    sample = jeju_sample()
    find_doc(sample, "DR-M08-02").update(
        {
            "household_scope_id": "HS-M08-parents",
            "per_member": "부모 각각",
        }
    )

    documents = run_documents(sample)

    assert documents is not None
    rows = [
        (i.member_id, i.decision) for i in documents.items if i.doc_requirement_id == "DR-M08-02"
    ]
    assert rows == [("M1", "REQUIRED"), ("M2", "REQUIRED")]


def test_self_check_and_unsupported_documents() -> None:
    """자가 확인 서류는 묻지 않고 확인 필요(SELF_CHECK), 판정 불가 서류는 확인 필요(EXPR_ERROR)."""
    sample = jeju_sample()
    find_doc(sample, "DR-M08-01").update(
        {
            "method": "SELF_CHECK",
            "self_check_question": "세대주입니까?",
        }
    )
    find_doc(sample, "DR-M08-02")["method"] = "UNSUPPORTED"
    find_doc(sample, "DR-M08-03").update(
        {
            "validation_status": "UNRESOLVED",
        }
    )

    result = decisions(run_documents(sample))

    assert result["DR-M08-01"] == ("CHECK_NEEDED", "SELF_CHECK", [])
    assert result["DR-M08-02"] == ("CHECK_NEEDED", "EXPR_ERROR", [])
    assert result["DR-M08-03"] == ("CHECK_NEEDED", "EXPR_ERROR", [])


def test_doc_state_reads_other_document() -> None:
    """`doc_state`는 다른 서류의 결정이다. 돌고 도는 참조는 판정 불가(확인 필요)."""
    sample = jeju_sample()
    depends_on_disability = {
        "cmp": "==",
        "left": {"doc_state": "DR-M08-05"},
        "right": {"const": "REQUIRED"},
    }
    find_doc(sample, "DR-M08-03")["condition"] = depends_on_disability

    disabled = decisions(run_documents(sample, facts={"is_severely_disabled_employment_act": True}))
    not_disabled = decisions(
        run_documents(sample, facts={"is_severely_disabled_employment_act": False})
    )
    find_doc(sample, "DR-M08-05")["condition"] = {
        "cmp": "==",
        "left": {"doc_state": "DR-M08-03"},
        "right": {"const": "REQUIRED"},
    }
    cycle = decisions(run_documents(sample))

    assert disabled["DR-M08-03"] == ("REQUIRED", None, [])
    assert not_disabled["DR-M08-03"] == ("NOT_REQUIRED", None, [])
    assert cycle["DR-M08-03"][:2] == ("CHECK_NEEDED", "EXPR_ERROR")
    assert cycle["DR-M08-05"][:2] == ("CHECK_NEEDED", "EXPR_ERROR")
