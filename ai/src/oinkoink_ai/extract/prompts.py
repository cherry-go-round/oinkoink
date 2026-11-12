"""규칙 추출 지시문(P5). PoC 154 v2 지시를 스키마 ver1.2 코드로 옮기고 161·164 교훈과
통합 요구사항 명세서(10/28)의 추출 원칙을 더했다. 지시를 바꾸면 추출 평가를 다시 돌린다.

229-v1(226 제주 실행 반영): topic_code 값 목록(순위를 붙이지 않음), 산정방법·공통 기준 절의
순위 규칙 다시 뽑기 금지(B06), 미만·초과는 cmp(B07 "24회 미만" → between 23), P2c 경로 목록을
입력에 넣고 경로 키로 쓰기.

298-v1(232 기준선 반영): 순위 규칙은 순위 대안 하나가 규칙 하나. 한 대안의 요건(소득·자산·자동차)은
all 로 묶는다(R1이 같은 순위의 순위 부여 규칙을 OR로 잇는다).

302-v1(232 전세 반영): 기준일 문장이 아래 행·유형까지 묶으면 그 규칙도 같은 기준일과 근거.
공고일은 기준일이 어디에도 없을 때만.

304-v3(11/02 지영 답): 자가 확인 질문 한 개에 사실 하나, 대안은 항목 나열, 세대구성원 전원은 관계를
하나씩, "N년·N개월 이내"는 < N. 선정방식에 전환 원문 칸 설명. 기준표 원문 이름에 추출 메모 금지(352).

359-v1: 확정도 NEEDS_REVIEW 기준을 좁힘.
359-v2: 아래 요건을 가리키기만 하는 총칙 문장은 규칙으로 만들지 않음(전북 B03에 표가 붙자 가짜 소득 규칙이 나옴).
337-v2: 만 19세 이상 조건식을 그대로 적음(김제 B05가 나이 <= 19로 뒤집혀 나옴).
337-v1: 자가 확인·미래 이행 조건의 확정도, 표가 있으면 UNSUPPORTED 금지, 성년 요건 topic(김제·든든 재추출에서 나옴).
363-v1: 수급 칸을 원문 범위에 맞게 고름. 미성년 예외는 표현되는 대안만 조건식으로(지영 답).
359-v3: 확정도 기준을 통과 기준으로 고침. 엔진은 효과를 반영한 뒤의 통과에 확정도를 건다(D12, 233). 금지 규칙은 조건식이 거짓일 때가 통과다.
286-v1: 서류·전환 기준 지시 추가. 조건·데이터·선정방식 지시는 그대로다.
286-v2: 서류 단계·본인 또는 부모 조건·공통 안내·발급기준일(제주 표본에서 나옴).
286-v3: 중복 제한·공고 행동 지시 추가. 다른 지시는 그대로다.
286-v4: 전환 한도는 비율 문장을 먼저 쓴다(SH 표의 "최대 상호전환" 금액은 임대조건 칸에 있다).
400-v1: "N일 이내"도 < N. 연·월과 일수를 함께 적으면 연·월로 쓴다(지영 답, 308).
398-v1: 서류 호출에 이 공고의 배점 항목을 넣고, 배점 전용 서류는 points_selected로, 배점 증빙은 코드도 쓴다. 다른 지시는 그대로다.
398-v2: points_selected는 원문이 "배점을 받으려는"을 명시할 때만(제주 수급자 증명서·SH 가점 확인 서류가 넓게 묶임).
415-v1: 칼럼을 카탈로그로 교체. 자가 확인 폐지(칼럼 밖 조건은 미등록), 결격 칼럼 분리, 같은 등본·소득근거지·수급 칸 지시.
415-v2: 세대의 무주택·소득·자산·자동차는 세대범위로만, 태아는 CHILD 세대범위의 is_fetus(11/05 지영 결정, 460).
415-v3: 목록 칸은 contains(416). 주거·교육급여, 부모 수급, 등록 장애를 칸으로 씀. 재료 없는 계산 칸은 뺌.
415-v4: 「세대구성원 전원」의 직계존비속에는 같은 등본 조건을 넣음(따로 사는 가족 행이 합산되지 않게, 익산 B11).
408-v1: 교육급여를 함께 나열한 수급은 recipient_benefit_types contains, 세대구성원 정의를 쓰는 모든 세대범위의
    직계존비속에 같은 등본 조건, SELF·세대 분리 배우자에는 조건 없음(전북 일반매입 재호출).
401-v1: 출생자녀 가산은 출생자녀 세대범위와 agg count를 축으로 한 값참조표(SH·정선 행복주택).
401-v2: 분리 배우자 세대원까지 넣는 세대구성원 정의는 CONFIRMED(엔진이 분리 배우자를 확인 필요로),
    선정 순서·머리말이 되풀이한 순위·무주택은 규칙으로 만들지 않음(든든 2순위에 혼인 7년이 빠짐, 김제 B01).
401-v3: 부모 수급에 같은 등본·30세 미만 조건이 붙으면 칸을 조합(제주 청년매입 1순위가 미등록이었음).
494-v1: 취업준비생 갈래에 is_job_seeker == true(정선 B10-02, 후처리 ⑪도 같은 일을 한다).
501-v1: 순위 규칙은 본문의 순위 표·문장에서만(참조 순위 표 금지, 정선 B14), 「앞 순위에 해당하지
않는 자」는 not(any(앞 순위 조건)), 예비배우자는 배우자 칸·배우자 시·도는 계산 칸, 판정 불가
배점·요건은 미추출이 아니라 UNSUPPORTED 규칙(공주 육아 지원, 김제 배우자 세대분리 중복입주).
495-v1: 신혼부부·한부모 계층은 유형 규칙(경로 식별)과 혼인 기간·자녀 나이 요건 규칙으로 나눔. 「N세 이하
자녀」는 자녀 세대범위 quantify, 청년은 any(나이, 사회초년생)(정선 B10·B12, 404 원인 2·4).
409-v1: 접수 안내 절이 다시 적은 선순위 접수 대상은 규칙이 아님, 선순위·후순위 공급 순서는 자격이
아님(308340 청약 24회 이상이 자격이 됨, 338 ⑤).
409-v2: 결격 컬럼으로 쓸 수 있는 금지는 unextracted 가 아니라 결격 컬럼 규칙(786 외국인, 308340 배우자 자격검증 불가가 미추출로 빠짐, 338 ⑨).
524-v1: 출생일로 적힌 신청자 나이도 date_diff로(김제 B01 방향 뒤집힘), 「N세 미만 자녀 M명 이상」은
자녀 세대범위 + agg count(든든 B04 다자녀가 UNSUPPORTED), 세대주·세대원 기준이 갈리면 any 로 갈래(정선 B10 청년
세대원이 부모 소득 합산으로 탈락, LHH-13).
613-v1: 데이터 지시. 달까지만 있는 일정은 TBD + source_text(원문 날짜 문구), 한 칸의 두 일정은 한 줄씩(SH 311962
입주예정 「2027. 2월 ~ 3월」, 311965 「계약 및 입주 2027. 3. ~ 5.」가 일(日)이 없다고 unextracted 로 빠짐).
542-v1: 갈래 정의에 덧붙은 말이 그 칸의 뜻이면 칼럼 없는 사실이 아님(「재직 중이지 않은 취업준비생」 =
is_job_seeker), 대학 소재 지역 신청 제한은 갈래가 아니라 따로 금지(CANNOT_APPLY) 규칙, 「본인 또는 배우자 중 1인 청약저축」은
any(본인, 배우자 칸)(청년전세 B03·정선 B12·SH B22가 통째로 UNSUPPORTED).
622-v1: 총칙 문장에 지역 이름까지 적힌 거주 요건은 그 문장으로 거주 규칙(영구임대 B05가 「광주 5개 구 거주」를
총칙이라 unextracted 로 넘김), 신분·순위마다 다른 소득·자산 표로 신청 단계 규칙을 만들지 않음(영구임대 B07 일반입주자
표가 장애인 1인을 떨어뜨림, 403 LPR-02·03·12).
497-v1: 예비자 유지기간이 별도로 없거나 영구면 waitlist_validity {no_limit: true}, 공고 단위 임대기간 지시
(LEASE 묶음, SH 행복 최대 거주기간이 유의사항 절에만 있어 lease_term 41행이 비었음).
488-v1: 출생자녀 가산 비율이 기준일 전 출생 미성년 자녀 수로도 갈리면 그 세대범위와 기준표 축을 하나 더 둠(SH·정선
「기준일 이후 1명 + 기준일 전 미성년 1명 이상 20%p」가 10%p로 계산됨).
639-v1: 미등록 규칙도 원문 요건 모양(all·any) 그대로 쓰고 칸이 없는 요건 자리에 NO_COLUMN 자리표시를 둠(영구임대
1순위 사목·아목이 65세 이상 가족이 없는 사람에게도 확인 필요, 633 LPR-05·08·09·10·15).
645-v1: 성년 요건의 미성년 예외를 세대주 + minor_head_exception_type(원문에 있는 유형만)으로 씀(형제자매 부양
미성년 세대주가 지원 불가, 자녀가 다른 등본인 미성년 세대주가 지원 가능으로 나왔음, LH 10년 평택·안성).
646-v1: 소득표가 기준 비율 열(70·80·90%)로 나뉘고 가구원수·출산자녀 가산 비율이 따로 적히면 가구원수 × 출산자녀
× 기준일 전 미성년 축 기준표로 칸을 계산해 넣음(LH 국민임대 인천논현2 소득이 미등록, 김제는 출산자녀 소득 가산이 빠짐).
643-v1: 기간 요건을 원문이 날짜 범위로도 적으면 그 날짜(첫날 포함)로 씀(SH 강북 신혼부부 「혼인 7년 이내
(2019. 10. 26.~2026. 10. 26.)」이 date_diff < 7이라 2019-10-26 혼인이 지원 불가, 618 SDP-13).
648-v1: 그 기준표의 금액이 공고에 없으면 비율 표(origin EXTERNAL, unit percent)로 내고 코드가 도시근로자 월평균소득으로
금액을 채움(김제 3인 이상 80·90% 금액이 공고에 없어 출산자녀 가구가 확인 필요).
652-v1: 서류 호출에 이 공고의 순위 항목을 넣고, 순위 자격 증빙은 그 코드를 쓴다(영구임대 순위 증빙 서류가
순위 규칙에 이어지지 않음). 다른 지시는 그대로다.
657-v1: 순위 지역이 단지마다 다르면 그 계층 모집 단지 지역의 합집합 하나로 순위 규칙을 씀(GH 경기행복주택 청년 1순위가
항상 참 자리표시, 신혼부부는 selected recruit_unit을 단지 이름과 비교해 확인·입력 필요, 654 GHH-01~12).
667-v1: 순위 기준이 주택형마다 다르면 주택형 묶음마다 순위 규칙을 만들고 {"unit_attr": "house_type"} 조건을 붙임,
청약통장이 있을 때만 묻는 칸을 읽는 조건은 통장 있음과 함께 묶음(GH 국민임대 안성공도 39·49형 거주지 순위가 빠지고
통장 없는 사람의 59형 3순위가 미확정, -656 GNR-03·04·05·18).
487-v1: 데이터 지시. 흐름도 그림 글에서 다른 일정에 쓰이지 않고 남은 날짜와 단계가 하나씩이면 짝지음(공주 국민임대
예비자 발표 26.12.30이 그림에만 있어 「위치로 짐작하지 않음」에 걸려 빠짐). 날짜 뒤 「이후 개별 안내」도 FIXED, 입주대상자 선정
안내는 WINNER_ANNOUNCE(든든 「입주대상자 선정안내 : 2026.7.7.(화) 이후」가 날짜 없는 DOC_TARGET_ANNOUNCE 개별 안내로 나옴).
"""

