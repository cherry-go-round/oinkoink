# S15P31A303-392 — 판정 엔진 자가 확인 폐지와 카탈로그 분류 기준 결격 확인 안내

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-392
- 브랜치: `feat/S15P31A303-392-disqualification-check-guides` (develop `36af8ae`에서 시작)
- 계획서: [S15P31A303-392-disqualification-check-guides.md](../../plan/ai/S15P31A303-392-disqualification-check-guides.md) (11/05 「추천안대로 확정」, D1·D7 B, D2~D6 A. 평가 뒤 「받아들이고 진행」)
- 한 줄 요약: 판정 엔진이 규칙이 읽는 칸의 카탈로그 분류로 규칙을 가른다. 결격 칼럼 규칙은 계산하지 않고 경로별 `check_guides[]`(직접 확인할 사항)로 낸다. 자가 확인 질문·답은 없앴다. 공고 전용 답은 공고별 칸 `notice_answers`로 받는다. 엔진 0.6.0이고, Java DTO·요청도 같이 바꿨다.

## 2. 구조

| 위치 | 바뀐 것 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/classify.py` (새로) | 규칙 분류 `classify_rule`: 판정(`JUDGE`)·직접 확인(`DIRECT_CHECK`)·제외(`EXCLUDED`)·확인 필요(`UNSUPPORTED`). 카탈로그 1.0.2 분류와 D1(옛 자가 확인), D5(세대원 칸)를 여기에 모았다 |
| `judgment/contract.py` | 요청: `self_check_answers` 삭제, `NoticeContext.notice_answers`(`NoticeAnswers`·`NoticeMemberAnswers`) 추가. 응답: `Track.check_guides: list[CheckGuide]`, `CheckGuide{rule_id, stage, scope_unit, columns[{key, name}], evidence_clause_ids}`. 물을 칸에서 `SELF_CHECK`·`rule_id`·`question`·`answer_type`·`options` 삭제. 사유 `ANSWER_MISSING` → `DIRECT_CHECK`, 태그 `SELF_ANSWER` 삭제 |
| `judgment/evaluate.py` | 평가 전에 분류를 본다. 직접 확인 = NEEDS_REVIEW·사유 `DIRECT_CHECK`·counted false(D7), 제외 = 경로 조건 목록에서 뺌(D4), 확인 필요 = UNSUPPORTED. 조건식이 읽는 칸 목록 `list_field_refs` |
| `judgment/ask.py` | 자가 확인 물을 칸을 지움 |
| `judgment/context.py` | `apply_notice_answers`: 그 공고 판정에서만 사람 스냅샷 위에 공고 답을 덮는다(세대원은 `member_id`로) |
| `judgment/engine.py` | 공고 답 덮기, 경로별 `check_guides` 만들기, `ENGINE_VERSION` 0.6.0 |
| `evaluation/runner.py`, `ai/eval/self_checks/`(삭제) | 평가 실행기가 자가 확인 답을 보내지 않는다 |
| 정답·평가셋 | `judgment_cases` 11건·`judgment_api` 요청 3건·`ai/eval/cases` 든든 13건에서 `self_check_answers` 삭제, 정답을 새 규칙으로. 제주 샘플의 외국인 규칙 R-M08-04를 개발 DB와 같은 효과(CANNOT_APPLY)·질문으로 맞춤 |
| BE `infrastructure/client/dto` | `NoticeAnswers`(새로, 패키지를 `client`에서 `dto`로 옮김), `CheckGuide`(새로), `NoticeContext`·`JudgmentDetailRequest`(`noticeAnswers`), `Track.checkGuides`, `AskField`·`NoticeAskField` 칸 삭제 |
| BE `JudgmentRequestFactory` | 공고 답을 `person.facts`에 섞지 않고 `noticeAnswers`로 보낸다(-402의 합치기를 엔진으로 옮김, D3). 지금은 늘 빈 값 |
| BE `AskFieldLabeler`·`JudgmentPhrases`, `application.yml` | 질문 문구 대신 쓰던 길과 `ANSWER_MISSING` 문구 삭제, `engine-version` 0.6.0 |
| 문서 | `ai/src/oinkoink_ai/api/README.md`, `catalog/README.md`, `ai/eval/README.md`, BE 판정 README(요청 스냅샷), BE 테스트 자료 README, `docs/api/notice-analysis-api.md`(재사용 키·조건 결과·사유 코드) |

## 3. 코드

### 규칙 분류 (`classify.py`)

규칙의 조건식이 읽는 칸을 `(user|member, 칸 이름)`으로 모아 카탈로그 분류를 찾는다.

| 읽는 칸의 분류 | 결과 |
| --- | --- |
| 모두 온보딩·필요할 때 받는 공통·공고 전용·계산·근무지 계산 | `JUDGE`(지금처럼 계산, 값이 비면 물을 칸) |
| 결격만 | `DIRECT_CHECK` + 결격 칼럼(키·카탈로그 이름) |
| 절차·기업만 | `EXCLUDED` |
| 검토 후보, 카탈로그에 없는 본인 칸, 결격·절차가 다른 칸과 섞임 | `UNSUPPORTED`(묻지 않음) |
| 옛 자가 확인 규칙(D1) | 효과가 CANNOT_APPLY·VOID면 `DIRECT_CHECK`(칼럼 없음), 그 밖은 `UNSUPPORTED` |

- 세대원 칸(D5): 사람 행 칼럼(`storage.column`)이나 `children[].` 뒤 이름이면 그 분류를 쓰고, 결격·절차·검토 후보 키와 같으면 그 분류를 쓴다. 나머지(세대원 소득 등)는 카탈로그에 사람별 칸이 없어(-456) `JUDGE`로 둔다. 부모 소득 같은 지금의 입력 필요 조건이 확인 필요로 바뀌지 않게 하려는 것이다.
- -414 옛 이름 변환이 판정 불가로 표시한 칸(`UNSUPPORTED|`)은 계산 단계에서 이미 판정 불가라 분류에서 뺐다.
- 카탈로그 색인은 `lru_cache`로 한 번만 만든다.

### 평가·응답

- 직접 확인 규칙은 계산하지 않는다. 조건 목록에는 종합에서 빠진 줄(NEEDS_REVIEW, `DIRECT_CHECK`, counted false)로 남겨(D7) FE를 고치지 않아도 A3에 「확인 필요」 줄로 보인다. 경로 결과는 그대로다.
- `check_guides`는 원문 순서(`source_order`)대로다. 엔진은 안내 문장을 만들지 않는다(D2). 칼럼 이름은 카탈로그의 고정 이름이고, 이름이 비면 키를 쓴다.
- 공고 답(D3)은 사람 스냅샷과 같은 꼴이다. 같은 칸이면 공고 답이 앞선다. 공고에서 「모름」·「해당 없음」으로 답하면 프로필 값을 빼고 그 목록에 넣는다. 요청에 없는 세대원 id의 답은 버린다. 묶음 요청은 `items[]`마다 다른 답을 쓴다.

### BE

- 엔진 요청이 `extra = forbid`라서 Java 요청 칸을 엔진과 같이 바꿨다(옛 BE가 보내는 `self_check_answers`를 새 엔진이 거절하고, 새 BE가 보내는 `notice_answers`를 옛 엔진이 거절한다).
- 판정 기록 JSON을 읽을 때 옛 칸(`rule_id`·`question` 등)이 있어도 읽힌다. 모르는 칸 무시가 이미 켜져 있다. 옛 기록의 `checkGuides`는 null이다.
- BE 테스트용 판정 예시(`backend/src/test/resources/judgment/`)는 10/29 사본에서 계약에서 빠진 칸만 지웠다. 최신 정답을 다시 복사하면 -414 칼럼 이름 변경이 따라 들어와 이 티켓과 무관한 BE 조립 테스트 3개가 깨졌다. DTO 모양 확인용이라 판정 값까지 맞출 필요는 없어 사본 값은 그대로 두었다(테스트 자료 README에 적음).

### 가독성 검토 (BE)

- `JudgmentRequestFactory`: 상세 요청 메서드가 공고 답 인자를 따로 받지 않고 `NoticeContext` 하나로 받는다. 상세·묶음이 같은 칸에서 공고 답을 읽어 호출하는 쪽(`NoticeAssessmentService`·`NoticeJudgmentService`)의 인자가 하나 줄었다. `createPerson`의 합치기 반복문이 없어져 프로필 → 사람 스냅샷이 한눈에 읽힌다.
- `NoticeAnswers`는 엔진 계약 DTO라 `client`에서 `dto` 패키지로 옮기고, 세대원 답은 중첩 record로 두었다(사람 스냅샷 `Person`·`Member`와 짝이 보이게).
- 한계: `Track`의 `checkGuides`는 옛 기록에서 null이 될 수 있다. 이 칸을 쓰는 BE 코드가 아직 없어(D6, 새 티켓) null 처리는 그 티켓에서 정한다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `ai/`: `.venv/Scripts/python.exe -m pytest -q` | 성공. 1122 통과, 38 건너뜀(모두 `TEST_DATABASE_URL`이 필요한 DB 시험) |
| `ai/`: 로컬 Docker `postgres:18.6`(`oinkoink_test`)으로 `TEST_DATABASE_URL=… pytest -q -m db` | 성공. 38 통과(판정 API DB 시험 `tests/api/test_judgments_db.py` 포함). 시험 뒤 컨테이너는 지움 |
| `ai/`: `ruff check .`, `ruff format --check .` | 성공 |
| 분류 단위 시험(`tests/judgment/test_evaluate.py`) | 결격만 → 직접 확인(칼럼 키·이름), 결격 + 일반·검토 후보·카탈로그 밖 칸 → 확인 필요(물을 칸 없음), 절차·기업 → 조건 목록에서 빠짐, 세대원 칸 D5, 옛 자가 확인 막는 효과·통과 효과 |
| 엔진 시험(`tests/judgment/test_engine.py`) | 결격 규칙·옛 막는 자가 확인 규칙이 `check_guides`로 나오고 경로 결과는 그대로, 공고 답이 그 공고에서만 덮임(본인·세대원·모름), 공고 전용 칼럼 순위 규칙이 비면 목적 RANK 물을 칸이고 공고 답이 오면 판정됨, 묶음 `items[]`마다 다른 공고 답 |
| 182 정답(`tests/judgment/test_cases.py`) | 통과. 경로 비교 칸에 `check_guides`를 더함 |
| `backend/`: `./gradlew build` | 성공. 시험 524개, 실패 0 |
| 평가 `python -m oinkoink_ai.evaluation --extraction-dir <개발 DB 공개 차수> --out eval-392.json` | `eval-20261105T060157Z`(엔진 0.6.0, `36af8ae` 기준). 아래 표 |

| 상품 | 개발 서버 판정 | 경로 일치 | 잘못된 「지원 가능」 | 합격 |
| --- | --- | --- | --- | --- |
| 국민임대 | 열림 | 12/12 | 0 | 합격 |
| 든든주택 | 열림 | 8/13 (전 13/13) | 0 | 불합격 |
| 일반매입 | 닫힘 | 11/14 (전과 같음) | 0 | 불합격 |
| 청년매입 | 닫힘 | 7/13 (전과 같음) | 0 | 불합격 |
| 청년전세 | 닫힘 | 4/10 (전과 같음) | 0 | 불합격 |
| SH 행복주택 | 닫힘 | 12/27 (전과 같음) | 0 | 불합격 |

- 든든주택이 떨어진 이유: 1순위 규칙 「다자녀 가구입니까?」(`R-2f135202-B02-02`, 효과 ASSIGN_RANK)가 통과 조건형 자가 확인이라 D1대로 확인 필요가 됐다. 다자녀 1순위 LDJ-02가 「지원 가능 1순위」에서 「확인 필요」로, 지원 불가 함정 4건(LDJ-05·07·11·13)이 「지원 불가」에서 「확인 필요」로 바뀌었다. 2순위로 지원 가능한 케이스는 그대로 지원 가능이다. 계획서 표에서 이 규칙을 빠뜨려 「든든 13/13 유지」를 예상했었다(계획서에 고쳐 적음). 11/05 지영 「받아들이고 진행」.
- 생략·실행 불가 항목과 이유: 개발 서버에서 새 엔진으로 실제 판정 API를 부르는 확인은 하지 않았다(배포 전). FE 화면 확인도 하지 않았다(FE는 새 칸을 모르고 무시하며, 사유 코드별 처리가 없음을 코드로만 확인, 계획서 「프론트 코드 재점검」).
- 최신 기준 브랜치 반영 여부: origin/develop이 `2eddf49`(-188 중복 신청 규칙 머지)로 앞서 있다. 겹치는 파일은 없다(확인함). 이 브랜치에는 아직 반영하지 않았다. push 전에 rebase할지 정한다.

## 5. 남은 것·위험

- 미충족 완료 기준:
  - 「A1·A3 응답이 명세 모양으로 나오고 BE 테스트 통과」 중 A1 「확인할 사항 n건」·A3 직접 확인할 사항 목록은 D6대로 새 BE 티켓으로 넘긴다. 이 티켓은 Java DTO·요청과 기존 A1~A7 회귀(BE 빌드 통과)까지다.
  - 「리뷰와 develop Merge」
- 남은 작업·위험:
  - **배포 전 든든주택 닫기**: 판정 개방 절차(「회귀에서 떨어지면 닫는다」)대로 -392 배포 전에 개발 서버의 든든주택을 닫는다. 그 뒤 개발 서버에서 판정이 열린 상품은 국민임대뿐이다. 프론트가 든든 공고로 확인 중일 수 있어 먼저 알린다. 닫은 뒤 `ai/eval/README.md` 판정 개방 기록 표에 남긴다. 다시 열기는 -415 재추출 뒤 재평가다.

    ```sql
    UPDATE housing.supply_type_mapping
    SET judgment_enabled = false, judgment_enabled_at = now()
    WHERE supply_type_key = 'LH|JEONSE_LEASE|전세임대형든든주택' AND judgment_enabled;
    ```

  - **BE·AI 함께 배포**: 계약이 양쪽 다 바뀌어(`extra = forbid`) 한쪽만 새것이면 판정 요청이 422로 실패한다. develop 머지 때 `deploy-backend`·`deploy-ai`가 같은 파이프라인에서 돌지만, 둘 사이 짧은 틈에는 실패할 수 있다. 판정 기록 재사용 키에 엔진 버전이 들어가 0.6.0 배포 뒤 기존 기록 재사용은 풀린다.
  - 새 BE 티켓(D6, 아래 초안): A1 「확인할 사항 n건」, A3 직접 확인할 사항 목록과 명세. 칸 이름은 질문 도움말 `checkGuide`와 겹치지 않게(예: `directChecks`). D7로 조건 목록에도 남긴 `DIRECT_CHECK` 줄을 A3에서 뺄지 FE -418(김예원)과 정한다.
  - -415(재현님) 재추출 뒤: `classify.py`의 옛 자가 확인 길(D1)을 지우고, 든든주택 다자녀 1순위가 칼럼 조건이 되는지 보고 다시 평가한다. 다자녀는 자녀 칼럼(`children[]`·출생일)으로 표현되며 「19세 미만 자녀 수」 계산이 필요할 수 있다(-416).
  - -309: 공고 전용 답 저장. 요청 모양은 `notice_answers`(사람 스냅샷과 같은 꼴, 자녀별 답은 `members[member_id]`)다.
  - -456: 세대원 사람별 칸이 카탈로그에 생기면 D5의 「카탈로그에 없는 세대원 칸은 계산」을 다시 본다.
  - 알릴 것(초안):
    - 재현님(-415): 「-392로 엔진이 규칙을 카탈로그 분류로 가릅니다. 결격 칼럼만 읽는 규칙은 직접 확인할 사항, 절차·기업 칼럼 규칙은 판정 제외, 결격·절차가 다른 칼럼과 섞인 규칙·검토 후보·카탈로그에 없는 칸은 확인 필요입니다. 그래서 재추출 때 결격 조건은 다른 요건과 나눠 따로 규칙으로 뽑아 주셔야 합니다. 자가 확인 규칙은 막는 효과면 직접 확인, 통과 조건이면 확인 필요라서, 든든 1순위 다자녀처럼 통과 조건형 자가 확인은 칼럼 조건으로 바뀌어야 평가가 돌아옵니다(지금 든든 8/13).」
    - 석호님(Java DTO): 「-392로 판정 요청 `NoticeContext`·상세 요청의 `selfCheckAnswers`가 `noticeAnswers`(`dto.NoticeAnswers`: facts·unknownFields·notApplicableFields·members)로 바뀌었고, 물을 칸 `AskField`·`NoticeAskField`에서 ruleId·question·answerType·options가 빠졌습니다. 경로 `Track`에 `checkGuides`(직접 확인할 사항)가 생겼습니다. `engine-version`은 0.6.0입니다.」
  - 새 BE 티켓 초안(D6, 만들지는 사용자 확인 뒤):
    - 제목: 「[BE] 판정 결과에 직접 확인할 사항(확인할 사항 n건·목록) 내리기」
    - 내용: 엔진 `tracks[].check_guides[]`를 A1 경로 결과(「지원 가능 · 확인할 사항 n건」의 건수)와 A3(직접 확인할 사항 목록: 카탈로그 이름, 근거 조항 원문 보기)로 내린다. 명세에 칸을 더한다. FE -418과 칸 이름·모양을 맞춘다. A3 조건 목록의 `DIRECT_CHECK` 줄을 남길지 정한다.
    - 선행: -392 머지. 관련: -418(FE).
- 전달 상태: 커밋 전. 커밋·push·MR은 각각 허락을 받는다. 머지는 사람이 한다.
