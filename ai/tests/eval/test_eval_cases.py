"""평가셋(ai/eval/cases) 형식 검사. 정답이 맞는지는 사람이 원문과 대조한다(232)."""

import json
from pathlib import Path

import pytest

from oinkoink_ai.judgment.contract import OverallResult, Person, ReasonCode
from oinkoink_ai.schema.codes import ApplicantType, SupplyClass

CASES_DIR = Path(__file__).parents[2] / "eval" / "cases"
PRODUCTS = {
    "lh-youth-purchase": ("LH|PURCHASE|청년매입임대", "NV-M08-1", "LYP-"),
    "sh-happy": ("SH|HAPPY|행복주택", "NV-SH428-1", "SHH-"),
    "lh-youth-jeonse": ("LH|JEONSE_LEASE|청년전세임대", "NV-YJ26-1", "LYJ-"),
    # 170: 282에서 실제 추출한 LH 공고
    # 791: 같은 양식(1순위 우선·일반, 2순위 소득 100%)의 부산 2차
    "lh-general-purchase": (
        "LH|PURCHASE|일반매입임대",
        ("NV-282-LH01-1", "NV-LH-2015122300020972-1"),
        "LGP-",
    ),
    "lh-dd-jeonse": ("LH|JEONSE_LEASE|전세임대형든든주택", "NV-282-LH02-1", "LDJ-"),
    # 791: 거주지 순위가 있는 일반 예비입주자 양식 평택송화, 고령자복지주택 인제서화
    "lh-national": (
        "LH|NATIONAL|국민임대",
        ("NV-282-LH03-1", "NV-LH-2015122300020973-1", "NV-LH-2015122300021033-1"),
        "LNR-",
    ),
    # 404: 개발 DB 공개 차수가 있는 LH 행복주택
    # 791: 입주자격 완화·선착순 동호지정 양식 포항블루밸리, 신혼부부·한부모만 모집하는 인천산곡
    "lh-happy": (
        "LH|HAPPY|행복주택",
        (
            "NV-LH-2015122300020995-1",
            "NV-LH-2015122300020963-1",
            "NV-LH-2015122300021052-1",
        ),
        "LHH-",
    ),
    # 403: 광주오치1(본 공고)과 1순위만 모집하는 광주하남1, 633: 다른 지역(여수시 거주) 여수미평1,
    # 791: 같은 표준 양식의 수원우만3(수원시 거주)·충주연수2(충주시 거주), 고령자복지주택 인제서화
    "lh-permanent": (
        "LH|PERMANENT|영구임대",
        (
            "NV-LH-2015122300020978-1",
            "NV-LH-2015122300020980-1",
            "NV-LH-2015122300020897-1",
            "NV-LH-2015122300021050-1",
            "NV-LH-2015122300020974-1",
            "NV-LH-2015122300021032-1",
        ),
        "LPR-",
    ),
    # 620: 평택·안성(본 공고)과 거주 지역이 다른 광주선운3
    "lh-10year": (
        "LH|SALE_CONVERSION|10년공공임대",
        ("NV-LH-0000061206-1", "NV-LH-0000061188-1"),
        "L10-",
    ),
    # 619: 개발 DB에 하나뿐인 GH 장기전세 의정부 탑석센트럴자이.
    # 791: 현재 버전 v2(공고문 같음)로 옮김
    "gh-long-jeonse": ("GH|LONG_JEONSE|장기전세", "NV-GH-845-2", "GLJ-"),
    # 655: GH 국민임대 안성공도 참아름 2단지,
    # 791: 같은 양식의 다산메트로3단지(2순위 지역에 서울 노원구 포함)
    "gh-national": ("GH|NATIONAL|국민임대", ("NV-GH-843-1", "NV-GH-850-1"), "GNR-"),
    # 618: 대상이 다른 두 공고(구로구 도전숙 청년창업인, 강북구 신혼부부·한부모)
    "sh-demand-purchase": (
        "SH|PURCHASE|수요자맞춤형매입임대",
        ("NV-SH-311962-1", "NV-SH-311965-1"),
        "SDP-",
    ),
    # 653: 순위 없는 거창(지자체 접수)과 1~3순위가 있는 청주
    "lh-multichild-purchase": (
        "LH|PURCHASE|다자녀매입임대",
        ("NV-LH-2015122300020933-1", "NV-LH-2015122300020965-1"),
        "LMC-",
    ),
    # 654: 개발 DB에 하나뿐인 GH 경기행복주택(24개 단지, 단지마다 1순위 지역이 다름)
    "gh-happy": ("GH|HAPPY|경기행복주택", "NV-GH-839-1", "GHH-"),
    # 865: 분양전환형(대전·충남, 모집권역 제한 완화)과 비분양전환형(대구경북, 거주 모집권역 한정)
    "lh-dd-jeonse-purchase": (
        "LH|PURCHASE|든든전세주택",
        ("NV-LH-2015122300021077-1", "NV-LH-2015122300020923-1"),
        "LDP-",
    ),
}
RESULTS = set(OverallResult.__args__)  # type: ignore[attr-defined]
REASONS = set(ReasonCode.__args__)  # type: ignore[attr-defined]
# U4 결합: 순위 묶음 중 가장 좋은 결과가 경로 결과, 같으면 높은 순위(작은 번호)
ORDER = {"ELIGIBLE": 0, "NEEDS_INPUT": 1, "NEEDS_REVIEW": 2, "INELIGIBLE": 3}
TRAPS = {None, "WRONG_ELIGIBLE", "SUM_ASSET"}


