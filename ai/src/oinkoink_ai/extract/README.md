# extract

조항을 LLM으로 읽어 판정에 쓸 구조화 데이터로 바꾼다. 관련 기능: SYS-05, NTC-05, PRE-02~04. 파이프라인 ver1.3의 P3(①②)·P4·P5(S15P31A303-226). 230에서 데이터 묶음(모집단위·공급 배정·임대조건·일정)과 선정방식을 더했다.

## 진입점

```python
from oinkoink_ai.extract import SourceDocument, build_bundles, create_extract_client, extract_rules

bundles = build_bundles(notice, [qna, appendix])  # 225 parse 결과(조항 + 처리용 칸)
llm = create_extract_client(settings)  # SDK 재시도 0회
for bundle in (b for b in bundles if b.is_extract_target):
    result = extract_rules(
        bundle, llm=llm, model=settings.gms_extract_model, notice_version_id=notice_version_id
    )
    # result.rules · lookup_tables · household_scopes: 스키마 객체 / unextracted / failures / calls
```

묶음 종류에 따라 부르는 함수가 다르다(worker/pipeline.py가 고른다).

| 묶음 | 함수 | 출력 형식 | 결과 |
| --- | --- | --- | --- |
| 조건(`clause_kind` CONDITION) | `extract_rules` | `LLMExtraction` | 규칙·세대범위·값참조표 |
| 데이터(DATA, 일정·임대조건·공급 절) | `extract_data_objects`(공고일 필요) | `LLMDataExtraction` | 모집단위·공급 배정·임대조건·일정(`DataExtraction`) |
| 선정방식(`SELECTION`, 공고당 1개) | `extract_selection_methods` | `LLMSelectionExtraction` | 경로별 선정방식(경로 id는 P6b가 붙임) |

- **출력 형식 크기(10/30 실측):** 조건·데이터 출력 형식은 GMS grammar 크기 제한(400 "compiled grammar is too large")에 이미 닿아 있다. 칸을 하나라도 더하면 거절된다(기본값 있는 칸도 마찬가지). 그래서 선정방식은 따로 부르고, 단계 밖의 칸은 JSON 문자열(`detail_json`) 하나로 받는다. 칸을 더할 때는 먼저 짧은 입력으로 거절되는지 본다(거절은 과금되지 않는다).
- 데이터 객체는 검증 뒤에도 실패가 남으면 버리고 `failures`로 처리 기록에 남긴다(`validation_status` 칸이 없다).

- `validate`: `(ConvertedBundle, Bundle) -> list[ObjectFailure]`. 실패가 있으면 이유를 붙여 그 묶음만 1회 다시 뽑는다. 변환은 SCHEMA_INVALID·NO_EVIDENCE·UNKNOWN_COLUMN만 보고, 나머지 검사는 `validate.create_bundle_validator(documents)`를 worker가 넘긴다(extract/는 validate/를 import하지 않는다).
- 카탈로그 밖 칸이나 선택지 밖 값만 문제인 규칙은 버리지 않고 미등록(`method=UNSUPPORTED`, `NEEDS_REVIEW`)으로 바꾼다. 칸 이름에는 `UNSUPPORTED|`를 붙이고 질문을 만들지 않는다(S15P31A303-415). LLM이 `SELF_CHECK`를 내도 같다.
- `BundleExtraction.keys`·`track_labels`·`LLMCallRecord.rule_count`는 검증(227)의 최종 처리가 쓴다.
- 외부 오류: SDK 재시도는 끈다(GMS가 늦게 답할 때 앞 요청까지 과금됐다, PoC 154). 429·5xx·연결 오류는 `extract_rules`가 `max_attempts`번까지 다시 보내고(229), 타임아웃은 다시 보내지 않는다. 남은 오류는 `ExternalServiceError(retryable=True)`로 올리고, 그 공고를 미룰지는 worker가 정한다. 재추출 호출이 오류면 1차 결과를 쓴다(`retry_error`).
- `track_lines`: P2c 경로 목록("경로 키: 원문 표기")을 입력 끝에 붙인다. 지시(229-v1)는 `apply_track_label`에 경로 키를 쓰게 한다.
- 거절·`max_tokens`·출력 형식 불통과는 묶음 전체 SCHEMA_INVALID로 보고 재추출한다. 재추출까지 출력이 없으면 `is_output_missing`(처리는 미결, 파이프라인 9절).

