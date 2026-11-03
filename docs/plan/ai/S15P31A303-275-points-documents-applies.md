# S15P31A303-275 — 판정 엔진 가점·서류 선별·적용 대상 조건 (+ BE A4 가점)

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-275
- 브랜치: `feat/S15P31A303-275-points-documents-applies` (develop `24e6957`에서 분리)
- 완료 기준:
  - [ ] 제주 청년매입 샘플로 points·documents·applies 응답이 나오고 테스트 통과
  - [ ] 가점 정답 2~3건(제주 샘플) 통과
  - [ ] A4 `points`가 명세 A4 모양으로 나오고 BE 테스트 통과(할 일 7)
  - [ ] 리뷰와 develop Merge

### 명세 재점검 (Drive 「FE-BE API 명세서(11/02)」, 노션 11/02 16:23, 지난 확인과 같음)

- A4 `points`(`knownTotal`·`maxTotal`·`undeterminedCount`·`items[]{itemId, itemCode, title, state, points, maxPoints, reasonCode, missingFields, proofDocumentNames, linkAction, evidenceCount}`)는 저장소 명세와 같다.
- A17 `condition.appliesToMe`는 판정 응답 `applies`를 읽는다(-299에서 BE 쪽은 이미 연결). 엔진이 `applies`를 채우면 바로 나온다.
- A4 「추가 확인」: 항목 단위로 바뀌며 `max_points`·`missing_fields`·`reasons`·`main_reason`이 들어온다고 적혀 있다. 계약 C3 + 할 일 6과 같다.
- `itemCode`는 「229부터 가점·감점 규칙에 필수」(`points_item`). 그래서 `natural_key`로 항목 코드를 만드는 길은 옛 데이터용 예비로만 둔다.
- `proofDocumentNames` 예시가 「청약통장 순위(가입) 확인서」다. 샘플 DB에서 이 글자는 `document_requirement.payload_json.source_label`에 있고, `name`은 `subscription_account_rank_certificate`다. 티켓 본문 할 일 7은 `name`이라 적었지만 명세 예시에 맞추려면 `source_label`이어야 한다(열린 질문 2).
- 명세 `itemId` 예시는 `P-subscription`인데, 정한 규칙은 적혀 있지 않다(열린 질문 3).
- `maxTotal` 예시는 9지만, 담당이 「추출 DB/판정 결과」라 공고 `points_max`가 있을 때만 채우는 D25와 어긋나지 않는다.

### 이전 작업 코드 재점검 (11/03)

- 엔진: `engine.py`·`rank.py`·`ask.py`·`contract.py`·`evaluate.py`를 읽었다. 가점 규칙은 `evaluate.py`에서 조건 평가 대상에서 빠진다(`_POINTS_EFFECTS`, D13). 가점 계산은 이 규칙들을 따로 평가해야 한다. `AskPurpose`에는 이미 `POINTS`가 있고, `ask.py` 주석에 「가점 칸(④)은 -275」라고 적혀 있다.
- `points_selected`(받으려는 배점 항목, 결정 43): 티켓 할 일 1에 「반영」이라고 적혀 있다. 해석기(`operands.py`)는 -271에서 이미 이 값을 계산한다. 이 값을 쓰는 곳은 서류요건 `required_if`(가점 서류는 그 항목을 받으려 할 때만)라 ② 서류 선별에서 다룬다. 가점 점수는 사실값으로 계산하고, 받으려는 항목인지는 점수를 바꾸지 않는다. 계약 `DocItem.reason`의 `POINTS_NOT_SELECTED`도 ②의 것이다.
- BE: `infrastructure/client/dto/PointItem`·`Points`는 지금 규칙 단위다(주석 「항목 단위로 바뀔 예정, -275」). `RankingResponse.Points`·`PointsItem`은 -356이 명세 모양으로 이미 만들어 두었다. `AssessmentRankingService`는 `points`를 `null`로 넘긴다. `AssessmentEvidenceService`의 `POINTS_ITEM`은 `PointItem.ruleId`로 찾는다.
- 서류 이름 조회: `document_requirement`(`source_doc_requirement_id` = 엔진의 `DR-…`, `payload_json.source_label`)를 판정 기록의 공고 버전·차수로 읽는다.

### 질문 구조 결정 반영 (11/03 팀 결정)