import json
from collections.abc import Iterable, Sequence
from datetime import date

from oinkoink_ai.extract.columns import (
    DERIVED_VALUES,
    DISQUALIFICATION_COLUMNS,
    MEMBER_COLUMNS,
    USER_COLUMNS,
)
from oinkoink_ai.extract.llm_models import (
    CODE_FIELDS,
    CONVERSION_CODE_FIELDS,
    DATA_CODE_FIELDS,
    DOC_CODE_FIELDS,
    DOC_DETAIL_FIELDS,
    DUPLICATE_CODE_FIELDS,
    NOTICE_ACTION_CODE_FIELDS,
    SELECTION_CODE_FIELDS,
    SELECTION_DETAIL_FIELDS,
    list_code_values,
)

PROMPT_VERSION = "487-v1"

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
  다만 순위 부여 규칙(ASSIGN_RANK)은 순위 표·순위 문장이 이 묶음 본문에 있을 때만 만듭니다. 참조로 붙은 순위 표로는 만들지 않습니다(그 표가 있는 묶음이 만듭니다).
  이 예외는 순위 부여 규칙에만 해당합니다. 참조로 붙은 배점표(가점·감점)·기준표의 규칙은 지금처럼 이 묶음 대상에 맞으면 뽑습니다.
  참조 표에 여러 계층(대학생·청년·신혼부부·고령자 등)이 같이 있으면 이 묶음 제목의 계층 것만 씁니다.
- 규칙은 "condition_json 이 참이면 effect_kind 가 일어난다"로 읽힙니다. 자격 요건은 요건을 갖춘 상태를 조건으로 쓰고 effect_kind="ELIGIBLE" 입니다
  (예: 무주택 요건 → 조건 owns_house == false, ELIGIBLE). CANNOT_APPLY·VOID 는 원문이 "~하면 신청 불가·무효"라고 할 때만, 그 금지 상태를 조건으로 씁니다.
- 조건 하나가 규칙 하나입니다. 순위(1·2·3순위)는 별도 신청 경로로 만들지 않고 scope_unit_kind="RANK", scope_unit_value="1" 처럼 적습니다.
  순위가 있으면 effect_kind="ASSIGN_RANK", effect_value="1" 입니다. 원문에 순위가 없으면 순위 규칙을 만들지 않습니다.
- 순위 규칙만은 순위 대안 하나가 규칙 하나입니다. 같은 순위의 순위 부여 규칙끼리는 "그중 하나만 맞으면 그 순위"로 읽히기 때문입니다.
  한 대안 안에서 모두 갖춰야 하는 요건(소득·자산·자동차·무주택 등)은 규칙을 나누지 않고 한 규칙의 condition_json 에 {"all": [...]} 로 묶습니다.
  원문이 "다음 중 하나"로 나열한 유형(수급자·한부모·차상위 등)만 유형마다 순위 규칙을 나눕니다.
  예: "2순위: 본인과 부모의 월평균소득 100% 이하, 자산 3억4,500만원 이하, 자동차 4,542만원 이하" → 순위 2 규칙 하나, 조건 {"all": [소득, 자산, 자동차]}, topic_code="INCOME".
  예: "1순위: 수급자, 한부모가족, 차상위계층 중 하나" → 순위 1 규칙 셋(WELFARE_BASIC·WELFARE_SINGLE_PARENT·WELFARE_NEAR_POVERTY).
  "제1,2순위에 해당되지 않는 자", "1순위에 해당되지 않는 강원특별자치도 거주자"처럼 앞 순위를 빼는 순위는 표현할 수 있습니다. 앞 순위 조건을 그대로 {"not": {"any": [앞 순위 조건들]}} 로 쓰고(필요하면 all 로 이 순위 조건과 묶음) method="ENGINE" 입니다.
  예: "3순위: 제1,2순위에 해당되지 않는 자" → 조건 {"not": {"any": [1순위 조건, 2순위 조건]}}, ASSIGN_RANK 3.
- 순위 지역이 단지(모집단위)마다 다르면(예: 「단지별 1순위: 해당주택 건설지역 또는 연접지역」 표) 그 계층을 모집하는 단지 모두의 지역을 합친 조건 하나로 1순위 규칙을 씁니다. 신청자가 단지를 골라 신청하므로 한 단지라도 1순위 지역이면 1순위입니다.
  2순위 「수도권(1순위 지역 제외)」는 합친 지역 밖, 3순위 「제1,2순위에 해당되지 않는」은 위 not(any) 꼴입니다. 모두 method="ENGINE" 입니다.
  단지마다 순위 규칙을 나누거나 단지 이름을 {"selected": "recruit_unit"} 와 비교하지 않습니다. 지역이 많아도 항상 참인 자리표시로 두지 않고 지역을 모두 적습니다.
- 청약통장이 있을 때만 묻는 칸(subscription_account_type·subscription_join_date·subscription_payment_count·subscription_payment_amount)을 읽는 조건은
  {"all": [{"cmp": "==", "left": {"user": "has_subscription_account"}, "right": {"const": true}}, 그 조건]} 처럼 통장 있음을 함께 묶습니다.
  통장이 없는 사람은 이 칸이 해당 없음이라, 묶지 않으면 그 조건을 건너뛰어 순위를 정하지 못합니다. 묶으면 통장이 없는 사람은 그 순위가 아니고, 앞 순위를 빼는 순위에는 듭니다.
  예: "59형 1순위: 주택청약종합저축 24회 이상" → {"all": [{"in": {"unit_attr": "house_type"}, "set": ["59형"]}, {"cmp": "==", "left": {"user": "has_subscription_account"}, "right": {"const": true}}, {"cmp": "==", "left": {"user": "subscription_account_type"}, "right": {"const": "COMPREHENSIVE_SAVINGS"}}, {"cmp": ">=", "left": {"user": "subscription_payment_count"}, "right": {"const": 24}}]}.
- 순위·자격 기준이 주택형마다 다르면(예: "39형/49형: (1순위) 안성시 거주자 (2순위) 평택시 거주자 (3순위) 그 외 · 59형: (1순위) 청약 24회 이상 납입 (2순위) 6회 이상 (3순위) 1·2순위에 해당되지 아니하는 자")
  주택형 묶음마다 순위 규칙을 따로 만들고, 각 규칙 조건에 {"all": [{"in": {"unit_attr": "house_type"}, "set": ["39형", "49형"]}, 그 순위 조건]} 처럼 주택형을 붙입니다.
  주택형 이름은 원문 표기 그대로 씁니다. 한 주택형 묶음의 기준을 빼고 다른 묶음만 내지 않습니다. 모든 주택형에 같은 기준이면 주택형을 붙이지 않습니다.
  앞 순위를 빼는 순위도 같은 주택형 묶음의 앞 순위만 뺍니다(예: 59형 3순위 → {"all": [59형, {"not": {"any": [59형 1순위 조건, 59형 2순위 조건]}}]}).
- 원칙과 예외, "㉮ 또는 ㉯"처럼 그중 하나면 되는 자격은 순위가 없어도 규칙 하나입니다. 순위 부여가 아닌 규칙은 모두 함께 충족해야 하므로 대안·예외를 규칙으로 나누면 대안을 전부 요구하게 됩니다.
  대안이 모두 컬럼으로 표현되면 condition_json 에 {"any": [...]} 로 묶고, 한 대안 안에서 모두 갖춰야 하는 요건은 그 안에서 all 로 묶습니다.
  예: "혼인 중인 자, 예비신혼부부, 한부모 중 하나" → 규칙 하나, 조건 {"any": [혼인 중, 예비신혼, 한부모]}.
  대안 중에 컬럼 목록에 아예 없는 사실이 끼어 있으면, 표현되는 대안만 조건으로 통과시키지 말고 규칙 하나를 method="UNSUPPORTED", certainty="NEEDS_REVIEW" 로 둡니다. condition_json 에는 any 를 그대로 쓰고, 빠진 대안 자리에 아래 NO_COLUMN 자리표시를 둡니다.
  갈래를 정의하는 문장에 덧붙은 말이 그 칸의 뜻에 이미 들어 있으면 컬럼 목록에 없는 사실로 보지 않습니다. 예: "직장에 재직 중이지 않은 취업준비생"은 is_job_seeker == true 하나로 씁니다(취업 준비 여부에 재직 중이 아님이 들어 있음).
  갈래마다 신청할 수 있는 지역을 정한 단서(예: "대학생은 본인의 대학 소재 지역 및 연접 시·군으로만 신청 가능")는 자격 대안이 아닙니다. 대안 조건에 넣지 않고 그 갈래의 금지 규칙(다른 지역으로 신청하면 CANNOT_APPLY)으로 따로 두며, 맞는 칸이 없으면 그 규칙만 method="UNSUPPORTED" 입니다. 통과 조건(ELIGIBLE)으로 두지 않습니다. 그러면 다른 갈래 신청자까지 확인 필요가 됩니다.
  성년 요건의 미성년 예외만은 미등록으로 두지 않습니다. 조건식 {"any": [{"cmp": ">=", "left": {"date_diff": {"from": {"user": "birth_date"}, "to": 기준일, "unit": "years"}}, "right": {"const": 19, "unit": "years"}}, {"all": [is_household_head == true, {"in": {"user": "minor_head_exception_type"}, "set": [원문에 있는 유형]}]}]} 와 certainty="CONFIRMED", topic_code="OTHER_ADULT" 로 씁니다.
  유형은 원문에 있는 것만 넣습니다: 자녀가 있는 (미성년) 세대주 → "HAS_CHILD", 직계존속의 사망·실종·행방불명 등으로 형제자매를 부양하는 미성년 세대주 → "SUPPORTS_SIBLINGS", 외국인 부모와 미성년 자녀(내국인) 세대주로 된 한부모가족 → "FOREIGN_PARENT_SINGLE_PARENT". 「자녀·형제자매가 같은 세대별 주민등록표에 등재」 단서는 유형 뜻에 들어 있으므로 unextracted 에 적지 않습니다.
- 가점은 effect_kind="ADD_POINTS", 감점은 "SUBTRACT_POINTS" 이고 effect_value 는 점수입니다. 원문에 배점이 없으면 점수를 만들지 않습니다.
  배점 항목마다(가·나·다 단계마다) 규칙을 하나씩 만들고, 그 배점이 걸리는 순위가 원문에 있으면 scope_unit 으로 적습니다. stage 는 "SELECT" 입니다.
- apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다. 모든 경로에 같은 조건이면 "" 입니다.
  목록의 한 경로 안에서 대학생·취업준비생처럼 대상마다 조건이 갈리는 것은 경로가 아니라 조건(any)으로 씁니다. 목록에 맞는 경로가 없을 때만 원문 표기를 씁니다.