def _load_cases() -> list[tuple[str, dict]]:
    return [
        (path.parent.name, json.loads(path.read_text(encoding="utf-8")))
        for path in sorted(CASES_DIR.glob("*/*.json"))
    ]


CASES = _load_cases()


def test_every_product_has_cases() -> None:
    counts = {product: 0 for product in PRODUCTS}
    for product, _ in CASES:
        counts[product] += 1
    assert set(counts) == set(PRODUCTS)
    assert all(count >= 8 for count in counts.values()), counts


def test_case_ids_are_unique() -> None:
    ids = [case["case_id"] for _, case in CASES]
    assert len(ids) == len(set(ids))


@pytest.mark.parametrize(("product", "case"), CASES, ids=[c["case_id"] for _, c in CASES])
def test_case_shape(product: str, case: dict) -> None:
    product_key, notice_version_ids, prefix = PRODUCTS[product]
    if isinstance(notice_version_ids, str):
        notice_version_ids = (notice_version_ids,)
    assert case["case_id"].startswith(prefix)
    assert case["product_key"] == product_key
    assert case["notice_version_id"] in notice_version_ids
    assert "self_check_answers" not in case, "자가 확인 답은 없어졌다(-392)"
    assert case["trap"] in TRAPS
    Person.model_validate(case["person"])

    expected = case["expected"]
    assert expected["notice"]["result"] in RESULTS
    for track in expected["tracks"]:
        assert track["applicant_type"] in set(ApplicantType)
        assert track["supply_class"] is None or track["supply_class"] in set(SupplyClass)
        assert track["result"] in RESULTS
        assert track["main_reason"] is None or track["main_reason"] in REASONS
        _check_ranks(track)
    # 공고 대표 결과는 경로 결과 중 가장 좋은 것
    if expected["tracks"]:
        best = min((t["result"] for t in expected["tracks"]), key=ORDER.__getitem__)
        assert expected["notice"]["result"] == best

    assert case["notes"], "결과를 가른 조건 메모가 있어야 한다"
    assert all(note["condition"] and note["pages"] for note in case["notes"])


@pytest.mark.parametrize(("product", "case"), CASES, ids=[c["case_id"] for _, c in CASES])
def test_fields_to_ask_are_missing_in_person(product: str, case: dict) -> None:
    person = case["person"]
    for track in case["expected"]["tracks"]:
        for field in track["fields_to_ask"] or []:
            if field.startswith("PARENT."):
                name = field.removeprefix("PARENT.")
                parents = [m for m in person["members"] if m["relation"] == "PARENT"]
                assert any(name not in m["facts"] for m in parents), field
            else:
                assert field not in person["facts"], field


def _check_ranks(track: dict) -> None:
    ranks = track["ranks"]
    if ranks is None:
        assert track["best_rank"] is None
        return
    assert all(value in RESULTS for value in ranks.values())
    best_rank, best_result = min(
        ((int(rank), result) for rank, result in ranks.items()),
        key=lambda item: (ORDER[item[1]], item[0]),
    )
    assert track["result"] == best_result
    if best_result == "INELIGIBLE":
        assert track["best_rank"] is None
    else:
        assert track["best_rank"] == best_rank
    if track["expected_rank"] is not None:
        assert best_result == "ELIGIBLE" and track["expected_rank"] == best_rank
