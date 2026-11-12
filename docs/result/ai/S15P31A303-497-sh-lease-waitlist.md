# S15P31A303-497 — SH 임대기간·예비자 유효기간 추출 보완(묶음 경계 확인 후 지시·스키마)

## 1. 머리말

- 티켓: [S15P31A303-497](https://ssafy.atlassian.net/browse/S15P31A303-497)
- 브랜치: `fix/S15P31A303-497-sh-lease-waitlist`
- 계획서: [S15P31A303-497-sh-lease-waitlist.md](../../plan/ai/S15P31A303-497-sh-lease-waitlist.md)
- 한 줄 요약: 예비자 유효기간은 근거가 선정방식 묶음에 있었지만 칸 모양이 「영구」를 담지 못했고, 최대 거주기간 표는 임대조건 묶음 밖에 있었다. `WaitlistValidity.no_limit`과 공고 단위 임대기간(LEASE) 묶음을 더해 SH 2차 행복의 두 칸 빈 칸이 10/10 → 0, 45/45 → 0이 됐다. BE·API에 `noLimit`을 더했다. GMS 875크레딧.

## 2. 구조

| 파일 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/schema/models.py`, `ai/schema/extraction-result-1.5.schema.json` | `WaitlistValidity.no_limit`. true면 value·unit·start_event를 비우고, 아니면 셋 다 필수 |
| `ai/src/oinkoink_ai/extract/lease.py`(새 파일) | 공고 단위 임대기간 변환(`convert_lease_extraction`)과 빈 임대조건 행 채우기(`set_lease_terms`) |
| `ai/src/oinkoink_ai/extract/bundles.py` | `LEASE` 모으기 묶음(최대 거주기간·계약기간 N년·N년 단위 갱신 문형) |
| `ai/src/oinkoink_ai/extract/llm_models.py`, `prompts.py`, `rules.py`, `__init__.py` | `LLMLeaseExtraction`, 임대기간 지시, `extract_lease_terms`, 선정방식 지시의 `no_limit`. 지시 497-v1 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | LEASE 묶음 호출과 데이터 마무리 뒤 `set_lease_terms` |
| `ai/tests/extract/test_lease.py`(새 파일), `test_convert.py`, `test_rules.py`, `ai/tests/worker/test_pipeline.py` | 테스트 |
| `backend/.../notice/application/NoticeQueryRepository.java`, `dto/response/SelectionMethodsResponse.java`, `NoticeSelectionService.java`, `infrastructure/JdbcNoticeQueryRepository.java` | `WaitlistValidity.noLimit`. DB에 `{"no_limit": true}`면 `{null, null, null, true}` |
| `backend/src/test/.../JdbcNoticeQueryRepositoryTest.java`, `NoticeSelectionRulesTest.java` | DB 읽기·서비스 테스트 |
| `docs/api/notice-analysis-api.md` | A5 `waitlistValidity.noLimit`, 변경 이력 |

Git 밖(`shim/2026-11-10/`): `load-497/`, `load-497.tar`(적재 꾸러미), `497/`(합치기 스크립트·dry-run·평가 결과·GMS 로그)

## 3. 원인과 결정

### 3.1 묶음 경계(크레딧 0)

| 칸 | 근거 조항 | 들어간 묶음 | 원인 |
| --- | --- | --- | --- |
| `selection_method.waitlist_validity` | `C-0399` 「예비입주자에게 부여된 순번의 유효기간은 영구입니다」 | SELECTION 묶음 안 | 칸 모양(값·단위·시작 이벤트 필수)이 「영구」를 담지 못한다 |
| `rent_condition.lease_term` | `C-0387` 「O8 최대 거주기간 및 갱신계약」 표 | B41(「5-3 신청 시 유의사항 > ○ 재공급」 조건 묶음)·ACTIONS | 임대조건 데이터 묶음(B07·B08-1~6·B09) 밖이다 |

### 3.2 예비자 유효기간(계획 A1)

- `{"no_limit": true}`로 담는다. 기간이 있는 공고는 지금과 같다(저장 JSON에 `"no_limit": false`가 붙는다).
- BE 공고 상세(A5)는 `noLimit`을 내린다. FE 「유효기간 없음」 표시는 예원님 몫이다.
- 중복신청 대조(-188 `waitlistEnd`)는 바꾸지 않았다. 값이 없으면 끝 날짜가 null이고, 예비자 보류(`RESERVE_HOLD`)가 이어진다. 「영구」와 맞다.
- 공개 차수 5의 대학생 일반공급에는 `{2, YEARS, WINNER_ANNOUNCE}`가 있었다. 근거(`C-0184`·`0185`·`0399`) 어디에도 「2년」이 없다. 새 추출대로 영구로 바꿨다.

### 3.3 임대기간(계획 B1)

- 공고 단위 `LEASE` 묶음은 지금의 전환 기준·금액 기준 묶음과 같은 방식이다. 최대 거주기간·계약기간·갱신 문형이 있는 조항을 모으고, 서식·서류 목록 절은 보지 않는다.
- LLM은 공고 전체의 `lease_term` 하나를 낸다. 계층마다 최대 거주기간이 다르면 `max_years`를 비우고 `note`에 대상별로 적는다.
- 데이터 마무리 뒤 `lease_term`이 빈 임대조건 행에만 넣고 근거 조항을 더한다. 임대조건 묶음이 이미 뽑은 값은 바꾸지 않는다.
- SH 결과: `{"initial_years": 2, "note": "2년 단위 갱신. 최대 거주기간은 입주자격별로 다름: 대학생·청년 10년(…), 신혼부부(예비신혼부부·한부모가족 포함) 무자녀 10년·자녀 1명 이상 14년, 고령자·주거급여수급자 20년. …"}`
- 계층별 임대조건 행 나누기(B3)는 하지 않았다.

## 4. 다시 부르기와 적재 꾸러미

- SH `NV-SH428-1`의 SELECTION(769)·LEASE(106)만 GMS로 불렀다. **875크레딧**이고, 예상(약 2,000)보다 적다. 나머지는 기록을 재생했다.
- 적재 꾸러미는 488과 같이 공개 차수 5 사본에 두 칸만 넣었다(`merge497.py`). 선정방식 10개 `waitlist_validity`, 임대조건 45행 `lease_term`과 근거 `C-0387` 행 3개다.
- `load_497.py`는 `WaitlistValidity.no_limit`이 없는 이미지에서는 멈춘다. 지금 서버 이미지는 이 칸을 받지 않으므로, **이 MR이 머지·배포된 뒤에 적재한다.**

## 5. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest -q`(ai) | 1950 passed, 55 skipped(DB) |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| `uv run python -m oinkoink_ai.schema.export` | 스키마 JSON 갱신 |
| `./gradlew build`(backend, JDK 21) | 성공. 테스트 1513개, 실패·건너뜀 0 |
| dry-run(0크레딧) | SH LEASE 묶음 조항 3개(2,948자, `C-0011`·`0386`·`0387`), SELECTION에 `C-0399` 있음 |
| `empty_fields`(적재 꾸러미) | `rent_condition.lease_term` 0/45, `selection_method.waitlist_validity` 0/10(전에는 45/45·10/10) |
| 평가(적재 꾸러미 + 정선 공개 차수, 엔진 0.6.6) | SH 17/17·경로 37/37, LH 행복(정선) 14/14, 잘못된 판정 0 |
| 적재 꾸러미 `ExtractionResult` 검증 | 통과 |

- 생략·실행 불가 항목: 서버 적재(배포 뒤로 미룸)
- 최신 기준 브랜치: `origin/develop`에서 브랜치를 땄다.

## 6. 남은 것·위험

- 미충족 완료 기준
  - 리뷰와 develop Merge
  - 서버 적재: 배포 뒤 `load-497.tar`. check → load → verify
  - BE 확인: 공개 API 칸 추가라 BE 담당 확인이 필요하다
- 남은 작업·위험
  - **앞으로의 공고:** 거의 모든 공고에 LEASE 묶음이 생긴다. 배치에서는 공고당 작은 호출(약 100크레딧)이 하나 는다.
  - **기록 재생:** 예전 기록만으로 다시 추출할 때는 기록이 없는 LEASE 묶음에서 멈추므로 `--live LEASE`를 함께 준다.
  - **FE:** `noLimit`이면 「유효기간 없음」을 보여야 한다. 지금 FE는 `waitlistValidity`의 값이 null이면 문구를 만들지 못할 수 있다(예원님께 전달).
  - **다른 공고:** 이미 공개된 SH 밖 공고는 다시 추출하기 전까지 두 칸이 그대로다.