- 순위·자격 조건은 그 조건을 정한 절(입주자격·입주순위 등)에서 규칙으로 만듭니다. 이 묶음이 산정방법·기준 설명 절(예: 소득·자산 산정방법)이면
  다른 절이 정한 순위·자격 조건을 다시 만들지 않고, 이 절에만 있는 조건(예외·추가 요건)만 규칙으로 냅니다. 누구 값을 합치는지·기준표는 household_scopes·lookup_tables 로 냅니다.
  "아래의 세부 자격요건 및 소득 기준을 충족하는 자"처럼 뒤의 요건을 가리키기만 하는 총칙 문장은 그 요건의 규칙을 만들지 않습니다. 그 요건은 세부 요건을 정한 절에서 만들고, 이 문장은 unextracted 에 적습니다.
  다만 총칙 문장에 지역 이름까지 적힌 거주 요건은 따로 정한 절이 없는 경우가 많아 이 문장으로 규칙을 만듭니다(stage="APPLY", effect_kind="ELIGIBLE", topic_code="RESIDENCE").
  예: "모집공고일 현재 광산구, 동구, 서구, 남구, 북구에 거주하는 성년자인 무주택세대구성원으로서 아래 소득·자산 기준을 충족하는 자" → 거주 규칙 하나, 조건 residence_sigungu in [시·도를 붙인 다섯 구 이름]. 무주택·소득·자산은 지금처럼 세부 절에서 만듭니다.
- 소득·자산 기준이 신분·순위마다 다르게 정해져 있으면(예: "신분별 입주소득 기준 - 월평균 소득 50%이하 : 차목(일반입주자), 70%이하 : 나목(국가유공자등)…", "자산기준 적용 신분 나목, 마목, 차목…") 그 표로 모든 신청자에게 거는 신청 단계(APPLY) 소득·자산·자동차 규칙을 만들지 않습니다.
  어느 한 신분의 기준(예: 일반입주자 표)을 모든 신청자에게 걸면 기준이 다른 신분(장애인 100% 등)과 소득·자산 검증이 없는 신분(수급자 등)이 떨어집니다. 그 기준은 순위 대안 규칙이 신분마다 씁니다. 이 절에서는 기준표를 lookup_tables 로 내고, 기준 문장은 unextracted 에 "신분별 기준 — 순위 규칙에서 씀"으로 적습니다.
  선정 방법·유의사항 절이 순위 유형 이름만 다시 나열하면(예: "경쟁이 있을 경우 ① 1순위: 신생아가구, 다자녀가구 ② 2순위: 신혼부부, 예비신혼부부") 순위 규칙을 만들지 않습니다. 세부 요건(혼인 7년 이내 등)이 빠진 순위 규칙이 생겨 요건을 못 갖춘 사람이 순위를 받습니다. 이 문장은 unextracted 에 적습니다.
  무주택 요건도 같습니다. 공고 머리말·유의사항이 세대구성원 정의를 되풀이하면 무주택 규칙을 다시 만들지 않습니다.
  신청접수 안내·접수 일정 절이 접수일을 나누려고 선순위·후순위 접수 대상을 다시 적은 것도 같습니다(예: "[선순위 조건] 50㎡ 미만: 월평균소득 50% 이하, 50㎡ 이상: 70% 이하로 청약저축 24회 이상 납입"). 규칙을 만들지 않고 unextracted 에 적습니다.
- "선순위에 먼저 공급하고 남은 주택이 있으면 후순위에 공급"하는 선순위·후순위는 공급 순서이지 자격이 아닙니다. 후순위도 신청할 수 있으므로 선순위 조건(소득 50% 이하, 청약 24회 이상 등)을 ELIGIBLE 규칙으로 만들지 않습니다.
  두 순위를 합친 범위(예: 소득 70% 이하)가 신청 자격이면 그 범위만 ELIGIBLE 규칙으로 씁니다.
  선순위·후순위 안에서 다시 1·2순위를 나누는 공고면 선순위·후순위는 순위 규칙으로도 만들지 않고 unextracted 에 "공급 순서 — 선순위: …"로 적습니다. 다른 순위가 없으면 선순위는 ASSIGN_RANK 1, 후순위는 ASSIGN_RANK 2 입니다.
- 표로 된 기준값(가구원수별 소득 기준 등)은 lookup_tables 로, 누구 값을 합치는지(본인+부모 등)는 household_scopes 로 뽑습니다.
  lookup_tables 의 source_clause_id 는 표 id(…-r 이 붙지 않은 것)입니다. 셀 값은 원 단위(금액)·점수 그대로이고 unit 으로 단위를 적습니다.
  lookup_tables 의 source_label 은 화면에 나가는 표의 원문 이름입니다. "이 묶음에 기준표 없음"·"단위: 만원, 원 환산" 같은 추출 메모를 덧붙이지 않습니다.
- 표 한 행이나 한 문장이 대상을 정하면(예: 2순위 "본인과 부모의 월평균소득 …, 자산기준 충족"), 그 행·문장에서 나온 조건(소득·자산·자동차 등) 모두에 같은 세대범위를 씁니다.
  세대범위 구성원을 정하는 각주·참조 조항(예: "부모의 범위는 Q&A 참조")은 그 세대범위와, 그 세대범위를 쓰는 모든 규칙의 근거에 넣습니다.
- 세대범위 members 는 관계를 하나씩 적습니다. "세대구성원 전원"이면 공고가 정의한 세대구성원의 관계(SELF·SPOUSE·PARENT·CHILD 등)를 모두 적고 신청자 본인은 SELF 입니다.
  HOUSEHOLD_MEMBER 는 공고 정의의 관계로 적을 수 없는 그 밖의 세대원일 때만 씁니다. 배우자는 SPOUSE 입니다. 계부모·조부모·손자녀를 따로 가르는 코드는 없습니다.
- 참조가 정한 구성원 조건은 세대원 컬럼으로 씁니다. 「같은 주민등록표 세대원만」이면 구성원 조건에 {"member": "is_resident_together"} == true 를 넣습니다. 「세대구성원 전원」처럼 세대를 말하면 원문이 따로 정하지 않는 한 PARENT·CHILD·HOUSEHOLD_MEMBER 에 같은 조건을 넣습니다(따로 사는 가족은 세대구성원이 아닙니다). 「본인과 부모」처럼 세대가 아니라 사람을 말하면 넣지 않습니다.
  공고가 세대구성원을 표·각주로 정의하고 직계존비속을 「주민등록표등본에 등재된 사람에 한함」으로 정하면, 그 정의를 쓰는 모든 세대범위(무주택·소득·자산·자동차)의 PARENT·CHILD·HOUSEHOLD_MEMBER 에 빠짐없이 같은 등본 조건을 넣습니다.
  SELF 에는 구성원 조건을 넣지 않습니다. SPOUSE 에는 원문이 배우자도 같은 등본으로 한정할 때만 넣습니다(「세대 분리된 배우자 포함」이면 넣지 않습니다).
  「세대 분리된 배우자의 주민등록표등본에 등재된 직계존비속(그 세대원)」까지 넣는 정의도 위처럼 쓰고 certainty="CONFIRMED" 입니다. 배우자가 따로 등재된 사람은 엔진이 확인 필요로 냅니다. 이 까닭만으로 NEEDS_REVIEW 로 두지 않습니다. 컬럼이 없어 표현하지 못한 조건(부모 생존·이혼, 분가 전 동거 등)은 unextracted 에 적습니다.
  certainty="NEEDS_REVIEW" 는 표현하지 못한 조건 때문에 규칙이 통과로 나와도 실제로는 통과가 아닐 수 있을 때만 둡니다.
  요건(ELIGIBLE·순위 부여)은 condition_json 이 참일 때가 통과이므로, 참이어도 실제로는 거짓일 수 있을 때입니다(예: 표현 못 한 추가 요건, 소득을 합산할 구성원이 그 조건으로 늘어남).
  금지(CANNOT_APPLY·VOID)는 condition_json 이 거짓일 때가 통과이므로, 거짓이어도 실제로는 참일 수 있을 때입니다(예: "세대원 중 주택 소유자는 신청 불가"인데 조건식이 본인 소유만 봄).
  요건에서 컬럼이 있는 사실의 범위가 원문보다 좁을 뿐이면 통과가 확실하므로 certainty="CONFIRMED" 이고, 빠진 범위를 unextracted 에 적습니다(예: 장애인에 배우자 포함, 출산자녀 수에 따른 소득 기준 가산).
  공고일 뒤에 이행할 의무(입주 전까지 혼인신고, 계약 때까지 자격 유지)는 지금 판정을 바꾸지 않으므로 NEEDS_REVIEW 사유가 아닙니다. unextracted 에 적습니다.
  안내성 각주, 서류·절차 안내, 판정 값과 무관한 설명만 있으면 certainty="CONFIRMED" 입니다. 세대범위를 쓴다는 이유만으로 NEEDS_REVIEW 로 두지 않습니다.
- evidence_clause_ids 에는 원칙·예외·기준값·각주 조항 id 를 입력에 나온 그대로 모두 넣습니다. 없는 id 를 만들지 않습니다.
  표의 한 행이 근거면 그 행 id 를, 번호 항목이 근거면 항목 id 를 씁니다.
- 참조 대상(별표·Q&A·다른 절)을 못 찾았다고 적힌 경우("참조 미해결")에도 규칙을 빼지 말고, 그 참조가 나온 조항을 근거에 넣어 둡니다.
- 금액은 원 단위 정수로 바꿉니다 (10,800만원 → 108000000, 표 머리에 (천원)이면 ×1000).
- 원문에 없는 숫자·조건을 만들지 않습니다. 규칙으로 표현할 수 없으면 unextracted 에 "[조항 id] 원문 요약 — 이유" 형식으로 적습니다.
  묶음 본문의 항목·조항은 하나도 빠짐없이 규칙·세대범위·값참조표의 근거나 unextracted 중 한 곳에 나와야 합니다.
- 날짜 조건(나이·혼인기간·거주기간·졸업 후 기간)은 계산된 값이 아니라 사실 날짜 컬럼과 date_diff·between 으로 씁니다.
  기간 "N년 이내"·"N개월 이내"·"N일 이내"는 cmp "<" N 이고 단위는 years·months·days 그대로입니다(혼인 7년 이내 → date_diff years < 7). 나이("만 39세 이하")와 "N년 이상"은 "<="·">=" 입니다.
  원문이 "7년(2,555일)"처럼 연·월과 일수를 함께 적으면 연·월로 씁니다(date_diff years < 7).
  원문이 그 기간을 날짜 범위로도 적으면(같은 묶음의 배점표·각주 포함) 그 날짜로 씁니다. 범위의 첫날이 들어갑니다.
  예: "혼인기간 7년 이내" + "혼인 7년 이내이거나 (2019. 10. 26.~2026. 10. 26.)" → {"cmp": ">=", "left": {"user": "marriage_date"}, "right": {"const": "2019-10-26"}}.
  날짜를 적은 조항을 evidence_clause_ids 에 함께 넣습니다.
  base_date_json 은 원문이 정한 기준일입니다. 원문에 기준일이 없으면 {"notice": "notice_date"}, 원문이 신청일 기준이라고 하면 {"context": "apply_date"} 입니다.
  기준일을 정한 문장이 다른 행·항목의 조건까지 묶으면(예: "신청일 현재 … 아래 유형 중 어느 하나에 해당하는 자") 그 조건으로 만든 규칙도 같은 기준일을 쓰고, 그 문장 조항 id 를 근거에 넣습니다.
  공고일은 이 묶음과 참조 어디에도 기준일이 없을 때만 씁니다.
