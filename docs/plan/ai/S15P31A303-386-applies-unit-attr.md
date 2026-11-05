# S15P31A303-386 — 판정 엔진 적용 대상 조건(applies)과 unit_attr

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-386 (11/03 -275에서 나눔)
- 브랜치: `feat/S15P31A303-386-applies-unit-attr` (develop `f80b87d`에서 분리)
- 완료 기준:
  - [ ] 샘플로 `applies` 응답이 나오고 테스트 통과
  - [ ] 모집단위별 결과가 갈리는 경우의 n/m 테스트 통과
  - [ ] A17 `appliesToMe`가 판정 기록으로 채워짐
  - [ ] 리뷰와 develop Merge

### 명세 재점검 (Drive 「FE-BE API 명세서(11/02)」, 노션 11/02 16:23, 지난 확인과 같음)

- A17 `condition`: `{key, appliesToMe, missingFields}`. `key`는 추출 `applies_if_key`(예: `INCOME=NONE`, `RANK=1`, `RANK=2,3`). `appliesToMe`는 「내 판정 기록의 applies 값 TRUE · FALSE · UNKNOWN. 판정 기록이 없으면 null」, `missingFields`는 UNKNOWN일 때 A3과 같은 모양이다.
- 정렬: `appliesToMe` TRUE → null · UNKNOWN → FALSE. FALSE 행도 내리고 FE가 접는다.
- A17 추가 확인에 「`applies_if_key` 키 목록(FE 표기용) — AI(추출)」이 아직 열려 있다.
- A16 일정 `condition`은 「추출 일정에 해당 칸이 없어 늘 null」(저장소 명세 -299). 그래서 일정 `applies`는 엔진이 내도 지금 화면에는 나오지 않는다.
- A18 전환 기준 `target_restriction`: 「엔진 `applies` 대상에 없다. 1차는 안내만」(-314 몫).

## 지금 상태

- **BE는 이미 연결돼 있다**: -299 `RentApplicabilityService`가 판정 기록 응답의 `applies` 중 `RENT_CONDITION`을 읽어 A17 `appliesToMe`·`missingFields`로 옮긴다(`RentApplicabilityServiceTest`는 가짜 응답으로 확인). 엔진이 `applies`를 늘 빈 목록으로 내서 화면에는 모두 `null`이다.
- **엔진**: 계약 `Applies(object, id, applies, missing_fields)`와 `DetailResponse.applies`만 있고 채우지 않는다. `unit_attr` 피연산자는 `UNSUPPORTED`(NEEDS_REVIEW)로만 낸다(`operands.py`). 모집단위 결과는 경로 결과 그대로다(D20, `engine.py`).
- **샘플 데이터** (4건):

  | 샘플 | 행 | `applies_if_key` | `applies_if`(조건식) |
  | --- | --- | --- | --- |
  | 제주 청년매입 | 임대조건 RC-M08-rank1 / rank23 | `RANK=1` / `RANK=2,3` | 없음 |
  | 행복주택(SH428) | 임대조건 RC-SH428-02 / 03(청년) | `INCOME=PRESENT` / `INCOME=NONE` | 없음 |
  | 행복주택(SH428) | 일정 SI-SH428-apply-online / visit | `CHANNEL=ONLINE` / `CHANNEL=VISIT` | 없음 |
  | 나머지 행 | | `ALL` | 없음 |

  - 추출 지시(`extract/prompts.py`)는 조건식을 만들지 않고 짧은 키만 쓰게 한다(「순위·소득 유무처럼 조건마다 금액이 다르면 applies_if_key로 가릅니다」). 그래서 **엔진이 키를 읽어야 한다**(열린 질문 1).
  - `unit_attr`를 쓰는 규칙은 샘플·개발 DB 어디에도 없다. 추출 지시 예시에만 `{"unit_attr": "gu"}`가 있다. 모집단위 칸은 `sido`·`sigungu`·`gu`·`unit_kind`·`name` 등이다.

## 설계

### 1. `applies` (엔진 새 단계, `judgment/applies.py`)

행마다 아래 순서로 정한다. 대상은 임대조건·일정이다(전환 기준은 -314).

