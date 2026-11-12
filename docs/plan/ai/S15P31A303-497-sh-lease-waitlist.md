# S15P31A303-497 — SH 임대기간·예비자 유효기간 추출 보완(묶음 경계 확인 후 지시·스키마)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-497
- 브랜치: `fix/S15P31A303-497-sh-lease-waitlist`
- 완료 기준:
  - [ ] 저장된 파싱 결과로 묶음을 다시 만들어(크레딧 0) 두 근거 조항이 임대조건·선정방식 묶음 입력에 들어 있는지 확인한다
  - [ ] 묶음 밖이면 참조를 붙이거나 코드 후처리로, 묶음 안이면 지시 수정으로 고칠지 정하고 계획서에 적는다
  - [ ] waitlist_validity가 「영구」「별도로 없음」을 담을지 정한다. 스키마·BE(공고 상세·188 대조)·API 명세 영향을 확인하고 BE와 맞춘다
  - [ ] 계층별 최대 거주기간(10·14·20년)을 lease_term에 어떻게 담을지 정한다(공급 대상별 행 또는 note)
  - [ ] 재호출이 필요하면 대상 묶음과 예상 크레딧을 먼저 확인받는다(상한: SH 공고 전체 재호출 11/06 실측 34,194)
  - [ ] 바뀐 뒤 empty_fields 보고·평가로 두 칸이 채워지고 다른 결과가 나빠지지 않았는지 확인한다
  - [ ] 결과 문서 작성, 리뷰와 develop Merge

## 확인한 것(11/10, 크레딧 0)

SH 2차 행복(`NV-SH428-1`)의 저장된 파싱 결과를 지금 develop 코드로 다시 묶었다.

| 칸 | 근거 조항 | 들어간 묶음 | 결론 |
| --- | --- | --- | --- |
| 예비자 유효기간 `selection_method.waitlist_validity` | `C-0399` 「◯ 예비입주자」 「…유효기간은 영구」 | **SELECTION(선정방식) 묶음 입력에 있다**(B42·CONVERSION에도) | 묶음 안이다. 칸 모양(`value`·`unit`·`start_event` 필수)이 「영구」를 담지 못해 비었다 → **스키마·지시** |
| | `C-0051` 「예비입주자 자격 유효기간은 별도로 없으나」 | B03(안내 묶음, 건너뜀)·CONVERSION·DUPLICATE·ACTIONS | SELECTION에는 없다. `C-0399`로 충분하다 |
| 임대기간 `rent_condition.lease_term` | `C-0387` 「O8 최대 거주기간 및 갱신계약」 표(대학생·청년 6년, 자녀 있으면 10년, 고령자·주거급여 20년 등) | B41(「5-3 신청 시 유의사항 > ○ 재공급」 조건 묶음)·ACTIONS | **임대조건 데이터 묶음(B07·B08-1~6·B09) 밖이다** → 지시만 고쳐서는 채워지지 않는다 |

BE 영향:

- **중복신청 대조(188, `JdbcMultipleApplicationReviewQueryRepository.waitlistEnd`):** 유효기간 값이 없으면 끝 날짜가 null이고, `RESERVE_HOLD`는 끝 날짜가 null이면 보류가 계속된다. 「영구」는 끝 날짜 null이 맞으므로 **188은 바꿀 것이 없다.**
- **공고 상세 선정방식(`JdbcNoticeQueryRepository.waitlistValidity` → `SelectionMethodsResponse.waitlistValidity`):** 값·단위·시작 이벤트가 다 있어야 내린다. 「영구」를 보여 줄 칸이 없다.
- **임대조건(`leaseTerm {initialYears, renewals, maxYears, note}`):** 주택 상세 「최대 거주기간」으로 이미 보인다(API 명세). 칸을 채우기만 하면 BE·FE를 바꿀 필요가 없다.

## 결정할 것과 추천

### A. 예비자 유효기간 「영구·별도 없음」

| 안 | 내용 | 영향 |
| --- | --- | --- |
| **A1(추천)** | `WaitlistValidity`에 `no_limit: bool`(기본 false)을 더하고, true면 `value`·`unit`·`start_event`를 비워도 된다. 지시: 「별도 유효기간 없음·영구」는 `{"no_limit": true}` | 스키마 칸 추가(이전 결과와 호환). BE `waitlistValidity`에 `noLimit` 칸, API 명세 선정방식 표에 한 줄. FE는 「유효기간 없음」 문구 하나(예원님). 188은 그대로 |
| A2 | 스키마를 바꾸지 않고 「영구」는 지금처럼 null로 둔다 | 바꿀 것 없음. 화면은 「유효기간 정보 없음」과 「영구」를 구별하지 못한다. 493 빈 칸 점검에서 계속 빈 칸으로 보인다 |