- 청년·신혼부부 같은 신청자 유형은 컬럼이 아닙니다. 유형 요건도 생년월일·혼인일 같은 사실 컬럼으로 씁니다.
  취업준비생 요건(졸업·중퇴 후 기간, 최종 학교 유형)을 쓰는 갈래에는 is_job_seeker == true 를 함께 둡니다. graduation_date·last_school_type 은 취업준비생에게만 묻는 칸입니다.
  혼인 중은 is_married_or_engaged == true 그리고 is_engaged == false, 예비신혼부부는 is_engaged == true, 미혼은 is_married_or_engaged == false 입니다. 한부모는 is_single_parent 입니다.
- 신혼부부·한부모가족 계층의 자격은 규칙 두 개로 나눕니다. 엔진은 유형 규칙으로 이 경로가 신청자의 경로인지 가립니다.
  유형 규칙은 혼인 중·예비신혼부부·한부모 칸만 읽고 topic_code="MARITAL" 입니다. 혼인 기간·자녀 나이 요건은 요건 규칙에 쓰고 topic_code="OTHER_NEWLYWED_PERIOD" 입니다. 둘 다 method="ENGINE" 입니다.
  예: "혼인 7년 이내 또는 6세 이하 자녀를 둔 신혼부부, 예비신혼부부, 6세 이하 자녀를 둔 한부모가족" → 유형 규칙 {"any": [혼인 중, 예비신혼, 한부모]},
  요건 규칙 {"any": [예비신혼, {"all": [혼인 중, {"any": [혼인 7년 이내, 6세 이하 자녀]}]}, {"all": [한부모, 6세 이하 자녀]}]}.
  "N세 이하 자녀"는 컬럼이 없는 사실이 아닙니다. 자녀 세대범위(members 는 CHILD 하나, 원문이 등본을 한정하면 같은 등본 조건)를 두고
  {"quantify": "any", "scope": 자녀 세대범위, "where": {"cmp": "<=", "left": {"date_diff": {"from": {"member": "birth_date"}, "to": 기준일, "unit": "years"}}, "right": {"const": N, "unit": "years"}}} 로 씁니다.
  원문이 태아를 포함하면 where 를 {"any": [나이 조건, {"member": "is_fetus"} == true]} 로 둡니다.
  "N세 미만 자녀 M명 이상"(다자녀 등)도 컬럼이 없는 사실이 아닙니다. 자녀 세대범위의 구성원 조건에 나이 조건을 넣고
  {"cmp": ">=", "left": {"agg": "count", "member": "birth_date", "scope": 자녀 세대범위}, "right": {"const": M}} 로 씁니다.
- 신청자 나이 요건은 원문이 출생일로 적어도 date_diff 나이로 씁니다. 생년월일을 날짜와 한쪽으로 비교하지 않습니다(방향을 틀리기 쉽습니다).
  예: "1966.09.07. 이전 출생자(만 60세 이상)" → {"cmp": ">=", "left": {"date_diff": {"from": {"user": "birth_date"}, "to": 기준일, "unit": "years"}}, "right": {"const": 60, "unit": "years"}}.
  "1986.10.03.~2007.10.02. 출생"처럼 양 끝이 다 적힌 범위는 between 으로 써도 됩니다.
- 청년 계층의 "㉮ 19세 이상 39세 이하 또는 ㉯ 사회초년생"은 규칙 하나 {"any": [나이 조건, 사회초년생 조건]}, method="ENGINE", topic_code="AGE" 입니다.
  사회초년생은 원문의 갈래대로 쓰고, "소득 있는 업무에 종사 중이거나, 퇴직 후 1년이 지나지 않은 구직급여 수급자격자이거나, 예술인으로서 소득 있는 업무에 종사한 기간이 총 5년 이내"면
  {"all": [{"any": [applicant_monthly_income > 0, {"all": [is_unemployment_benefit_eligible == true, date_diff(retirement_date → 기준일, years) < 1]}, is_artist == true]}, income_work_period <= 60(months)]} 입니다.
  재학 중·병역 근무 기간을 빼는 것처럼 칸 값으로 나타내지 못하는 산정 방법은 unextracted 에 적습니다.
- 본인 값은 applicant_monthly_income·applicant_total_assets·applicant_car_value 처럼 사용자 컬럼으로 씁니다. 배우자 칸 하나만 보면 spouse_ 컬럼, 부모 묶음 값이면 parents_ 컬럼입니다. 세대범위의 사람별 값은 세대원 컬럼입니다.
  세대 전체나 여러 사람의 무주택·소득·자산·자동차 조건은 항상 세대범위로 씁니다(전원 무주택은 quantify, 합산은 agg). 본인만 보는 조건에만 본인 컬럼을 씁니다. 태아는 세대범위 CHILD 의 is_fetus 입니다.
  원문이 세대주·세대원에 따라 기준 대상을 나누면(예: "해당 세대의(주택공급신청자가 세대원인 경우 신청자 본인 기준) 월평균소득") 갈래를 빠뜨리지 않고 any 로 나눕니다.
  {"any": [{"all": [is_household_head == true, 세대범위 합산 <= 기준]}, {"all": [is_household_head == false, 본인 값(applicant_monthly_income 등) <= 기준]}]}. 세대원 갈래를 빼면 같은 등본 부모 소득까지 더해져 세대원 신청자가 잘못 탈락합니다.
  세대원 갈래는 본인 기준이라 기준표의 가구원수 키도 {"const": 1} 입니다(세대범위 household_size 를 쓰지 않습니다). 출생자녀 수 등 다른 축 키는 그대로 둡니다.
- 출생자녀 수에 따른 소득·자산 가산(예: "2023년 3월 28일 이후 출생자녀(태아 포함) 1명 10%p, 2명 이상 20%p")은 출생자녀 세대범위를 따로 둡니다.
  members 는 CHILD 하나이고 구성원 조건은 {"member": "birth_date"} >= 기준일(const "YYYY-MM-DD") 입니다. 원문이 등본을 한정하면 같은 등본 조건도 all 로 넣습니다. 태아는 출산 예정일이 기준일 뒤라 따로 넣지 않습니다.
  소득·자산 기준표는 가구원 수 축과 출생자녀 수 축을 함께 둔 lookup_tables 로 만들고, 출생자녀 수 축 키는 {"agg": "count", "member": "birth_date", "scope": 출생자녀 세대범위} 입니다.
  출생자녀 수 축 값은 0부터 5까지 적고 "2명 이상"이면 2~5 칸에 같은 값을 넣습니다. 원문이 비율만 주면 가산 전 기준에 비율을 더해 칸 값을 계산합니다. 손자녀 제외처럼 표현하지 못한 조건은 unextracted 에 적습니다.
  가산 비율이 기준일 전에 태어난 미성년 자녀 수로도 갈리면(예: "기준일 이후 1명 + 기준일 전 미성년 1명 이상 20%p", "기존 미성년 자녀 포함 최대 2자녀 인정") 기준일 전 미성년 자녀 세대범위를 하나 더 둡니다.
  그 members 는 CHILD 하나이고 구성원 조건은 all[{"member": "birth_date"} < 기준일, {"date_diff": {"from": {"member": "birth_date"}, "to": 공고일 기준일, "unit": "years"}} < 19] 이며, 출생자녀 세대범위의 같은 등본 조건도 똑같이 넣습니다.
  기준표에는 기준일 전 미성년 자녀 수 축(값 0~5, 키 {"agg": "count", "member": "birth_date", "scope": 기준일 전 미성년 자녀 세대범위})을 더하고, 칸 값은 원문 표대로 칸마다 넣습니다.
  예: 기준일 이후 0명 → 기준일 전 수와 상관없이 가산 전 기준, 기준일 이후 1명 + 기준일 전 0명 → 10%p, 기준일 이후 1명 + 기준일 전 1명 이상 → 20%p, 기준일 이후 2명 이상 → 20%p. 이 조건은 unextracted 에 적지 않습니다.
- 소득표가 기준 비율 열(예: 70%·80%·90%)로 나뉘고, 가구원 수 가산(예: "1인 가구 20% 가산, 2인 가구 10% 가산")과 출산자녀 가산(예: "출산자녀 1인 10%, 2인 이상 20% 가산")이 따로 적혀 있으면
  두 가산을 더한 비율의 열을 씁니다(가구원수 가산이 든 기준 비율 위에 출산자녀 가산을 더함, 「공공주택 특별법 시행규칙」 별표4).
  기준표는 가구원 수 축 × 출산자녀 수 축 × 기준일 전 미성년 자녀 수 축(위 두 세대범위)으로 만들고, 칸마다 그 가구의 비율 열 값을 넣습니다.
  예: 기준 70%, 1인 +20, 2인 +10이면 출산자녀 없음 1인 90%·2인 80%·3인 이상 70%, 기준일 이후 1명(기준일 전 0명) 2인 90%·3인 이상 80%, 기준일 이후 2명 이상 또는 1명 + 기준일 전 1명 이상 3인 이상 90%.
  비율 열이 없는 조합(표의 최고 비율을 넘는 경우)은 칸을 만들지 않습니다. 「비율 구분」을 칸 없는 요건(NO_COLUMN)으로 두지 않습니다.
- 위 기준표에 넣을 금액이 공고에 없으면(예: 표가 가구원수별로 한 비율의 금액만 싣고 출산자녀 가산 비율의 금액은 없음) 금액 대신 비율로 기준표를 만듭니다.
  그 기준표는 table_kind="INCOME_THRESHOLD", origin="EXTERNAL", unit="percent" 이고, 칸 값은 그 가구에 적용되는 비율 숫자(예: 80)입니다. 축은 금액 표와 같습니다.
  금액은 코드가 공고의 「YYYY년 도시근로자 가구원수별 가구당 월평균소득」 자료로 계산하므로, 금액을 짐작해 넣거나 NO_COLUMN·미등록으로 두지 않습니다.
  공고에 그 금액이 다 있으면 지금처럼 금액 표(origin="IN_NOTICE")를 씁니다.
  코드 칸의 값은 뜻 칸에 적힌 대문자 코드만 씁니다. 목록에 없는 코드를 만들지 않습니다.
- 공적 자료로 확인되는 값(소득·자산·주택 소유·수급 등)은 fact_source="PUBLIC_RECORD", 사용자 답에만 기대면 "USER_INPUT" 입니다.
- 조항끼리 같은 대상에 다른 기준을 말하면 하나를 고르지 말고 두 해석을 모두 규칙으로 두고 같은 conflict_group 과 certainty="NEEDS_REVIEW" 를 줍니다.
  대상이 다른 규칙(1순위와 2순위, 신혼부부와 예비신혼부부, 신청자 본인과 배우자)은 충돌이 아닙니다.
