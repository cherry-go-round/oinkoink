# S15P31A303-283 — 개발 서버 판정 API로 가상 사용자 판정 결과 확인

## 티켓·완료 기준

- 티켓: [S15P31A303-283](https://ssafy.atlassian.net/browse/S15P31A303-283)
- 브랜치: `docs/S15P31A303-283-dev-judgment-check` (확인 결과를 문서로 남기는 작업이고 코드는 고치지 않아서 `docs`)
- 완료 기준:
  - [ ] 개발 서버 판정 API로 공고 3건 이상 × 가상 사용자 3명 이상의 판정 응답이 모여 있다
  - [ ] 건별로 기대 결과와 실제 응답 대조표가 있다
  - [ ] 어긋난 건마다 원인 분류와 후속 조치(재현 공유 / 엔진 수정 티켓 / 인프라 공유 / -275로 넘김)가 정리돼 있다

크기: 보통. 바꾸는 파일은 문서 2개뿐이지만 개발 서버 공용 설정(`supply_type_mapping.judgment_enabled`)을 개발 서버에서만 바꾼다. GMS·Upstage는 부르지 않는다(크레딧 0).

## 왜 필요한가

282에서 실제 공고를 개발 서버 DB에 넣었지만, 매핑표가 비어 판정 API가 모두 `NOT_SUPPORTED`를 돌려줬다. 실제 판정 결과를 본 적이 없어서, 282에서 찾은 추출 문제(조건 쪼개짐·소득 규칙 누락 등)가 사용자에게 어떤 결과로 보이는지, 엔진 쪽 문제는 없는지 모른다.

## 계획 변경 (11/01)

- 처음에는 283에서 매핑 4행을 손으로 넣으려 했다. 매핑표가 공용 고정 분류표라 **-297**(분류표 초안 33개, 판정 개방 모두 false)로 따로 넣었다(MR !69 머지).
- 283은 -297 결정대로 **대상 4개 상품의 `judgment_enabled`만 개발 서버에서 소유자 계정으로 켠다.** 운영 DB에는 영향이 없다(다음 마이그레이션 전까지 개발 서버에서만 바뀐 값). 켠 기록은 결과 문서에 남긴다.
- 가상 사용자는 전북에 1명(소득 70~100%)을 더해 17명이다.

## 정한 것

| # | 항목 | 결정 |
| --- | --- | --- |
| 1 | 매핑·판정 개방 | 매핑은 -297 마이그레이션. 아래 4개 상품만 개발 서버에서 `judgment_enabled=true` |
| 2 | 대상 공고 | 제주 청년매입(`NV-M08-1`), 전북 일반매입(`NV-282-LH01-1`), 든든주택(`NV-282-LH02-1`), 김제 국민임대(`NV-282-LH03-1`). SH 행복주택·청년 전세임대는 제외 |
| 3 | 가상 사용자 | 공고당 ① 충족 ② 명백한 탈락 ③ 정보 부족 ④ 282 발견 확인용(전북은 ⑤ 추가) — 17건 |
| 4 | 사실 칸 | 요청 형식은 `ai/tests/fixtures/judgment_api/01-minsu-detail.request.json`. 칸 이름은 각 공고 규칙이 쓰는 칸에 맞춘다(개발 DB 공개 차수에서 읽음) |
| 5 | 대조 범위 | 공고 대표 결과·경로별 결과·조건별 결과·물을 칸·사유 코드. 가점·서류·적용 대상은 제외(-275 미구현) |
| 6 | 남기는 것 | 계획서·결과 문서만 커밋. 요청·응답 JSON은 서버 `~/283-check/`와 로컬 스크래치. 추출 오류는 고치지 않고 원인만 분류 |

### 개발 서버 판정 개방 (소유자 계정, 개발 서버만)

```sql
UPDATE housing.supply_type_mapping
SET judgment_enabled = true, judgment_enabled_at = now()
WHERE supply_type_key IN ('LH|PURCHASE|청년매입임대', 'LH|PURCHASE|일반매입임대',
                          'LH|JEONSE_LEASE|전세임대형든든주택', 'LH|NATIONAL|국민임대');
```

- -297 마이그레이션이 개발 서버에 적용된 뒤(매핑 33행·공고 6건 연결 확인) 실행한다.
- 283이 끝난 뒤에도 켜 둘지는 열린 질문. 끌 때는 같은 4행을 `false`로 되돌린다.

### 공고별 사실 칸 (개발 DB 공개 차수에서 뽑음)

| 공고 | 본인(`user`) | 세대원(`member`) | 자가 확인(SELF_CHECK) |
| --- | --- | --- | --- |
| 제주 청년매입 | birth_date, is_married, owns_house_self, study_work_status, monthly_income, total_asset, car_value, is_basic_livelihood, is_near_poverty, single_parent_certified, is_disabled, subscription_payment_count | 부모: alive, parents_divorced, same_registry, owns_house, monthly_income, total_asset, car_value 등 | 4개(계약 이력·외국인 2·주민등록) |
| 전북 일반매입 | birth_date, has_children, is_basic_livelihood, is_disabled, is_householder, is_near_poverty, single_parent_certified | monthly_income, owns_house, same_registry | 없음 |
| 든든주택 | birth_date, family_type, has_children, is_married, marriage_date, owns_house_self | birth_date, owns_house, relation, same_registry | 2개(외국인·계약 이력) |
| 김제 국민임대 | birth_date, has_children, is_householder, owns_house_self | car_value, owns_house, same_registry, total_asset | 6개 |

- 282 결과 문서에 "조건 null 규칙은 엔진이 UNSUPPORTED로 본다"고 적었는데, 이 규칙들은 `method: SELF_CHECK`라 자가 확인 질문으로 처리된다(`judgment/evaluate.py`가 SELF_CHECK를 먼저 본다). 283 결과 문서에서 바로잡는다.
- 자가 확인 답은 ①②④는 사실대로 답하고, ③은 비워서 물을 칸으로 나오는지 본다.

### ④·⑤번 사용자 (282 발견 확인용)

| 공고 | 사람 | 공고문 기준 기대 | 추출 규칙대로면 |
| --- | --- | --- | --- |
| 제주 청년매입 | 본인 소득 200만, 부모 소득 합 1,200만 | 3순위 적격 | 응답으로 확인 |
| 전북 일반매입 ④ | 1인 가구, 장애인·수급자 아님, 소득 300만(70% 이하) | 2순위 적격 | 1순위로 나오거나 소득 순위가 "모름"(장애인 조건 쪼개짐, 빈 외부 표) |
| 전북 일반매입 ⑤ | 1인 가구, 소득 400만(70% 초과·100% 이하) | 2순위 적격 | 부적격(신청 자격 소득 규칙 70%·100% 둘 다 필수) |
| 든든주택 | 기혼 2015년(7년 초과), 미성년 자녀 2명 | 1순위(다자녀) | 확인 필요(다자녀 규칙 UNRESOLVED) |
| 김제 국민임대 | 65세, 자녀 없음, 무주택, 자산 기준 이하 | 적격 | 부적격(미성년 예외 조건이 필수) |

- 김제 자가 확인 3개(형제자매 부양 미성년 세대주·외국인 부모 한부모·불법전대 적발자)는 "예"여야 적격이 되게 뽑혔다. 사실대로 "아니오"로 답한 ①도 부적격이 나올 수 있다.

## 할 일 — 파일 단위

- `docs/plan/ai/S15P31A303-283-dev-judgment-check.md`: 이 계획서.
- `docs/result/ai/S15P31A303-283-dev-judgment-check.md`: 판정 개방 기록, 17건 대조표, 원인 분류·후속 조치, 282 정정 1건.
- 커밋하지 않는 것: 요청·응답 JSON, 사용자 프로필, SQL 파일(서버 `~/283-check/`·로컬 스크래치).

## 검증 — 단계 → 확인 방법

- -297 적용 → 개발 DB `supply_type_mapping` 33행, 공고 6건 `supply_type_mapping_id` 채워짐(조회)
- 판정 개방 → 4행 `judgment_enabled=true`, 빈 사실 묶음 요청 시 4건이 `NOT_SUPPORTED`가 아니고 나머지 2건(SH 행복·청년 전세)은 `NOT_SUPPORTED`
- 17건 판정 → 서버에서 curl 컨테이너로 `POST http://ai-api:8000/internal/judgments`(`want_trace: true`), 응답 JSON 보관
- 대조 → 결과 문서 표에 기대·실제·일치 여부·원인
- 문서만 바뀌므로 `pytest`·lint는 실행하지 않고 결과 문서에 이유를 적는다.

## 하지 않을 것

- 추출·검증·엔진 코드 수정(원인만 분류해 넘긴다).
- SH 행복주택·청년 전세임대 판정, 가점·서류·적용 대상 대조.
- BE 화면 확인(판정을 열면 BE도 판정을 부를 수 있지만 화면 확인은 범위 밖).

## 열린 질문

- 4개 상품 판정 개방을 283 뒤에도 개발 서버에 켜 둘지: 켜 두는 안을 추천한다(BE·FE가 개발 서버에서 판정 화면을 볼 수 있다). 결과가 나쁘면 끄는 것도 고려한다.
