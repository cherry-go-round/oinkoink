# 샘플 추출 JSON (S15P31A303-222)

추출 코드(226~230)가 나오기 전에 판정 엔진(`judgment/`)과 FE 화면 개발용으로 만든 **가짜 입력**이다. 지금은 엔진·검증·저장 테스트와 BE 테스트 픽스처(아래)가 쓴다. 사람이 공고 원문을 읽고 「공고 규칙 추출 결과 데이터 스키마 (ver1.1)」 형식으로 썼고, ver1.2에 맞춰 이름·코드를 바꿨고(S15P31A303-152), ver1.5 칸 변경을 넣었다(S15P31A303-278). 평가셋 정답(232)이나 U4 정답 JSON(231)이 아니므로 합격 판정에 쓰지 않는다.

## 파일

| 파일 | 공고 | 틀 | 원문 |
| --- | --- | --- | --- |
| `jeju-youth-purchase.json` | LH [제주지역본부-제주시] 청년 매입임대주택 예비입주자 모집 공고 (2026.10.02, `2015122300020842`) | 호별형 `UNIT` | 공고문 PDF 29쪽 + Q&A HWPX |
| `happy-housing.json` | SH 2026년 2차 행복주택 입주자 모집공고 (2026.08.28, SH `309337`) | 단지형 `COMPLEX` | 공고문 PDF 64쪽 |
| `youth-jeonse.json` | LH 2026년 청년 전세임대 1순위 입주자 수시모집 (2026.02.24, `2015122300019376`) | 물색형 `SEARCH` | 공고문 PDF 11쪽 + Q&A HWP |
| `guri-namyangju-happy-housing.json` | LH 구리,남양주시 행복주택 입주자 모집 (2026.08.05, `2015122300020519`) | 단지형 `COMPLEX` | 공고문 PDF 1·7쪽 |

`guri-namyangju-happy-housing.json`은 **판정 테스트용 작은 샘플**이다(S15P31A303-182). U4 테스트 21(조항 충돌, 결과 동일)을 쓰려고 넣었고, 공고 전체를 담지 않는다.

규칙의 사람 칸 이름은 카탈로그 식별자다. 처음에는 -415 전 임시 목록의 옛 이름이었고, S15P31A303-461에서 판정 엔진의 옛 이름 변환(-414 D1)으로 한 번 바꿔 쓴 뒤 변환을 지웠다. 바꾸기 전과 엔진이 읽는 값이 같다. 대응 칸이 없는 옛 세대원 칸은 `UNSUPPORTED|alive`처럼 판정 불가 칸으로 남겼다.

한 파일에 공고 버전 1개가 들어 있다. 최상위 키는 스키마 4.3의 객체 이름이고, 값은 그 객체 행의 배열이다. `schema_version`은 `"1.5"`이다.

## 담은 범위

| 공고 | 담은 것 | 뺀 것 |
| --- | --- | --- |
| 제주 청년매입 | 청년 경로 1개. 무주택·미혼·연령(대학생·취업준비생 포함)·외국인(본인확인) 규칙, 1순위 3종·2순위·3순위 규칙, 동일 순위 경합 배점 ①~⑤, 본인+부모 세대범위(Q&A Ⅰ-1), 소득 100%·50% 값참조표, 임대조건 2행, 보증금 전환 기준, 일정 전부, 서류요건 5행 | 첨부 주택목록 xlsx의 주택별 행, 나머지 서류요건 |
| SH 행복주택 | 신청 경로 10개(5계층 × 일반·우선). 규칙은 **대학생 일반공급과 청년 일반공급만**(자격·소득·자산·자동차·1~3순위). 소득 100% 값참조표, 세대범위 2개, 단지 2곳의 공급 배정·임대조건, 일정 전부 | 다른 8개 경로의 규칙, 출생자녀 가산 기준, 우선공급 배점, 서류요건 |
| 청년 전세임대 | 청년 1순위 경로 1개, 지역 모집단위 3개, 무주택·미혼·유형(19~39세·대학생·취업준비생)·대학 소재지(본인확인)·1순위 3종·계약 시 자격 유지 규칙, 지원한도액·금리 값참조표, 지역별 임대조건, 일정, 서류요건 5행 | 재계약 할증 기준, 우대금리 |
| 구리·남양주 행복주택 | 청년 계층 일반공급 경로 1개, 단지 모집단위 4개, 무주택·미혼 규칙, 생년월일 규칙 2개(1쪽 요약 1986.08.06.~2007.08.05 / 7쪽 본문 1986.08.05∼2007.08.04, 같은 `conflict_group`) | 사회초년생 갈래, 소득·자산·순위, 다른 계층, 공급 배정·임대조건·일정·서류요건 |