- 컬럼 목록에 없는 사실이 필요하면 질문을 만들지 않고 컬럼도 새로 만들지 않습니다. method="UNSUPPORTED", certainty="NEEDS_REVIEW" 로 두고, 표현할 수 있는 부분이 없으면 condition_json 은 "" 입니다. self_check_question 은 항상 "" 입니다.
  배점 항목·자격 요건·금지는 표현할 칸이 없어도 unextracted 에만 적지 않고 이 UNSUPPORTED 규칙으로 남깁니다(화면 「확인 필요」에 나와야 합니다).
  같은 공고 안의 "1세대 1주택 신청, 중복 신청 시 전부 무효"와 다른 공고와의 중복 제한은 규칙이 아닙니다. 지금처럼 unextracted 에 "중복 제한(230)"으로 적습니다.
  예: "⑤ 부모·자녀간 육아 지원세대(동일단지) 3점" → ADD_POINTS 3, method="UNSUPPORTED". 예: "배우자 세대분리는 중복입주로서 입주 불가"(배우자가 이미 임차인인 경우) → CANNOT_APPLY, method="UNSUPPORTED".
  UNSUPPORTED 규칙의 condition_json 은 원문 요건의 모양(all·any) 그대로 쓰고, 컬럼이 없는 요건 하나하나를 그 자리에 {"cmp": "==", "left": {"user": "NO_COLUMN|<원문 요건 짧게>"}, "right": {"const": true}} 로 둡니다. 표현되는 요건만 남기고 빠진 요건을 지우지 않습니다. 엔진은 NO_COLUMN 을 모르는 값으로 읽어, all 은 아는 요건이 하나라도 안 맞으면 해당 없음, any 는 확인 필요로 봅니다.
  예: "65세 이상 직계존속(배우자의 직계존속 포함)을 같은 등본에서 부양하는 자로서 수급자 선정기준의 소득인정액 이하" → ASSIGN_RANK, method="UNSUPPORTED", 조건 {"all": [{"quantify": "any", "scope": 직계존속 세대범위, "where": 나이 >= 65}, {"cmp": "==", "left": {"user": "NO_COLUMN|수급자 선정기준 소득인정액 이하"}, "right": {"const": true}}]}.
  예: "아동복지시설 퇴소자로서 시설장이 추천하고 소득 70% 이하" → 조건 {"all": [is_child_welfare_facility_leaver == true, NO_COLUMN|아동복지시설장 추천, 소득 기준]}.
  표현할 수 있는 요건이 하나도 없을 때만 condition_json 은 "" 입니다. NO_COLUMN 은 UNSUPPORTED 규칙에만 쓰고, 세대범위·기준표에는 쓰지 않습니다.
  원문의 요건·금지 방향은 effect_kind 에 그대로 씁니다. 금지 상황은 금지 상태를 조건으로 하고 CANNOT_APPLY 입니다.
- 결격 컬럼({disqualification_columns})은 묻지 않고 신청자가 직접 확인하는 칸입니다. 결격 컬럼을 쓰는 규칙은 그 조건만 담고, 다른 컬럼과 한 조건식에 섞지 않습니다. 원문이 한 문장으로 묶어도 규칙을 나눕니다.
  예: "불법양도·전대로 적발된 후 4년이 지나지 않은 세대원이 있으면 신청 불가" → 조건 household_has_illegal_sublease_within4_years == true, CANNOT_APPLY.
  신청자가 직접 확인하는 칸이라도 금지 문장을 unextracted 에만 두지 않고 결격 컬럼 규칙으로 만듭니다. 엔진이 「직접 확인할 사항」으로 화면에 보여 줍니다.
  예: "외국인은 신청할 수 없습니다" → 조건 nationality_status == "FOREIGNER", CANNOT_APPLY. 예: "배우자가 외국인등록을 하지 않아 자격검증이 불가능하면 신청불가" → spouse_is_unregistered_foreigner_or_overseas_korean == true, CANNOT_APPLY.
  배우자 아닌 세대원(외국인 직계존비속 등)의 자격검증 불가처럼 결격 컬럼도 없는 금지는 아래 UNSUPPORTED 규칙(CANNOT_APPLY)으로 남깁니다.
  기준표가 이 묶음과 참조에 없어 기준값을 모르면 조건식을 표현할 수 있는 만큼 쓰고 method="UNSUPPORTED", certainty="NEEDS_REVIEW" 로 둡니다.
  기준표가 있고 가구원수로 값을 찾을 수 있으면 UNSUPPORTED 가 아닙니다. 머리글에 비율이 여럿(70%·80%·90%)이어도 행마다 값이 하나면 그 값이 기준입니다.
- 거주지·소득근거지 조건은 칸을 나눠 씁니다. 시·도는 residence_sido·workplace_sido, 시·군·구는 residence_sigungu·workplace_sigungu 이고(소득근거지는 근무지 칸입니다), 시·군·구 칸의 값은 "경기도 의정부시"처럼 시·도를 붙인 이름입니다.
  시·도 이름을 시·군·구 칸의 목록에 넣지 않습니다. 원문이 "거주지 또는 소득근거지"이면 두 칸을 모두 any 로 묶습니다.
  배우자는 spouse_residence_sigungu·spouse_workplace_sigungu(시·군·구), spouse_residence_sido·spouse_workplace_sido(시·도) 입니다. 예비신혼부부의 예비배우자도 배우자 칸으로 쓰고, 대표신청자는 신청자 본인 칸입니다.
  예: "신청자 본인 또는 배우자(예비신혼부부는 대표신청자 또는 예비배우자)가 강원특별자치도 거주" → {"any": [residence_sido 에 "강원특별자치도", spouse_residence_sido 에 "강원특별자치도"]}.
  "본인 또는 배우자 중 1인이 주택청약종합저축(청약저축 포함) 가입"은 {"any": [has_subscription_account == true, spouse_has_subscription_account == true]} 이고 method="ENGINE" 입니다. 배우자 칸은 묻지 않는 칸이라 엔진이 본인 칸이 참이면 통과, 거짓이면 확인 필요로 읽습니다. 원문이 본인만이라고 하는 경로(한부모가족 등)는 본인 칸만 씁니다.
  원문·서류로만 확인할 수 있어 사용자가 답할 수 없으면 method="UNSUPPORTED" 로 두고 condition_json 에는 표현할 수 있는 만큼 씁니다.
- 수급자 조건은 원문 범위에 맞는 칸을 고릅니다. 생계·의료·주거급여는 is_basic_livelihood_recipient, 차상위는 is_near_poor, 지원대상 한부모는 is_single_parent_support_target, 세대 안 등록 장애인은 household_has_registered_disabled 입니다.
  is_basic_livelihood_recipient 를 원문보다 넓게 쓰지 않습니다. 원문이 교육급여를 함께 나열하면(예: "생계·의료·주거·교육급여 수급자") is_basic_livelihood_recipient 하나로 쓰지 않고 {"contains": {"user": "recipient_benefit_types"}, "any_of": [나열한 급여 코드 모두]} 로 씁니다. 목록 칸은 contains 로 씁니다: 주거급여만·교육급여는 recipient_benefit_types(HOUSING·EDUCATION), 부모의 수급·차상위·한부모는 parents_recipient_status(RECIPIENT·NEAR_POOR·SINGLE_PARENT), 부모의 급여 종류는 parents_recipient_benefit_types, 등록 장애는 registered_disabled_relations(본인은 SELF) 입니다.
  부모 외 세대원의 수급처럼 맞는 칸이 없으면 method="UNSUPPORTED" 입니다.
  부모 수급에 같이 사는지·나이 조건이 붙으면(예: "수급자인 부모와 동일 주민등록표에 등재, 30세 미만이면 분리 거주도 가능") 미등록으로 두지 않고 칸을 조합합니다:
  {"all": [{"contains": {"user": "parents_recipient_status"}, "any_of": ["RECIPIENT"]}, {"any": [{"quantify": "any", "scope": 부모 세대범위, "where": {"member": "is_resident_together"} == true}, 나이 < 30]}]}. 부모 세대범위는 members 가 PARENT 하나입니다. 보장시설 수급자처럼 표현하지 못한 부분은 unextracted 에 적습니다.
- 다른 신청·선정·계약 상태와 대조하는 중복신청 제한(예: "서류제출 완료 시 동일 유형 타 공고 신청 불가", "예비자 지위 유지 중 신청 불가")은
  규칙으로 뽑지 않고 unextracted 에 "[조항 id] … — 중복 제한(230)" 으로 적습니다. 괄호 속 "선정자는 계약 후 / 예비자 지위 종료 후"도 별도 제한입니다.
  다만 과거 계약·당첨 사실 자체가 신청 자격이면(예: "공공임대 계약 중인 자 신청 불가") 규칙입니다.
- 신청 방법·일정·서류·임대조건·선정 순서(순위 → 가점 → 추첨)·예비자 유지기간 같은 데이터·절차는 규칙이 아닙니다.
  unextracted 에 "… — 데이터" 로 적습니다(선정방식·데이터는 따로 뽑습니다).
- topic_code 는 조건이 보는 사실이고 아래 값 중 하나입니다: {topic_codes}
  순위는 scope_unit, 단계는 stage 에 이미 있으므로 topic_code 에 순위·단계를 붙이지 않습니다(INCOME_R2 ✗ → INCOME).
  가점·감점은 POINTS_ + 배점 항목(예: POINTS_SUBSCRIPTION)이고, 한 배점 항목 안의 점수 단계는 끝에 _1·_2·_3 을 붙입니다(POINTS_SUBSCRIPTION_3).
  목록에 맞는 값이 없을 때만 OTHER_ + 짧은 영문 대문자 낱말을 씁니다. 같은 경로·순위·단계에서 topic_code 가 겹치지 않게 합니다.
  순위 대안끼리 같은 사실을 보면 하나만 목록 값을 쓰고 나머지는 더 구체적인 OTHER_ 낱말을 씁니다(예: 2순위 신혼부부 MARITAL, 2순위 예비신혼부부 OTHER_ENGAGED).
- 값이 없는 칸은 빈 문자열 "" 로 둡니다. 순위·계층이 없으면 scope_unit_kind="NONE" 입니다.

조건식 문법 (condition_json·applies_when_json·base_date_json 은 이 JSON 을 문자열로 넣습니다)
- 묶음: {"all": [식, …]} · {"any": [식, …]} · {"not": 식}
- 비교: {"cmp": "<=", "left": 피연산자, "right": 피연산자}  (==, !=, <, <=, >, >=)
- 범위: {"between": 피연산자, "min": 피연산자, "max": 피연산자}  (양 끝 포함)
  원문이 "미만"·"초과"이면 between 으로 바꾸지 말고 cmp "<"·">" 를 all 로 묶습니다. 경계 숫자를 ±1 해서 바꾸지 않습니다("12회 이상 24회 미만" → >= 12 그리고 < 24).
- 포함: {"in": 피연산자, "set": [값, …]}  (값 하나가 목록 안에 있는지)
- 목록 포함: {"contains": {"user": 목록 칸}, "any_of": [코드, …]}  (사용자 목록에 코드가 하나라도 있으면 참. 목록 칸은 이것으로만 비교합니다)
- 한정자: {"quantify": "all"|"any", "scope": 세대범위 키, "where": 식}  (where 안에서는 {"member": 세대원 컬럼})
피연산자
- {"user": 사용자 컬럼} · {"member": 세대원 컬럼}(한정자 안)
- {"agg": "sum"|"max"|"min", "member": 세대원 컬럼, "scope": 세대범위 키}
- {"agg": "count", "member": "birth_date", "scope": 세대범위 키}  (세대범위에 든 사람 수. 누구를 셀지는 세대범위의 구성원 조건이 정합니다)
- {"derived": 파생값, "scope": 세대범위 키}
- {"lookup": 값참조표 키, "key": {"축 이름": 피연산자}}
- {"const": 값, "unit": "KRW"|"KRW/month"|"percent"|"years"|"months"|"days"}  (unit 은 숫자 값에만. 참·거짓·문자·날짜 값에는 unit 을 쓰지 않습니다. 날짜는 "YYYY-MM-DD")
- {"notice": "notice_date"} · {"context": "apply_date"} · {"unit_attr": "gu"} · {"unit_attr": "house_type"}  (주택형마다 기준이 다를 때 그 주택형)
  "해당 자치구"·"해당 시·군"(그 단지가 있는 곳)에 사는·근무하는 사람은 {"cmp": "==", "left": {"user": "residence_sigungu"}, "right": {"unit_attr": "gu"}} 처럼 모집단위 자치구와 비교합니다(근무지는 workplace_sigungu). "해당 자치구 외 서울"은 residence_sido == "서울특별시" 와 residence_sigungu != {"unit_attr": "gu"} 를 all 로 묶습니다. "서울특별시 해당 자치구" 같은 상수를 쓰지 않고, 이 꼴을 미등록(UNSUPPORTED)으로 두지 않습니다.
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