## 파일

| 파일 | 하는 일 | 파이프라인 |
| --- | --- | --- |
| `notice_prep.py` | P2c 공고 단위 준비(229): 공고일(문형·일정표 행·표지, 못 뽑으면 게시일 + NEEDS_REVIEW), 신청 경로("○○ 계층" × 일반·우선, 계층이 없으면 자격·선정 장의 공급 구분과 그 아래 ①·가. 제목(408), 그것도 없으면 공고 제목 대상 낱말 또는 "일반공급" 1개), 모집 구분·모집단위 각 1개(공고 전체) | P2c |
| `bundles.py` | 묶음 단위(기호 2단계 경계·5쪽·300자 합치기), 분류(제목 낱말, 안내 묶음의 금지 문형 → 조건. 229에서 신청·자격 문형으로 좁히고 동의서·서식 절은 올리지 않음), 참조(공통 기준 절·정의·같은 쪽 각주·별표·붙임·Q&A·○쪽·절 이름), 렌더링(조항·표 행·항목 id를 앞에 붙인 줄), `relabel_clause_kinds`. 230: 데이터 묶음은 일정·임대조건·공급 절만 뽑고(서류 절은 286, SH 수요자맞춤형의 「모집개요」 장도 데이터로 본다. 596. 제목은 빈칸을 지우고 본다. 613), 일정 줄("■ 신청기간 : …")이 있는 안내 묶음도 올리고, 8천 자를 넘으면 조항 경계에서 나눈다(B12 → B12-1·B12-2). 조건 묶음에서 선정 문형·선정 제목 조항을, 안내 묶음에서 경로 전환 문형 조항을 모아 선정방식 묶음(`SELECTION`)을 만든다(304). `relabel_clause_kinds`는 이 묶음을 보지 않는다 | P3 ①②, P4 |
| `llm_models.py` | 구조화 출력 모델 7가지(조건·데이터·선정방식·서류·전환 기준·중복 제한·공고 행동). 조건식은 JSON 문자열, 빈 칸은 "", 임시 키 R1·LT1·HS1·RU1·SA1·RC1·SI1. 선정 단계 코드는 `schema/codes.py`의 `SelectionStep`(352) | P5 |
| `prompts.py` | 지시문 7가지(`PROMPT_VERSION` 613-v1). 613: 데이터 지시에서 달까지만 있는 일정은 TBD + source_text(원문 날짜 문구), 한 칸의 두 일정은 한 줄씩. 524: 출생일로 적힌 신청자 나이도 date_diff로 쓰고, 「N세 미만 자녀 M명 이상」은 자녀 세대범위 + agg count, 「신청자가 세대원이면 본인 기준」은 세대주·세대원 갈래를 any로 나눔. 409: 접수 안내 절이 다시 적은 선순위 접수 대상은 규칙으로 만들지 않고, 선순위·후순위 공급 순서는 자격(ELIGIBLE)이 아니다. 외국인·배우자 자격검증 불가처럼 결격 컬럼으로 쓸 수 있는 금지는 미추출이 아니라 결격 컬럼 규칙이다. 495: 신혼부부·한부모 계층은 유형 규칙(경로 식별)과 혼인 기간·자녀 나이 요건 규칙으로 나누고, 「N세 이하 자녀」는 자녀 세대범위 quantify, 청년은 「나이 또는 사회초년생」(`income_work_period`) 규칙 하나. 501: 순위 부여 규칙은 본문의 순위 표·문장에서만(참조 배점표·기준표는 그대로 뽑음), 「앞 순위에 해당하지 않는 자」는 `not(any(앞 순위 조건))`, 예비배우자는 배우자 칸·배우자 시·도는 계산 칸, 칸이 없는 배점·요건·금지는 UNSUPPORTED 규칙(같은 공고 중복 신청 무효는 규칙 아님). 조건: topic_code 값 목록(순위 대안끼리 겹치면 `OTHER_`), 순위 규칙은 순위 대안 하나가 규칙 하나(한 대안의 요건은 `all`, "다음 중 하나" 유형만 나눔), 원칙+예외·"또는" 자격은 규칙 하나(컬럼에 없는 사실이 끼면 전체를 자가 확인 한 문장), 자가 확인 "예" = 문장이 사실 = 조건 참(요건 ELIGIBLE, 금지 CANNOT_APPLY), 질문 하나에 사실 하나(대안만 항목 나열 한 문장), 컬럼이 있는 사실은 자가 확인 금지, 세대범위 구성원은 관계를 하나씩(`HOUSEHOLD_MEMBER`는 그 밖의 세대원), "N년·N개월 이내"는 `<` N(나이·"N년 이상"은 `<=`·`>=`, 원문 일수는 그대로), 거주지는 시·도·시·군·구 칸을 나눔, 수급자는 원문 범위에 맞는 칸(생계·의료·주거 `is_basic_livelihood`, 주거만 `is_housing_benefit`, 교육까지 `any`), 미성년 예외는 표현되는 대안만 조건식(363), 기준표 원문 이름에 추출 메모 금지, 확정도 NEEDS_REVIEW는 규칙이 통과로 나와도 실제로 통과가 아닐 수 있을 때만(요건은 참이어도 거짓일 수 있을 때, 금지는 거짓이어도 참일 수 있을 때. 요건의 컬럼 범위가 원문보다 좁을 뿐이면 CONFIRMED, 359), 기준일 문장이 아래 행·유형까지 묶으면 같은 기준일(공고일은 기준일이 어디에도 없을 때만), 산정방법 절 순위 규칙 다시 뽑기 금지, 뒤의 요건을 가리키는 총칙 문장으로 규칙 만들지 않기, 미만·초과는 cmp, 경로 키. 데이터: 금액 원 단위, 연도 없는 날짜는 공고일 연도, 전세 지원(SUPPORT_LIMIT)의 deposit은 본인부담금. 바꾸면 추출 평가를 다시 돌린다 | P5 |
| `columns.py` | 조건식에 쓸 사용자·세대원 컬럼 후보. 카탈로그(`catalog/column_catalog.json`)에서 만든다. 검토 후보·절차·기업, 목록 값, 선택지가 비어 있는 코드 칸은 뺀다(S15P31A303-415) | P5 |
| `convert.py` | LLM 출력 → `Rule`·`LookupTable`·`HouseholdScope`·`SelectionMethod`, 변환 실패, `validation_status`(REF_UNRESOLVED 포함). 가점·감점 규칙의 배점 항목(P34)은 topic_code에서 점수 단계를 뗀 코드, 이름은 원문 요약에서 단계 글자·순위 괄호를 뗀 것(230) | P5, P6 일부 |
| `convert_data.py` | 데이터 출력 → `RecruitUnit`·`SupplyAllocation`·`RentCondition`·`ScheduleItem`(230). 금액·호수는 정수, 시세 비율은 소수(%로 오면 100으로 나눔), 시각에 시간대가 없으면 +09:00. 경로가 필수인 공급 배정은 `PENDING_TRACK_ID`를 넣고 P6b가 바꾼다 | P5 |
| `convert_docs.py` | 서류·전환 기준·중복 제한·공고 행동 출력 → `DocRequirement`·`ConversionRule`·`DuplicateRestriction`·`NoticeAction`(286). 못 읽은 조건은 "모든 신청자"로 두지 않고 UNSUPPORTED. 이율·비율은 소수, 금액은 원 | P5 |
| `change_summary.py` | 정정 요약(607, 스키마 4.8): 직전·새 버전 추출 결과를 객체 종류별 `natural_key`로 맞춰 추가·삭제·바뀜. id·근거·원문 표기·순서·검증 상태 칸은 빼고, 다른 객체를 가리키는 id는 그 객체의 `natural_key`로 바꿔 비교한다. 근거 조항 `text_hash`가 모두 상대 버전에 있으면 노이즈. 일정·임대조건·공급·전환은 바뀐 칸만 담은 `before`·`after`(공급은 없는 쪽 `units` 0), 신청자격·서류는 개수와 근거. LLM을 부르지 않는다 | 저장 직전(배치) |
| `houses.py` | 주택목록 시트 행 → `House`, 모집단위 연결(285), 호별 임대조건(410). LLM을 부르지 않는다. 호별형만 만들고, 일부 칸을 못 읽으면 UNRESOLVED, 못 이으면 처리 기록에 남긴다 | P2b |
| `unit_tables.py` | 모집 대상 표 → 임대조건 전용면적·모집 구분 호수(394). LLM을 부르지 않는다. 주거전용 머리글이 깨진 표는 면적 칸 합계 검산으로 찾는다(496). 못 맞추면 비워 두고 표시를 남긴다 | P6b |
| `notice_lines.py` | 공고문 줄 → 모집 구분 총 호수(「공급현황 : 총 n호」 등)·임대조건 시세 비율(「시세 n%」가 한 값뿐일 때)(496). LLM을 부르지 않는다. 이미 있는 값은 그대로 두고, 값이 여럿이면 표시만 남긴다 | P6b |
| `jeonse.py` | 물색형 금액 기준 출력 → `LookupTable`·임대조건 메모(395). A19 계산기가 읽는 모양으로 만든다 | P6b |
| `rules.py` | `extract_rules`·`extract_data_objects`·`extract_selection_methods`·`extract_documents`·`extract_conversion_rules`·`extract_duplicate_restrictions`·`extract_notice_actions`: 호출 → 변환 → 검사 → 1회 재추출, 호출 기록(토큰·캐시 토큰·시간·추정 크레딧·request_id). `estimate_credits`: 1시간 캐시 쓰기 2배·읽기 0.1배, Message Batch 0.5배(515) | P5 |