질문은 세 종류로 나눈다. 질문 목록, 답 형식, 유저 테이블 칼럼은 아직 정해지지 않았다.

| 종류 | 무엇 | 답 저장 | 엔진 물을 칸 `kind` |
| --- | --- | --- | --- |
| 1 기본 질문 | 온보딩 필수 질문 | 유저 테이블 | `FIELD`·`MEMBER_FIELD`(이미 값이 있어 보통 묻지 않음) |
| 2-1 미리 만든 공고별 추가 질문 | 세대원, 부모 등 | 유저 테이블 | `FIELD`·`MEMBER_FIELD` |
| 2-2 AI가 만든 질문 | 공고 원문에서 추출. 예·아니오만, 2-1과 겹치지 않음 | 판정 결과(판정 기록)만 | `SELF_CHECK`(질문 문구는 규칙 `self_check_question`) |

이 티켓에 미치는 것:

- 계약과 엔진은 바뀌지 않는다. 가점 칸 ④는 1·2-1이면 `FIELD`·`MEMBER_FIELD`, 2-2면 `SELF_CHECK`로 나간다. 지금 물을 칸 구조 그대로다.
- A4 `linkAction.questionIds`는 질문 id를 정하는 -309 전까지 빈 목록으로 둔다(계획 그대로).
- 공고에서 답한 사실값을 공고별로 따로 두지 않는다. 그래서 -270 D27의 「프로필 + 이 공고 답을 합쳐 `facts`」는 「유저 테이블 값만」으로 단순해진다. Java 요청 조립(-309) 쪽 일이다.

## 지금 상태

- 엔진(`ai/src/oinkoink_ai/judgment/engine.py`)에는 5단계 가점·서류 선별·적용 대상 조건이 아직 없다(엔진 주석 「5단계 가점(-275)은 아직 없다」). 계약(`contract.py`)에는 `Points`·`PointItem`(규칙 단위)·`Documents`·`Applies` 모양만 있다.
- 설계는 -270 계획서에 정해져 있다: D25(가점 계산 시점·대상·상태·합계·증빙), D26(항목 묶기·항목 만점), D19(`unit_attr`·`doc_state`는 -275), D30(서류 기본 경로), 계약 C3(항목 단위 `PointItem`).
- 제주 샘플: 가점 규칙 9개(R-M08-11~19)가 `points_item`(항목 코드)·`points_item_label`을 가진다. 청약 ⑤는 구간 규칙 3개(3·2·1점), 소득 ④는 2순위·3순위에 붙은 규칙 2개. 선정 방식 `steps`에 POINTS가 있고 `points_max`는 없다. 서류요건 DR-M08-04가 청약 규칙 3개를 증빙한다.
- BE: -356이 A4 `points`를 늘 `null`로 두었고, 이 티켓 할 일 7로 넘겼다. -301 A7 `POINTS_ITEM` 근거는 지금 규칙 단위 `PointItem.rule_id`로 찾는다.

## 범위 나누기 (열린 질문 1)

할 일이 7개이고 서로 다른 화면이 쓴다. 단계마다 티켓을 나눈다(아래 「티켓 분리 초안」).

| 단계 | 할 일 | 화면 | 이 브랜치 |
| --- | --- | --- | --- |
| ① 가점 | 1(가점 계산·가점 칸 물을 칸), 5(계약 C3 항목 단위), 6(사유 `reasons`·`main_reason`), 7(BE A4 `points`) | 4.6 ELG-05 가점 카드(이번 스프린트) | **이번** |
| ② 서류 선별 | 2(required_if → REQUIRED·NOT_REQUIRED·CHECK_NEEDED, 단계, 대상 세대원), 4 중 `doc_state` | PRE-02 서류(-210·-334) | 새 티켓 |
| ③ 적용 대상 조건 | 3(rent_condition·schedule_item → TRUE·FALSE·UNKNOWN), 4 중 `unit_attr`(모집단위별 판정·n/m) | A17 `appliesToMe`, n/m | 새 티켓 |

## 티켓 분리 (11/03 사용자 제안·확인, 발행함: -385 서류 선별, -386 적용 대상 조건, 둘 다 백로그)

-275는 ① 가점만 남기고 제목·본문을 줄인다. ②·③은 새 티켓으로 낸다. 공통 필드는 -275와 같게 한다.

