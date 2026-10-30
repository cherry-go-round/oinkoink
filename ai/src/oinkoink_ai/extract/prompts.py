"""규칙 추출 지시문(P5). PoC 154 v2 지시를 스키마 ver1.2 코드로 옮기고 161·164 교훈과
통합 요구사항 명세서(10/28)의 추출 원칙을 더했다. 지시를 바꾸면 추출 평가를 다시 돌린다.

229-v1(226 제주 실행 반영): topic_code 값 목록(순위를 붙이지 않음), 산정방법·공통 기준 절의
순위 규칙 다시 뽑기 금지(B06), 미만·초과는 cmp(B07 "24회 미만" → between 23), P2c 경로 목록을
입력에 넣고 경로 키로 쓰기.
"""

import json
from collections.abc import Sequence

from oinkoink_ai.extract.columns import DERIVED_VALUES, MEMBER_COLUMNS, USER_COLUMNS
from oinkoink_ai.extract.llm_models import CODE_FIELDS, list_code_values

PROMPT_VERSION = "229-v1"

# 조건이 보는 사실. 순위·단계는 붙이지 않는다(P6b가 natural_key로 같은 규칙을 찾는다)
TOPIC_CODES = (
    "HOUSING",
    "HOUSING_PARENT",
    "MARITAL",
    "AGE",
    "STUDENT",
    "JOB_SEEKER",
    "FOREIGNER",
    "RESIDENCE",
    "INCOME",
    "ASSET",
    "CAR",
    "WELFARE_BASIC",
    "WELFARE_SINGLE_PARENT",
    "WELFARE_NEAR_POVERTY",
    "DISABLED",
    "CHILDREN",
    "CONTRACT_HISTORY",
    "SUBSCRIPTION",
    "POINTS_…",
    "OTHER_…",
)

_SYSTEM_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 판정 규칙을 뽑는 추출기입니다.
입력은 공고문의 한 절(묶음)과, 그 절이 기대는 공통 기준·정의·각주·참조 조항입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.
표는 행마다 id(…-r001)가 있고, 번호 항목으로 다시 나눈 줄은 항목 id(…-i01)가 있습니다.

할 일
- 이 묶음의 자격·순위·가점·감점 조건을 규칙(rules)으로 뽑습니다. "같이 넣는 참조"는 이 묶음 대상의 조건을 완성하는 근거·기준값으로 씁니다.
  참조에만 적힌 조건이라도 이 묶음의 대상(순위·계층)에 걸리면 규칙으로 뽑고, 다른 대상의 것은 뽑지 않습니다.
  참조 표에 여러 계층(대학생·청년·신혼부부·고령자 등)이 같이 있으면 이 묶음 제목의 계층 것만 씁니다.
- 규칙은 "condition_json 이 참이면 effect_kind 가 일어난다"로 읽힙니다. 자격 요건은 요건을 갖춘 상태를 조건으로 쓰고 effect_kind="ELIGIBLE" 입니다
  (예: 무주택 요건 → 조건 owns_house_self == false, ELIGIBLE). CANNOT_APPLY·VOID 는 원문이 "~하면 신청 불가·무효"라고 할 때만, 그 금지 상태를 조건으로 씁니다.
- 조건 하나가 규칙 하나입니다. 순위(1·2·3순위)는 별도 신청 경로로 만들지 않고 scope_unit_kind="RANK", scope_unit_value="1" 처럼 적습니다.
  순위가 있으면 effect_kind="ASSIGN_RANK", effect_value="1" 입니다. 원문에 순위가 없으면 순위 규칙을 만들지 않습니다.
- 가점은 effect_kind="ADD_POINTS", 감점은 "SUBTRACT_POINTS" 이고 effect_value 는 점수입니다. 원문에 배점이 없으면 점수를 만들지 않습니다.
  배점 항목마다(가·나·다 단계마다) 규칙을 하나씩 만들고, 그 배점이 걸리는 순위가 원문에 있으면 scope_unit 으로 적습니다. stage 는 "SELECT" 입니다.
- apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다. 모든 경로에 같은 조건이면 "" 입니다.
  목록의 한 경로 안에서 대학생·취업준비생처럼 대상마다 조건이 갈리는 것은 경로가 아니라 조건(any)으로 씁니다. 목록에 맞는 경로가 없을 때만 원문 표기를 씁니다.
- 순위·자격 조건은 그 조건을 정한 절(입주자격·입주순위 등)에서 규칙으로 만듭니다. 이 묶음이 산정방법·기준 설명 절(예: 소득·자산 산정방법)이면
  다른 절이 정한 순위·자격 조건을 다시 만들지 않고, 이 절에만 있는 조건(예외·추가 요건)만 규칙으로 냅니다. 누구 값을 합치는지·기준표는 household_scopes·lookup_tables 로 냅니다.