`clause`에는 근거로 쓴 조항만 넣었다. 조항의 id·쪽·좌표(`bbox`, 0~1 비율, 왼쪽 위 원점)·원문·`text_hash`는 실제 Upstage 파싱 결과에서 가져왔다. FE 근거 뷰어가 실제 PDF 위치로 형광펜을 시험할 수 있다.

## 만들 때 임시로 쓴 곳

샘플을 쓸 때(10월 말) 스키마·컬럼 목록이 정해지지 않아 임시로 쓴 곳이다. 스키마는 1.5, 컬럼은 카탈로그(`catalog/`)로 정해졌다. 조건식 칸은 -461에서 카탈로그 이름으로 바꿨고, 나머지는 그대로 둔다.

- **조건식 컬럼**(-461 뒤):
  - 사용자: `applicant_car_value`, `applicant_monthly_income`, `applicant_total_assets`, `birth_date`, `graduation_date`, `is_basic_livelihood_recipient`, `is_engaged`, `is_household_head`, `is_job_seeker`, `is_married_or_engaged`, `is_near_poor`, `is_single_parent_support_target`, `is_university_student`, `owns_house`, `registered_disabled_relations`, `residence_sido`, `residence_sigungu`, `subscription_payment_count`, `university_location_sido`, `university_location_sigungu`, `workplace_sido`, `workplace_sigungu`
  - 세대원: `car_value`, `is_resident_together`, `monthly_income`, `owns_house`, `total_assets`. 대응 칸이 없는 옛 칸은 판정 불가 칸이다: `UNSUPPORTED|alive`, `UNSUPPORTED|is_basic_livelihood`, `UNSUPPORTED|is_disabled`, `UNSUPPORTED|is_near_poverty`, `UNSUPPORTED|lived_with_before_split`, `UNSUPPORTED|parents_divorced`, `UNSUPPORTED|single_parent_certified`
- **지역 값**: 시·군·구는 `"경기도 의정부시"`처럼 시·도를 앞에 붙인 문자열로 썼다. 같은 이름의 구(서울·부산 강서구)를 가르기 위해서다. U1에서 행정구역 코드로 바꿀 수 있다.
- **Q&A 조항**: HWP·HWPX Q&A도 Upstage가 쪽으로 나눠 파싱한다. 그 쪽 번호를 `page_index`로 썼다.
- **기타**: `post_snapshot_*`(LH 필수)는 비웠다. `s3_key`·`parse_result_s3_key`는 `sample/…` 자리표시다.
- **구리·남양주 샘플**: 문서 `source_label`은 PoC에서 내려받아 둔 파일 이름(`notice_26.08.05.pdf`)이다. 공급 배정을 담지 않아 4개 단지에 청년 배정이 모두 있는지는 이 샘플로 알 수 없다.

## ver1.2로 바꾼 것 (S15P31A303-152)

값은 그대로 두고 형식만 바꿨다.