- 공통 필드: 에픽 -264, 스토리, 담당 임지영, Medium.
- 레이블: AI, Feat, 그 밖에 아래에 적은 것.
- 링크: -272가 blocks(선행).

### -275 수정 (① 가점)

- 제목: `[AI·BE][SYS·ELG] 판정 엔진 가점 계산과 A4 가점 연결`
- SP 3, 레이블 AI·BE·Feat·SYS·ELG·S0, 스프린트 5주차 그대로
- 작업 내용: 판정 응답 `points`를 항목 단위로 채우고 A4 `points`로 옮긴다. 02 상세 가점 카드(4.6 ELG-05)가 쓴다. -270 D25·D26·C3를 따른다.
- 해야 할 일:
  1. 가점 계산(D25·D26): 항목별 점수, 상태(SCORED·NOT_MET·UNDETERMINED), 근거, 증빙 서류, 합계·만점·미확정 여부. 순위 항목은 가점 기준 순위만 계산한다. 구간 규칙은 한 항목으로 묶는다.
  2. 가점 칸을 물을 칸 ④(purpose `POINTS`)로 더한다(D15).
  3. 계약 `PointItem`을 항목 단위로 바꾼다(C3). 재현님 확인을 받고, 석호님께 알린다.
  4. `PointItem`에 `reasons`·`main_reason`을 더한다. Condition과 같은 규칙이다.
  5. BE: Java 판정 DTO를 바꾸고 A4 `points`를 채운다(명세 A4). A7 `POINTS_ITEM`은 항목 id로 찾는다. 엔진 버전을 올린다.
- 완료 기준:
  - [ ] 제주 청년매입 샘플로 `points` 응답이 나오고 테스트를 통과한다.
  - [ ] 가점 정답 2~3건(제주 샘플)을 통과한다.
  - [ ] A4 `points`가 명세 A4 모양으로 나오고 BE 테스트를 통과한다.
  - [ ] 리뷰와 develop Merge.
- 참고: -270 D13·D15·D25·D26·C3, 명세 A4, -356, -301(A7)
- 본문 끝에 「서류 선별·적용 대상 조건은 -385·-386으로 나눴다(11/03)」를 적는다.

### -385 ② 서류 선별

- 제목: `[AI][SYS·PRE] 판정 엔진 서류 선별(documents)과 doc_state 구현`
- SP 3, 레이블 AI·Feat·SYS·PRE. 스프린트는 열린 질문 5.
- 링크: -275 blocks(가점 증빙·`points_selected` 서류가 가점 항목 코드를 쓴다). -240 relates는 Jira에서 「이슈가 없거나 볼 권한 없음」으로 걸지 못했다(본문 참고에만 적음)
- 작업 내용: 판정 응답 `documents`를 채운다. 공고 서류요건마다 내가 내야 하는지를 정한다. 서류 준비 화면(PRE-02)이 쓴다. 상세 요구(서류 단계 매핑표, 세대원 펼치기, U3 6.7 수용 기준)는 -240 본문을 따른다.
- 해야 할 일:
  1. 서류요건 `required_if`를 2단계 해석기로 평가한다. 결과는 REQUIRED·NOT_REQUIRED·CHECK_NEEDED이고, 사유(`INFO_MISSING`·`POINTS_NOT_SELECTED`·`EXPR_ERROR`·`REGIONAL_GUIDE`)와 빠진 칸을 함께 낸다.
  2. 받으려는 배점 항목(`points_selected`, 결정 43)을 반영한다. 고르지 않은 가점 증빙 서류는 `POINTS_NOT_SELECTED`가 된다.
  3. 서류 단계를 정한다. `stage`는 지금 단계, `next_stage`는 다음 단계이고, 지금 단계 밖의 서류는 `preview`로 표시한다(D30 서류 기본 경로).
  4. 대상 세대원을 펼친다. 세대원별 서류는 `member_id`마다 한 줄로 만든다.
  5. `doc_state`(서류 선별 결과) 피연산자를 계산한다. 지금은 UNSUPPORTED다(D19).
