"""공고 단위 마무리(P6b): 경로 맞추기, 같은 규칙·세대범위 합치기, natural_key 중복."""

import json
from datetime import date
from pathlib import Path

import pytest

from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.schema.codes import (
    ApplicantType,
    ApplyUnit,
    Certainty,
    EffectKind,
    FailureReason,
    JudgmentMethod,
    NoticeDateCertainty,
    RuleStage,
    SupplyClass,
    ValidationStatus,
)
from oinkoink_ai.schema.models import ApplyTrack, Effect, HouseholdScope, Rule
from oinkoink_ai.schema.result import ExtractionResult
from oinkoink_ai.validate.finalize import ALWAYS_TRUE, BundleValidation
from oinkoink_ai.validate.notice_finish import match_track, validate_notice_extraction

SAMPLE = Path(__file__).parents[1] / "fixtures" / "extraction_samples" / "jeju-youth-purchase.json"


@pytest.fixture(scope="module")
def sample() -> ExtractionResult:
    return ExtractionResult.model_validate(json.loads(SAMPLE.read_text("utf-8")))


def _track(applicant: ApplicantType, supply: SupplyClass, label: str, n: int) -> ApplyTrack:
    return ApplyTrack(
        apply_track_id=f"AT-T1-{n}",
        notice_version_id="NV-M08-1",
        applicant_type=applicant,
        supply_class=supply,
        criteria_group="DEFAULT",
        apply_unit=ApplyUnit.HOUSE_TYPE,
        source_label=label,
        evidence_clause_ids=["C-b40127b8-0025"],
        natural_key=f"{applicant.value}|{supply.value}|DEFAULT",
    )


def _prep(*tracks: ApplyTrack) -> NoticePrep:
    words = {t.apply_track_id: (t.source_label, "일반" if t.supply_class == "GENERAL" else "우선")
             for t in tracks}  # fmt: skip
    return NoticePrep(
        notice_date=date(2026, 10, 2),
        notice_date_certainty=NoticeDateCertainty.CONFIRMED,
        notice_date_clause_ids=[],
        apply_tracks=list(tracks),
        recruit_groups=[],
        recruit_units=[],
        track_words=words,
    )


TWO_TRACKS = (
    _track(ApplicantType.STUDENT, SupplyClass.GENERAL, "대학생", 1),
    _track(ApplicantType.YOUTH, SupplyClass.GENERAL, "청년", 2),
)


def _rule(sample: ExtractionResult, i: int, natural_key: str, **changes) -> Rule:
    """샘플 규칙을 P6 출력 모양(임시 natural_key, 경로 없음)으로."""
    return sample.rule[i].model_copy(
        update={"rule_id": f"R-t-B0{i}-01", "natural_key": natural_key, "apply_track_id": None}
        | changes
    )


def test_match_track_by_label_key_and_common() -> None:
    prep = _prep(*TWO_TRACKS)
    assert match_track("4-2 대학생 계층", prep).apply_track_id == "AT-T1-1"
    assert match_track("YOUTH|GENERAL|DEFAULT", prep).apply_track_id == "AT-T1-2"  # 경로 키
    assert match_track("", prep) is None  # 공고 공통
    assert match_track("신혼부부", prep) == "신혼부부"  # 못 맞춤
    assert match_track("아무 표기", _prep(TWO_TRACKS[0])).apply_track_id == "AT-T1-1"  # 경로 1개


def test_tracks_and_natural_keys_are_rebuilt(sample) -> None:
    rules = [
        _rule(sample, 0, "대학생|-|APPLY|HOUSING"),
        _rule(sample, 1, "신혼부부|-|APPLY|MARITAL"),
        _rule(sample, 2, "COMMON|-|APPLY|AGE"),
    ]
    labels = {rules[0].rule_id: "대학생", rules[1].rule_id: "신혼부부", rules[2].rule_id: ""}
    report = validate_notice_extraction(
        [BundleValidation("B01", rules=rules)], labels, _prep(*TWO_TRACKS)
    )
    by_id = {r.rule_id: r for r in report.rules}

    assert by_id[rules[0].rule_id].apply_track_id == "AT-T1-1"
    assert by_id[rules[0].rule_id].natural_key == "STUDENT|GENERAL|DEFAULT|-|APPLY|HOUSING"
    assert by_id[rules[2].rule_id].apply_track_id is None
    assert by_id[rules[2].rule_id].natural_key == "COMMON|-|APPLY|AGE"
    unmatched = by_id[rules[1].rule_id]
    assert unmatched.validation_status == ValidationStatus.UNRESOLVED
    assert FailureReason.SCHEMA_INVALID in unmatched.failure_reasons
    assert report.unmatched_track_rule_ids == [rules[1].rule_id]


def test_same_rule_from_two_bundles_is_merged(sample) -> None:
    """B04 INCOME_R2 / B06 INCOME_RANK2처럼 topic만 다른 같은 규칙(파이프라인 9절)."""
    first = _rule(sample, 7, "청년|RANK=2|APPLY|INCOME_R2")
    second = _rule(sample, 7, "청년|RANK=2|APPLY|INCOME_RANK2", rule_id="R-t-B06-01")
    second = second.model_copy(update={"evidence_clause_ids": ["C-b40127b8-0040"]})
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=[first]), BundleValidation("B06", rules=[second])],
        {},
        _prep(TWO_TRACKS[1]),
    )

    [rule] = report.rules
    assert rule.rule_id == first.rule_id and report.dropped_rule_ids == ["R-t-B06-01"]
    assert "C-b40127b8-0040" in rule.evidence_clause_ids


def test_different_meaning_with_same_key_is_a_conflict(sample) -> None:
    first = _rule(sample, 4, "청년|RANK=1|SELECT|WELFARE_BASIC")
    second = _rule(sample, 5, "청년|RANK=1|SELECT|WELFARE_BASIC", rule_id="R-t-B07-01")
    report = validate_notice_extraction(
        [BundleValidation("B06", rules=[first]), BundleValidation("B07", rules=[second])],
        {},
        _prep(TWO_TRACKS[1]),
    )

    assert len(report.rules) == 2
    assert {r.conflict_group for r in report.rules} == {"CG-N-01"}
    assert all(r.certainty == Certainty.NEEDS_REVIEW for r in report.rules)


def test_unsupported_rules_are_kept_apart(sample) -> None:
    unsupported = [
        _rule(sample, 0, f"UNSUPPORTED|C-b40127b8-00{n}", rule_id=f"R-t-B01-U0{n}",
              method=JudgmentMethod.UNSUPPORTED)
        for n in (10, 11)
    ]  # fmt: skip
    report = validate_notice_extraction(
        [BundleValidation("B01", rules=unsupported)], {}, _prep(TWO_TRACKS[1])
    )

    assert [r.natural_key for r in report.rules] == [
        "YOUTH|GENERAL|DEFAULT|UNSUPPORTED|C-b40127b8-0010",
        "YOUTH|GENERAL|DEFAULT|UNSUPPORTED|C-b40127b8-0011",
    ]