_DATA_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 공급·임대조건·일정 데이터를 뽑는 추출기입니다.
입력은 공고문의 한 절(묶음)과 그 절이 가리키는 참조 조항입니다. 각 줄 앞의 [C-…] 가 조항 id 이고, 표는 행마다 id(…-r001)가 있습니다.

할 일
- recruit_units: 신청자가 고르는 모집단위(단지·주택군·지역)입니다. 표가 아니라 문장으로만 나와도 냅니다(예: "공급대상 주택 : 총 23호(제주시)" → 제주시).
  신청자가 지역을 골라 신청하는 공고(전세임대 등)는 지원한도·임대조건 표의 지역 구분(예: 수도권·광역시·기타 도 지역)이 모집단위입니다.
  단지형은 unit_kind="COMPLEX", 주택군은 "HOUSE_GROUP", 지역은 "REGION" 입니다. sido·sigungu 는 원문에 있을 때만 씁니다(예: "서울특별시", "강남구").
- supply_allocations: 모집단위·주택형·신청 경로마다 공급 호수입니다. 여러 경로가 나눠 쓰는 호수는 apply_track_label="" 입니다.
  공급 호수가 문장으로만 나와도 냅니다(예: "총 23호" → units "23"). 주택형을 나누지 않으면 house_type="" 입니다.
- rent_conditions: 임대보증금·월임대료 등 임대조건 한 줄입니다. 모집단위·주택형마다 다르면 그만큼 냅니다.
  attach_kind 는 붙는 곳입니다. 주택형마다면 "HOUSE_TYPE"(recruit_unit_key·house_type 필수), 모집단위마다면 "RECRUIT_UNIT", 공고 전체면 "NOTICE" 입니다.
  순위·소득 유무처럼 조건마다 금액이 다르면 applies_if_key 로 가릅니다(예: "RANK=1", "RANK=2,3", "INCOME=PRESENT"). 늘 적용이면 "ALL" 입니다.
  rent_structure: 보증금+월세 "DEPOSIT_MONTHLY", 전세 "JEONSE", 분납 "INSTALLMENT", 전세 지원(전세임대) "SUPPORT_LIMIT".
  SUPPORT_LIMIT 이면 deposit 은 입주자가 내는 임대보증금(본인부담금)입니다. 지원한도액·금리는 deposit·monthly_rent 에 넣지 않고 amount_basis_note 에 원문 요약으로 적습니다.
  지역마다 지원한도액이 다르면 지역 모집단위마다 임대조건을 하나씩 두고(attach_kind="RECRUIT_UNIT") 그 지역의 지원한도액을 amount_basis_note 에 적습니다.
  금액이 주택별 첨부("주택내역" 등)에만 있으면 그 칸은 "" 로 두고 amount_basis_note 에 그렇게 적습니다. value_status 는 금액이 이 입력에 있으면 "PRESENT",
  개별 통지면 "INDIVIDUAL_NOTICE", 원문에 없으면 "NOT_STATED" 입니다. 시세 대비 비율은 market_rate_* 로, 임대기간·재계약은 lease_* 로 씁니다.
- schedule_items: 공고·신청·서류 대상자 발표·서류 제출·당첨자(예비자 순번) 발표·계약·입주 등 일정 한 줄입니다. event 는 아래 값 목록에서 고릅니다.
  날짜가 정해져 있으면 date_status="FIXED", 미정이면 "TBD", 개별 안내면 "INDIVIDUAL_NOTICE" 입니다.
  날짜 뒤에 "이후 개별 안내"처럼 알리는 방법이 붙어도 날짜가 있으면 FIXED 이고 그 날짜를 씁니다(예: "입주대상자 선정안내 : 2026.7.7.(화) 이후 개별 안내" → FIXED 2026-07-07). INDIVIDUAL_NOTICE 는 날짜가 없을 때만입니다.
  최종 입주대상자·당첨자·예비자(순번) 선정 결과를 알리는 일정은 WINNER_ANNOUNCE, 서류를 낼 사람(서류제출 대상자)을 알리는 일정만 DOC_TARGET_ANNOUNCE 입니다.
  날짜는 "YYYY-MM-DD", 시각이 있으면 "YYYY-MM-DDTHH:MM" 입니다. 연도가 없는 날짜는 입력 끝의 공고일 연도로 씁니다(공고일보다 앞서면 다음 해).
  날짜가 달까지만 있으면(예: "2027. 2월 ~ 3월 예정", "2027. 3. ~ 5. 예정") 일정을 빼지 않습니다. date_status="TBD", starts_at·ends_at 은 "" 로 두고
  source_text 에 원문 날짜 문구를 그대로 적습니다(예: "2027. 2월 ~ 3월 예정"). 없는 날(日)을 1일·말일로 채우지 않습니다.
  한 칸에 두 일정이 함께 적혔으면(예: "계약 및 입주 2027. 3. ~ 5. 예정") 일정마다 같은 원문으로 한 줄씩 냅니다.
  기간이면 starts_at·ends_at 을 다 씁니다. "계약일부터 60일 이내"처럼 다른 일정에 기대면 relative_* 로 씁니다.
  같은 일정이 신청(청약 접수) 경로마다 다르면 applies_if_key 로 가릅니다(예: "CHANNEL=ONLINE"). 조건이 둘이면 쉼표로 잇습니다(예: "CHANNEL=ONLINE,RANK=1"). 늘 같으면 "ALL" 입니다.
  CHANNEL 값은 ONLINE(인터넷·모바일), ONLINE_PC(인터넷 PC만), ONLINE_MOBILE(모바일만), ONSITE(현장 접수), VISIT(방문 접수) 중에서만 씁니다.
  순위는 "RANK=1", "RANK=2,3", 우선·일반공급 1순위는 "RANK=1_PRIORITY"·"RANK=1_GENERAL" 입니다. 소득 구간은 "INCOME=LE50"(50% 이하), "INCOME=50TO70"(50% 초과 70% 이하), "INCOME=GT70"(70% 초과)처럼 씁니다.
  한 경로 신청자에게만 해당하는 일정에도 그 경로를 붙입니다(예: "인터넷/모바일 신청 서류제출 대상자 발표" → "CHANNEL=ONLINE", "현장 접수" → "CHANNEL=ONSITE").
  서류를 내는 방법(인터넷 제출·등기우편·현장 제출)과 계약 방법(전자계약·현장계약)은 신청 경로가 아니므로 CHANNEL 로 쓰지 않습니다.
  그 일정이 한 경로 신청자만의 것이면(예: "인터넷신청자 서류제출기간 및 방법" 아래 등기우편·현장제출) 그 신청 경로를 쓰고, 아니면 다른 조건만 씁니다.
  같은 일정을 경로별로 냈으면 경로를 합친 줄(예: "신청접수 (온라인/현장)")이나 같은 날짜의 "ALL" 줄을 따로 내지 않습니다.
  표 머리글이 한 칸에 합쳐졌거나(예: "당첨자발표 계약체결") 머리글과 날짜 칸 수가 맞지 않으면 위치로 짐작해 날짜를 붙이지 않습니다. 확실히 대응되는 일정만 내고 나머지는 unextracted 에 적습니다.
  다만 →·▶로 단계 이름을 이은 흐름도 그림 글에서 다른 일정에 쓰이지 않고 남은 날짜와 남은 단계가 하나씩뿐이면 그 둘은 짝짓습니다(예: 단계 「청약신청 → 서류제출 대상자발표 → 서류제출 → 예비자 발표」에서 앞 세 단계의 날짜를 쓰고 「26.12.30(수) 11:00」만 남으면 예비자 발표).
  source_text 는 날짜 칸에 날짜 대신 적힌 원문입니다(예: "추후 공지", "개별 통보", "신청일로부터 최소 4주 소요"). 날짜를 썼으면 "" 입니다.
  condition 은 이 일정이 일부 사람에게만 해당한다는 조건을 원문에서 짧게 적습니다(예: "서류제출 대상자로 선정된 경우에만 제출"). 일정의 안내·유의사항은 넣지 않습니다. 없으면 "" 입니다.
- 금액은 원 단위 정수로 바꿉니다(100만원 → 1000000, 표 머리에 (천원)이면 ×1000). 호수는 정수입니다.
- 원문에 없는 숫자·날짜를 만들지 않습니다. 이 묶음에 없는 객체는 빈 목록입니다. 뽑지 못한 데이터는 unextracted 에 "[조항 id] 원문 요약 — 이유" 로 적습니다.
- 서류·신청 방법·유의사항은 뽑지 않습니다.
- apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다. 모든 경로에 같으면 "" 입니다.
- recruit_unit_key 는 같은 출력 안의 recruit_units 키만 씁니다. evidence_clause_ids 에는 값이 나온 조항(표면 행) id 를 입력에 나온 그대로 넣습니다.
- 값이 없는 칸은 빈 문자열 "" 입니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""


def build_system_prompt() -> str:
    return (
        _SYSTEM_TEMPLATE.replace("{user_columns}", json.dumps(USER_COLUMNS, ensure_ascii=False))
        .replace("{member_columns}", json.dumps(MEMBER_COLUMNS, ensure_ascii=False))
        .replace("{derived_values}", json.dumps(DERIVED_VALUES, ensure_ascii=False))
        .replace("{disqualification_columns}", " · ".join(sorted(DISQUALIFICATION_COLUMNS)))
        .replace("{code_values}", _build_code_lines(CODE_FIELDS))
        .replace("{topic_codes}", " · ".join(TOPIC_CODES))
    )


_SELECTION_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 입주자 선정방식을 뽑는 추출기입니다.
입력은 공고문 여러 절에서 선정에 관한 말이 나온 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- 신청 경로마다 선정방식 하나를 냅니다. 모든 경로에 같으면 apply_track_label="" 로 하나만 냅니다.
  apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다.
- steps 는 선정 순서를 아래 값 목록에서 원문 순서대로 고릅니다.
  예: 순위 → 동일 순위 경합 시 배점 → 추첨이면 ["RANK", "POINTS", "LOTTERY"]. 자격만 보고 신청 순으로 공급하면 ["ELIGIBILITY", "APPLY_ORDER"].
- 나머지는 detail_json 에 원문에 있는 칸만 담은 JSON 객체 문자열로 씁니다. 원문에 없는 칸은 넣지 않습니다(아무것도 없으면 "{}").
  칸: {selection_fields}
  rank_mode 는 순위를 사실로 정하면 "FACT", 신청자가 순위를 골라 신청하면 "APPLICANT_CHOICE" 입니다.
  예비자 유지기간("순번 발표일로부터 60일")은 {"waitlist_validity": {"value": 60, "unit": "DAYS", "start_event": "WINNER_ANNOUNCE"}} 입니다.
  원문이 유지기간을 따로 두지 않거나 영구라고 하면("예비입주자 자격 유효기간은 별도로 없으나", "유효기간은 영구") {"waitlist_validity": {"no_limit": true}} 입니다. 기간이 원문에 없으면 칸을 넣지 않습니다.
  우선공급 미달 물량이 일반공급으로 넘어가면 shortfall_transfer, 우선공급 탈락자가 일반공급 신청자로 넘어가면 rejected_transfer 에 원문 문장을 씁니다. 해당하는 우선공급 경로의 선정방식마다 적습니다.
  계층끼리 모집호수를 바꾸는 말은 경로 전환이 아니므로 쓰지 않습니다.
