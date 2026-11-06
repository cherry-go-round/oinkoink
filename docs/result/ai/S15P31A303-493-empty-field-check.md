# S15P31A303-493 — 화면·판정이 읽는 추출 칸의 빈 칸 점검과 null 기준 정리

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-493
- 브랜치: `fix/S15P31A303-493-empty-field-check`
- 계획서: [S15P31A303-493-empty-field-check.md](../../plan/ai/S15P31A303-493-empty-field-check.md)
- 한 줄 요약:
  - 화면·판정이 읽는 추출 칸 18개를 정하고, 11/06 공개 9건의 빈 칸을 세는 도구를 만들었다.
  - 늘 비어 있던 `schedule_pattern`을 일정·서류 단계로 채운다. 9건 중 5건이 채워진다.
  - API 명세에 「추출 값이 빌 때」 절을 더했다.

## 2. 구조

| 파일 | 변경 |
| --- | --- |
| `ai/src/oinkoink_ai/extract/schedule_pattern.py` | 새 파일. `build_schedule_pattern`이 일정·서류 단계·본문으로 절차 유형을 정한다 |
| `ai/src/oinkoink_ai/worker/pipeline.py` | 서류 정리(`finish_notice_docs`) 뒤에 부르고, 값을 공고 버전에 넣는다 |
| `ai/src/oinkoink_ai/evaluation/empty_fields.py` | 새 파일. 추출 결과 JSON에서 읽는 칸의 빈 수와 원문 신호를 마크다운 표로 낸다 |
| `ai/tests/extract/test_schedule_pattern.py` | 새 시험 8개 |
| `ai/tests/evaluation/test_empty_fields.py` | 새 시험 3개 |
| `docs/api/notice-analysis-api.md` | 「Reference · 추출 값이 빌 때」 절, 변경 이력, `statusFlow`의 `schedule_pattern` 문장 |
| `docs/plan/ai/S15P31A303-493-empty-field-check.md` | 구현 중 바뀐 `schedule_pattern` 규칙을 고쳐 적었다 |

## 3. 코드

### 읽는 칸 목록

BE 코드의 SQL에서 `housing.*` 열과 `payload_json` 키를 모으고, 판정 엔진(`ai/src/oinkoink_ai/judgment`)과 API 명세에서 찾았다. 그중 비는 일이 있고 비면 화면이나 판정이 달라지는 칸 18개를 `READ_FIELDS`에 두었다. 연결 ID(`apply_track_id` 등)·진단용 칸(`failure_reasons`)·비는 게 정상인 조건식 칸은 넣지 않았다.

### 빈 칸 보고(11/06 공개 9건, 493 재생본)

「확인」은 원문에 그 값이 있을 수 있다는 신호(예: 「전용면적」 「총 n호」)가 있다는 뜻이다.

| 칸 | 읽는 곳 | 빈 수 | 공고(빈 수/행 수) |
| --- | --- | --- | --- |
| `notice_version.schedule_pattern` | BE 중복신청 대조(188) | 4/9 | jeonse 1/1, dd 1/1, gimje 1/1, iksan 1/1 |
| `recruit_group.total_units` | BE 공고 카드·상세 「총 n호」 | 6/9 | jeju 1/1 확인, jeonse 1/1 확인, sh 1/1 확인, jb 1/1, dd 1/1 확인, jeongseon 1/1 확인 |
| `recruit_unit.sido` | DB 지역 연결(지역 필터), 판정 근무지 | 4/47 | jeonse 3/3 확인, dd 1/1 |
| `recruit_unit.sigungu` | DB 지역 연결(지역 필터), 판정 근무지 | 5/47 | jeonse 3/3 확인, jb 1/1 확인, dd 1/1 |
| `rent_condition.deposit` | BE 임대조건 표 | 6/61 | jeonse 3/4 확인, jb 1/1 확인, dd 2/2 확인 |
| `rent_condition.monthly_rent` | BE 임대조건 표 | 9/61 | jeju 2/2 확인, jeonse 4/4 확인, jb 1/1 확인, dd 2/2 확인 |
| `rent_condition.exclusive_area_m2` | BE 임대조건 표 | 16/61 | jeju 2/2 확인, jeonse 4/4 확인, sh 1/41 확인, jb 1/1 확인, dd 2/2 확인, jeongseon 4/4 확인, iksan 2/2 확인 |
| `rent_condition.house_type` | BE 임대조건 표 | 9/61 | jeju 2/2, jeonse 4/4, jb 1/1, dd 2/2 |
| `rent_condition.lease_term` | BE 임대조건 표 | 47/61 | jeonse 3/4 확인, sh 41/41 확인, dd 1/2 확인, iksan 2/2 확인 |
| `rent_condition.market_rate_ratio` | BE 임대조건 표·공고 목록 | 59/61 | jeonse 4/4, sh 41/41, jb 1/1 확인, dd 2/2, gimje 2/2, gongju 3/3, jeongseon 4/4, iksan 2/2 |
| `schedule_item.starts_at` | BE 일정·다음 일정 | 3/44 | jeju 2/7, gimje 1/2 |
| `schedule_item.ends_at` | BE 일정·다음 일정 | 20/44 | jeju 5/7, sh 3/6, jb 4/10, dd 2/4, gimje 1/2, gongju 2/5, jeongseon 2/7, iksan 1/2 |
| `selection_method.tie_breaker` | BE 공고 상세 선정방식 | 10/20 | jeonse 1/1, sh 7/10, jeongseon 1/3, iksan 1/1 |
| `selection_method.waitlist_validity` | BE 공고 상세, 중복신청 대조 | 18/20 | jeonse 1/1, sh 10/10 확인, jb 1/1, dd 1/1, gimje 1/1, gongju 1/1, jeongseon 3/3 |
| `selection_method.points_max` | 판정 가점 | 19/20 | jeju 1/1 확인, jeonse 1/1, sh 9/10 확인, jb 1/1 확인, dd 1/1, gimje 1/1 확인, gongju 1/1 확인, jeongseon 3/3 확인, iksan 1/1 확인 |
| `supply_allocation.allocation_group_id` | BE 공급 호수 합 | 28/318 | jeju 1/1, sh 23/313, jb 1/1, jeongseon 3/3 |
| `apply_track.type_condition` | 판정 신청 경로 자격 | 12/20 | jeju 1/1, jeonse 1/1, sh 4/10, jb 1/1, dd 1/1, gimje 1/1, gongju 1/1, jeongseon 1/3, iksan 1/1 |
| `duplicate_restriction.release_events` | BE 중복신청 대조 | 10/12 | sh 2/2, gimje 2/2, gongju 2/2, jeongseon 2/2, iksan 2/2 |