def test_same_household_scope_is_merged_and_refs_renamed(sample) -> None:
    scope = sample.household_scope[0]
    copy = scope.model_copy(
        update={"household_scope_id": "HS-t-B06-01", "evidence_clause_ids": ["C-b40127b8-0040"]}
    )
    rule = _rule(sample, 7, "청년|RANK=2|APPLY|INCOME", household_scope_id="HS-t-B06-01")
    rule = Rule.model_validate(
        json.loads(
            rule.model_dump_json(by_alias=True).replace(scope.household_scope_id, "HS-t-B06-01")
        )
    )
    report = validate_notice_extraction(
        [
            BundleValidation("B04", household_scopes=[scope]),
            BundleValidation("B06", rules=[rule], household_scopes=[copy]),
        ],
        {},
        _prep(TWO_TRACKS[1]),
    )

    [merged] = report.household_scopes
    assert isinstance(merged, HouseholdScope)
    assert merged.household_scope_id == scope.household_scope_id
    assert "C-b40127b8-0040" in merged.evidence_clause_ids
    assert "HS-t-B06-01" not in report.rules[0].model_dump_json()


def test_same_lookup_table_is_merged_and_refs_renamed(sample) -> None:
    table = sample.lookup_table[0]
    copy = table.model_copy(
        update={"lookup_table_id": "LT-t-B18-01", "natural_key": f"{table.natural_key}|RANK2"}
    )
    rule = next(r for r in sample.rule if table.lookup_table_id in r.model_dump_json())
    rule = Rule.model_validate(
        json.loads(
            rule.model_dump_json(by_alias=True).replace(table.lookup_table_id, "LT-t-B18-01")
        )
        | {"natural_key": "청년|RANK=2|APPLY|INCOME"}
    )
    report = validate_notice_extraction(
        [
            BundleValidation("B04", lookup_tables=[table]),
            BundleValidation("B18", rules=[rule], lookup_tables=[copy]),
        ],
        {},
        _prep(TWO_TRACKS[1]),
    )

    [merged] = report.lookup_tables
    assert merged.lookup_table_id == table.lookup_table_id
    assert "LT-t-B18-01" not in report.rules[0].model_dump_json()


def test_scope_key_already_in_track_shape_is_kept(sample) -> None:
    """지시가 경로 키를 쓰면 세대범위 키가 이미 경로 키로 시작한다(경로를 두 번 붙이지 않는다)."""
    scope = sample.household_scope[0].model_copy(
        update={"natural_key": "YOUTH|GENERAL|DEFAULT|INCOME|PARENT,SELF"}
    )
    report = validate_notice_extraction(
        [BundleValidation("B04", household_scopes=[scope])], {}, _prep(TWO_TRACKS[1])
    )
    assert report.household_scopes[0].natural_key == "YOUTH|GENERAL|DEFAULT|INCOME|PARENT,SELF"


def test_self_check_rules_with_different_questions_stay_apart(sample) -> None:
    base = dict(method=JudgmentMethod.SELF_CHECK, condition=None)
    first = _rule(
        sample, 0, "청년|-|APPLY|CONTRACT_HISTORY", self_check_question="계약 중인가요?", **base
    )
    second = _rule(
        sample,
        0,
        "청년|-|APPLY|OTHER_REGISTRY",
        rule_id="R-t-B15-01",
        self_check_question="불법 전대로 적발된 적이 있나요?",
        **base,
    )
    report = validate_notice_extraction(
        [BundleValidation("B01", rules=[first]), BundleValidation("B15", rules=[second])],
        {},
        _prep(TWO_TRACKS[1]),
    )
    assert len(report.rules) == 2


def test_bundle_title_resolves_tier_only_label(sample) -> None:
    """230 SH: 경로 키가 아닌 계층 이름만 적은 규칙은 묶음 제목의 공급구분으로 맞춘다."""
    general = _track(ApplicantType.ELDERLY, SupplyClass.GENERAL, "고령자", 1)
    priority = _track(ApplicantType.ELDERLY, SupplyClass.PRIORITY, "고령자", 2)
    rule = sample.rule[0].model_copy(update={"rule_id": "R-T1-B27-01"})
    validation = BundleValidation(bundle_id="B27", rules=[rule])
    labels = {rule.rule_id: "고령자"}

    without = validate_notice_extraction([validation], labels, _prep(general, priority))
    hints = {rule.rule_id: "신청 자격 > 4-5 고령자 > ○ 우선공급"}
    finished = validate_notice_extraction([validation], labels, _prep(general, priority), hints)

    assert without.unmatched_track_rule_ids == [rule.rule_id]
    assert finished.rules[0].apply_track_id == priority.apply_track_id


ONE_ONLY = "④ 신혼부부, 한부모가족 * 중복 대상은 하나만 인정 | 가. 신혼부부 : 3점"


def _points_rule(
    sample: ExtractionResult, n: int, code: str, evidence: list[str], label: str = "배점기준 ④"
) -> Rule:
    points = next(r for r in sample.rule if r.points_item)
    data = points.model_dump(mode="json", by_alias=True)
    return Rule.model_validate(
        data
        | {
            "rule_id": f"R-t-B08-0{n}",
            # 조건이 같으면 topic만 다른 같은 규칙으로 합쳐진다
            "condition": {
                "cmp": "==",
                "left": {"user": "subscription_payment_count"},
                "right": {"const": n, "unit": None},
            },
            "natural_key": f"청년|SELECT|{code}_{n}",
            "apply_track_id": None,
            "points_item": code,
            "points_item_label": label,
            "evidence_clause_ids": evidence,
        }
    )


def _finish_points(rules: list[Rule], texts: dict[str, str]):
    return validate_notice_extraction(
        [BundleValidation("B08", rules=rules)], {}, _prep(TWO_TRACKS[1]), clause_texts=texts
    )


def test_one_only_points_item_gets_exclusive_group(sample) -> None:
    """공주 ④(396): 코드가 나뉜 한 항목에 같은 묶음을 넣고 코드는 그대로 둔다."""
    rules = [
        _points_rule(sample, 1, "POINTS_NEWLYWED", ["C-t-0062"]),
        _points_rule(sample, 2, "POINTS_SINGLE_PARENT", ["C-t-0062", "C-t-0064"]),
    ]
    report = _finish_points(rules, {"C-t-0062": ONE_ONLY, "C-t-0064": "다. 한부모가족 : 3점"})

    assert [r.points_exclusive_group for r in report.rules] == ["배점기준 ④", "배점기준 ④"]
    assert [r.points_item for r in report.rules] == ["POINTS_NEWLYWED", "POINTS_SINGLE_PARENT"]
    assert any("P6b 배점 중복" in mark for mark in report.marks)