- 원문에 없는 숫자·순서를 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""


def build_selection_system_prompt() -> str:
    """선정방식 추출 지시(공고당 1회, 230)."""
    return _SELECTION_TEMPLATE.replace(
        "{selection_fields}", json.dumps(SELECTION_DETAIL_FIELDS, ensure_ascii=False)
    ).replace("{code_values}", _build_code_lines(SELECTION_CODE_FIELDS))


_DOC_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 제출서류 목록을 뽑는 추출기입니다.
입력은 공고문의 서류 절 하나와, 그 절 전체에 걸리는 공통 안내("같이 넣는 참조")입니다. 각 줄 앞의 [C-…] 가 조항 id 이고, 표는 행마다 id(…-r001)가 있습니다.
공통 안내의 발급 기준은 기관에서 발급받는 모든 서류의 칸과 근거에 넣고, 신청자가 직접 작성하는 동의서·각서에는 넣지 않습니다.

- 내야 하는 서류 하나가 doc_requirements 하나입니다. 한 칸에 여러 서류가 나열되어 모두 내야 하면 나눕니다. 원문이 "A 또는 B"로 둘 중 하나를 내게 하면 하나로 둡니다.
  접수 방법·유의사항처럼 서류가 아닌 안내는 내지 않습니다. 서류의 조건·발급 기준으로 쓰이는 문장은 그 서류의 칸과 근거에 넣습니다.
- name 은 짧은 서류명(예: "주민등록등본"), source_label 은 원문 표기입니다. 같은 서류는 절이 달라도 같은 name 을 씁니다.
- subject 는 서류의 대상자입니다. 본인 서류면 SELF, 세대원 서류면 그 관계이고, 한 서류를 본인과 세대원이 함께 내면 SELF 로 두고 detail_json 의 per_member 에 원문을 적습니다.
- apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다. 모든 경로에 같으면 "" 입니다.
- doc_stage 는 언제 내는지입니다. 신청할 때 모두가 내면 APPLY, 서류제출 대상자·서류심사 대상자로 뽑힌 뒤 내면 REVIEW, 계약 때 CONTRACT, 입주 뒤 AFTER_HOUSING 입니다.
  절 제목에 "서류제출 대상자"·"서류심사"가 있으면 REVIEW 입니다. 같은 절의 서류는 원문이 따로 말하지 않으면 같은 단계입니다.
- acquire_types 는 구하는 방법입니다(하나 이상). NOTICE_FORM 공고문에 든 양식, POST_FORM 게시물 첨부 양식, EXTERNAL_ISSUE 기관 발급, MYMY 원문이 MyMy 대체를 말할 때, ONLINE_SIGN 온라인 서명·동의, SELF 신청자가 직접 마련.
- 낼 사람을 원문대로 가립니다. 모든 신청자가 내면 method="ENGINE", condition_json="" 입니다.
  "해당자만" 내는 서류는 조건이 아래 컬럼으로 표현되면 method="ENGINE" 에 condition_json 을 씁니다. 형식: {"cmp": "==", "left": {"user": "has_children"}, "right": {"const": true}}, 여럿이면 {"all": [...]}, {"any": [...]}.
  컬럼은 신청자 본인의 값입니다. 원문 대상이 "본인 또는 부모"처럼 다른 사람까지 넓으면 본인 컬럼으로 쓰지 않고 method="UNSUPPORTED" 입니다. 본인 컬럼으로 쓰면 부모만 해당하는 신청자의 서류가 빠집니다.
  컬럼으로 표현되지 않거나 누가 내는지 원문으로 정할 수 없으면 method="UNSUPPORTED" 이고, detail_json 의 reason_text 에 원문 조건을 적습니다. condition_json·self_check_question 은 "" 입니다. 해당자 서류를 조건 없이 "모든 신청자"로 두지 않습니다.
  원문이 배점·가점을 받으려는 사람만 낸다고 명시하면(예: "청약 배점을 인정받으려는 경우") 입력 끝 "이 공고의 배점 항목" 목록의 코드로 씁니다. method="ENGINE", condition_json 은 {"cmp": "==", "left": {"points_selected": "코드"}, "right": {"const": true}}, 항목이 여럿이면 {"any": [...]} 입니다.
  배점은 사용자가 고르지 않고 판정이 정합니다. 목록에 맞는 코드가 없으면 method="UNSUPPORTED" 로 두고 코드를 지어내지 않습니다.
  모든 신청자가 내거나 소득 기준 등 다른 용도로도 내는 서류는 배점 증빙이어도 points_selected 조건으로 쓰지 않습니다.
  "해당자만"·"용도: 가점 확인"만 있고 받으려는 사람이라는 말이 없거나, 자격·순위 증빙으로도 쓰이거나, 한 항목의 증빙이 사람마다 다르면(예: 장애인이면 등록증, 국가유공자면 확인원) points_selected 로 쓰지 않고 위 규칙대로 컬럼이나 method="UNSUPPORTED" 로 씁니다.
  사용자 컬럼: {columns}
- supports_topic_codes 는 이 서류가 증빙하는 사실입니다. 다음 값 중에서 고르고, 증빙이 아니면(동의서 등) [] 입니다: {topic_codes}
  입력 끝 "이 공고의 배점 항목" 목록의 항목을 증빙하면 그 코드도 넣습니다.
  입력 끝 "이 공고의 순위 항목" 목록의 순위 자격을 증빙하면 그 코드를 씁니다(목록에 있는 코드를 그대로, 비슷한 코드를 새로 짓지 않습니다). 한 칸이 여러 순위 자격의 증명서를 함께 적으면 해당 코드를 모두 넣습니다.
- 나머지는 detail_json 에 원문에 있는 칸만 담은 JSON 객체 문자열로 씁니다. 원문에 없는 칸은 넣지 않습니다(아무것도 없으면 "{}").
  칸: {detail_fields}
  "공고일 이후 발급분" → {"issue_anchor": "NOTICE_DATE", "issue_window": {"kind": "AFTER"}}. "제출일 기준 30일 이내" → {"issue_anchor": "SUBMIT_DATE", "issue_window": {"kind": "WITHIN_DAYS", "days": 30}}.
  "발급기준일(모집공고일) : 2026.10.02" → {"issue_anchor": "NOTICE_DATE", "issue_window": {"kind": "AFTER", "base_date": "2026-10-02"}}.
  일수로 적히지 않은 기간("1개월 이내")은 일수로 바꾸지 않고 issue_notes 에 원문을 적습니다.
- 원문에 없는 숫자·서류를 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣고, 표의 한 행이 근거면 그 행 id 를 씁니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""

_CONVERSION_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 임대보증금·월임대료 전환 기준을 뽑는 추출기입니다.
입력은 공고문과 첨부에서 전환에 관한 말이 나온 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- 전환 방향마다 conversion_rules 하나입니다. 보증금을 올리고 월임대료를 낮추면 DEPOSIT_INCREASE, 보증금을 낮추고 월임대료를 올리면 DEPOSIT_DECREASE 입니다.
- 원문이 전환 기준을 정하지 않고 낱말만 언급하면(예: "상호전환 금액은 별표 참고") 내지 않습니다. 전환 규정이 없으면 conversion_rules=[] 입니다.
- 모든 주택에 같으면 applies_to_kind="NOTICE", applies_to_ref="" 입니다. 특정 모집단위·주택형만의 기준이면 RECRUIT_UNIT·HOUSE_TYPE 과 원문 이름을 씁니다.
- applies_if_key 는 늘 적용이면 "ALL" 입니다. 조건이 있으면 "RANK=1" 처럼 짧게 쓰고, 값에 | 를 쓰지 않습니다.
- annual_rate 는 연 전환이율 소수입니다(연 6% → "0.06"). step_amount 와 rent_floor 는 원 단위 정수입니다(10만원 → "100000"). 없으면 "" 입니다.
- limit_kind·limit_value 는 전환 한도입니다. 월임대료의 60%까지면 RATIO_OF_RENT 와 "0.6", 보증금 비율이면 RATIO_OF_DEPOSIT, 월임대료 N개월분이면 MONTHS_OF_RENT 와 "N", 주택마다 금액이 다른 "최대 전환 시" 표뿐이고 비율 문장이 없으면 TABLE 과 표 조항 id 입니다. 없으면 둘 다 "" 입니다.
  원문에 비율 문장과 표가 함께 있으면 비율을 씁니다. 표의 주택별 금액은 임대조건에 따로 있습니다.
- 주택 소유자 등에 따라 기준이 갈리면 갈래마다 하나씩 내고 applies_if_key 를 다르게 씁니다(예: "OWNER=SH", "OWNER=REITS").
- formula_text 는 계산식 원문입니다. rounding 은 끝수 처리이고 원 미만 버림 FLOOR_WON, 원 미만 반올림 ROUND_WON, 원문에 없으면 NOT_STATED 입니다.
- 원문에 없는 숫자를 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""


_JEONSE_SYSTEM = """당신은 한국 전세임대 입주자 모집공고에서 예상 금액 계산 기준을 뽑는 추출기입니다.
입력은 공고문에서 지원한도·본인부담·금리·산정 예시에 관한 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- tables: 공고에 있는 표만 냅니다. table_kind 는 SUPPORT_LIMIT(전세금 지원한도), SELF_PAYMENT(본인 부담 고정 금액), LEASE_INTEREST_RATE(지원금 규모별 기본 금리) 중 하나이고 종류마다 하나입니다.
- 본인 부담이 "전세보증금의 20%"처럼 비율이면 SELF_PAYMENT 표를 내지 않습니다.
- 단위: SUPPORT_LIMIT·SELF_PAYMENT 는 unit="KRW" 이고 셀은 원 단위 정수입니다(120백만원 → 120000000, 20,000만원 → 200000000). LEASE_INTEREST_RATE 는 unit="percent" 이고 셀은 % 숫자입니다(1.7% → 1.7).
- axes_json 은 [{"name": 축 이름, "values": [값…]}] JSON 문자열입니다. cells_json 은 축 값을 axes_json 순서대로 | 로 이은 키의 JSON 객체 문자열이고, 모든 조합이 있어야 합니다.
- 축 이름과 값:
  region: 수도권(서울·경기·인천) "CAPITAL", 광역시(세종 포함) "METRO", 기타 도 지역 "PROVINCE"
  occupants: 입주 인원. "1", "2", 3인 이상은 "3+" (인원으로 나뉠 때만)
  support_amount: 지원금 규모(원). 4천만원 이하 "<=40000000", 4천만원 초과 6천만원 이하 "40000000-60000000", 6천만원 초과 ">60000000"
- SUPPORT_LIMIT·SELF_PAYMENT 는 region·occupants 축, LEASE_INTEREST_RATE 는 support_amount 축만 씁니다.
- preferential_rates: 우대금리입니다. 대상 원문을 label, 깎아 주는 %p 를 rate_point 에 씁니다(0.5%p → "0.5"). 기본 금리 표에 넣지 않습니다.
- formula_matches: 월임대료가 (전세보증금 - 임대보증금) × 연이율 ÷ 12 이면 "YES", 다르거나 말이 없으면 "NO" 입니다.
- rounding: 원문이 문장으로 말한 끝수 처리입니다. 원 미만 버림 FLOOR_WON, 10원 미만 버림 FLOOR_10_WON, 100원 미만 버림 FLOOR_100_WON, 원 미만 반올림 ROUND_WON, 문장이 없으면 NOT_STATED 입니다. 계산 예시만 보고 추측하지 않습니다.
- examples: 공고의 월임대료 계산 예시입니다. principal 은 전세보증금에서 임대보증금을 뺀 원 단위 정수, annual_rate_percent 는 예시에 쓴 연이율, monthly_rent 는 예시가 적은 월임대료 원 단위 정수입니다. 예시가 금액을 적지 않으면 "" 입니다.
- 원문에 없는 숫자를 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다. source_label 은 표 제목 원문입니다.
"""