| 바꾼 것 | 내용 |
| --- | --- |
| 객체 이름 | `application_route` → `apply_track`, `recruitment_unit` → `recruit_unit`, `supply_quota` → `supply_allocation`, `document_requirement` → `doc_requirement` |
| 필드 이름 | 위 객체의 `*_id`, `supply_category` → `supply_class`, `housing_type` → `house_type` |
| id 접두사 | `AR-` → `AT-`, `SQ-` → `SA-` |
| 코드값 | 대문자 SNAKE_CASE. `natural_key`·`applies_if_key`·`product_key`·셀 키 안의 코드도 대문자. 서류명(`name`)과 U1 컬럼 이름은 소문자 그대로 |
| 1.2에서 이름이 바뀐 코드 | `supply_frame` `per_unit`·`construction`·`search` → `UNIT`·`COMPLEX`·`SEARCH`, `apply_unit`·`attach_kind` `housing_type`·`recruitment_unit` → `HOUSE_TYPE`·`RECRUIT_UNIT`, 신청자 유형 `university` → `STUDENT`, `housing_benefit`(주거급여수급자) → `OTHER`(원문은 `source_label`) |
| 신청일 기준일 | `{"user": "application_date"}` → `{"context": "apply_date"}`(결정 60) |
| 새 필수 칸 | `notice_version.post_url`(게시글 주소), `doc_table_status` = `PRESENT`, 공고 전체 `recruit_group` 1행(`RG-…-1`, 이름 "전체", 근거는 공급 표 조항) + `recruit_unit.recruit_group_id`, `rule.source_order`(같은 경로·적용단위 안 배열 순서), `schedule_item.source_order`(배열 순서), `doc_requirement.validation_status` = `PASSED`, 추출 객체·조항의 `rule_revision` = 0 |

## ver1.5로 바꾼 것 (S15P31A303-278)

스키마 ver1.5 3.2(P20~P34) 가운데 샘플에 있는 객체만 바꿨다. 값은 그대로다.

| 바꾼 것 | 내용 |
| --- | --- |
| `schema_version` | `"1.2"` → `"1.5"`(판정 정답 케이스 `judgment_cases/`의 `judged.schema_version`도 같이) |
| 값참조표 근거 | `source_clause_id`(1개) → `source_clause_ids`(목록, P27) |
| 세대범위 키 | `household_scope.natural_key` 새 필수 칸(P22). `{경로 natural_key}\|{item}\|{구성원 관계 정렬}` |
| 중복 제한 해제 | `release_event` → `release_events: [{restriction_code, event}]`(P28, `schema_examples/duplicate-restriction-m08.json`) |
| 그 밖 | 공고 행동·주택의 `validation_status`(P31)는 샘플에 그 객체가 없어 넣지 않았다. `mymy_available`(P24)도 샘플에 없었다 |

## 검사

```sh
cd ai
uv run pytest tests/schema/test_extraction_samples.py
```

`tests/schema/test_extraction_samples.py`가 검사하는 것:
- 스키마 모델(`ExtractionResult`) 통과: 필수 필드, 값 목록(4.2), 조건식 문법(4.4)
- 객체 간 참조(규칙 → 경로·세대범위·값참조표, 조건식 → 세대범위·값참조표·서류요건, 근거 → 조항, 조항 → 문서)
- `natural_key` 중복
- 규칙·값참조표의 숫자가 근거 조항 원문에 있는지
- 제주 샘플의 티켓 완료 기준(청년 경로, 1·2·3순위, 소득·자산 규칙, 모든 규칙의 기준일)

모델 밖의 검사(참조·중복·숫자)는 이 샘플 시험에 남아 있고, 실제 추출 결과의 같은 검사는 `validate/`(227)가 한다.

## backend 테스트 픽스처 (S15P31A303-299)

`export_backend_fixture.py`가 제주 청년매입·SH 행복주택·청년 전세임대 3건을 실제 적재 코드(`save_notice_revision`)로 테스트 PostgreSQL에 넣고, 생긴 행을 `backend/src/test/resources/notice/sample-notices.sql`로 내보낸다. backend 공고 상세 API(A14~A17) 테스트가 쓴다. 샘플이나 추출 계약·DDL이 바뀌면 다시 만든다. 실행 방법은 스크립트 머리말에 있다.