@pytest.mark.parametrize(
    ("codes", "evidence", "text"),
    [
        # 코드가 하나면 엔진이 이미 하나만 친다(GH 786 ⑨ 사회취약계층)
        (("POINTS_VULNERABLE", "POINTS_VULNERABLE"), (["C-t-1"], ["C-t-1"]), ONE_ONLY),
        # 문구가 없으면 항목마다 더한다
        (("POINTS_A", "POINTS_B"), (["C-t-1"], ["C-t-1"]), "가. 신혼부부 : 3점"),
        # 문구가 있는 조항을 함께 쓰지 않으면 묶지 않는다
        (("POINTS_A", "POINTS_B"), (["C-t-1"], ["C-t-2"]), ONE_ONLY),
    ],
)
def test_points_exclusive_group_needs_codes_and_shared_sentence(
    sample, codes, evidence, text
) -> None:
    rules = [
        _points_rule(sample, n, code, ev)
        for n, (code, ev) in enumerate(zip(codes, evidence, strict=True), start=1)
    ]
    report = _finish_points(rules, {"C-t-1": text, "C-t-2": "나. 3점"})

    assert {r.points_exclusive_group for r in report.rules} == {None}


def _split_rank_rules(sample: ExtractionResult, i: int) -> list[Rule]:
    """샘플의 순위 규칙(조건 all)을 230처럼 요건마다 순위 부여 규칙 하나로 쪼갠다."""
    rule = sample.rule[i]
    rank = rule.scope_unit.value
    data = rule.model_dump(mode="json", by_alias=True)
    topics = ("INCOME", "ASSET", "CAR")
    return [
        Rule.model_validate(
            data
            | {
                "rule_id": f"R-t-B04-0{n}",
                "condition": part,
                "natural_key": f"청년|RANK={rank}|APPLY|{topic}",
                "evidence_clause_ids": [f"C-b40127b8-003{n}"],
                "source_order": n,
            }
        )
        for n, (topic, part) in enumerate(zip(topics, data["condition"]["all"], strict=True))
    ]


def test_split_rank_requirements_are_merged_into_one_all_rule(sample) -> None:
    """232 제주: 3순위 소득·자산·자동차가 순위 부여 규칙 3개로 나오면 R1이 OR로 잇는다(298)."""
    parts = _split_rank_rules(sample, 8)
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=parts)], {}, _prep(TWO_TRACKS[1])
    )

    [rule] = report.rules
    assert rule.rule_id == "R-t-B04-00"
    assert rule.natural_key == "YOUTH|GENERAL|DEFAULT|RANK=3|APPLY|ASSET_CAR_INCOME"
    assert (
        rule.model_dump(mode="json", by_alias=True)["condition"]
        == sample.rule[8].model_dump(mode="json", by_alias=True)["condition"]
    )
    assert rule.evidence_clause_ids == ["C-b40127b8-0030", "C-b40127b8-0031", "C-b40127b8-0032"]
    assert report.dropped_rule_ids == ["R-t-B04-01", "R-t-B04-02"]


def test_merged_rank_rule_keeps_scope_and_worse_certainty(sample) -> None:
    """2순위: 소득은 세대범위 참조, 자산은 본인 값처럼 섞여도 조건식 안 참조는 그대로 합친다."""
    parts = _split_rank_rules(sample, 7)
    parts[0] = parts[0].model_copy(update={"household_scope_id": None})
    parts[2] = parts[2].model_copy(update={"certainty": Certainty.NEEDS_REVIEW})
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=parts)], {}, _prep(TWO_TRACKS[1])
    )

    [rule] = report.rules
    assert rule.household_scope_id == sample.rule[7].household_scope_id
    assert rule.certainty == Certainty.NEEDS_REVIEW


def test_alternative_rank_rules_are_not_merged(sample) -> None:
    """1순위 수급자·한부모·차상위는 서로 대신하는 유형이라 따로 둔다."""
    welfare = [
        _rule(sample, i, sample.rule[i].natural_key.replace("YOUTH|GENERAL|DEFAULT", "청년"),
              rule_id=f"R-t-B04-0{i}")
        for i in (4, 5, 6)
    ]  # fmt: skip
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=welfare)], {}, _prep(TWO_TRACKS[1])
    )
    assert len(report.rules) == 3


def test_rank_requirements_of_different_ranks_stay_apart(sample) -> None:
    second = _split_rank_rules(sample, 7)[:1]
    third = [
        rule.model_copy(update={"rule_id": f"R-t-B05-0{n}"})
        for n, rule in enumerate(_split_rank_rules(sample, 8)[1:2])
    ]
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=[*second, *third])], {}, _prep(TWO_TRACKS[1])
    )
    assert [r.natural_key.rpartition("|")[2] for r in report.rules] == ["INCOME", "ASSET"]


def test_split_rank_rules_with_different_base_dates_are_flagged(sample) -> None:
    """기준일이 다르면 한 규칙에 담을 수 없어 합치지 않고 확정도만 낮춘다."""
    parts = _split_rank_rules(sample, 8)
    parts[1] = Rule.model_validate(
        parts[1].model_dump(mode="json", by_alias=True) | {"base_date": {"context": "apply_date"}}
    )
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=parts)], {}, _prep(TWO_TRACKS[1])
    )

    assert len(report.rules) == 3
    assert all(r.certainty == Certainty.NEEDS_REVIEW for r in report.rules)
    assert any("합칠 수 없어" in mark for mark in report.marks)


SH_TRACKS = (
    _track(ApplicantType.YOUTH, SupplyClass.GENERAL, "청년", 1),
    _track(ApplicantType.NEWLYWED, SupplyClass.GENERAL, "(예비)신혼부부 · 한부모가족", 2),
    _track(ApplicantType.NEWLYWED, SupplyClass.PRIORITY, "(예비)신혼부부 · 한부모가족", 3),
)


IKSAN_TABLE = "소득요건 배제 | ( 345 )백만원 이하[총자산요건 배제] | 자동차 4,542만원 이하"
GONGJU_TABLE = "| 소득 | 소득 | 배제 |\n| 자산 | 총자산가액 | 배제 |\n| 자동차가액 | 4,542만원 |"


def _finish_requirements(sample: ExtractionResult, texts: dict[str, str], **changes) -> list[str]:
    eligible = Effect(kind=EffectKind.ELIGIBLE)
    plain = {"stage": RuleStage.APPLY, "scope_unit": None, "effect": eligible}
    rules = [
        _rule(
            sample,
            n,
            f"COMMON|-|APPLY|{topic}",
            rule_id=f"R-{topic}",
            topic_code=topic,
            evidence_clause_ids=["C-t-1"],
            **(plain | changes),
        )
        for n, topic in enumerate(("INCOME", "ASSET", "CAR"))
    ]
    report = validate_notice_extraction(
        [BundleValidation("B11", rules=rules)], {}, _prep(TWO_TRACKS[1]), clause_texts=texts
    )
    return sorted(r.rule_id for r in report.rules)