### 원문 대조 표본 — 「원래 없음」과 「놓침」

「확인」이 붙은 칸 가운데 화면에 보이는 것부터 원문과 맞춰 보았다.

| 칸 | 공고 | 원문 | 판정 |
| --- | --- | --- | --- |
| `total_units` | 제주 | 「공급대상 주택 : 총 23호(제주시)」 | 놓침 |
| `total_units` | SH | 「공급현황 : 총 1,484호」 | 놓침 |
| `total_units` | 청년전세 | 「1. 공급호수 : 7,000호」 | 놓침 |
| `exclusive_area_m2` | 익산 | 주택형별 면적 표: 26A 주거전용 26.5195㎡ | 놓침(임대조건 표와 다른 표) |
| `exclusive_area_m2` | 정선 | 31A·44A 임대조건 표에 「세대당 계약면적」 칸 | 놓침 |
| `exclusive_area_m2` | 청년전세·든든 | 전세임대는 집을 직접 찾는다 | 원래 없음 |
| `monthly_rent` | 제주 | 「시중 시세의 40%(임대보증금 100만원)」, 월세는 주택별 | 원래 없음 |
| `deposit`·`monthly_rent` | 전북 | 「시중 시세 30% 수준」, 금액은 주택별 | 원래 없음 |
| `market_rate_ratio` | 전북 | 「시중 시세 30% 수준의 임대조건」 | 놓침 |
| `lease_term` | SH | 「2년 단위로 계약을 갱신…최대 거주기간」 계층별 10·14·20년 | 놓침(계층별) |
| `waitlist_validity` | SH | 「예비입주자 자격 유효기간은 별도로 없으나」 「유효기간은 영구」 | 놓침(기간이 아닌 값) |
| `recruit_unit.sido` | 청년전세·든든 | 「광역시」 「기타 도」 「전체」 | 원래 없음(492와 같음) |

`points_max`의 「확인」은 「가점」 낱말이 넓게 걸린 것이다. 가점제가 아닌 공고도 걸려서 이번에는 대조하지 않았다.

### `schedule_pattern`

계획의 규칙을 원문을 보고 두 군데 고쳤다.

1. 물색형(SEARCH)은 비운다.
2. 서류제출 대상 발표가 있거나, 서류 제출이 당첨 발표보다 앞이면 `DOCS_FIRST`. BE 신청 흐름(`ApplicationFlowRule`)과 같은 비교다. 둘 다 확정 날짜면 날짜로, 아니면 공고 기재 순서로 비교한다.
3. 서류 제출이 당첨 발표보다 뒤면 `WIN_FIRST`.
   - 계획의 「당첨 발표만 있으면 `WIN_FIRST`」는 뺐다.
   - 전북 일반매입은 서류 제출 일정 없이 당첨 발표만 있지만, 실제로는 방문접수 때 서류를 낸다.
4. 서류 제출 일정이 없고 서류가 모두 신청·계약 단계면 `DOCS_AT_APPLY`.
   - 본문이 「서류제출 대상자」를 말하면 비운다.
   - 김제·익산 원문은 「현장방문 신청자 : 접수시점에 제출 / 인터넷‧모바일 신청자 : 서류제출대상자로 확정된 후」다. 한 공고에 두 절차가 섞여 있다.
