# validate

추출 결과를 코드로 검사한다. 사람 검수는 없다. 관련 기능: SYS-06. 파이프라인 ver1.3 P6 표의 ①~⑩.

## 쓰는 법

```python
from oinkoink_ai.extract import build_bundles, extract_rules
from oinkoink_ai.validate import ClauseIndex, create_bundle_validator, validate_bundle_extraction

documents = [notice, *related]  # 묶기에 넣은 문서와 같다
validate = create_bundle_validator(documents)  # ③⑦⑧ + 날짜 형식. 재추출 대상
result = extract_rules(bundle, llm=llm, model=model, notice_version_id=nv, validate=validate)
report = validate_bundle_extraction(result, bundle, ClauseIndex(documents), notice_version_id=nv)
report.rules  # validation_status·failure_reasons·certainty가 붙은 규칙(저장 대상)
```

## 여기에 두는 것

| 파일 | 하는 일 |
| --- | --- |
| `numbers.py` | ③ 근거 원문 숫자·날짜 펼치기. 숫자 바로 뒤 단위(천원·만원·백만원·억·%. 괄호로 감싼 숫자 포함, 359), 「N년」의 개월 수 N × 12(495), 표 바로 앞 `(단위 : 만원)` 조항의 단위(359), "3억 4,500만원", 표 머리글 단위((천원)이면 바꾸지 않은 값은 허용 안 함), 날짜 4가지 표기, 연도 없는 월·일("10.14(수)", 230) |
| `checks.py` | 재추출 대상 검사. ③ 숫자·날짜가 원문에 없음 → NO_EVIDENCE, 날짜 const가 ISO가 아님 → SCHEMA_INVALID, 기간 「N년·N개월 이내」를 `<=`·`between`으로 씀(생년월일 밖 날짜의 years·months `date_diff`) → SCHEMA_INVALID(-308, 재추출 뒤에도 남으면 UNRESOLVED), ⑦ 빠뜨림 → NOT_COVERED, ⑧ 다른 계층 규칙 → OUT_OF_SCOPE. 데이터 묶음(`create_data_validator`, 230): 임대조건 금액·공급 호수가 원문 숫자에 있는지, 일정의 월·일이 원문에 있는지(연도는 보지 않는다), 공급 호수 문장("총 23호")이 있는데 공급 배정이 없음 → MISSING_SUPPLY(재추출 지시에만, 나눈 조각은 빼고) |
| `track_conditions.py` | P6b 경로 식별 조건(336). 경로가 여럿일 때 경로 전용 필수 규칙(APPLY·ELIGIBLE·ENGINE·CONFIRMED·PASSED, 순위·충돌·세대범위 없음, 사람 본인의 식별 칸만 읽음)을 `type_condition`으로 합치고 그 근거를 경로 근거에 더함. 우선공급은 근거에 "일반공급대상자의 요건을 모두 갖추고" 문장이 있을 때만 같은 공급대상 일반공급 경로의 조건을 물려받음. 못 뽑으면 비움. LLM을 부르지 않음 |
| `notice_data.py` | P6b의 데이터 객체·선정방식(230). 모집단위 합치기(종류는 공급 틀, 묶음 id가 이름인 모집단위는 빼고 첫 모집단위로 옮김, 408. 이름 속 도로명 주소가 같은 단위는 위치 칸이 더 찬 쪽으로 합침, 596. 합친 이름들의 끝 호수가 다르면 호수를 뗌, 613), 경로 맞추기(공급 배정은 공통이면 경로마다 한 행 + 같은 `allocation_group_id`, 못 맞추면 버림. 임대조건·일정은 공통으로 둠), natural_key 다시 만들기, 같은 키는 값이 부딪히지 않으면 칸을 채워 합치고 부딪히면 해시. 같은 일정이 둘이면 날짜 있음(812) → 표 행 → 시각 있음 순으로 하나만. 같은 묶음의 같은 키라도 조건이 다르면 이름을 키에 붙여 둘 다 남김(812). APPLY가 하나도 없으면 「… 신청일·신청기간」 OTHER 하나를 APPLY로 씀(812 동호지정). ④ 선정방식 경로마다 1행(단계는 원문 순서로 합침, 값이 다르면 기록). 우선공급 경로의 전환 원문에 "일반공급"이 있으면 공급대상이 같은 일반공급 경로 id를 `shortfall_transfer_track_id`·`rejected_transfer_track_id`에 채움(304, 1개로 안 정해지면 비우고 기록) |
| `notice_finish.py` | P6b 공고 단위 마무리(229). ① 경로 맞추기(경로 키·원문 표기 → P2c 경로 id, natural_key를 경로 키로 다시 만듦. 공통 표기라도 묶음 제목이 경로 하나에 맞으면 그 경로, 없는 경로 키는 대상 이름으로 한 번 더, 못 맞추면 UNRESOLVED·SCHEMA_INVALID. 경로가 여럿이면 공통 자격 규칙을 같은 topic의 자기 규칙이 없는 경로마다 복제(303)) ② 묶음끼리 같은 natural_key 합치기·충돌(`CG-N-…`), topic_code만 다른 같은 규칙 합치기, 같은 경로·순위·단계에서 쪼개진 순위 요건(소득·자산·자동차·무주택) 순위 부여 규칙을 `all` 규칙 하나로 합치기(298, 기준일·효과가 다르면 확정도만 낮춤), 같은 세대범위 합치기(규칙의 참조도 고침) ⑤ 세대범위·값참조표 natural_key 중복에 내용 해시. 참조로 받은 순위 표에서 다시 만든 순위 규칙은 버린다(근거가 모두 다른 묶음 본문이고 그 묶음이 같은 경로·순위를 냈을 때, 501). 배점 중복: 한 배점표 항목이 코드 여럿으로 나뉘고 함께 쓰는 근거가 "중복 대상은 하나만 인정"이면 `points_exclusive_group`(396, 합계에 하나만 더함). 자격완화 공고가 「적용 배제」한 소득·총자산 필수 규칙은 뺀다(448, 「자격완화(소득·자산배제)」 선언은 근거 조항과 상관없이. 「완화 제외」 계층이 있는 공고는 선언을 쓰지 않음, 861). 소득·자산 기준표가 있는데 그 종류의 표를 가리키는 규칙·세대범위도 그 주제 규칙도 없으면 표 근거 조항으로 「항상 참 + 확인 필요」 공통 규칙을 더한다(배제 공고는 빼고, 861). `NoticeValidation` 보고 |
| `birth_children.py` | P6b 출생자녀 가산(641). 조항에 「기존 미성년자녀도 포함하여 최대 2자녀」(「최대 2인 자녀」 꼴 포함, 653)·「'23.3.28. 전에 출생한 자녀가 있는 경우」가 있으면, 기준일 이후 출생 자녀 수로 찾는 기준표에 축 `prior_minor_children`(0~5)과 기준일 전 미성년 자녀 세대범위(`…-PRIOR`)를 더한다. 칸은 원래 표에서 옮긴다(기준일 이후 1명이면 min(1 + 기준일 전, 2)명 칸). 이미 그 축이 있는 표(488)와 문구 없는 공고는 그대로. `notice_finish.py`가 부른다 |
| `job_seeker.py` | ⑪ 취업준비생 갈래(졸업일·최종 학교 유형을 읽는 갈래)에 `is_job_seeker == true`(494), 국가유공자 갈래(구분·상이 등급·통보 순위를 읽는 갈래)에 `is_national_merit == true`(657)를 더한다. `finalize.py`가 부른다 |
| `notice_docs.py` | P6b의 서류·전환 기준·중복 제한·공고 행동(286). 경로를 P2c 경로로 맞추고, 서류요건·양식 연결(⑥), 공고 행동·중복 제한(⑦)을 마무리한다. 날짜는 새로 뽑지 않고 일정에 잇는다. 서류 단계(652): 서류제출 대상자 발표 일정(`DOC_TARGET_ANNOUNCE`)이 있는 공고는 APPLY 서류를 REVIEW로 옮긴다(근거 조항이 현장·방문·대리 절에 있는 서류는 둔다, natural_key의 단계도 바꾼다). 서류의 증빙 topic은 점수 단계와 `POINTS_`를 빼고 규칙에 잇는다(이 연결은 서류 조건을 바꾸지 않는다). 조건의 `points_selected` 코드가 공고 규칙에 없으면 서류를 `UNSUPPORTED`로 내린다(398) |
| `shapes.py` | 재추출 문제 모양(500). 공개 차수에서 다시 부를 묶음을 찾는다(`unsupported_without_placeholder`·`unsupported_rank_always`·`selected_unit_const`·`output_missing`·`conversion_endpoint_split`, 657: 항상 참 미등록 순위 규칙, 고른 모집단위를 상수와 비교, 754: 전환 한도가 표인 방향의 끝점이 없는 임대 조건 묶음). `checks.py`가 같은 모양을 새 추출의 재추출 사유로 쓰고, `worker reextract-plan`이 계획을 만든다 |
| `finalize.py` | 재추출 뒤 처리. ⑧ 남은 규칙 버리기, 값참조표·세대범위 실패를 그것을 쓰는 규칙에 옮기기, ⑥ method = UNSUPPORTED → UNRESOLVED, ④ 같은 natural_key 합치기·충돌 표시(무주택 조건끼리는 `all`로 합치고, 금지 효과가 낀 자가 확인 규칙은 충돌로 묶지 않음. 304), ⑨ 뭉친 칸·⑩ 급감 → NEEDS_REVIEW, ⑦·출력 없음 → UNSUPPORTED 규칙(파이프라인이 묶음 제목을 경로 힌트로 넘겨 P6b가 그 묶음 경로로 맞춘다, 494), ⑪ 취업준비생 칸(졸업일·최종 학교 유형) 갈래에 `is_job_seeker == true`, 국가유공자 칸 갈래에 `is_national_merit == true`(`job_seeker.py`, 494·657). `BundleValidation` 보고 |