# 증평 송산5단지 21101 표기(861)
JEUNGPYEONG_TABLE = (
    "| 소득 | 소득 | - 소득 기준(적용배제) 1인 2,669,354 |\n| 자산 | 총자산가액 | 적용 배제 |\n"
    "| 자산 | 자동차가액 | ( 4,542 )만원 이하 |"
)
TITLE_EXCLUDED = "국민임대주택(자격완화, 소득·자산배제) 예비입주자 모집"
# 21101 제목. 가운뎃점이 U+2024다
JEUNGPYEONG_TITLE = "증평군 송산5단지 국민임대주택 자격완화\n(소득․자산배제) 예비입주자 모집"


@pytest.mark.parametrize("table", [IKSAN_TABLE, GONGJU_TABLE, JEUNGPYEONG_TABLE, TITLE_EXCLUDED])
def test_relaxed_notice_drops_excluded_income_and_asset(sample, table) -> None:
    """익산·공주(448), 증평(861) 표기: 소득·총자산은 빠지고 완화되지 않는 자동차는 남는다."""
    texts = {"C-t-0": "국민임대주택 자격완화 모집", "C-t-1": table}
    assert _finish_requirements(sample, texts) == ["R-CAR"]


def test_notice_title_excluding_both_drops_without_evidence(sample) -> None:
    """21101: 근거 표가 「적용 배제」 한 칸을 두 줄에 걸쳐 써 총자산 근거에 배제 글이 없다(861)."""
    texts = {"C-t-0": JEUNGPYEONG_TITLE, "C-t-1": "②총자산가액 (345)백만원 이하 ④자동차가액"}
    assert _finish_requirements(sample, texts) == ["R-CAR"]


def test_partial_relaxation_ignores_declaration(sample) -> None:
    """포항블루밸리 20963: 일부 계층만 완화하면 유의사항의 「완화(소득·총자산배제)」로 빼지 않는다.

    「통합공공임대 일반공급대상자는 완화 제외」라 그 계층의 소득·총자산 규칙은 남아야 한다.
    """
    texts = {
        "C-t-0": "입주자격완화 행복주택 입주자모집",
        "C-t-2": "* 통합공공임대 일반공급대상자는 완화 제외",
        "C-t-3": "입주자격 완화(소득·총자산배제)로 계약한 사람의 경우 1회차 재계약은 가능",
        "C-t-1": "신청일 현재, 무주택세대구성원으로서 아래의 소득과 자산요건을 갖춘 자",
    }
    assert _finish_requirements(sample, texts) == ["R-ASSET", "R-CAR", "R-INCOME"]


def test_exclusion_title_without_relaxed_word_keeps_rules(sample) -> None:
    """완화 낱말 없이 「소득·자산배제」만 있는 글은 공고 전체 선언으로 보지 않는다."""
    texts = {"C-t-0": "자격완화 모집", "C-t-2": "(소득·자산배제 대상 아님)", "C-t-1": "기준 이하"}
    assert _finish_requirements(sample, texts) == ["R-ASSET", "R-CAR", "R-INCOME"]


def test_asset_only_exclusion_keeps_income(sample) -> None:
    """금액이 끼어도 총자산만 빠진다(「총자산 37,900만원은 적용 배제」)."""
    texts = {"C-t-0": "자격완화 모집", "C-t-1": "자동차 4,996만원(총자산 37,900만원은 적용 배제)"}
    assert _finish_requirements(sample, texts) == ["R-CAR", "R-INCOME"]


def test_other_exclusion_words_keep_rules(sample) -> None:
    """서류의 「감점 적용 배제」는 소득·자산 배제가 아니다."""
    texts = {"C-t-0": "자격완화 모집", "C-t-1": "감점 적용 배제 관련 서류, 소득 기준 100% 이하"}
    assert _finish_requirements(sample, texts) == ["R-ASSET", "R-CAR", "R-INCOME"]


def test_excluded_words_without_relaxed_notice_keep_rules(sample) -> None:
    assert _finish_requirements(sample, {"C-t-1": IKSAN_TABLE}) == ["R-ASSET", "R-CAR", "R-INCOME"]


def test_relaxed_notice_without_exclusion_in_evidence_keeps_rules(sample) -> None:
    texts = {"C-t-0": "자격완화 모집", "C-t-1": "소득 기준 100% 이하", "C-t-2": IKSAN_TABLE}
    assert _finish_requirements(sample, texts) == ["R-ASSET", "R-CAR", "R-INCOME"]


@pytest.mark.parametrize(
    "changes",
    [{"stage": RuleStage.SELECT}, {"effect": Effect(kind=EffectKind.CANNOT_APPLY)}],
)
def test_excluded_words_only_drop_plain_eligible_rules(sample, changes) -> None:
    texts = {"C-t-0": "자격완화 모집", "C-t-1": IKSAN_TABLE}
    assert _finish_requirements(sample, texts, **changes) == ["R-ASSET", "R-CAR", "R-INCOME"]


def _common_rule(sample: ExtractionResult, rule_id: str, topic: str, **changes) -> Rule:
    return _rule(sample, 0, f"COMMON|-|APPLY|{topic}", rule_id=rule_id, **changes)


def test_common_label_in_tier_section_follows_bundle_title(sample) -> None:
    """230 SH B22: 신혼부부 일반공급 절의 규칙에 ""를 적었다(303)."""
    in_tier = _common_rule(sample, "R-t-B22-01", "INCOME")
    in_common = _common_rule(sample, "R-t-B13-01", "AGE")
    hints = {
        in_tier.rule_id: "신청 자격 > 4-4 (예비)신혼부부 · 한부모가족 계층 > ○ 일반공급",
        in_common.rule_id: "신청 자격 > 4-1 공통 신청자격 > ▶ 주택 소유 기준",
    }
    report = validate_notice_extraction(
        [BundleValidation("B22", rules=[in_tier, in_common])], {}, _prep(*SH_TRACKS), hints
    )
    by_id = {r.rule_id.split("-T")[0]: r for r in report.rules}

    assert by_id[in_tier.rule_id].apply_track_id == "AT-T1-2"
    assert by_id[in_common.rule_id].apply_track_id is None


def test_common_label_with_tier_title_of_two_tracks_stays_common(sample) -> None:
    """제목에 공급구분이 없어 경로가 둘이면 공통으로 둔다(규칙을 복제하지 않는다)."""
    rule = _common_rule(sample, "R-t-B21-01", "INCOME")
    hints = {rule.rule_id: "신청 자격 > 4-4 (예비)신혼부부 · 한부모가족 계층"}
    report = validate_notice_extraction(
        [BundleValidation("B21", rules=[rule])], {}, _prep(*SH_TRACKS), hints
    )
    assert report.rules[0].apply_track_id is None


def test_made_up_track_key_is_matched_by_subject(sample) -> None:
    """230 SH B16: 경로 목록에 없는 키 "SINGLE_PARENT|GENERAL|DEFAULT" + 대상 "한부모가족"."""
    rule = _rule(sample, 0, "SINGLE_PARENT|GENERAL|DEFAULT|-|APPLY|CAR", subject_label="한부모가족")
    labels = {rule.rule_id: "SINGLE_PARENT|GENERAL|DEFAULT"}
    report = validate_notice_extraction(
        [BundleValidation("B16", rules=[rule])], labels, _prep(*SH_TRACKS)
    )

    [matched] = report.rules
    assert matched.apply_track_id == "AT-T1-2"
    assert matched.natural_key == "NEWLYWED|GENERAL|DEFAULT|-|APPLY|CAR"
    assert report.unmatched_track_rule_ids == []