- 완료 기준:
  - [ ] 제주 청년매입 샘플로 `documents` 응답이 나오고 테스트를 통과한다.
  - [ ] 서류 선별 정답 2~3건(조건부 서류, 가점 서류 선택·미선택, 세대원 서류)을 통과한다.
  - [ ] 리뷰와 develop Merge.
- 참고: -183 계약 `Documents`·`DocItem`, -270 D19·D30, 통합 기획안 PRE-02, 결정 43, -240
- BE 화면 API(서류 목록)는 이 티켓에 넣지 않는다. 명세에 해당 API가 정해지면 따로 낸다.

### -386 ③ 적용 대상 조건

- 제목: `[AI][SYS·ELG·NTC] 판정 엔진 적용 대상 조건(applies)과 unit_attr 구현`
- SP 3, 레이블 AI·Feat·SYS·ELG·NTC. 스프린트는 열린 질문 5.
- 링크: -299 relates(A17 `appliesToMe`가 `applies`를 읽는다)
- 작업 내용: 임대조건·일정 행이 나에게 해당하는지(`applies`)를 낸다. 모집단위별 규칙(`unit_attr`)을 계산해 모집단위 n/m에 반영한다. A17 임대조건 표의 「나에게 해당」 표시와 n/m이 쓴다.
- 해야 할 일:
  1. `rent_condition`·`schedule_item` 행의 적용 조건을 평가한다. 결과는 TRUE·FALSE·UNKNOWN이고, UNKNOWN이면 빠진 칸을 함께 낸다.
  2. `unit_attr`(모집단위별 판정) 피연산자를 계산한다. 모집단위마다 결과가 갈리면 `units[]`·n/m에 반영한다(D20). 지금은 모집단위 결과가 경로 결과와 같다.
  3. 판정 응답 `applies`가 A17 `condition.appliesToMe`로 이어지는지 BE 테스트로 확인한다.
- 완료 기준:
  - [ ] 샘플로 `applies` 응답이 나오고 테스트를 통과한다.
  - [ ] 모집단위별 결과가 갈리는 경우 n/m 테스트를 통과한다.
  - [ ] A17 `appliesToMe`가 판정 기록으로 채워진다.
  - [ ] 리뷰와 develop Merge.
- 참고: -183 계약 `Applies`, -270 D19·D20, 명세 A17, -299

## 설계 — ① 가점

### 엔진 (`ai/src/oinkoink_ai/judgment/points.py` 새 파일, D25·D26)

- **언제**: 그 경로의 선정 방식 행이 없거나 경로 결과가 INELIGIBLE이면 `points = None`. `steps`에 POINTS가 없으면 `Points(applicable=False)`. 있으면 계산.
- **대상**: 경로의 `ADD_POINTS`·`SUBTRACT_POINTS` 규칙. 조건식은 2단계 해석기(`evaluate.py`)로 계산한다. 이 규칙들은 지금처럼 `conditions`에 싣지 않는다(D13).
- **순위가 붙은 항목**(`scope_unit` RANK=n): 가점 기준 순위에서만 계산. 기준 순위 = `selected["rank"]` → 없으면 예상 순위(RANKED 값) → 없으면 UNDETERMINED. 기준 순위가 아닌 순위의 규칙은 빼고, 남은 규칙이 없으면 그 항목은 싣지 않는다.
- **항목 묶기**: `points_item`이 같은 규칙을 한 항목으로(구현 중 바뀐 것 참고). 항목 점수 = MET 규칙 점수(둘 이상이면 큰 값, 감점은 음수), 항목 만점 = 묶인 규칙 점수 최댓값(감점 항목 0), 상태 = MET 하나라도 → SCORED, 전부 NOT_MET → NOT_MET, 그 밖 → UNDETERMINED(method UNSUPPORTED·UNRESOLVED 포함).
- **합계**: `total_known` = SCORED 합(감점 포함), `undetermined` = UNDETERMINED 항목이 있으면 true, `max` = 선정 방식 `points_max`가 있을 때만. `points_condition`·`effect_combination`이 있으면 합계를 내지 않고 `undetermined = true`.
- **증빙**: 서류요건 `supports_rule_ids`가 항목의 규칙을 가리키면 `proof_doc_requirement_ids`.
- **사유**(할 일 6): 항목의 `reasons`는 묶인 규칙 평가 사유의 합, `main_reason`은 Condition과 같은 규칙(사용자 쪽 > 공고 원문 쪽 > 시스템 쪽). SCORED·NOT_MET은 비운다.
- **물을 칸 ④**(D15): UNDETERMINED 항목의 빠진 칸을 `fields_to_ask`에 purpose `POINTS`로 더한다.