5. 그 밖에는 비우고 `P6b 절차 유형 모름` 표시를 남긴다.

결과는 다음과 같다.

| 값 | 공고 |
| --- | --- |
| `DOCS_FIRST` | 제주·SH·정선·공주 |
| `DOCS_AT_APPLY` | 전북 |
| 비움 | 김제·익산(신청 방법마다 다름), 청년전세·든든(물색형) |

공주도 현장 신청은 접수 때 서류를 낸다. 하지만 인터넷 신청의 서류제출 대상 발표 일정이 따로 있어 2번 규칙을 따른다.

BE 영향은 다음과 같다.

- 188 대조는 서류 제출 제한(`DOC_SUBMITTED`)에서만 `DOCS_AT_APPLY`를 쓴다. 9건 중 그 제한이 있는 공고는 제주(`DOCS_FIRST`)뿐이라, 지금 나가는 안내는 바뀌지 않는다.
- 신청 흐름 `statusFlow`는 이 값을 읽지 않는다. 명세 문장만 「AI가 채우지만 비는 공고가 있어 일정 순서로 정한다」로 고쳤다.

### null 기준

- API 명세에 「Reference · 추출 값이 빌 때」 절을 더했다.
  - 칸마다 쓰는 곳, 비는 경우, 9건 빈 수, 비었을 때 화면 처리를 적었다.
  - 응답 필드별 `null` 처리는 이미 명세에 있어 바꾸지 않았다.
- 지금 스키마는 「원문에 없음」과 「AI가 못 찾음」을 구별하지 않는다. 그래서 BE·FE는 `null`을 「모름」으로 다루라고 적었다.
  - 「개별 안내」는 칸마다 따로 표시한다(일정 `date_status`, 임대조건 `valueStatus`).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`에서 `uv run pytest -q tests/extract/test_schedule_pattern.py tests/evaluation/test_empty_fields.py` | 11 passed |
| `ai/`에서 `uv run pytest -q` | 1455 passed, 38 skipped |
| `uv run ruff check .`, `uv run ruff format --check .` | 통과 |
| 9건 재생: `shim/2026-11-06/493-run/replay_all.sh` | 9건 모두 종료 코드 0, 추정 크레딧 0. 키를 `dummy-no-call`로 두어 LLM·Upstage를 부를 수 없다 |
| 492 재생본과 비교(`493-run/compare.txt`) | 바뀐 것은 5건의 `notice_version.schedule_pattern`뿐이다. 다른 객체와 나머지 4건은 같다. 김제·익산에 `P6b 절차 유형 모름` 표시 |
| 평가: `uv run python -m oinkoink_ai.evaluation --extraction-dir 493-run` | 492 재생본 보고서와 실행 정보(`created_at`·`run_id`·`git_commit`) 밖에서 같다 |
| 빈 칸 보고: `uv run python -m oinkoink_ai.evaluation.empty_fields 493-run/*/out/extraction-result.json` | 위 표 |
| `git diff --check` | 문제 없음 |

- 생략·실행 불가 항목과 이유:
  - DB 적재는 하지 않았다. `schedule_pattern`이 지금 안내를 바꾸지 않아 다음 배치에서 함께 들어가도 된다고 본다.
  - BE와 null 기준을 맞추는 일은 MR에서 BE 리더가 명세 절을 보는 것으로 한다(계획서 열린 질문의 추천).
- 최신 기준 브랜치 반영 여부: `origin/develop`(`432cf58`)에서 브랜치를 만들었다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「BE와 맞춘다」: 명세 초안까지만 했다. BE 리더 확인이 남았다.
  - 리뷰와 develop Merge.
- 후속 티켓 초안:
  - **코드로 채우기(크레딧 0):**
    - 「총 n호」·「공급호수 : n호」 줄로 `total_units` 채우기(제주·SH·청년전세)
    - 주택형별 면적 표로 `exclusive_area_m2` 채우기(익산·정선)
    - 「시중 시세 n% 수준」 줄로 `market_rate_ratio` 채우기(전북)
    - 492·493처럼 추출 뒤 원문을 읽어 채운다.
  - **지시 고치기(크레딧):**
    - SH `lease_term`(계층별 최대 거주기간)과 `waitlist_validity`(「영구」 「별도로 없음」)
    - 데이터 묶음 지시를 바꾸고 SH를 다시 불러야 한다. 상한은 SH 공고 전체 재호출 실측(11/06) 34,194크레딧이다. 데이터 묶음만이면 그보다 적다.
- 남은 작업·위험:
  - `schedule_pattern` 4번 규칙은 LLM이 뽑은 서류 단계(`doc_stage`)에 기댄다. 서류 단계가 틀리면 값도 틀린다.
  - 「서류제출 대상자」 낱말이 다른 뜻으로 나오는 공고는 비워 둘 수 있다.
  - 빈 칸 보고의 신호는 낱말만 본다. 「확인」은 대조할 후보일 뿐이다.
  - `points_max`·`ends_at`·`tie_breaker`·`type_condition`은 이번에 원문과 대조하지 않았다.