- 임시 id: `R-{content_hash 8자}-{묶음 id}-{nn}`(LT·HS도 같다). 공고 단위 id와 참조 고치기는 저장(228).
- 경로: 경로 키(또는 원문 표기)를 받고 `apply_track_id`는 비운다. P6b(`validate/notice_finish.py`)가 경로 id로 바꾸고 `natural_key`를 `경로 키|적용단위|stage|topic_code`로 다시 만든다. 데이터 객체·선정방식은 `validate/notice_data.py`가 같은 일을 한다.
- 공통 기준 절(소득·자산·배점. 제목 "소득기준"·"소득자산기준"·"소득보유기준" 등)은 다른 조건 묶음의 참조로 들어가면 따로 뽑지 않는다(`skip_reason`).
- 공통 기준 절 붙이기(510): 같은 제목이 여러 번 나오면 구간으로 나눈다. 묶음과 위 경로가 가장 많이 겹치고 읽기 순서로 가장 가까운 구간 하나만 붙인다(우선·일반 기준, 계층별 배점이 섞이지 않게). 갱신·할증·초과 제목은 기준 절이 아니고, 금지 문형으로 올린 안내 절에는 붙이지 않는다.
- 정의 붙이기(510): 용어를 짧게 잡는다(「주택이란」의 용어는 「주택」). 정의가 긴 조항(표는 800자, 그 밖은 3천 자 초과: 재산 항목 표 전체·서식 동의서)에 있으면 붙이지 않는다.
- 300자 합치기(510): 짧은 묶음과 바로 뒤 형제가 둘 다 항목 제목(①·가.·n-n·(n))이면 합치지 않는다. 계층·공급구분이 다른 항목이 한 묶음이 되지 않게 한다.
- 안내 제목(512): 서식(별지·확인서·동의서·위임장·확약서 등, 띄어 쓴 제목 포함), 항목 설명·자료 출처, 조회 안내, 마지막 제목이 「(소득·자산) 산정방법」인 절은 조건 낱말이 있어도 안내다. 안내 제목 묶음에는 300자 미만 앞 절을 합치지 않는다(962 자동차가액 기준이 산정방법 묶음에 들어갔다).
- 금지 문형 발췌(512): 금지 문형으로 올린 묶음은 걸린 문장과 앞뒤 한 문장만 넣는다. 조항 id는 그대로다. 제목 없는 공고 머리는 요건이 있어(김제 "60세 이상") 그대로 넣는다. "소명" 문장은 절차라 올리지 않는다. 서식의 작성요령·기재요령·서명 줄은 금지 문형이 있어도 올리지 않고 발췌에도 넣지 않는다(524 전북 「주택 및 자산 현황」).
- 명시 참조(512): 법령 별표(반각 「｣」·규칙·지침·이어 적은 별표)와 줄 머리의 별표·붙임 표시(목차·표 칸)는 참조가 아니다. 번호 없는 Q&A는 참조로 보지 않는다. 제목으로 안 잡힌 「[별표 n]」 표시는 그 쪽 블록을 붙이고, 붙임 서식은 찾기만 하고 붙이지 않는다. 「25~27쪽」은 3쪽까지 범위를 붙이고 넘으면 끝 쪽만 붙인다.
- 일정·서류(512): 일정 장 아래 이어진 「N순위」 조건 묶음은 SCH 묶음 하나로 모은다. 「기본·추가·공통 서류」 표도 서류 묶음이다.
- 경로(510): 계층 판정은 괄호 안 낱말과 신청 방법 제목(신청 시·우편·접수·방문)을 보지 않는다. 세 단계 번호("3-2-1. 청년")도 계층이다. `list_missing_tiers`는 원문 계층 중 경로에 없는 유형을 돌려준다(파이프라인 경로 붕괴 검사). 511: 공급구분 아래 기호 없는 짧은 대상 제목(「우선공급 > 청년」)도 경로 항목이다. 계층 제목에 「주거약자」가 있으면 그 아래 「일반공급대상자」도 주거약자 경로다. 경로 라벨에서 단지 목록 괄호(쉼표가 든 것)는 지운다.

## 아직 하지 않는 것

- 조건 지시는 중복 제한을 규칙으로 뽑지 않고 unextracted에 "중복 제한(230)"으로 남기게 한다. 원문은 `DUPLICATE` 묶음이 따로 읽는다(286). 조건 지시와 기록을 바꾸지 않으려고 표기는 그대로 둔다.
- 주택목록(`house`)·엑셀 시트 행 → S15P31A303-285.
- 저가 모델(Haiku) 걸러 올리기, 묶기 정확도 측정. 지금은 금지 문형만으로 올려서 개인정보 동의 같은 안내 절도 조건으로 올라간다.
- 형제 모두에 걸리는 3단계 절 붙이기, 공통 절에서 다른 계층 줄 빼기.
- 숫자 원문 대조·빠뜨림·계층 섞임 검사 → `validate/`(227).

## 두지 않는 것

- 사용자 개인정보. 공개 공고문만 LLM에 보낸다.
- LLM이 만든 코드·SQL 실행. 결과는 데이터로만 다룬다.
- 공고문 안의 문장을 지시로 따르는 처리. 원문은 처리할 데이터일 뿐이다.
- 추출 결과의 통과 판단 → `validate/`.