- 표로 된 기준값(가구원수별 소득 기준 등)은 lookup_tables 로, 누구 값을 합치는지(본인+부모 등)는 household_scopes 로 뽑습니다.
  lookup_tables 의 source_clause_id 는 표 id(…-r 이 붙지 않은 것)입니다. 셀 값은 원 단위(금액)·점수 그대로이고 unit 으로 단위를 적습니다.
- 표 한 행이나 한 문장이 대상을 정하면(예: 2순위 "본인과 부모의 월평균소득 …, 자산기준 충족"), 그 행·문장에서 나온 조건(소득·자산·자동차 등) 모두에 같은 세대범위를 씁니다.
  세대범위 구성원을 정하는 각주·참조 조항(예: "부모의 범위는 Q&A 참조")은 그 세대범위와, 그 세대범위를 쓰는 모든 규칙의 근거에 넣습니다.
- 참조가 정한 구성원 조건(사망·같은 주민등록표 등)은 세대원 컬럼으로 씁니다. 컬럼이 없어 표현하지 못한 조건은 unextracted 에 적고, 그 세대범위를 쓰는 규칙은 certainty="NEEDS_REVIEW" 로 둡니다.
- evidence_clause_ids 에는 원칙·예외·기준값·각주 조항 id 를 입력에 나온 그대로 모두 넣습니다. 없는 id 를 만들지 않습니다.
  표의 한 행이 근거면 그 행 id 를, 번호 항목이 근거면 항목 id 를 씁니다.
- 참조 대상(별표·Q&A·다른 절)을 못 찾았다고 적힌 경우("참조 미해결")에도 규칙을 빼지 말고, 그 참조가 나온 조항을 근거에 넣어 둡니다.
- 금액은 원 단위 정수로 바꿉니다 (10,800만원 → 108000000, 표 머리에 (천원)이면 ×1000).
- 원문에 없는 숫자·조건을 만들지 않습니다. 규칙으로 표현할 수 없으면 unextracted 에 "[조항 id] 원문 요약 — 이유" 형식으로 적습니다.
  묶음 본문의 항목·조항은 하나도 빠짐없이 규칙·세대범위·값참조표의 근거나 unextracted 중 한 곳에 나와야 합니다.
- 날짜 조건(나이·혼인기간·거주기간·졸업 후 기간)은 계산된 값이 아니라 사실 날짜 컬럼과 date_diff·between 으로 씁니다.
  base_date_json 은 원문이 정한 기준일입니다. 원문에 기준일이 없으면 {"notice": "notice_date"}, 원문이 신청일 기준이라고 하면 {"context": "apply_date"} 입니다.
- 청년·신혼부부 같은 신청자 유형은 컬럼이 아닙니다. 유형 요건도 생년월일·혼인일 같은 사실 컬럼으로 씁니다.
- 공적 자료로 확인되는 값(소득·자산·주택 소유·수급 등)은 fact_source="PUBLIC_RECORD", 사용자 답에만 기대면 "USER_INPUT" 입니다.
- 조항끼리 같은 대상에 다른 기준을 말하면 하나를 고르지 말고 두 해석을 모두 규칙으로 두고 같은 conflict_group 과 certainty="NEEDS_REVIEW" 를 줍니다.
- 컬럼 목록에 없는 사실이 필요하고 사용자가 예·아니오로 답할 수 있으면 method="SELF_CHECK", self_check_question 에 질문을 쓰고 condition_json 은 "" 입니다.
  원문·서류로만 확인할 수 있어 사용자가 답할 수 없으면 method="UNSUPPORTED" 로 두고 condition_json 에는 표현할 수 있는 만큼 씁니다.
- 다른 신청·선정·계약 상태와 대조하는 중복신청 제한(예: "서류제출 완료 시 동일 유형 타 공고 신청 불가", "예비자 지위 유지 중 신청 불가")은
  규칙으로 뽑지 않고 unextracted 에 "[조항 id] … — 중복 제한(230)" 으로 적습니다. 괄호 속 "선정자는 계약 후 / 예비자 지위 종료 후"도 별도 제한입니다.
  다만 과거 계약·당첨 사실 자체가 신청 자격이면(예: "공공임대 계약 중인 자 신청 불가") 규칙입니다.