### 계약 C3 (`contract.py` `PointItem`, 할 일 5)

```python
class PointItem(Model):
    item_code: str              # POINTS_SUBSCRIPTION
    label: str                  # 항목 원문 이름(points_item_label, 없으면 첫 규칙 source_label)
    points: int | None          # 얻은 점수. UNDETERMINED면 None
    max_points: int             # 항목 만점(감점 항목 0)
    state: Literal["SCORED", "NOT_MET", "UNDETERMINED"]
    rule_ids: list[str]
    missing_fields: list[str] = []
    reasons: list[ReasonCode] = []
    main_reason: ReasonCode | None = None
    evidence_clause_ids: list[str]
    proof_doc_requirement_ids: list[str] = []
```

- 바꾸는 계약이라 판정 응답을 쓰는 Java DTO(`Points`·`PointItem`)를 같은 MR에서 바꾼다. 재현(추출·엔진 계약)·석호(Java DTO -274)에게 알린다.
- 같은 입력에 결과가 바뀌므로 `ENGINE_VERSION`을 올리고 Java `oinkoink.judgment.engine-version` 기본값도 같이 올린다(열린 질문 4).

### BE A4 (`RankingResponse.points`, 할 일 7, 명세 A4)

| 칸 | 출처 |
| --- | --- |
| `points` | 판정 응답 `points`가 없거나 `applicable: false`면 `null` |
| `knownTotal`·`maxTotal` | `total_known`(없으면 0)·`max` |
| `undeterminedCount` | UNDETERMINED 항목 수 |
| `items[].itemId`·`itemCode` | `item_code`(열린 질문 3) |
| `title`·`state`·`points`·`maxPoints` | `label`·`state`·`points`·`max_points` |
| `reasonCode` | `main_reason`(UNDETERMINED일 때만) |
| `missingFields` | `missing_fields`를 A3과 같은 규칙으로 `{field, relation}` |
| `proofDocumentNames` | `proof_doc_requirement_ids` → 그 공고 버전 `document_requirement`의 원문 표기(열린 질문 2) |
| `linkAction` | 빠진 칸이 있으면 `INPUT`(질문 id는 -309 전까지 빈 목록), 그 밖 `VIEW_EVIDENCE` |
| `evidenceCount` | `evidence_clause_ids` 수 |

- -301 A7 `POINTS_ITEM`: `subjectId`를 `itemId`(= `item_code`)로 바꾼다.

## 할 일 — 파일 단위 (① 가점)

- ai: `judgment/points.py`(새), `engine.py`(5단계 연결), `contract.py`(C3), `ask.py`(가점 칸 ④), `ENGINE_VERSION`, 테스트(`tests/judgment/test_points.py` 새, 제주 가점 정답 2~3건, `test_engine.py`), 판정 README
- backend: `judgment/infrastructure/client/dto/PointItem`·`Points`, `RankingAssembler`·`RankingResponse`(points 채우기), 서류 이름 조회(notice 모듈 `NoticeQuery`), `AssessmentEvidenceService`(POINTS_ITEM), `application.yml` 엔진 버전, 테스트(`RankingAssemblerTest`, `AssessmentEvidenceServiceTest`, 판정 DTO 역직렬화)
- 명세 A4 「BE 구현(-275)」, 결과 문서

## 검증 — 단계 → 확인 방법

- ai: `uv run pytest`(판정 테스트), `ruff check`·`ruff format --check`
- 제주 가점 정답 2~3건: (a) 청약 30회·부모 무주택 → SCORED 3+2, 나머지 NOT_MET (b) 청약 횟수 모름 → ⑤ UNDETERMINED + 물을 칸 (c) 1순위 기준이면 ④ 소득 항목 빠짐, 2순위 기준이면 ④가 계산
- backend: `./gradlew build`
- FE 가점 카드 실 API 표시: 로그인 회원·프로필이 필요해 못 하면 이유를 적음

## 하지 않을 것