- 실패 사유 코드는 5개다: SCHEMA_INVALID · NO_EVIDENCE · REF_UNRESOLVED · UNSUPPORTED · EXTERNAL_DEPENDENCY. 조항 충돌(CLAUSE_CONFLICT)은 판정 결과 사유라 검증 실패가 아니다(결정 63). NOT_COVERED·OUT_OF_SCOPE·UNKNOWN_COLUMN은 재추출 지시에만 쓰고 객체에는 남기지 않는다.
- 규칙 단위 격리: 실패한 규칙만 UNRESOLVED, 나머지는 PASSED.
- 칸 이름 검사와 선택지 밖 값 검사는 변환(extract)이 한다. 문제가 그것뿐이면 미등록으로 바꾸고, 재추출 지시에 실패로 넣는다. 결격 칸과 다른 칸이 한 규칙에 섞이면 `checks.py`가 재추출하게 한다(S15P31A303-415). 시·군·구 칸을 시·도 이름만으로 비교해도 재추출한다(501). 신청자 생년월일을 날짜 상수와 한쪽으로 비교(`cmp`)하면 재추출한다. 나이는 date_diff로 쓴다. 양 끝이 다 적힌 출생일 범위(`between`)와 세대원 생년월일은 뺀다(524). 세대원 갈래(`is_household_head == false`)가 기준표를 세대 가구원수(`derived household_size`)로 찾아도 재추출한다. 본인 기준이라 가구원수는 1이다(524).
- UNSUPPORTED 규칙(빠뜨림·출력 없음): condition = 항상 참(`{"cmp": "==", "left": {"const": true}, "right": {"const": true}}`), effect OTHER, UNRESOLVED(UNSUPPORTED), NEEDS_REVIEW, natural_key `UNSUPPORTED|{조항 id}`. 엔진은 이 조건을 NEEDS_REVIEW로 내려 '지원 가능'을 막는다. LLM이 unextracted에 이유를 적은 조항은 만들지 않는다.

## 두지 않는 것

- LLM의 자기 평가 점수로 통과시키는 코드.
- 사용자 값을 넣어 보는 판정. 검증은 "규칙이 멀쩡한가"만 본다. 판정은 `judgment/`(판정 엔진)가 한다.
- 재추출 실행 → `extract/`. 여기서는 실패 이유를 돌려준다.
- 서류 질문 검사. 자가 확인 폐지로 없앴다(S15P31A303-415). 배점 전용 서류는 지시대로 `points_selected`이고, 맞는 코드가 없으면 미등록이다.