- 신청 방법·일정·서류·임대조건·선정 순서(순위 → 가점 → 추첨) 같은 데이터·절차는 규칙이 아닙니다. unextracted 에 "… — 데이터(230)" 로 적습니다.
- topic_code 는 조건이 보는 사실이고 아래 값 중 하나입니다: {topic_codes}
  순위는 scope_unit, 단계는 stage 에 이미 있으므로 topic_code 에 순위·단계를 붙이지 않습니다(INCOME_R2 ✗ → INCOME).
  가점·감점은 POINTS_ + 배점 항목(예: POINTS_SUBSCRIPTION)이고, 한 배점 항목 안의 점수 단계는 끝에 _1·_2·_3 을 붙입니다(POINTS_SUBSCRIPTION_3).
  목록에 맞는 값이 없을 때만 OTHER_ + 짧은 영문 대문자 낱말을 씁니다. 같은 경로·순위·단계에서 topic_code 가 겹치지 않게 합니다.
- 값이 없는 칸은 빈 문자열 "" 로 둡니다. 순위·계층이 없으면 scope_unit_kind="NONE" 입니다.

조건식 문법 (condition_json·applies_when_json·base_date_json 은 이 JSON 을 문자열로 넣습니다)
- 묶음: {"all": [식, …]} · {"any": [식, …]} · {"not": 식}
- 비교: {"cmp": "<=", "left": 피연산자, "right": 피연산자}  (==, !=, <, <=, >, >=)
- 범위: {"between": 피연산자, "min": 피연산자, "max": 피연산자}  (양 끝 포함)
  원문이 "미만"·"초과"이면 between 으로 바꾸지 말고 cmp "<"·">" 를 all 로 묶습니다. 경계 숫자를 ±1 해서 바꾸지 않습니다("12회 이상 24회 미만" → >= 12 그리고 < 24).
- 포함: {"in": 피연산자, "set": [값, …]}
- 한정자: {"quantify": "all"|"any", "scope": 세대범위 키, "where": 식}  (where 안에서는 {"member": 세대원 컬럼})
피연산자
- {"user": 사용자 컬럼} · {"member": 세대원 컬럼}(한정자 안)
- {"agg": "sum"|"max"|"min", "member": 세대원 컬럼, "scope": 세대범위 키}
- {"derived": 파생값, "scope": 세대범위 키}
- {"lookup": 값참조표 키, "key": {"축 이름": 피연산자}}
- {"const": 값, "unit": "KRW"|"KRW/month"|"percent"|"years"|"months"|"days"}  (unit 은 숫자 값에만. 참·거짓·문자·날짜 값에는 unit 을 쓰지 않습니다. 날짜는 "YYYY-MM-DD")
- {"notice": "notice_date"} · {"context": "apply_date"} · {"unit_attr": "gu"}
- {"date_diff": {"from": 피연산자, "to": 피연산자, "unit": "years"|"months"|"days"}}
- {"points_selected": 배점 항목 코드}
- {"selected": "house_type"|"recruit_unit"|"supply_class"}  (이 공고에서 고른 주택형·모집단위·공급유형)
한정자와 값 집계를 섞지 않습니다: "전원 무주택"은 quantify, "소득 합산 <= 기준"은 agg 입니다.
세대범위·값참조표 키는 같은 출력 안의 household_scopes·lookup_tables 키만 씁니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}

사용자 컬럼: {user_columns}
세대원 컬럼: {member_columns}
파생값: {derived_values}
"""


def build_system_prompt() -> str:
    return (
        _SYSTEM_TEMPLATE.replace("{user_columns}", json.dumps(USER_COLUMNS, ensure_ascii=False))
        .replace("{member_columns}", json.dumps(MEMBER_COLUMNS, ensure_ascii=False))
        .replace("{derived_values}", json.dumps(DERIVED_VALUES, ensure_ascii=False))
        .replace("{code_values}", _build_code_lines())
        .replace("{topic_codes}", " · ".join(TOPIC_CODES))
    )


def _build_code_lines() -> str:
    return "\n".join(f"- {field}: {' · '.join(list_code_values(field))}" for field in CODE_FIELDS)


def build_bundle_message(bundle_text: str, track_lines: Sequence[str]) -> str:
    """추출 입력: 묶음 본문 + P2c 경로 목록("경로 키: 원문 표기")."""
    if not track_lines:
        return bundle_text
    tracks = "\n".join(f"- {line}" for line in track_lines)
    return f"{bundle_text}\n\n### 이 공고의 신청 경로 (경로 키: 원문 표기)\n{tracks}"


def build_retry_message(bundle_text: str, failure_lines: list[str]) -> str:
    """재추출 입력: 같은 묶음(경로 목록 포함) + 앞 추출의 검증 실패 이유."""
    reasons = "\n".join(f"- {line}" for line in failure_lines)
    return f"{bundle_text}\n\n### 앞 추출의 검증 실패 (고쳐서 전체를 다시 내 주세요)\n{reasons}"