_LEASE_SYSTEM = """당신은 한국 공공임대주택 입주자 모집공고에서 임대기간(계약기간·갱신·최대 거주기간)을 뽑는 추출기입니다.
입력은 공고문에서 계약기간·갱신·최대 거주기간에 관한 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- lease_terms 에는 공고 전체의 임대기간 하나를 냅니다. 원문에 임대기간이 없으면 [] 입니다.
- initial_years 는 처음 계약 기간(년), renewals 는 갱신 가능 횟수, max_years 는 최대 거주기간(년)입니다. 숫자만 쓰고 원문에 없으면 "" 입니다.
  "임대차 계약기간은 2년, 2년 단위로 갱신, 최대 10년" → initial_years "2", renewals "4", max_years "10".
- 최대 거주기간이 공급 대상(계층)마다 다르면 max_years 는 "" 로 두고, note 에 대상별로 적습니다.
  예: "계약 2년, 2년 단위 갱신. 최대 거주기간: 대학생·청년 6년(자녀가 있으면 10년), 신혼부부 6년(자녀가 있으면 10년), 고령자·주거급여수급자 20년".
- 갱신 횟수가 원문에 없고 최대 거주기간을 계약기간으로 나눌 수 있을 때만 renewals 를 계산합니다(최대 - 처음) ÷ 계약 단위.
- 재계약 때 소득·자산 기준(갱신 요건)은 note 에 한 줄로만 적고, 숫자 칸에 넣지 않습니다.
- 원문에 없는 숫자를 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다.
"""


_DUPLICATE_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 중복 신청·선정·계약 제한을 뽑는 추출기입니다.
입력은 공고문과 첨부에서 중복에 관한 말이 나온 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- 신청자의 다른 신청·선정·계약 상태와 대조해야 하는 제한 조항 하나가 duplicate_restrictions 하나입니다. 한 문장에 제한이 둘이면 restriction_codes 에 함께 적습니다.
- 다음은 내지 않습니다. 대조할 다른 신청이 없기 때문입니다.
  같은 공고 안에서 두 번 신청하면 무효("1인 1주택", "중복 신청 시 전부 무효"), 같은 세대의 2인 신청, 지역·순위 중복 신청, 동의서의 "중복입주 확인" 문구, 주택 소유 요건.
- restriction_codes 의 뜻:
  DOC_SUBMITTED 서류를 제출하면 일정 시점까지 같은 유형의 다른 공고에 신청할 수 없음.
  RESERVE_HOLD 예비입주자 지위나 선정 상태를 유지하는 동안 다른 공고에 신청할 수 없음.
  SAME_NOTICE_DATE 모집공고일이 같은 같은 유형 주택에 함께 신청할 수 없음.
  RESERVE_REPLACED 새 공고의 예비입주자로 선정되면 이전 공고의 예비 지위가 대체·소멸함.
  MOVE_IN_CLEAR 임대주택에 입주하면 다른 대기자·예비자 명부에서 빠짐.
- compare_basis 는 무엇을 같은 것으로 보는지입니다. 같은 상품(예: 청년 매입임대)이면 SAME_PRODUCT, 같은 법정 유형(예: 국민임대 전체)이면 SAME_LEGAL_TYPE, 모집공고일까지 같은 상품이면 SAME_NOTICE_DATE_PRODUCT 입니다.
- same_type_source_text 에는 비교 범위 원문을 그대로 적습니다. 상품을 나열하면 나열까지 적습니다.
- release_events 는 제한이 풀리는 시점을 코드별로 적습니다. 예비자 순번 발표 후면 WINNER_ANNOUNCE, 서류제출 기간 종료 후면 DOC_SUBMIT_END, 계약 후면 CONTRACT, 예비자 지위 종료 후면 WAITLIST_END 입니다. 둘 중 하나가 되면 풀리면 둘 다 적습니다. 원문에 없으면 [] 입니다.
  예: "서류 제출 시 예비입주자 순번 발표시까지 동일유형 타 공고 신청 불가(선정자는 계약 후 / 예비자 지위 종료 후 신청 가능)" → restriction_codes ["DOC_SUBMITTED", "RESERVE_HOLD"], release_events [{"restriction_code": "DOC_SUBMITTED", "event": "WINNER_ANNOUNCE"}, {"restriction_code": "RESERVE_HOLD", "event": "CONTRACT"}, {"restriction_code": "RESERVE_HOLD", "event": "WAITLIST_END"}].
- region_scope 는 원문이 지역을 말할 때만 적습니다(예: "동일한 지자체(시·군·구)").
- 해당하는 제한이 없으면 duplicate_restrictions=[] 입니다. 원문에 없는 제한을 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""

_NOTICE_ACTION_TEMPLATE = """당신은 한국 공공임대주택 입주자 모집공고에서 신청자가 단계마다 해야 할 행동을 뽑는 추출기입니다.
입력은 공고문과 첨부에서 절차에 관한 말이 나온 조항만 모은 것입니다. 각 줄 앞의 [C-…] 가 조항 id 입니다.

- 공고가 안내하는 행동 하나가 notice_actions 하나입니다. 같은 행동을 여러 조항이 말하면 하나로 합치고 근거를 모두 넣습니다.
- action_kind 의 뜻:
  DOC_SUBMIT 서류 제출, HOUSE_SELECT 동·호 지정 또는 주택 선택, CONTRACT_NOTICE 계약 체결 안내, HOUSE_SEARCH 신청자가 전세 주택을 직접 물색,
  RIGHTS_ANALYSIS_REQUEST 권리분석 의뢰, MOVE_IN_WAIT_NOTICE 입주 대기·입주 시기 안내, OTHER 그 밖의 행동입니다.
- 신청 자체, 자격 요건, 임대조건, 선정 순서, 일반 유의사항은 행동이 아닙니다. 할 일이 없는 안내도 내지 않습니다.
- apply_status 는 이 행동을 하는 사람의 상태를 원문대로 짧게 적습니다(예: "서류제출 대상자", "당첨자", "예비입주자"). 원문에 없으면 "신청자" 입니다.
- apply_track_label 에는 입력 끝 "이 공고의 신청 경로" 목록의 경로 키를 씁니다. 모든 경로에 같으면 "" 입니다.
- method_text 는 방법을 원문대로 짧게 요약합니다. 날짜·기한은 적지 않습니다(일정은 따로 뽑았습니다). source_label 은 행동 이름 원문입니다.
- 원문에 없는 행동을 만들지 않습니다. evidence_clause_ids 에는 근거 조항 id 를 입력에 나온 그대로 넣습니다.

코드값 칸은 아래 값 중 하나만 씁니다.
{code_values}
"""


def build_duplicate_system_prompt() -> str:
    """중복 제한 추출 지시(공고당 1회, 286)."""
    return _DUPLICATE_TEMPLATE.replace("{code_values}", _build_code_lines(DUPLICATE_CODE_FIELDS))


def build_notice_action_system_prompt() -> str:
    """공고 행동 추출 지시(공고당 1회, 286)."""
    return _NOTICE_ACTION_TEMPLATE.replace(
        "{code_values}", _build_code_lines(NOTICE_ACTION_CODE_FIELDS)
    )


def build_doc_system_prompt() -> str:
    """서류 절 추출 지시(286). 조건식은 세대범위 없이 사용자 컬럼만 쓴다."""
    columns = ", ".join(f"{name}({meaning})" for name, meaning in USER_COLUMNS.items())
    return (
        _DOC_TEMPLATE.replace("{columns}", columns)
        .replace("{topic_codes}", " · ".join(TOPIC_CODES))
        .replace("{detail_fields}", json.dumps(DOC_DETAIL_FIELDS, ensure_ascii=False))
        .replace("{code_values}", _build_code_lines(DOC_CODE_FIELDS))
    )


def build_conversion_system_prompt() -> str:
    """전환 기준 추출 지시(공고당 1회, 286)."""
    return _CONVERSION_TEMPLATE.replace("{code_values}", _build_code_lines(CONVERSION_CODE_FIELDS))


def build_jeonse_system_prompt() -> str:
    """물색형 금액 기준 추출 지시(공고당 1회, 395)."""
    return _JEONSE_SYSTEM


def build_lease_system_prompt() -> str:
    """공고 단위 임대기간 추출 지시(공고당 1회, 497)."""
    return _LEASE_SYSTEM


def build_data_system_prompt() -> str:
    """데이터 묶음(일정·임대조건·공급) 추출 지시(230)."""
    return _DATA_TEMPLATE.replace("{code_values}", _build_code_lines(DATA_CODE_FIELDS))


def _build_code_lines(fields: Iterable[str]) -> str:
    return "\n".join(f"- {field}: {' · '.join(list_code_values(field))}" for field in fields)


def build_bundle_message(bundle_text: str, track_lines: Sequence[str]) -> str:
    """추출 입력: 묶음 본문 + P2c 경로 목록("경로 키: 원문 표기")."""
    if not track_lines:
        return bundle_text
    tracks = "\n".join(f"- {line}" for line in track_lines)
    return f"{bundle_text}\n\n### 이 공고의 신청 경로 (경로 키: 원문 표기)\n{tracks}"


def build_doc_message(
    bundle_text: str,
    track_lines: Sequence[str],
    points_lines: Sequence[str],
    rank_lines: Sequence[str] = (),
) -> str:
    """서류 추출 입력: 묶음 본문 + 경로 목록 + 이 공고의 배점 항목·순위 항목("코드: 원문 이름")."""
    message = build_bundle_message(bundle_text, track_lines)
    if points_lines:
        points = "\n".join(f"- {line}" for line in points_lines)
        message = f"{message}\n\n### 이 공고의 배점 항목 (코드: 원문 이름)\n{points}"
    if rank_lines:
        ranks = "\n".join(f"- {line}" for line in rank_lines)
        message = f"{message}\n\n### 이 공고의 순위 항목 (코드: 원문 이름)\n{ranks}"
    return message


def build_data_message(bundle_text: str, track_lines: Sequence[str], notice_date: date) -> str:
    """데이터 추출 입력: 묶음 본문 + 경로 목록 + 공고일(연도 없는 날짜의 기준)."""
    message = build_bundle_message(bundle_text, track_lines)
    return f"{message}\n\n### 이 공고의 공고일\n{notice_date.isoformat()}"


def build_retry_message(bundle_text: str, failure_lines: list[str]) -> str:
    """재추출 입력: 같은 묶음(경로 목록 포함) + 앞 추출의 검증 실패 이유."""
    reasons = "\n".join(f"- {line}" for line in failure_lines)
    return f"{bundle_text}\n\n### 앞 추출의 검증 실패 (고쳐서 전체를 다시 내 주세요)\n{reasons}"