1. `applies_if_key`가 `ALL`이면 싣지 않는다(A17 `condition`이 `null`인 행).
2. 행에 조건식(`applies_if`)이 있으면 2단계 해석기로 계산한다. MET → TRUE, NOT_MET → FALSE, 그 밖 → UNKNOWN + 빠진 칸.
3. 조건식이 없으면 키를 읽는다(열린 질문 1·2·3).

   | 키 | 판단 | 모를 때 |
   | --- | --- | --- |
   | `RANK=1`, `RANK=2,3` | 행의 신청 구분 가점 기준 순위(신청서에서 고른 순위 → 예상 순위, -275와 같은 규칙)가 목록 안이면 TRUE, 밖이면 FALSE | UNKNOWN, 빠진 칸 `rank` |
   | `INCOME=PRESENT`, `INCOME=NONE` | 본인 `monthly_income` > 0이면 PRESENT, 0이면 NONE | UNKNOWN, 빠진 칸 `monthly_income`(본인 칸이 없거나 모름) |
   | 그 밖(`CHANNEL=…`, `OWNER=…` 등 사람 조건이 아닌 키·모르는 키) | 판단하지 않는다 | 싣지 않음(A17 `appliesToMe: null`) |

4. 행에 신청 구분(`apply_track_id`)이 있는데 그 신청 구분이 지원 불가(INELIGIBLE)여도 값은 그대로 낸다. 화면은 행 정렬만 바꾸기 때문이다.

### 2. `unit_attr`와 모집단위별 결과 (D19·D20)

- `unit_attr: <칸>`은 판정 중인 모집단위의 칸 값(`sido`·`sigungu`·`gu`·`unit_kind`·`name`·`criteria_group`)이다. 값이 비었으면 판정 불가(NEEDS_REVIEW, `NO_EVIDENCE`), 모르는 칸 이름이면 `UNSUPPORTED`.
- `unit_attr`를 쓰는 규칙이 있는 신청 구분만 모집단위마다 다시 계산한다. 그 신청 구분의 모집단위(D20 규칙 그대로)마다 맥락에 모집단위를 넣고 규칙을 평가 → 결합해 `units[].result`를 낸다. `unit_attr` 규칙이 없으면 지금처럼 모집단위 결과 = 신청 구분 결과다.
- **신청 구분 결과·조건 목록**(열린 질문 4): 신청서에서 모집단위를 골랐으면(`selected["recruit_unit"]`) 그 모집단위 결과, 안 골랐으면 모집단위 결과 중 최선(지원 가능 > 정보 필요 > 확인 필요 > 지원 불가, 같으면 공고 순서). `conditions[]`·순위·물을 칸·가점도 그 모집단위로 계산한 것을 쓴다.
- n/m: `notice.eligible_count`는 이미 `units[].result`를 세므로 그대로 갈린다.

### 3. BE

- 코드 변경 없음이 목표다. A17은 이미 `applies`를 읽는다.
- 할 일 3(「A17로 이어지는지 BE 테스트」): Python 엔진이 실제로 낸 `applies`(행복주택 소득 키)를 판정 기록 응답 JSON으로 넣고, `RentApplicabilityService`가 `appliesToMe`·`missingFields`로 옮기는지 확인하는 테스트를 더한다(-275의 엔진 JSON 읽기 테스트와 같은 방식).
- `oinkoink.judgment.engine-version` 기본값을 엔진과 같이 올린다(열린 질문 5).

## 할 일 — 파일 단위

- ai: `judgment/applies.py`(새), `judgment/engine.py`(applies 단계·모집단위별 계산 연결), `judgment/context.py`(판정 중인 모집단위), `judgment/operands.py`(`unit_attr`), `ENGINE_VERSION`
- ai 테스트: `tests/judgment/test_applies.py`(새: 제주 순위 키·행복주택 소득 키·사람 조건 아닌 키·조건식 있는 행), `tests/judgment/test_units.py`(새: `unit_attr` 규칙으로 모집단위 결과가 갈림 → n/m, 고른 모집단위, 모르는 칸), 182 정답 영향 확인(`applies`는 정답 칸이 아니고, `unit_attr` 규칙이 없어 다른 칸은 그대로일 것)
- backend: `RentApplicabilityServiceTest`(엔진 JSON), `application.yml` 엔진 버전
- 문서: 명세 A17 「BE 구현(-386)」 한 줄(키 해석 규칙), 판정 정답 README(`applies` 정답 칸 여부), 결과 문서

## 검증 — 단계 → 확인 방법