- ② 서류 선별, ③ 적용 대상 조건(새 티켓)
- 가점 질문 id(`linkAction.questionIds`, -309)
- 공고에 총점이 없을 때 항목 만점 합으로 총점 만들기(메모 M9: 엔진은 만들지 않음, 화면이 정함)

## 열린 질문

11/03 사용자 확인: 1~5 모두 추천안대로 진행(1은 -385·-386 발행으로 처리).

### 구현 중 바뀐 것 (11/03)

- **항목 코드 예비 길 삭제**: 스키마가 가점·감점 규칙에 `points_item`을 필수로 둬서(229, 3.2 P34) `natural_key` 예비 길은 닿지 않는다. 그래서 만들지 않았다.
- **가점 칸 ④와 앞 단계 칸이 겹칠 때**: 자격·순위 칸에 이미 있는 칸이면 ④에 다시 두지 않고, 그 칸의 근거 규칙(`for_rule_ids`)에도 가점 규칙을 섞지 않는다. 섞으면 MT-02의 기존 자격 칸 근거 규칙이 바뀐다.
- **기준 순위를 모를 때**: 순위가 붙은 항목은 `UNDETERMINED` + 사유 `FIELD_MISSING` + 빠진 칸 `rank`이고, 물을 칸은 내지 않는다. 순위는 자격 칸을 답하면 정해진다.
- **항목 순서**: 항목 첫 규칙의 원문 순서(`source_order`)다. 제주는 소득 ④ 규칙이 순위 기준 문단에 있어 맨 앞이다.
- **182 정답 8건**(제주 U4-01·02·06·06R·07·08·23·24): `fields_to_ask`에 가점 칸이 끝에 붙어서 정답을 갱신했다. 가점 칸 말고는 바뀌지 않은 것을 스크립트로 확인하고 붙였다.
- **판정 기준일**: 가점 규칙의 기준일도 `judged.base_dates`에 넣는다. 제주는 모두 공고일이라 정답 변화는 없다.

1. **범위 나누기**: ①②③을 티켓 셋으로 나눈다(11/03 사용자 제안, 위 「티켓 분리 초안」). 이 브랜치는 ① 가점만 한다. ①은 이번 스프린트 가점 카드(4.6)에 바로 쓰이고, ②·③은 화면과 데이터가 따로라 리뷰를 나누는 게 낫다. 티켓 발행과 -275 본문 수정은 초안을 확인받은 뒤 한다.
2. **`proofDocumentNames`에 무엇을 넣을지**

   | 선택지 | 예 | 장단점 |
   | --- | --- | --- |
   | A(추천) | 서류요건 원문 표기(`source_label`) | 공고에 적힌 이름 그대로라 FE가 바로 보여 줄 수 있다 |
   | B | 서류요건 `name`(티켓 본문에 적힌 것) | 추출이 만든 코드 같은 값(`subscription_account_rank_certificate`)이라 FE가 표기로 바꿔야 한다. 명세 예시 「청약통장 순위(가입) 확인서」와 다르다 |

   A로 가면 -275 본문 할 일 7의 `name`도 `source_label`로 고친다.

3. **`itemId`**: 항목 코드(`item_code`)로(추천). 한 신청 구분에서 항목 코드는 하나다(순위별 규칙도 기준 순위 하나만 남음). 명세의 `itemId`·`itemCode`가 같은 값이 된다. 규칙 id로 두면 항목이 여러 규칙을 묶어 하나를 고를 수 없다. -301 A7 `POINTS_ITEM` 근거도 이 값으로 찾게 바꾼다.
4. **엔진 버전**: `0.1.0` → `0.2.0`(추천). 가점이 생겨 같은 입력의 응답이 바뀐다. Java 기본값을 같이 올려야 판정 기록 재사용이 맞는다. 개발 서버의 `JUDGMENT_ENGINE_VERSION` 환경 변수가 있으면 그것도 맞춰야 한다(배포 담당 확인).
5. **새 티켓 ②·③의 스프린트**: 백로그(추천)에 두거나 5주차 스프린트에 넣는다. 5주차에 넣으면 스프린트 중간에 범위가 늘어나 번다운이 갑자기 올라간다(Jira 컨벤션 「진행 중 범위 추가 지양」). 그래서 백로그에 두고, 다음 스프린트 계획 때 넣는 걸 추천한다. -275 SP는 3 그대로 둔다.