def test_common_rule_is_copied_to_tracks_without_own_rule(sample) -> None:
    """공통 무주택세대구성원 + 청년 절 "무주택자": 청년 경로에서는 공통 규칙을 뺀다(303)."""
    common = _common_rule(sample, "R-t-B13-01", "HOUSING")
    youth = _rule(sample, 0, "청년|-|APPLY|HOUSING", rule_id="R-t-B20-01")
    labels = {youth.rule_id: "청년"}
    report = validate_notice_extraction(
        [BundleValidation("B13", rules=[common]), BundleValidation("B20", rules=[youth])],
        labels,
        _prep(*SH_TRACKS),
    )

    assert sorted((r.rule_id, r.apply_track_id) for r in report.rules) == [
        ("R-t-B13-01-T2", "AT-T1-2"),
        ("R-t-B13-01-T3", "AT-T1-3"),
        ("R-t-B20-01", "AT-T1-1"),
    ]
    assert "NEWLYWED|PRIORITY|DEFAULT|-|APPLY|HOUSING" in {r.natural_key for r in report.rules}
    assert report.dropped_rule_ids == ["R-t-B13-01"]


def test_common_rule_without_own_rules_stays_and_rank_rules_are_kept(sample) -> None:
    common = _common_rule(sample, "R-t-B17-02", "FOREIGNER")
    rank = _rule(sample, 4, "COMMON|RANK=1|APPLY|RESIDENCE", rule_id="R-t-B30-01")
    youth_rank = _rule(sample, 4, "청년|RANK=1|APPLY|RESIDENCE", rule_id="R-t-B20-09")
    report = validate_notice_extraction(
        [BundleValidation("B17", rules=[common, rank, youth_rank])],
        {youth_rank.rule_id: "청년"},
        _prep(*SH_TRACKS),
    )
    assert {r.rule_id for r in report.rules} == {"R-t-B17-02", "R-t-B30-01", "R-t-B20-09"}


def test_common_rule_covered_by_every_track_is_dropped(sample) -> None:
    common = _common_rule(sample, "R-t-B13-01", "HOUSING")
    own = [
        _rule(sample, 0, f"{label}|-|APPLY|HOUSING", rule_id=f"R-t-B2{n}-01")
        for n, label in enumerate(("YOUTH|GENERAL|DEFAULT", "NEWLYWED|GENERAL|DEFAULT",
                                   "NEWLYWED|PRIORITY|DEFAULT"))
    ]  # fmt: skip
    labels = {r.rule_id: r.natural_key.split("|-|")[0] for r in own}
    report = validate_notice_extraction(
        [BundleValidation("B13", rules=[common, *own])], labels, _prep(*SH_TRACKS)
    )
    assert "R-t-B13-01" not in {r.rule_id for r in report.rules}
    assert len(report.rules) == 3


def test_conflicting_common_rules_are_copied_together(sample) -> None:
    """230 SH: 공통 HOUSING 규칙 셋이 같은 키라 충돌 묶음(CG-N)이 됐다. 묶음째 복제한다."""
    first = _common_rule(sample, "R-t-B13-01", "HOUSING")
    second = _rule(sample, 1, "COMMON|-|APPLY|HOUSING", rule_id="R-t-B17-03")
    youth = _rule(sample, 0, "청년|-|APPLY|HOUSING", rule_id="R-t-B20-01")
    report = validate_notice_extraction(
        [BundleValidation("B13", rules=[first, second, youth])],
        {youth.rule_id: "청년"},
        _prep(*SH_TRACKS),
    )

    copies = [r for r in report.rules if r.rule_id.startswith(("R-t-B13-01", "R-t-B17-03"))]
    assert len(copies) == 4
    assert {r.apply_track_id for r in copies} == {"AT-T1-2", "AT-T1-3"}
    assert {r.conflict_group for r in copies} == {"CG-N-01"}


_SELF_NO_HOUSE = {
    "cmp": "==",
    "left": {"user": "owns_house"},
    "right": {"const": False, "unit": None},
}


def _all_no_house(scope: str) -> dict:
    where = {"cmp": "==", "left": {"member": "owns_house"}, "right": {"const": False, "unit": None}}
    return {"quantify": "all", "scope": scope, "where": where}


def _variant(sample: ExtractionResult, rule_id: str, **changes) -> Rule:
    """같은 natural_key의 규칙을 조건·효과·방식만 바꿔 만든다(뜻이 다른 규칙)."""
    data = sample.rule[0].model_dump(mode="json", by_alias=True) | {
        "rule_id": rule_id,
        "natural_key": "청년|-|APPLY|HOUSING",
        "apply_track_id": None,
        "certainty": Certainty.CONFIRMED,
        "conflict_group": None,
        "method": "ENGINE",
        "self_check_question": None,
        "effect": {"kind": "ELIGIBLE", "value": None},
        "condition": _SELF_NO_HOUSE,
    }
    return Rule.model_validate(data | changes)


def _self_check(sample: ExtractionResult, rule_id: str, kind: str, question: str) -> Rule:
    return _variant(
        sample,
        rule_id,
        method="SELF_CHECK",
        condition=None,
        self_check_question=question,
        self_check_answer_type="YES_NO",
        natural_key="청년|-|APPLY|FOREIGNER",
        effect={"kind": kind, "value": None},
    )


def _finish(*rules: Rule):
    return validate_notice_extraction(
        [BundleValidation("B01", rules=list(rules))], {}, _prep(TWO_TRACKS[1])
    )


def test_no_house_rules_are_combined_not_a_conflict(sample) -> None:
    """282 든든: 본인 무주택 + 세대범위가 다른 전원 무주택이 충돌로 묶여 누구도 통과 못 했다."""
    first = _variant(sample, "R-t-B01-01", evidence_clause_ids=["C-a"])
    second = _variant(
        sample,
        "R-t-B02-01",
        condition=_all_no_house("HS-1"),
        household_scope_id="HS-1",
        evidence_clause_ids=["C-b"],
    )
    third = _variant(
        sample,
        "R-t-B03-02",
        condition=_all_no_house("HS-2"),
        household_scope_id="HS-2",
        evidence_clause_ids=["C-c"],
    )
    report = _finish(first, second, third)

    (rule,) = report.rules
    assert rule.rule_id == "R-t-B01-01"
    assert rule.conflict_group is None
    assert rule.certainty == Certainty.CONFIRMED
    assert rule.household_scope_id == "HS-1"
    assert rule.evidence_clause_ids == ["C-a", "C-b", "C-c"]
    assert rule.model_dump(mode="json", by_alias=True)["condition"] == {
        "all": [_SELF_NO_HOUSE, _all_no_house("HS-1"), _all_no_house("HS-2")]
    }
    assert set(report.dropped_rule_ids) >= {"R-t-B02-01", "R-t-B03-02"}