- ai: `uv run pytest`(판정 + 전체), `ruff check`·`ruff format --check`
- 샘플 `applies`: 제주(2순위 지원 가능 → `RANK=2,3` TRUE·`RANK=1` FALSE), 행복주택 청년(소득 있음 → `INCOME=PRESENT` TRUE·`NONE` FALSE, 소득 미입력 → 둘 다 UNKNOWN + `monthly_income`)
- n/m: 행복주택 모집단위 2곳(강동구·다른 구)에 `unit_attr: gu` 규칙을 붙인 테스트용 패치로 1/2
- backend: `./gradlew clean build`
- 화면 실 API: 로그인 회원·프로필 저장(-281)이 필요해 못 하면 이유를 적음
- 실데이터 키 확인(11/03 -341 첫 배치): 공주 국민임대 공고(임대조건 6행·일정 6행)를 재현님이 다시 적재하면 `applies_if_key`를 모아 해석표(`RANK`·`INCOME`)에 없는 키를 결과 문서에 적는다. 재적재 전이면 「확인하지 못함」으로 남긴다. 사람 조건 키가 새로 나오면 해석표에 더할지 그때 정한다(열린 질문 1-A 유지)

## 하지 않을 것

- 전환 기준 `applies`(CONVERSION_RULE, A18 -314)
- A16 일정 `condition` 채우기(명세상 늘 null. 바꾸려면 명세·FE와 정해야 함)
- `applies_if_key` 키 목록을 추출에 고정하기(AI 추출, 재현님 몫)
- 지역마다 다른 사실값(`{키: {행정구역 코드: 값}}`, 메모 M3)

## 열린 질문

11/03 사용자 확인: 1~5 모두 추천안대로 진행.

### 구현 중 정한 것 (11/03)

- **순위 기준 함수**: -275 가점의 「가점 기준 순위」를 `rank.find_base_rank`로 옮겨 가점과 `applies`가 같이 쓴다.
- **신청 구분이 없는 행**: 순위 키는 내 신청 구분(없으면 공고 대표 신청 구분)의 순위로 본다.
- **조건식이 해당 없음(NOT_APPLICABLE)이면**: UNKNOWN으로 낸다(빠진 칸 없음).
- **모집단위 칸 이름**: `sido`·`sigungu`·`gu`·`unit_kind`·`name`·`criteria_group`. 값이 비면 `NO_EVIDENCE`, 그 밖 이름·모집단위 없이 계산하면 `UNSUPPORTED`.
- **경로 식별**은 모집단위 없이 계산한다(유형 구분 조건의 `unit_attr`는 지금처럼 판정 불가).
- **BE 코드**: 바꾸지 않았다. 엔진 JSON을 A17 조립까지 잇는 테스트와 엔진 버전 기본값만 바꿨다.

1. **조건식이 없는 행을 무엇으로 판단할지**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 엔진이 `applies_if_key`를 읽는 작은 해석표(`RANK`·`INCOME`)를 둔다. 조건식이 있으면 조건식이 먼저다 | 지금 데이터로 바로 나온다. 키 종류가 늘면 해석표에 더해야 한다 |
   | B | 추출이 `applies_if` 조건식을 채우게 하고 엔진은 조건식만 계산한다 | 엔진이 단순하고 키에 기대지 않는다. 추출 지시 변경·재추출(재현님)이 필요해 이번 주에 안 나온다 |

2. **사람 조건이 아닌 키(`CHANNEL=ONLINE`, `OWNER=SH` 등)·모르는 키**

   | 선택지 | 내용 |
   | --- | --- |
   | A(추천) | `applies`에 싣지 않는다. A17 `appliesToMe`는 `null`이라 FE는 「조건에 따라 다름」으로 모든 행을 보인다 |
   | B | UNKNOWN(빠진 칸 없음)으로 싣는다. 화면에서 「모름」 정렬로 내려간다 |

3. **`INCOME=PRESENT/NONE`의 소득이 누구 소득인지**: 본인 월소득(`monthly_income`)으로 본다(추천). 행복주택 청년 임대조건의 「소득 있음/없음」은 신청자 본인 기준이다. 세대 소득이 기준인 공고가 나오면 그때 조건식(1-B)이나 키를 나눈다.
4. **`unit_attr` 규칙이 있을 때 신청 구분 결과**

   | 선택지 | 내용 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 고른 모집단위가 있으면 그것, 없으면 모집단위 결과 중 최선 | 「이 공고에 지원할 수 있는가」에 맞는다(모집단위는 신청자가 고른다). 조건 목록은 최선 모집단위 기준이라 다른 모집단위의 막힘은 n/m으로만 보인다 |
   | B | `unit_attr` 규칙은 신청 구분 수준에서 확인 필요(NEEDS_REVIEW)로 두고 n/m만 모집단위별로 | 단순하다. 고를 수 있는 모집단위가 있어도 신청 구분이 「확인 필요」가 된다 |

5. **엔진 버전**: `0.2.0` → `0.3.0`(추천). `applies`가 생겨 같은 입력의 응답이 바뀐다. Java 기본값도 같이 올린다.
