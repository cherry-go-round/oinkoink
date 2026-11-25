"""공고 단위 마무리(파이프라인 P6b). 모든 묶음의 검증(P6) 결과를 공고 하나로 정리한다.

모두 코드이고 LLM을 다시 부르지 않는다.
- ① 경로 맞추기: 규칙·세대범위의 경로 원문 표기를 P2c 경로 id로 바꾸고 natural_key를 경로
  natural_key로 다시 만든다. 경로가 1개면 모두 그 경로다. 여럿인데 못 맞추면 UNRESOLVED
  (SCHEMA_INVALID). 공통 표기("COMMON")는 공고 공통(경로 없음)이다. 다만 공통 표기라도 묶음
  제목이 경로 하나에 맞으면 그 경로다(계층 절 안의 ""는 그 절 대상, 303). 없는 경로 키를 적은
  규칙은 대상 이름(subject_label)이 든 경로 원문 표기로 한 번 더 맞춘다.
  경로가 여럿인 공고의 공통 규칙은 같은 topic의 자기 규칙이 있는 경로에서 빠진다. 공통 규칙을
  자기 규칙이 없는 경로마다 복제한다(계층 절 규정이 공통 신청자격보다 구체적, 303).
- ② 공고 단위 같은 규칙: natural_key가 같은 규칙은 뜻이 같으면 합치고 다르면 충돌 표시
  (`finalize.merge_same_rules`, 묶음 안 ④와 같은 규칙). 이어서 topic_code만 다른 같은 규칙
  (경로·적용단위·단계·뜻이 같음)도 합친다(파이프라인 9절: INCOME_R2 / INCOME_RANK2).
  끝으로 한 순위의 요건(소득·자산·자동차 등)이 순위 부여 규칙 여럿으로 쪼개져 나오면 `all` 규칙
  하나로 합친다(298). 엔진은 같은 순위의 순위 부여 규칙끼리 OR로 잇기 때문이다(R1).
- ⑤ natural_key 중복: 세대범위·값참조표가 묶음끼리 같은 키를 내면 뒤의 것에 내용 해시를
  붙여 나눈다(convert와 같은 방식). 규칙은 ②에서 합치거나 충돌로 묶여 남지 않는다.
- 경로 식별 조건: 합친 규칙에서 `type_condition`을 유도한다(`track_conditions`, 336).
- 우선공급·주거약자 요건: 원문이 "일반공급대상자의 요건을 모두 갖추고"이면 같은 대상 일반공급의 자격
  규칙을 우선공급(408)·주거약자(657) 경로에 복제한다. 그 경로에 같은 topic 규칙이 있으면 그것을
  쓴다.
- 요건 배제: 자격완화 공고가 배제한 소득·총자산 요건을 신청 자격 규칙에서 뺀다(448).
- 배점 중복: 한 배점표 항목이 코드 여럿으로 나뉘고 근거가 "중복 대상은 하나만 인정"이면 규칙에
  같은 `points_exclusive_group`을 넣는다(396).
- 조건 없는 자리표시: 기준표가 없는 묶음이 낸 늘 참 미등록 자격 규칙이, 같은 경로·세대범위의
  엔진 자격 규칙과 충돌 묶음이면 자리표시를 버리고 근거를 엔진 규칙에 합친다(653).
- 출생자녀 가산: 「기존 미성년자녀도 포함하여 최대 2자녀」 문구가 있으면 기준일 이후 출생 수로 찾는
  기준표에 기준일 전 미성년 자녀 축을 더한다(641, `birth_children.py`).
- 값참조표·선정방식 합치기(③④), 양식 연결(⑥), 공고 행동·중복 제한(⑦)은 그 객체를 뽑는
  230에서 한다.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from oinkoink_ai.extract.convert import ALWAYS_TRUE
from oinkoink_ai.extract.notice_prep import NoticePrep
from oinkoink_ai.schema.codes import (
    Certainty,
    EffectKind,
    FactSource,
    FailureReason,
    Grade,
    HouseholdItem,
    JudgmentMethod,
    LookupTableKind,
    MemberRelation,
    RuleStage,
    ScopeUnitKind,
    SupplyClass,
    ValidationStatus,
)
from oinkoink_ai.schema.models import ApplyTrack, HouseholdScope, LookupTable, Rule
from oinkoink_ai.validate.birth_children import add_prior_minor_axis
from oinkoink_ai.validate.finalize import (
    UNSUPPORTED_TOPIC,
    BundleValidation,
    describe_rule_meaning,
    merge_rule,
    merge_same_rules,
)
from oinkoink_ai.validate.track_conditions import derive_track_conditions

COMMON = "COMMON"
_COMMON_LABELS = {"", COMMON, "공통", "전체", "ANY", "ALL"}


@dataclass
class NoticeValidation:
    """공고 1건의 최종 객체와 공고 단위 보고(처리 기록에 남긴다)."""

    rules: list[Rule] = field(default_factory=list)
    apply_tracks: list[ApplyTrack] = field(default_factory=list)  # 식별 조건을 채운 경로
    track_conditions: list[dict[str, Any]] = field(default_factory=list)  # 경로별 유도 기록
    lookup_tables: list[LookupTable] = field(default_factory=list)
    household_scopes: list[HouseholdScope] = field(default_factory=list)
    unmatched_track_rule_ids: list[str] = field(default_factory=list)  # ① 못 맞춘 규칙
    dropped_rule_ids: list[str] = field(default_factory=list)  # ② 합쳐 없어진 규칙
    marks: list[str] = field(default_factory=list)


def validate_notice_extraction(
    validations: Sequence[BundleValidation],
    track_labels: Mapping[str, str],
    prep: NoticePrep,
    track_hints: Mapping[str, str] | None = None,
    clause_texts: Mapping[str, str] | None = None,
    own_clause_ids: Mapping[str, frozenset[str]] | None = None,
) -> NoticeValidation:
    """묶음 검증 결과들 → 공고 1건의 규칙·세대범위·값참조표.

    `track_labels`: 규칙 id → LLM이 적은 경로 표기(추출 결과 `BundleExtraction.track_labels`).
    `track_hints`: 규칙 id → 그 규칙이 나온 묶음의 제목 경로. 표기만으로 경로를 못 맞추면
    표기와 제목을 함께 보고 다시 맞춘다(230: "고령자"만 적은 규칙 + "4-5 고령자 > ○ 우선공급").
    `clause_texts`: 조항 id → 본문. 우선공급 경로의 일반공급 요건 문장을 찾는다(336).
    `own_clause_ids`: 묶음 id → 본문 조항 id(참조 제외). 참조로 받은 순위 표에서 나온 순위
    규칙을 버린다(501).
    """
    report = NoticeValidation()
    rules = [rule for v in validations for rule in v.rules]
    scopes = [scope for v in validations for scope in v.household_scopes]
    tables = [table for v in validations for table in v.lookup_tables]

    hints = track_hints or {}
    rules = [_match_rule_track(rule, track_labels, prep, report, hints) for rule in rules]
    scopes = [_match_scope_track(scope, prep) for scope in scopes]
    scopes = _fill_resident_conditions(scopes, report)
    rules = _drop_excluded_requirements(rules, clause_texts or {}, report)
    rules = _drop_borrowed_rank_rules(validations, rules, own_clause_ids or {}, report)
    rules += _block_unused_thresholds(rules, scopes, tables, clause_texts or {}, report)

    rules = merge_same_rules(
        rules,
        group_prefix="CG-N",
        marks=report.marks,
        dropped_rule_ids=report.dropped_rule_ids,
        mark_label="P6b②",
        scope_body=_describe_scope_bodies(scopes),
    )
    rules = _merge_topic_variants(rules, report)
    rules = _merge_split_rank_rules(rules, report)
    rules = _set_points_exclusive_groups(rules, clause_texts or {}, report)
    # 공통 규칙의 복제본은 경로를 가르지 못하므로 나누기 전에 유도한다
    report.apply_tracks, report.track_conditions = derive_track_conditions(
        prep.apply_tracks, rules, clause_texts or {}
    )
    rules = _split_common_rules(rules, prep, report)
    rules = _inherit_general_requirements(rules, prep, clause_texts or {}, report)

    scopes, rules = _merge_same_objects(
        scopes, rules, report, id_field="household_scope_id", label="세대범위"
    )
    tables, rules = _merge_same_objects(
        tables, rules, report, id_field="lookup_table_id", label="값참조표"
    )
    prior = add_prior_minor_axis(rules, scopes, tables, clause_texts or {})
    rules, scopes, tables = prior.rules, prior.household_scopes, prior.lookup_tables
    report.marks += prior.marks

    report.rules = rules
    report.household_scopes = _separate_duplicate_keys(scopes, report)
    report.lookup_tables = _separate_duplicate_keys(tables, report)
    return report


def match_track(label: str, prep: NoticePrep) -> ApplyTrack | None | str:
    """경로 표기 → 경로. 공고 공통이면 None, 못 맞추면 원문 표기(str)를 그대로 돌려준다."""
    tracks = prep.apply_tracks
    if len(tracks) == 1:
        return tracks[0]
    compact = label.replace(" ", "").upper()
    if compact in _COMMON_LABELS:
        return None
    # 지시는 P2c 경로 목록의 경로 키(natural_key)를 쓰게 한다(229-v1)
    by_key = [t for t in tracks if t.natural_key.replace(" ", "").upper() == compact]
    if len(by_key) == 1:
        return by_key[0]
    hits = [t for t in tracks if _label_matches(compact, prep.track_words[t.apply_track_id])]
    if len(hits) > 1:
        # 신청자 유형은 같고 공급구분만 다르면 표기에 공급구분 낱말이 있는 쪽
        hits = [t for t in hits if prep.track_words[t.apply_track_id][1] in compact] or hits
    return hits[0] if len(hits) == 1 else label


def _label_matches(compact: str, words: tuple[str, ...]) -> bool:
    label_word = words[0].replace(" ", "").upper()
    return bool(label_word) and label_word in compact


def _match_rule_track(
    rule: Rule,
    track_labels: Mapping[str, str],
    prep: NoticePrep,
    report: NoticeValidation,
    hints: Mapping[str, str],
) -> Rule:
    label = track_labels.get(rule.rule_id, COMMON)
    track = match_track(label, prep)
    hint = hints.get(rule.rule_id)
    if isinstance(track, str) and hint:
        with_hint = match_track(f"{label} {hint}", prep)
        if not isinstance(with_hint, str):
            track = with_hint
            report.marks.append(f"P6b① {rule.rule_id}: 경로 '{label}'를 묶음 제목으로 맞춤")
    elif track is None and hint:
        # 계층 절 안에서 ""를 적은 규칙은 그 절의 경로다. 제목이 경로 하나에 맞을 때만(303)
        by_title = match_track(hint, prep)
        if isinstance(by_title, ApplyTrack):
            track = by_title
            report.marks.append(f"P6b① {rule.rule_id}: 공통 표기를 묶음 제목 경로로 맞춤")
    if isinstance(track, str):
        by_subject = _match_by_subject(rule, label, prep)
        if by_subject is not None:
            track = by_subject
            report.marks.append(f"P6b① {rule.rule_id}: 경로 '{label}'를 대상 이름으로 맞춤")
    _, rest = _split_track_head(rule.natural_key)
    if isinstance(track, str):
        report.unmatched_track_rule_ids.append(rule.rule_id)
        report.marks.append(f"P6b① {rule.rule_id}: 경로 '{track}'를 못 맞춤")
        reasons = sorted({*(rule.failure_reasons or []), FailureReason.SCHEMA_INVALID})
        return rule.model_copy(
            update={"validation_status": ValidationStatus.UNRESOLVED, "failure_reasons": reasons}
        )
    track_key = track.natural_key if track else COMMON
    return rule.model_copy(
        update={
            "apply_track_id": track.apply_track_id if track else None,
            # 임시 키 모양이 아니면(UNSUPPORTED|조항 id 등) 앞에 경로 키만 붙인다
            "natural_key": f"{track_key}|{rest}" if rest else f"{track_key}|{rule.natural_key}",
        }
    )


def _match_by_subject(rule: Rule, label: str, prep: NoticePrep) -> ApplyTrack | None:
    """없는 경로 키를 적은 규칙(230 SH: "SINGLE_PARENT|GENERAL|DEFAULT" + 대상 "한부모가족").

    대상 이름이 원문 표기에 든 경로를 찾고, 표기에 공급구분 값이 있으면 그것으로 좁힌다.
    """
    subject = rule.subject_label.replace(" ", "")
    if len(subject) < 2:
        return None
    hits = [t for t in prep.apply_tracks if subject in t.source_label.replace(" ", "")]
    supply = [t for t in hits if t.supply_class.value in label.upper().split("|")]
    hits = supply or hits
    return hits[0] if len(hits) == 1 else None


def _match_scope_track(scope: HouseholdScope, prep: NoticePrep) -> HouseholdScope:
    """세대범위는 경로 표기를 따로 들고 있지 않다. 경로가 1개일 때만 그 경로로 맞춘다."""
    if len(prep.apply_tracks) != 1:
        return scope
    track = prep.apply_tracks[0]
    natural_key = scope.natural_key
    if not natural_key.startswith(f"{track.natural_key}|"):
        # 임시 키 "경로 표기|항목|구성원": 앞 칸(원문 표기)을 경로 키로 바꾼다
        natural_key = "|".join([track.natural_key, *natural_key.split("|")[1:]])
    return scope.model_copy(
        update={"apply_track_id": track.apply_track_id, "natural_key": natural_key}
    )


# 세대구성원 전원(본인·배우자·직계존비속·세대원)을 나열한 범위(487)
_WHOLE_HOUSEHOLD = frozenset(
    {
        MemberRelation.SELF,
        MemberRelation.SPOUSE,
        MemberRelation.PARENT,
        MemberRelation.CHILD,
        MemberRelation.HOUSEHOLD_MEMBER,
    }
)
_REGISTERED_RELATIONS = (
    MemberRelation.PARENT,
    MemberRelation.CHILD,
    MemberRelation.HOUSEHOLD_MEMBER,
)
_RESIDENT_TOGETHER = {
    "cmp": "==",
    "left": {"member": "is_resident_together"},
    "right": {"const": True, "unit": None},
}
_FILLED_ITEMS = frozenset({HouseholdItem.HOUSING, HouseholdItem.INCOME, HouseholdItem.ASSET})


def _fill_resident_conditions(
    scopes: list[HouseholdScope], report: NoticeValidation
) -> list[HouseholdScope]:
    """세대구성원 전원 범위가 직계존비속·세대원의 「같은 등본」 조건을 빠뜨리면 정의에서 채운다.

    같은 공고의 세대구성원 정의(무주택 범위)가 부모·자녀·세대원을 「신청자와 같은 주민등록표에
    등재된 사람」으로 한정하는데, 다른 묶음이 「세대구성원 전원」을 조건 없이 다 나열한 꼴이다
    (487: 김제 국민임대 B01 무주택, 든든 B04 무주택, GH 장기전세 B08 소득·자산). 남기면 따로 사는
    부모·자녀의 주택·소득으로 「지원 불가」가 난다. LLM이 매번 다르게 써서(524 재호출에서 빠짐)
    코드로 맞춘다.

    - 정의 범위: 항목 HOUSING, 적용 조건 없음, 다섯 관계를 모두 두고 본인·배우자는 조건 없음,
      부모·자녀·세대원은 모두 `is_resident_together == true`. 예외(실종자 제외 등, 든든 B05)는
      있어도 되고 옮기지 않는다
    - 채울 범위: 같은 경로(정의가 공고 공통이면 모든 경로), 항목 HOUSING·INCOME·ASSET, 적용 조건·
      예외 없음, 다섯 관계를 모두 두고 어느 관계에도 조건이 없음
    - 본인·부모만 둔 청년 상품의 부모 범위처럼 따로 사는 사람을 세는 범위는 다섯 관계가 아니라
      건드리지 않는다. 정의 범위가 없는 공고도 그대로다
    """
    defined_tracks = {s.apply_track_id for s in scopes if _is_resident_definition(s)}
    if not defined_tracks:
        return scopes
    result = []
    for scope in scopes:
        covered = scope.apply_track_id in defined_tracks or None in defined_tracks
        if covered and _lacks_resident_conditions(scope):
            data = scope.model_dump(mode="json", by_alias=True)
            for member in data["members"]:
                if member["relation"] in _REGISTERED_RELATIONS:
                    member["condition"] = _RESIDENT_TOGETHER
            scope = HouseholdScope.model_validate(data)
            report.marks.append(
                f"P6b 세대범위 {scope.household_scope_id}: 정의 범위의 같은 등본 조건을 채움(487)"
            )
        result.append(scope)
    return result


def _is_resident_definition(scope: HouseholdScope) -> bool:
    if scope.item != HouseholdItem.HOUSING or not _is_whole_household(scope):
        return False
    for member in scope.members:
        condition = _dump_condition(member.condition)
        if member.relation in _REGISTERED_RELATIONS:
            if condition != _RESIDENT_TOGETHER:
                return False
        elif condition is not None:
            return False
    return True


def _lacks_resident_conditions(scope: HouseholdScope) -> bool:
    return (
        scope.item in _FILLED_ITEMS
        and not scope.exceptions
        and _is_whole_household(scope)
        and all(member.condition is None for member in scope.members)
    )


def _is_whole_household(scope: HouseholdScope) -> bool:
    relations = [member.relation for member in scope.members]
    return (
        scope.applies_when is None
        and len(relations) == len(_WHOLE_HOUSEHOLD)
        and set(relations) == _WHOLE_HOUSEHOLD
    )


def _dump_condition(condition: Any) -> Any:
    if condition is None:
        return None
    return (
        condition.model_dump(mode="json", by_alias=True)
        if hasattr(condition, "model_dump")
        else condition
    )


def _split_track_head(natural_key: str) -> tuple[str, str]:
    """임시 natural_key "경로 표기|적용단위|stage|topic_code" → (경로 표기, 나머지)."""
    parts = natural_key.rsplit("|", 3)
    if len(parts) < 4:
        return natural_key, ""
    return parts[0], "|".join(parts[1:])


def _merge_topic_variants(rules: list[Rule], report: NoticeValidation) -> list[Rule]:
    """topic_code만 다르고 경로·적용단위·단계·뜻이 같은 규칙을 하나로(앞 규칙의 키를 남긴다)."""
    first_by_meaning: dict[tuple[str, str], int] = {}
    merged: dict[int, Rule] = {}
    removed: set[int] = set()
    for i, rule in enumerate(rules):
        # 충돌로 묶인 해석과, 조항마다 따로 둔 UNSUPPORTED 규칙(뜻이 모두 같다)은 그대로 둔다
        if rule.conflict_group or rule.method == JudgmentMethod.UNSUPPORTED:
            continue
        without_topic = rule.natural_key.rsplit("|", 1)[0]
        key = (without_topic, describe_rule_meaning(rule))
        if key not in first_by_meaning:
            first_by_meaning[key] = i
            continue
        keep = first_by_meaning[key]
        merged[keep] = merge_rule(merged.get(keep, rules[keep]), rule)
        removed.add(i)
        report.dropped_rule_ids.append(rule.rule_id)
        report.marks.append(
            f"P6b② {rule.natural_key} → {rules[keep].natural_key}: topic만 다른 같은 규칙"
        )
    return [merged.get(i, rule) for i, rule in enumerate(rules) if i not in removed]


_RELAXED_NOTICE = re.compile(r"자격\s*완화|요건\s*완화|요건을\s*완화")
# 익산 「소득요건 배제」·공주 「| 소득 | 배제」(448), 증평 송산5단지 21101 「소득 기준(적용배제)」·
# 「| 총자산가액 | 적용 배제 |」(861). 「총자산 37,900만원은 적용 배제」처럼 금액이 끼어도 받는다.
# 가운뎃점은 공고마다 글자가 다르다(21101 제목은 U+2024 「․」)
_DOT = r"[·ㆍ․∙,]"
_INCOME_ASSET_EXCLUDED = rf"소득\s*{_DOT}\s*(?:총\s*)?자산\s*배제"
_EXCLUDED_REQUIREMENTS = {
    "INCOME": re.compile(
        r"소득\s*요건\s*배제|\|\s*소득\s*\|\s*(?:적용\s*)?배제|"
        r"소득\s*기준\s*[(\[]?\s*(?:은\s*)?적용\s*배제|" + _INCOME_ASSET_EXCLUDED
    ),
    "ASSET": re.compile(
        r"총\s*자산\s*요건\s*배제|\|\s*총자산가액\s*\|\s*(?:적용\s*)?배제|"
        r"총\s*자산(?:가액)?[^|\n]{0,20}?적용\s*배제|" + _INCOME_ASSET_EXCLUDED
    ),
}
# 제목의 「자격완화(소득․자산배제)」(21101). 근거 표가 「적용 배제」 한 칸을 소득·총자산 두 줄에
# 걸쳐 써서(rowspan) 총자산 규칙의 근거 글에는 배제가 남지 않는다. 완화와 함께 둘 다 뺀다고 밝힌
# 공고는 근거 조항과 상관없이 소득·총자산 필수 규칙을 뺀다
_NOTICE_EXCLUDES_BOTH = re.compile(rf"자격\s*완화\W{{0,3}}{_INCOME_ASSET_EXCLUDED}")
# 일부 계층만 완화하는 공고(포항블루밸리 20963 「통합공공임대 일반공급대상자는 완화 제외」).
# 유의사항의 「입주자격 완화(소득·총자산배제)로 계약한 사람」이 선언처럼 읽혀, 완화에서 빠진 계층의
# 소득·총자산 규칙까지 빠졌다. 이런 공고는 선언을 쓰지 않고 근거 조항만 본다
_RELAXATION_EXCEPTION = re.compile(r"완화\s*(?:대상\s*(?:에서\s*)?)?제외")


def _declares_both_excluded(clause_texts: Mapping[str, str]) -> bool:
    """공고 전체가 소득·총자산을 배제한다고 밝혔는지. 완화에서 빠진 계층이 있으면 아니다."""
    texts = clause_texts.values()
    if any(_RELAXATION_EXCEPTION.search(text) for text in texts):
        return False
    return any(_NOTICE_EXCLUDES_BOTH.search(text) for text in texts)


def _drop_excluded_requirements(
    rules: list[Rule], clause_texts: Mapping[str, str], report: NoticeValidation
) -> list[Rule]:
    """자격완화 공고가 배제한 소득·총자산 요건을 신청 자격 규칙에서 뺀다(448).

    익산은 한 표에 일반 기준과 "소득요건 배제"가 함께 있어 일반 기준까지 뽑혔다. 요건을 잘못
    빼면 지원 가능이 잘못 나오므로, 공고에 완화 문구가 있고 규칙의 근거 조항이 배제를 말할
    때만 뺀다. 「자격완화(소득·자산배제)」처럼 공고가 둘 다 뺀다고 밝히면 근거 조항을 보지
    않는다(861). 「완화 제외」 계층이 있는 공고는 그 선언을 쓰지 않는다.
    """
    if not any(_RELAXED_NOTICE.search(text) for text in clause_texts.values()):
        return rules
    declared = _declares_both_excluded(clause_texts)
    kept: list[Rule] = []
    for rule in rules:
        pattern = _EXCLUDED_REQUIREMENTS.get(rule.topic_code)
        if (
            pattern is not None
            and rule.effect.kind == EffectKind.ELIGIBLE
            and _is_plain_apply_rule(rule)
            and (
                declared
                or any(pattern.search(clause_texts.get(c, "")) for c in rule.evidence_clause_ids)
            )
        ):
            report.dropped_rule_ids.append(rule.rule_id)
            report.marks.append(f"P6b 요건 배제: {rule.rule_id} {rule.topic_code}")
        else:
            kept.append(rule)
    return kept


# 기준표 종류 → (배제 패턴 주제, 그 기준을 판정하는 규칙 주제). 자동차가액 표도 ASSET_THRESHOLD다
_THRESHOLD_TOPICS = {
    LookupTableKind.INCOME_THRESHOLD: ("INCOME", frozenset({"INCOME"})),
    LookupTableKind.ASSET_THRESHOLD: ("ASSET", frozenset({"ASSET", "CAR"})),
}


def _block_unused_thresholds(
    rules: list[Rule],
    scopes: Sequence[HouseholdScope],
    tables: Sequence[LookupTable],
    clause_texts: Mapping[str, str],
    report: NoticeValidation,
) -> list[Rule]:
    """소득·자산 기준표가 있는데 판정하는 규칙이 없으면 「확인 필요」 규칙을 더한다(861).

    양산대석 21088은 소득·총자산·자동차 표만 뽑고 규칙을 빠뜨려, 소득 확인 없이 「지원 가능」이
    나왔다. 같은 기준표를 다른 묶음에서 또 뽑고 규칙은 그쪽 표를 쓰는 공고가 많아(40건 중 9건)
    묶음이 아니라 공고 전체에서 본다. 그 종류의 표를 가리키는 규칙·세대범위도, 그 주제의 규칙도
    없을 때만 막는다. 자격완화 공고가 그 기준을 배제했으면 막지 않는다. 규칙을 지어내지 않고,
    빠뜨린 조항(⑦)처럼 「항상 참 + 확인 필요」로 「지원 가능」만 막는다.
    """
    used: set[str] = set()
    for item in (*rules, *scopes):
        used |= _list_lookup_ids(item.model_dump(mode="json", by_alias=True))
    topics = {rule.topic_code for rule in rules}
    relaxed = any(_RELAXED_NOTICE.search(text) for text in clause_texts.values())
    declared = relaxed and _declares_both_excluded(clause_texts)
    added: list[Rule] = []
    for kind, (excluded_topic, judged_by) in _THRESHOLD_TOPICS.items():
        same_kind = [t for t in tables if t.table_kind == kind]
        if not same_kind or topics & judged_by:
            continue
        if any(t.lookup_table_id in used for t in same_kind):
            continue
        clause_ids = [c for t in same_kind for c in (*t.source_clause_ids, *t.evidence_clause_ids)]
        pattern = _EXCLUDED_REQUIREMENTS[excluded_topic]
        said = any(pattern.search(clause_texts.get(c, "")) for c in clause_ids)
        if relaxed and (declared or said):
            continue
        rule = _build_unjudged_rule(same_kind[0], kind, len(added) + 1)
        added.append(rule)
        table_ids = [t.lookup_table_id for t in same_kind]
        report.marks.append(f"P6b 쓰이지 않는 기준표: {kind} {table_ids} → {rule.rule_id}")
    return added


def _list_lookup_ids(tree: Any) -> set[str]:
    found: set[str] = set()
    stack = [tree]
    while stack:
        node = stack.pop()
        if isinstance(node, list):
            stack += node
        elif isinstance(node, dict):
            if isinstance(node.get("lookup"), str):
                found.add(node["lookup"])
            stack += list(node.values())
    return found


def _build_unjudged_rule(table: LookupTable, kind: LookupTableKind, n: int) -> Rule:
    """기준표 근거 조항으로 만든 공통 「확인 필요」 규칙. 모양은 `finalize`의 빠뜨린 조항 규칙과
    같다."""
    clause_id = (table.source_clause_ids or table.evidence_clause_ids)[0]
    prefix = table.lookup_table_id.split("-")[1]
    label = " ".join(table.source_label.split())
    return Rule(
        rule_id=f"R-{prefix}-N-U{n:02d}",
        notice_version_id=table.notice_version_id,
        evidence_clause_ids=[clause_id],
        stage=RuleStage.APPLY,
        subject_label=label[:40],
        condition=ALWAYS_TRUE,
        base_date={"notice": "notice_date"},
        effect={"kind": EffectKind.OTHER},
        grade=Grade.REQUIRED,
        method=JudgmentMethod.UNSUPPORTED,
        certainty=Certainty.NEEDS_REVIEW,
        fact_source=FactSource.USER_INPUT,
        validation_status=ValidationStatus.UNRESOLVED,
        failure_reasons=[FailureReason.UNSUPPORTED],
        source_order=950 + n,
        source_label=f"기준표를 쓰는 규칙 없음({kind}): {label[:160]}",
        topic_code=UNSUPPORTED_TOPIC,
        natural_key=f"UNSUPPORTED|{clause_id}",
    )


def _drop_borrowed_rank_rules(
    validations: Sequence[BundleValidation],
    rules: list[Rule],
    own_clause_ids: Mapping[str, frozenset[str]],
    report: NoticeValidation,
) -> list[Rule]:
    """참조로 받은 순위 표에서 다시 만든 순위 규칙을 버린다(501).

    494 정선: 요건 묶음 B14가 「• 순위」 묶음 B16의 표를 참조로 받아 순위 규칙을 또 냈다. 둘이
    같은 키라 충돌 묶음이 되어 신혼부부 경로가 「확인 필요」가 됐다. 순위 규칙의 근거가 모두 다른
    묶음 본문이고, 그 묶음이 같은 경로·같은 순위 규칙을 냈을 때만 버린다(규칙이 사라지지 않게).
    """
    bundle_of = {rule.rule_id: v.bundle_id for v in validations for rule in v.rules}
    ranks = {
        (bundle_of.get(r.rule_id), r.apply_track_id, str(r.effect.value))
        for r in rules
        if r.effect.kind == EffectKind.ASSIGN_RANK
    }
    kept: list[Rule] = []
    for rule in rules:
        mine = bundle_of.get(rule.rule_id)
        evidence = set(rule.evidence_clause_ids)
        owners = [
            bundle_id
            for bundle_id, ids in own_clause_ids.items()
            if bundle_id != mine and evidence & ids
        ]
        if (
            rule.effect.kind == EffectKind.ASSIGN_RANK
            and mine is not None
            and not evidence & own_clause_ids.get(mine, frozenset())
            and any(
                (owner, rule.apply_track_id, str(rule.effect.value)) in ranks for owner in owners
            )
        ):
            report.dropped_rule_ids.append(rule.rule_id)
            where = ", ".join(owners)
            report.marks.append(
                f"P6b 참조 순위 버림: {rule.rule_id} 순위 {rule.effect.value}({where} 본문)"
            )
        else:
            kept.append(rule)
    return kept


_ONE_ONLY = re.compile(r"중복\s*대상은?\s*하나만\s*인정")


def _set_points_exclusive_groups(
    rules: list[Rule], clause_texts: Mapping[str, str], report: NoticeValidation
) -> list[Rule]:
    """한 배점표 항목이 코드 여럿으로 나뉘고, 그 규칙이 모두 쓰는 근거 조항이 중복을 막으면 묶는다.

    공주 ④ 신혼·예비신혼·한부모·유자녀(396). 코드를 합치면 서류 선별이 항목별 결과를 읽지 못한다.
    """
    groups: dict[tuple[str | None, str], list[Rule]] = {}
    for rule in rules:
        if rule.points_item and rule.points_item_label:
            groups.setdefault((rule.apply_track_id, rule.points_item_label), []).append(rule)

    exclusive: dict[str, str] = {}
    for (_, label), grouped in groups.items():
        codes = sorted({r.points_item for r in grouped if r.points_item})
        shared = set.intersection(*(set(r.evidence_clause_ids) for r in grouped))
        if len(codes) > 1 and any(_ONE_ONLY.search(clause_texts.get(c, "")) for c in shared):
            exclusive |= {r.rule_id: label for r in grouped}
            report.marks.append(f"P6b 배점 중복: {label}: {', '.join(codes)} 중 하나만 인정")
    return [
        rule.model_copy(update={"points_exclusive_group": exclusive[rule.rule_id]})
        if rule.rule_id in exclusive
        else rule
        for rule in rules
    ]


# 한 순위 대안 안에서 모두 갖춰야 하는 요건. 수급자·한부모·차상위(WELFARE_*)처럼 서로 대신하는
# 유형이나, 대학생·취업준비생·거주지처럼 "또는"으로 잇기도 하는 주제는 넣지 않는다(298)
_RANK_REQUIREMENT_TOPICS = frozenset({"INCOME", "ASSET", "CAR", "HOUSING", "HOUSING_PARENT"})


def _merge_split_rank_rules(rules: list[Rule], report: NoticeValidation) -> list[Rule]:
    """같은 경로·순위·단계의 요건 계열 순위 부여 규칙 여럿 → `all` 규칙 하나(298).

    222 샘플처럼 "순위 대안 하나 = 규칙 하나"로 맞춘다. 앞 규칙의 id를 남기고 주제는 정렬해
    잇는다(ASSET_CAR_INCOME). 조건식 안의 세대범위 참조는 그대로라 세대범위가 달라도 합친다.
    기준일·효과·방식·사실 출처가 다르면 한 규칙에 담을 수 없어 합치지 않고 확정도만 낮춘다.
    """
    groups: dict[str, list[int]] = {}
    for i, rule in enumerate(rules):
        head, _, topic = rule.natural_key.rpartition("|")
        if _is_rank_requirement(rule, topic):
            groups.setdefault(head, []).append(i)
    replaced: dict[int, Rule] = {}
    removed: set[int] = set()
    for head, members in groups.items():
        if len(members) < 2:
            continue
        parts = [rules[i] for i in members]
        if len({_describe_rank_effect(r) for r in parts}) > 1:
            for i in members:
                replaced[i] = rules[i].model_copy(update={"certainty": Certainty.NEEDS_REVIEW})
            ids = ", ".join(r.rule_id for r in parts)
            report.marks.append(f"P6b② {head}: 순위 요건이 쪼개졌는데 합칠 수 없어 확인필요({ids})")
            continue
        replaced[members[0]] = _combine_rank_rules(head, parts)
        removed |= set(members[1:])
        report.dropped_rule_ids.extend(r.rule_id for r in parts[1:])
        topics = ", ".join(r.natural_key.rpartition("|")[2] for r in parts)
        report.marks.append(f"P6b② {head}: 쪼개진 순위 요건 {topics}을 all 규칙 하나로 합침")
    return [replaced.get(i, rule) for i, rule in enumerate(rules) if i not in removed]


def _is_rank_requirement(rule: Rule, topic: str) -> bool:
    return (
        rule.effect.kind == EffectKind.ASSIGN_RANK
        and rule.scope_unit is not None
        and rule.scope_unit.kind == ScopeUnitKind.RANK
        and rule.condition is not None
        and rule.conflict_group is None
        and rule.method != JudgmentMethod.UNSUPPORTED
        and topic in _RANK_REQUIREMENT_TOPICS
    )


def _describe_rank_effect(rule: Rule) -> str:
    dumped = rule.model_dump(mode="json", by_alias=True)
    keys = ("base_date", "effect", "method", "fact_source", "stage")
    return json.dumps({k: dumped[k] for k in keys}, sort_keys=True, ensure_ascii=False)


def _combine_rank_rules(head: str, parts: list[Rule]) -> Rule:
    first = parts[0]
    for other in parts[1:]:
        first = merge_rule(first, other)
    conditions = []
    for rule in parts:
        condition = rule.model_dump(mode="json", by_alias=True)["condition"]
        conditions.extend(condition["all"] if set(condition) == {"all"} else [condition])
    topics = sorted({r.natural_key.rpartition("|")[2] for r in parts})
    scope_id = next((r.household_scope_id for r in parts if r.household_scope_id), None)
    data = first.model_dump(mode="json", by_alias=True) | {
        "condition": {"all": conditions},
        "natural_key": f"{head}|{'_'.join(topics)}",
        "household_scope_id": scope_id,  # 표시용(누구 값인지). 판정은 조건식 안 참조를 본다
        "source_order": min(r.source_order for r in parts),
    }
    if any(r.certainty == Certainty.NEEDS_REVIEW for r in parts):
        data["certainty"] = Certainty.NEEDS_REVIEW
    return Rule.model_validate(data)


def _split_common_rules(
    rules: list[Rule], prep: NoticePrep, report: NoticeValidation
) -> list[Rule]:
    """공통 자격 규칙을 같은 topic의 자기 규칙이 없는 경로마다 복제한다(303).

    공고문은 공통 신청자격을 두고 계층 절에서 다시 정한다(SH: 공통 "무주택세대구성원",
    청년 "무주택자, 세대 내 다른 구성원이 주택을 소유해도 신청 가능"). 엔진은 경로 없는 규칙을
    모든 경로에 걸어 둘을 AND하므로, 자기 규칙이 있는 경로에서는 공통 규칙을 뺀다.
    자기 규칙이 없는 경로가 하나도 없으면 공통 규칙을 없애고, 모든 경로에 없으면 그대로 둔다.
    """
    tracks = prep.apply_tracks
    if len(tracks) < 2:
        return rules
    own_topics: dict[str, set[str]] = {t.apply_track_id: set() for t in tracks}
    for rule in rules:
        if rule.apply_track_id in own_topics and _is_plain_apply_rule(rule):
            own_topics[rule.apply_track_id].add(rule.natural_key.rpartition("|")[2])
    result: list[Rule] = []
    for rule in rules:
        common = rule.apply_track_id is None and rule.natural_key.startswith(f"{COMMON}|")
        # 충돌 묶음(같은 공통 키의 다른 해석)도 함께 복제한다. 엔진은 경로 안에서 묶음을 맞춘다
        if not (common and _is_plain_apply_rule(rule)):
            result.append(rule)
            continue
        topic = rule.natural_key.rpartition("|")[2]
        without = [
            (n, t) for n, t in enumerate(tracks, 1) if topic not in own_topics[t.apply_track_id]
        ]
        if len(without) == len(tracks):
            result.append(rule)
            continue
        rest = rule.natural_key.removeprefix(f"{COMMON}|")
        result.extend(
            rule.model_copy(
                update={
                    "rule_id": f"{rule.rule_id}-T{n}",
                    "apply_track_id": t.apply_track_id,
                    "natural_key": f"{t.natural_key}|{rest}",
                }
            )
            for n, t in without
        )
        report.dropped_rule_ids.append(rule.rule_id)
        kept = ", ".join(t.natural_key for _, t in without) or "없음"
        report.marks.append(
            f"P6b① {rule.rule_id}: 공통 {topic}은 자기 규칙이 있는 경로에서 빼고 복제({kept})"
        )
    return result


# 「우선공급: 일반공급대상자의 요건을 모두 갖추고 …」(SH 행복주택, GH 763)
_INHERITS_GENERAL = re.compile(
    r"일반\s*공급\s*(?:대상자|신청자)?\s*의?\s*(?:신청\s*)?(?:요건|자격)을?\s*모두\s*갖"
)


# 일반공급 요건을 물려받는 공급구분과 복제 규칙 id 뒤붙이. 주거약자는 GH 경기행복주택(654)
_INHERIT_SUFFIX = {SupplyClass.PRIORITY: "P", SupplyClass.VULNERABLE: "V"}


def _inherit_general_requirements(
    rules: list[Rule], prep: NoticePrep, clause_texts: Mapping[str, str], report: NoticeValidation
) -> list[Rule]:
    """우선공급·주거약자가 일반공급 요건을 모두 갖추라고 하면, 같은 대상의 일반공급 자격 규칙을
    그 경로에 복제한다(-408 재호출, 주거약자는 -657). 묶음이 계층 절마다 나뉘어 우선공급·주거약자
    절에는 해당 요건·순위만 남고 나이·소득·자산 같은 요건이 빠졌다. 그 경로에 같은 topic의 자기
    규칙이 있으면 그것을 쓴다.
    """
    if not any(_INHERITS_GENERAL.search(text) for text in clause_texts.values()):
        return rules
    by_type = {
        t.applicant_type: t for t in prep.apply_tracks if t.supply_class == SupplyClass.GENERAL
    }
    own_topics: dict[str, set[str]] = {}
    for rule in rules:
        if rule.apply_track_id and _is_plain_apply_rule(rule):
            own_topics.setdefault(rule.apply_track_id, set()).add(_topic_of(rule))
    copies: list[Rule] = []
    for track in prep.apply_tracks:
        general = by_type.get(track.applicant_type)
        suffix = _INHERIT_SUFFIX.get(track.supply_class)
        if suffix is None or general is None:
            continue
        own = own_topics.get(track.apply_track_id, set())
        inherited = [
            r
            for r in rules
            if r.apply_track_id == general.apply_track_id
            and _is_plain_apply_rule(r)
            and _topic_of(r) not in own
        ]
        for rule in inherited:
            rest = rule.natural_key.removeprefix(f"{general.natural_key}|")
            copies.append(
                rule.model_copy(
                    update={
                        "rule_id": f"{rule.rule_id}-{suffix}",
                        "apply_track_id": track.apply_track_id,
                        "natural_key": f"{track.natural_key}|{rest}",
                    }
                )
            )
        if inherited:
            topics = ", ".join(sorted({_topic_of(r) for r in inherited}))
            report.marks.append(
                f"P6b {track.natural_key}: 일반공급 요건 {len(inherited)}개 복제({topics})"
            )
    return rules + copies


def _topic_of(rule: Rule) -> str:
    return rule.natural_key.rpartition("|")[2]


def _is_plain_apply_rule(rule: Rule) -> bool:
    """적용단위 없는 신청 자격 규칙(순위·가점이 아닌 것)."""
    return (
        rule.stage == RuleStage.APPLY
        and rule.scope_unit is None
        and rule.effect.kind in (EffectKind.ELIGIBLE, EffectKind.CANNOT_APPLY, EffectKind.VOID)
    )


# 내용 비교에서 빼는 칸(식별·근거·원문 표기). 근거 칸은 합칠 때 합친다
_IDENTITY = {
    "natural_key",
    "evidence_clause_ids",
    "source_clause_ids",
    "rule_revision",
    "source_label",
}
_EVIDENCE_LISTS = ("evidence_clause_ids", "source_clause_ids")


def _describe_scope_bodies(scopes: Sequence[HouseholdScope]) -> dict[str, str]:
    """세대범위 id → 내용(id·근거 뺌). 묶음끼리 같은 세대범위를 합치기 전이라 내용으로 본다."""
    return {
        scope.household_scope_id: json.dumps(
            scope.model_dump(mode="json", exclude={"household_scope_id", *_IDENTITY}),
            sort_keys=True,
            ensure_ascii=False,
        )
        for scope in scopes
    }


def _merge_same_objects[T: (HouseholdScope, LookupTable)](
    objects: list[T], rules: list[Rule], report: NoticeValidation, *, id_field: str, label: str
) -> tuple[list[T], list[Rule]]:
    """묶음마다 따로 낸 같은 세대범위·값참조표(내용이 같음)를 하나로 합친다.

    앞의 것을 남기고 근거를 합친다. 규칙이 가리키는 id(household_scope_id, 조건식의 scope·lookup)도
    고친다. 내용이 다르면 그대로 두고 ⑤에서 키만 나눈다(P6b ③의 "축이 다르면 각자 둔다").
    """
    first_by_body: dict[str, int] = {}
    kept: list[T] = []
    renamed: dict[str, str] = {}
    for obj in objects:
        body = json.dumps(
            obj.model_dump(mode="json", exclude={id_field, *_IDENTITY}),
            sort_keys=True,
            ensure_ascii=False,
        )
        if body not in first_by_body:
            first_by_body[body] = len(kept)
            kept.append(obj)
            continue
        i = first_by_body[body]
        update = {
            name: list(dict.fromkeys([*getattr(kept[i], name), *getattr(obj, name)]))
            for name in _EVIDENCE_LISTS
            if hasattr(obj, name)
        }
        kept[i] = kept[i].model_copy(update=update)
        old_id, new_id = getattr(obj, id_field), getattr(kept[i], id_field)
        renamed[old_id] = new_id
        report.marks.append(f"P6b② {old_id} → {new_id}: 같은 {label}")
    if not renamed:
        return objects, rules
    return kept, [_rename_refs(rule, renamed) for rule in rules]


def _rename_refs(rule: Rule, renamed: Mapping[str, str]) -> Rule:
    data = rule.model_dump(mode="json", by_alias=True)
    changed = _replace_values(data, renamed)
    return Rule.model_validate(changed) if changed != data else rule


def _replace_values(value, renamed: Mapping[str, str]):
    if isinstance(value, dict):
        return {k: _replace_values(v, renamed) for k, v in value.items()}
    if isinstance(value, list):
        return [_replace_values(v, renamed) for v in value]
    return renamed.get(value, value) if isinstance(value, str) else value


def _separate_duplicate_keys[T: (HouseholdScope, LookupTable)](
    objects: list[T], report: NoticeValidation
) -> list[T]:
    """⑤ 묶음끼리 같은 natural_key를 낸 세대범위·값참조표: 두 번째부터 내용 해시를 붙인다."""
    counts = Counter(obj.natural_key for obj in objects)
    seen: set[str] = set()
    result = []
    for obj in objects:
        key = obj.natural_key
        if counts[key] > 1 and key in seen:
            body = obj.model_dump(mode="json", exclude={"natural_key", "evidence_clause_ids"})
            content = json.dumps(body, sort_keys=True, ensure_ascii=False)
            digest = hashlib.sha256(content.encode()).hexdigest()[:8]
            obj = obj.model_copy(update={"natural_key": f"{key}|{digest}"})
            report.marks.append(f"P6b⑤ {key}: 같은 키가 여럿이라 {digest}를 붙임")
        seen.add(key)
        result.append(obj)
    return result