def test_empty_placeholder_is_merged_into_engine_rule(sample) -> None:
    """653 청주 다자녀: B03은 소득표가 없어 조건 없는 자리표시, B05가 소득표 규칙을 냈다."""
    placeholder = _variant(
        sample,
        "R-t-B03-03",
        method="UNSUPPORTED",
        condition=ALWAYS_TRUE,
        household_scope_id="HS-1",
        evidence_clause_ids=["C-a"],
        failure_reasons=["UNSUPPORTED"],
    )
    engine = _variant(
        sample, "R-t-B05-01", condition=_all_no_house("HS-1"), household_scope_id="HS-1",
        evidence_clause_ids=["C-b"],
    )  # fmt: skip
    report = _finish(placeholder, engine)

    (rule,) = report.rules
    assert rule.rule_id == "R-t-B05-01"
    assert rule.conflict_group is None
    assert rule.method == JudgmentMethod.ENGINE
    assert rule.evidence_clause_ids == ["C-b", "C-a"]
    assert not rule.failure_reasons
    assert "R-t-B03-03" in report.dropped_rule_ids


def test_empty_placeholder_matches_same_scope_from_other_bundle(sample) -> None:
    """세대범위를 묶음마다 따로 냈어도(id가 다름) 내용이 같으면 같은 세대범위로 본다."""
    scope = sample.household_scope[0].model_copy(update={"household_scope_id": "HS-t-B03-02"})
    twin = scope.model_copy(update={"household_scope_id": "HS-t-B05-01"})
    placeholder = _variant(
        sample, "R-t-B03-03", method="UNSUPPORTED", condition=ALWAYS_TRUE,
        household_scope_id="HS-t-B03-02",
    )  # fmt: skip
    engine = _variant(
        sample, "R-t-B05-01", condition=_all_no_house("HS-t-B05-01"),
        household_scope_id="HS-t-B05-01", certainty=Certainty.CONFIRMED,
    )  # fmt: skip
    report = validate_notice_extraction(
        [
            BundleValidation("B03", rules=[placeholder], household_scopes=[scope]),
            BundleValidation("B05", rules=[engine], household_scopes=[twin]),
        ],
        {},
        _prep(TWO_TRACKS[1]),
    )

    (rule,) = report.rules
    assert rule.rule_id == "R-t-B05-01"
    assert rule.conflict_group is None
    assert rule.certainty == Certainty.CONFIRMED


def test_empty_placeholder_with_other_scope_is_still_a_conflict(sample) -> None:
    """세대범위가 다른 엔진 규칙은 같은 요건이라 볼 수 없어 자리표시를 남긴다."""
    placeholder = _variant(
        sample, "R-t-B03-03", method="UNSUPPORTED", condition=ALWAYS_TRUE, household_scope_id="HS-2"
    )
    engine = _variant(
        sample, "R-t-B05-01", condition=_all_no_house("HS-1"), household_scope_id="HS-1"
    )
    report = _finish(placeholder, engine)

    assert len(report.rules) == 2
    assert len({r.conflict_group for r in report.rules}) == 1
    assert None not in {r.conflict_group for r in report.rules}


def test_combined_no_house_keeps_needs_review_from_llm(sample) -> None:
    first = _variant(sample, "R-t-B01-01", certainty=Certainty.NEEDS_REVIEW)
    second = _variant(sample, "R-t-B02-01", condition=_all_no_house("HS-1"))
    (rule,) = _finish(first, second).rules

    assert rule.certainty == Certainty.NEEDS_REVIEW
    assert rule.conflict_group is None


def test_no_house_with_other_base_date_is_still_a_conflict(sample) -> None:
    first = _variant(sample, "R-t-B01-01")
    second = _variant(
        sample,
        "R-t-B02-01",
        condition=_all_no_house("HS-1"),
        base_date={"context": "apply_date"},
    )
    report = _finish(first, second)

    assert len(report.rules) == 2
    assert {r.conflict_group for r in report.rules} == {"CG-N-01"}


def test_house_owning_condition_is_not_combined(sample) -> None:
    """ "주택 소유" 조건은 무주택 합치기 대상이 아니다. 값이 다른 규칙은 그대로 충돌이다."""
    owns = {
        "cmp": "==",
        "left": {"user": "owns_house"},
        "right": {"const": True, "unit": None},
    }
    report = _finish(_variant(sample, "R-t-B01-01"), _variant(sample, "R-t-B02-01", condition=owns))

    assert len(report.rules) == 2
    assert all(r.certainty == Certainty.NEEDS_REVIEW for r in report.rules)
    assert {r.conflict_group for r in report.rules} == {"CG-N-01"}


def test_opposite_self_checks_are_not_a_conflict(sample) -> None:
    """제주 B04-04(자격)·B15-01(금지): 함께 걸어도 모순이 아니다. 둘 다 남긴다."""
    report = _finish(
        _self_check(sample, "R-t-B04-04", "ELIGIBLE", "외국인이 아니거나 재외국민입니까?"),
        _self_check(sample, "R-t-B15-01", "CANNOT_APPLY", "신청자 본인은 외국인입니까?"),
    )

    assert {r.rule_id for r in report.rules} == {"R-t-B04-04", "R-t-B15-01"}
    assert all(r.conflict_group is None for r in report.rules)
    assert all(r.certainty == Certainty.CONFIRMED for r in report.rules)


def test_blocking_self_checks_about_different_people_are_not_a_conflict(sample) -> None:
    """김제 B06-02·03: 본인 외국인, 배우자 외국인은 각각 금지다."""
    report = _finish(
        _self_check(sample, "R-t-B06-02", "CANNOT_APPLY", "신청자 본인이 외국인입니까?"),
        _self_check(sample, "R-t-B06-03", "CANNOT_APPLY", "배우자가 외국인입니까?"),
    )

    assert len(report.rules) == 2
    assert all(r.conflict_group is None for r in report.rules)


def test_eligible_self_checks_are_still_a_conflict(sample) -> None:
    """금지가 없는 자격 질문끼리는 대안일 수 있어 AND로 두지 않고 충돌로 남긴다."""
    report = _finish(
        _self_check(sample, "R-t-B22-10", "ELIGIBLE", "배우자 중 1인이 청약저축 가입자입니까?"),
        _self_check(sample, "R-t-B22-12", "ELIGIBLE", "본인이 청약저축 가입자입니까?"),
    )

    assert {r.conflict_group for r in report.rules} == {"CG-N-01"}


INHERIT_TEXT = {
    "C-x-0206": "공고일 현재 일반공급대상자의 요건을 모두 갖추고 아래 1순위의 요건을 갖춘 자"
}