### B. 계층별 최대 거주기간

| 안 | 내용 | 비용 |
| --- | --- | --- |
| **B1(추천)** | 공고 단위 「임대기간」 모으기 묶음을 하나 둔다(지금의 전환 기준 `CONVERSION` 묶음과 같은 방식). 제목·본문에 「최대 거주기간·계약기간·갱신」이 있는 조항을 모아 LLM이 `lease_term` 하나를 내고, 후처리가 `lease_term`이 빈 임대조건 행에 넣는다. 계층별 차이는 `note`에 적는다(예: 「계약 2년, 2년 단위 갱신. 최대: 대학생·청년 6년(자녀 있으면 10년), 신혼부부 6년(자녀 있으면 10년), 고령자·주거급여 20년」). `max_years`는 계층이 하나일 때만 채운다 | SH 재호출 1묶음 약 1,000크레딧. 앞으로 배치 공고마다 작은 호출 1개 |
| B2 | `C-0387` 같은 조항을 임대조건 데이터 묶음마다 참조로 붙인다 | SH 임대조건 묶음 8개 재호출 약 14,000크레딧. 앞으로 임대조건 묶음마다 입력이 는다 |
| B3 | 공급 대상(계층)별로 임대조건 행을 나눈다 | 임대조건 행 모양이 바뀌어 BE·FE 영향이 크다. 이번 범위 밖 |

## 할 일 — 파일 단위(A1·B1 기준)

- AI
  - `ai/src/oinkoink_ai/schema/models.py`: `WaitlistValidity.no_limit`, 검사(false면 세 칸 필수). `uv run python -m oinkoink_ai.schema.export`로 스키마 JSON 갱신
  - `ai/src/oinkoink_ai/extract/llm_models.py`·`prompts.py`: 선정방식 지시에 「영구·별도 없음 → no_limit」, 임대기간 모으기 묶음 지시와 출력 모델
  - `ai/src/oinkoink_ai/extract/bundles.py`: `LEASE` 모으기 묶음(전환 기준 묶음과 같은 틀)
  - `ai/src/oinkoink_ai/validate/notice_data.py`(또는 데이터 마무리): 공고 단위 `lease_term`을 빈 임대조건 행에 채움
  - `ai/src/oinkoink_ai/evaluation/empty_fields.py`: `no_limit`이면 빈 칸으로 세지 않음
  - 테스트: 스키마, 묶음, 후처리, empty_fields
- BE
  - `JdbcNoticeQueryRepository.waitlistValidity`·`NoticeQueryRepository.WaitlistValidity`·`SelectionMethodsResponse.WaitlistValidity`: `noLimit`. 값이 없고 `noLimit`이면 `{value: null, unit: null, startEvent: null, noLimit: true}`
  - 테스트, `NoticeDetailExamples`
- 문서: `docs/api/notice-analysis-api.md` 선정방식 표·변경 이력, 결과 문서
- FE(예원님 영역): 「유효기간 없음」 표시. 이번 MR에서는 API 칸까지만 내고, FE 표시는 예원님께 추천안으로 전한다

## 다시 부르기

- SH `NV-SH428-1`: SELECTION 1묶음(유효기간) + 새 LEASE 1묶음. **약 2,000크레딧(GMS)**. 나머지는 차수 5 기록·488 기록을 재생한다.
- 정확한 대상·크레딧은 코드 뒤 dry-run으로 다시 확인받는다.
- 적재는 488처럼 공개 차수 사본에 바뀐 선정방식·임대조건 칸만 바꿔 넣는다(SH 차수 5 기록이 없어서).

## 검증

- AI: `uv run pytest`, `ruff check`·`ruff format --check`, `compileall`
- BE: `./gradlew build`(JDK 21)
- empty_fields: SH 결과로 `rent_condition.lease_term`·`selection_method.waitlist_validity` 빈 칸이 0에 가까워지는지
- 평가: SH·정선 평가가 나빠지지 않는지(17/17, 14/14)

## 하지 않을 것

- 계층별 임대조건 행 나누기(B3), SH 밖 공고 일괄 재호출, FE 화면 구현

## 열린 질문

- A: A1(`no_limit` 칸 추가, BE·API 한 칸) 또는 A2(그대로 null)
- B: B1(공고 단위 임대기간 묶음) 또는 B2(임대조건 묶음마다 참조)
