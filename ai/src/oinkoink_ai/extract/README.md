# extract

조항을 LLM으로 읽어 판정에 쓸 구조화 데이터로 바꾼다. 관련 기능: SYS-05, NTC-05, PRE-02~04. 파이프라인 ver1.3의 P3(①②)·P4·P5(S15P31A303-226).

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

- `validate`: `(ConvertedBundle, Bundle) -> list[ObjectFailure]`. 실패가 있으면 이유를 붙여 그 묶음만 1회 다시 뽑는다. 변환은 SCHEMA_INVALID·NO_EVIDENCE·UNKNOWN_COLUMN만 보고, 나머지 검사는 `validate.create_bundle_validator(documents)`를 worker가 넘긴다(extract/는 validate/를 import하지 않는다).
- 목록에 없는 컬럼만 가리키는 규칙은 버리지 않고 본인확인(SELF_CHECK)으로 바꾼다. 질문은 LLM의 `self_check_question`, 없으면 "{source_label}에 해당하나요?". 재추출 지시에는 UNKNOWN_COLUMN으로 넣는다(사유 코드 아님).
- `BundleExtraction.keys`·`track_labels`·`LLMCallRecord.rule_count`는 검증(227)의 최종 처리가 쓴다.
- 외부 오류: SDK 재시도는 끈다(GMS가 늦게 답할 때 앞 요청까지 과금됐다, PoC 154). 429·5xx·연결 오류는 `extract_rules`가 `max_attempts`번까지 다시 보내고(229), 타임아웃은 다시 보내지 않는다. 남은 오류는 `ExternalServiceError(retryable=True)`로 올리고, 그 공고를 미룰지는 worker가 정한다. 재추출 호출이 오류면 1차 결과를 쓴다(`retry_error`).
- `track_lines`: P2c 경로 목록("경로 키: 원문 표기")을 입력 끝에 붙인다. 지시(229-v1)는 `apply_track_label`에 경로 키를 쓰게 한다.
- 거절·`max_tokens`·출력 형식 불통과는 묶음 전체 SCHEMA_INVALID로 보고 재추출한다. 재추출까지 출력이 없으면 `is_output_missing`(처리는 미결, 파이프라인 9절).

## 파일

| 파일 | 하는 일 | 파이프라인 |
| --- | --- | --- |
| `notice_prep.py` | P2c 공고 단위 준비(229): 공고일(문형·일정표 행·표지, 못 뽑으면 게시일 + NEEDS_REVIEW), 신청 경로("○○ 계층" × 일반·우선, 계층이 없으면 공고 제목 대상 낱말 1개), 모집 구분·모집단위 각 1개(공고 전체) | P2c |
| `bundles.py` | 묶음 단위(기호 2단계 경계·5쪽·300자 합치기), 분류(제목 낱말, 안내 묶음의 금지 문형 → 조건. 229에서 신청·자격 문형으로 좁히고 동의서·서식 절은 올리지 않음), 참조(공통 기준 절·정의·같은 쪽 각주·별표·붙임·Q&A·○쪽·절 이름), 렌더링(조항·표 행·항목 id를 앞에 붙인 줄), `relabel_clause_kinds` | P3 ①②, P4 |
| `llm_models.py` | 구조화 출력 모델. 조건식은 JSON 문자열, 빈 칸은 "", 임시 키 R1·LT1·HS1 | P5 |
| `prompts.py` | 지시문(`PROMPT_VERSION` 229-v1: topic_code 값 목록, 산정방법 절 순위 규칙 다시 뽑기 금지, 미만·초과는 cmp, 경로 키). 바꾸면 추출 평가를 다시 돌린다 | P5 |
| `columns.py` | 조건식에 쓸 사용자·세대원 컬럼 후보(임시, U1 확정 전). 사실값만 둔다 | P5 |
| `convert.py` | LLM 출력 → `Rule`·`LookupTable`·`HouseholdScope`, 변환 실패, `validation_status`(REF_UNRESOLVED 포함). 가점·감점 규칙의 배점 항목(P34)은 topic_code에서 점수 단계를 뗀 코드 | P5, P6 일부 |
| `rules.py` | `extract_rules`: 호출 → 변환 → 검사 → 1회 재추출, 호출 기록(토큰·시간·추정 크레딧·request_id) | P5 |

- 임시 id: `R-{content_hash 8자}-{묶음 id}-{nn}`(LT·HS도 같다). 공고 단위 id와 참조 고치기는 저장(228).
- 경로: 경로 키(또는 원문 표기)를 받고 `apply_track_id`는 비운다. P6b(`validate/notice_finish.py`)가 경로 id로 바꾸고 `natural_key`를 `경로 키|적용단위|stage|topic_code`로 다시 만든다.
- 공통 기준 절(소득·자산·배점)은 다른 조건 묶음의 참조로 들어가면 따로 뽑지 않는다(`skip_reason`).

## 아직 하지 않는 것

- 선정방식·데이터 객체(임대조건·일정·서류)·공고 행동·중복 제한 → 230. 지시문은 이것들을 unextracted에 "(230)"으로 남기게 한다.
- 저가 모델(Haiku) 걸러 올리기, 묶기 정확도 측정. 지금은 금지 문형만으로 올려서 개인정보 동의 같은 안내 절도 조건으로 올라간다.
- 형제 모두에 걸리는 3단계 절 붙이기, 공통 절에서 다른 계층 줄 빼기.
- 숫자 원문 대조·빠뜨림·계층 섞임 검사 → `validate/`(227).

## 두지 않는 것

- 사용자 개인정보. 공개 공고문만 LLM에 보낸다.
- LLM이 만든 코드·SQL 실행. 결과는 데이터로만 다룬다.
- 공고문 안의 문장을 지시로 따르는 처리. 원문은 처리할 데이터일 뿐이다.
- 추출 결과의 통과 판단 → `validate/`.