def _tier_rules(sample: ExtractionResult) -> list[Rule]:
    """신혼부부 일반공급의 소득·무주택 요건과 우선공급의 무주택 요건·순위."""
    return [
        _rule(sample, 0, "(예비)신혼부부|-|APPLY|INCOME", rule_id="R-t-B23-01"),
        _rule(sample, 0, "(예비)신혼부부|-|APPLY|HOUSING", rule_id="R-t-B23-02"),
        _rule(sample, 0, "NEWLYWED|PRIORITY|DEFAULT|-|APPLY|HOUSING", rule_id="R-t-B25-01"),
        _rule(sample, 4, "NEWLYWED|PRIORITY|DEFAULT|RANK=1|APPLY|RESIDENCE", rule_id="R-t-B25-02"),
    ]


def _finish_tiers(sample: ExtractionResult, texts: dict[str, str]):
    rules = _tier_rules(sample)
    labels = {
        "R-t-B23-01": "NEWLYWED|GENERAL|DEFAULT",
        "R-t-B23-02": "NEWLYWED|GENERAL|DEFAULT",
        "R-t-B25-01": "NEWLYWED|PRIORITY|DEFAULT",
        "R-t-B25-02": "NEWLYWED|PRIORITY|DEFAULT",
    }
    return validate_notice_extraction(
        [BundleValidation("B23", rules=rules)], labels, _prep(*SH_TRACKS), clause_texts=texts
    )


def test_priority_track_inherits_general_requirements(sample) -> None:
    """408: "일반공급대상자의 요건을 모두 갖추고"면 일반공급 자격 규칙을 우선공급에 복제한다.
    우선공급에 같은 topic(무주택) 규칙이 있으면 복제하지 않는다. 순위 규칙은 복제하지 않는다."""
    report = _finish_tiers(sample, INHERIT_TEXT)
    priority = sorted(r.rule_id for r in report.rules if r.apply_track_id == "AT-T1-3")

    assert priority == ["R-t-B23-01-P", "R-t-B25-01", "R-t-B25-02"]
    copied = next(r for r in report.rules if r.rule_id == "R-t-B23-01-P")
    assert copied.natural_key == "NEWLYWED|PRIORITY|DEFAULT|-|APPLY|INCOME"


def test_vulnerable_track_inherits_general_requirements(sample) -> None:
    """657 GH 경기행복주택: 「청년계층의 일반공급대상자의 요건을 모두 갖추고」(청년 주거약자)면
    청년 일반공급의 자격 규칙(소득)을 주거약자 경로에 복제한다. 순위 규칙은 복제하지 않는다."""
    tracks = (
        _track(ApplicantType.YOUTH, SupplyClass.GENERAL, "청년", 1),
        _track(ApplicantType.YOUTH, SupplyClass.VULNERABLE, "청년 ( 주거약자 )", 2),
    )
    rules = [
        _rule(sample, 0, "청년|-|APPLY|INCOME", rule_id="R-t-B11-03"),
        _rule(sample, 4, "청년|RANK=1|SELECT|RESIDENCE", rule_id="R-t-B11-07"),
        _rule(sample, 0, "청년 ( 주거약자 )|-|APPLY|DISABLED", rule_id="R-t-B12-01"),
    ]
    labels = {
        "R-t-B11-03": "YOUTH|GENERAL|DEFAULT",
        "R-t-B11-07": "YOUTH|GENERAL|DEFAULT",
        "R-t-B12-01": "YOUTH|VULNERABLE|DEFAULT",
    }
    texts = {
        "C-x-0102": "현재 청년계층의 일반공급대상자의 요건을 모두 갖추고 , 다음 중 하나에 해당하는"
    }
    report = validate_notice_extraction(
        [BundleValidation("B11", rules=rules)], labels, _prep(*tracks), clause_texts=texts
    )
    vulnerable = sorted(r.rule_id for r in report.rules if r.apply_track_id == "AT-T1-2")

    assert vulnerable == ["R-t-B11-03-V", "R-t-B12-01"]
    copied = next(r for r in report.rules if r.rule_id == "R-t-B11-03-V")
    assert copied.natural_key == "YOUTH|VULNERABLE|DEFAULT|-|APPLY|INCOME"


def test_priority_track_without_inherit_sentence_keeps_own_rules(sample) -> None:
    report = _finish_tiers(sample, {"C-x-0206": "아래 1순위의 요건을 갖춘 자"})
    priority = sorted(r.rule_id for r in report.rules if r.apply_track_id == "AT-T1-3")

    assert priority == ["R-t-B25-01", "R-t-B25-02"]


JEONGSEON_TRACKS = (
    _track(ApplicantType.STUDENT, SupplyClass.GENERAL, "대학생", 1),
    _track(ApplicantType.YOUTH, SupplyClass.GENERAL, "청년", 2),
    _track(ApplicantType.NEWLYWED, SupplyClass.GENERAL, "신혼부부·한부모가족", 3),
)


def test_empty_output_rules_follow_bundle_title(sample) -> None:
    """494 정선 B14: 「재추출까지 출력 없음」 규칙은 LLM 경로 표기가 없다. 묶음 제목으로 맞춘다."""
    empty = _rule(sample, 0, "UNSUPPORTED|C-b018eb68-0107", rule_id="R-t-B14-U01",
                  method=JudgmentMethod.UNSUPPORTED)  # fmt: skip
    hints = {
        empty.rule_id: "3. 신청자격 및 입주자 선정방법 > ◎ 자산기준 가산 내용 > "
        "3-3. 신혼부부·한부모가족 계층 > ■ 일반공급대상자"
    }
    assigned = validate_notice_extraction(
        [BundleValidation("B14", rules=[empty])], {}, _prep(*JEONGSEON_TRACKS), hints
    )
    common = validate_notice_extraction(
        [BundleValidation("B14", rules=[empty])], {}, _prep(*JEONGSEON_TRACKS)
    )

    [rule] = assigned.rules
    assert rule.apply_track_id == "AT-T1-3"
    assert rule.natural_key == "NEWLYWED|GENERAL|DEFAULT|UNSUPPORTED|C-b018eb68-0107"
    assert common.rules[0].apply_track_id is None  # 제목을 모르면 지금처럼 공통


def _rank_rules(sample, evidence_b06: list[str], evidence_b07: list[str]) -> list[Rule]:
    first = _rule(sample, 4, "청년|RANK=1|SELECT|RESIDENCE", evidence_clause_ids=evidence_b06)
    second = _rule(
        sample,
        5,
        "청년|RANK=1|SELECT|RESIDENCE",
        rule_id="R-t-B07-01",
        evidence_clause_ids=evidence_b07,
    )
    return [first, second]


def test_rank_rule_from_borrowed_rank_table_is_dropped(sample) -> None:
    """494 정선: 요건 묶음(B07)이 순위 묶음(B06)의 표를 참조로 받아 같은 순위를 또 냈다(501).

    순위 묶음이 같은 순위를 냈으면 참조 쪽 규칙을 버려 충돌 묶음이 생기지 않는다.
    """
    first, second = _rank_rules(sample, ["C-x-0126-r001"], ["C-x-0126-r001"])
    report = validate_notice_extraction(
        [BundleValidation("B06", rules=[first]), BundleValidation("B07", rules=[second])],
        {},
        _prep(TWO_TRACKS[1]),
        own_clause_ids={"B06": frozenset({"C-x-0126", "C-x-0126-r001"}), "B07": frozenset()},
    )

    assert [r.rule_id for r in report.rules] == [first.rule_id]
    assert report.rules[0].conflict_group is None
    assert second.rule_id in report.dropped_rule_ids


def test_rank_rule_with_own_evidence_stays_a_conflict(sample) -> None:
    """근거가 자기 본문에도 있으면 버리지 않는다. 뜻이 다르면 지금처럼 충돌이다."""
    first, second = _rank_rules(sample, ["C-x-0126-r001"], ["C-x-0200", "C-x-0126-r001"])
    report = validate_notice_extraction(
        [BundleValidation("B06", rules=[first]), BundleValidation("B07", rules=[second])],
        {},
        _prep(TWO_TRACKS[1]),
        own_clause_ids={"B06": frozenset({"C-x-0126-r001"}), "B07": frozenset({"C-x-0200"})},
    )

    assert {r.conflict_group for r in report.rules} == {"CG-N-01"}


_RESIDENT = {"cmp": "==", "left": {"member": "is_resident_together"}, "right": {"const": True}}


def _scope(scope_id: str, item: str, conditioned: bool, **changes) -> HouseholdScope:
    relations = ["SELF", "SPOUSE", "PARENT", "CHILD", "HOUSEHOLD_MEMBER"]
    members = [
        {
            "relation": r,
            "condition": _RESIDENT if conditioned and r not in ("SELF", "SPOUSE") else None,
        }
        for r in changes.pop("relations", relations)
    ]
    return HouseholdScope.model_validate(
        {
            "household_scope_id": scope_id,
            "notice_version_id": "NV-t-1",
            "apply_track_id": None,
            "item": item,
            "members": members,
            "source_label": "세대구성원",
            "evidence_clause_ids": ["C-b40127b8-0040"],
            "natural_key": f"COMMON|{item}|{scope_id}",
            **changes,
        }
    )


def _finish_scopes(*scopes: HouseholdScope) -> dict[str, list]:
    report = validate_notice_extraction(
        [BundleValidation("B01", household_scopes=list(scopes))], {}, _prep(TWO_TRACKS[1])
    )
    return {
        s.household_scope_id: [m.condition is not None for m in s.members]
        for s in report.household_scopes
    }


def test_whole_household_scope_gets_resident_condition_from_definition() -> None:
    """487 김제 B01·GH 845 B08: 세대구성원 전원 범위가 정의의 같은 등본 조건을 빠뜨렸다."""
    definition = _scope(
        "HS-t-B07-01", "HOUSING", True, exceptions=[{"source_label": "실종자 제외"}]
    )
    housing = _scope("HS-t-B01-01", "HOUSING", False, source_label="무주택세대구성원")
    income = _scope("HS-t-B08-01", "INCOME", False, source_label="세대구성원 전원")

    got = _finish_scopes(definition, housing, income)

    filled = [False, False, True, True, True]
    assert got == {"HS-t-B07-01": filled, "HS-t-B01-01": filled, "HS-t-B08-01": filled}


def test_resident_filled_scope_equal_to_definition_is_merged() -> None:
    """채운 범위가 정의와 내용이 같으면 하나로 합쳐진다(김제 B01-01·B07-01)."""
    definition = _scope("HS-t-B07-01", "HOUSING", True)
    housing = _scope("HS-t-B01-01", "HOUSING", False)

    assert _finish_scopes(definition, housing) == {"HS-t-B07-01": [False, False, True, True, True]}


def test_scopes_without_definition_or_partial_relations_are_kept() -> None:
    """정의 범위가 없거나, 본인·부모만 둔 범위(청년 상품의 따로 사는 부모)는 그대로다."""
    parents = _scope("HS-t-B04-01", "INCOME", False, relations=["SELF", "PARENT"])
    housing = _scope("HS-t-B01-01", "HOUSING", False)

    assert _finish_scopes(parents, housing) == {
        "HS-t-B04-01": [False, False],
        "HS-t-B01-01": [False] * 5,
    }
    definition = _scope("HS-t-B07-01", "HOUSING", True)
    assert _finish_scopes(definition, parents)["HS-t-B04-01"] == [False, False]


def _blocked(report) -> list[Rule]:
    """쓰이지 않는 기준표 때문에 더한 확인 필요 규칙(861)."""
    return [r for r in report.rules if r.source_label.startswith("기준표를 쓰는 규칙 없음")]


def _finish_with_table(sample, rules, texts=None):
    table = sample.lookup_table[0]  # LT-M08-income100, INCOME_THRESHOLD, 근거 C-b40127b8-0031
    report = validate_notice_extraction(
        [BundleValidation("B04", rules=rules, lookup_tables=[table])],
        {},
        _prep(TWO_TRACKS[1]),
        clause_texts=texts or {},
    )
    return _blocked(report)


def test_income_table_without_rule_blocks_eligible(sample) -> None:
    """861 양산대석 21088: 소득 기준표만 있고 소득 규칙이 없으면 확인 필요 규칙을 더한다."""
    housing = _rule(sample, 0, "COMMON|-|APPLY|HOUSING", topic_code="HOUSING")
    blocked = _finish_with_table(sample, [housing])

    assert len(blocked) == 1
    rule = blocked[0]
    assert rule.evidence_clause_ids == ["C-b40127b8-0031"]
    assert (rule.method, rule.certainty) == (JudgmentMethod.UNSUPPORTED, Certainty.NEEDS_REVIEW)
    assert rule.condition.model_dump(by_alias=True, exclude_none=True) == ALWAYS_TRUE


def test_table_used_by_rule_is_not_blocked(sample) -> None:
    table = sample.lookup_table[0]
    user = next(r for r in sample.rule if table.lookup_table_id in r.model_dump_json())
    rule = user.model_copy(update={"rule_id": "R-t-B04-01", "apply_track_id": None})
    assert _finish_with_table(sample, [rule]) == []


def test_same_topic_rule_without_table_is_not_blocked(sample) -> None:
    """다른 묶음에서 금액을 상수로 쓴 소득 규칙이 있으면 표가 남아도 막지 않는다."""
    income = _rule(sample, 0, "COMMON|-|APPLY|INCOME", topic_code="INCOME")
    assert _finish_with_table(sample, [income]) == []


@pytest.mark.parametrize(
    "texts",
    [
        {"C-t-0": "국민임대 자격완화 모집", "C-b40127b8-0031": "소득요건 배제 | 1인 3,000,000원"},
        {"C-t-0": JEUNGPYEONG_TITLE},
    ],
    ids=["evidence", "title"],
)
def test_excluded_income_table_is_not_blocked(sample, texts) -> None:
    """21018·21101: 자격완화로 소득을 배제한 공고는 소득 규칙이 없는 게 맞다."""
    housing = _rule(sample, 0, "COMMON|-|APPLY|HOUSING", topic_code="HOUSING")
    assert _finish_with_table(sample, [housing], texts) == []
