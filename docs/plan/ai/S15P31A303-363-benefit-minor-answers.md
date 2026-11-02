# S15P31A303-363 — 전체 재추출 전 수급 칸·미성년 예외·케이스별 자가 확인 답 보완

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-363
- 브랜치: `feat/S15P31A303-363-benefit-minor-answers` (359 브랜치 위. 359 머지 뒤 develop으로 rebase한다)
- 완료 기준:
  - [ ] 수급 칸: `is_housing_benefit`·`is_education_benefit`를 사용자·세대원 칸에 추가하고, 추출 지시가 원문 범위에 맞는 칸을 고르게 한다. BE 물을 칸 이름을 더한다
  - [ ] 칸 케이스: SH 생계급여만 받는 사람, 전북 교육급여만 받는 사람을 평가셋에 더한다
  - [ ] 미성년 예외: 만 19세 이상 또는 (세대주이고 자녀 있음) 조건식으로 뽑고, 형제 부양 예외는 `unextracted`에 남긴다. 이 예외를 결과 문서에 적는다
  - [ ] 미성년 케이스: 17세·세대주 미입력 → NEEDS_INPUT 케이스를 더한다
  - [ ] 케이스별 답: 케이스 파일에 `topic_code` 키로 자가 확인 답을 덮어쓴다. 질문 문장이 다른 자가 확인 규칙이 같은 topic이면 오류, 맞는 규칙이 없어도 오류(테스트 포함)
  - [ ] 재생과 평가 실행기로 전후를 비교한다. GMS 호출이 필요하면 실행 전 대상과 크레딧을 확인받는다
  - [ ] 리뷰와 대상 브랜치 Merge

## 왜 필요한가

칸과 지시가 바뀌면 재추출이 필요하니 337 전에 끝낸다.

| 문제 | 근거 | 결과 |
| --- | --- | --- |
| 수급 칸이 공고보다 넓음 | SH `B29-02` "주거급여수급자"가 `is_basic_livelihood`(생계·의료·주거), CONFIRMED | 생계급여만 받는 사람이 통과. **잘못된 "지원 가능"** |
| 수급 칸이 공고보다 좁음 | 전북 1순위·제주 배점은 교육급여까지 | 교육급여만 받는 사람이 탈락 |
| 미성년 예외가 자가 확인 | 전북 `B03-02`, 김제 `B05-02`, SH 공통 규칙 | 성인도 질문을 받고, 17세가 "예"를 누르면 지원 가능 |
| 답 파일이 공고당 한 벌 | 전북 LGP-11, 든든 신생아·다자녀 | 사람마다 다른 답을 채점하지 못함 |

## 정한 것

| 항목 | 정한 것 | 이유 |
| --- | --- | --- |
| 수급 칸 | **`is_basic_livelihood`는 두고 2칸을 더한다.** 원문이 주거급여만이면 `is_housing_benefit`, 교육급여까지면 `any[is_basic_livelihood, is_education_benefit]` | 평가 케이스 68개와 제주·전세 데이터를 그대로 쓸 수 있다. 본 6개 공고가 모두 표현된다. "생계·의료만" 공고가 나오면 그때 늘린다 |
| 미성년 예외 | `any[만 19세 이상, all[세대주, 자녀 있음]]`, 요건이고 CONFIRMED. 형제 부양 등은 `unextracted` | 지영님 답. 성인은 질문을 받지 않는다. 형제 부양 미성년 세대주는 잘못 탈락한다. 잘못된 "지원 가능" 쪽은 아니다 |
| 답 키 | 케이스 파일의 새 칸 `self_check_answers`, `{topic_code: "YES"\|"NO"}`. 공고 답 파일 위에 덮어쓴다 | 지영님 답. 규칙 id는 재추출마다 바뀐다 |
| 같은 topic | 경로마다 복제되어 질문 문장이 같으면 모두 적용한다. **문장이 다르면 오류** | 지영님 답 |
| 맞는 규칙 없음 | **오류** | 지영님 답 |
| 오류 방식 | `ValueError`로 평가 실행 전체를 멈춘다. 메시지에 케이스 id·topic·질문을 적는다 | 처리 실패로 세면 다른 오답에 묻힌다. 평가셋을 고치기 전에는 합격을 낼 수 없어야 한다 |

## 할 일 — 파일 단위

**수급 칸**

- `ai/src/oinkoink_ai/extract/columns.py`: `USER_COLUMNS`·`MEMBER_COLUMNS`에 2칸 추가.
- `ai/src/oinkoink_ai/extract/prompts.py`: 수급 범위에 맞는 칸을 고르는 지시. `PROMPT_VERSION` 363-v1.
- `backend/src/main/java/com/oinkoink/domain/judgment/application/AskFieldLabeler.java`: 물을 칸 이름 2개. BE 파일이라 석호님께 공유한다.
- `ai/eval/cases/*/*.json`: `is_basic_livelihood`가 있는 facts에 2칸을 같은 값으로 넣는다(`true`는 `false`로, `false`는 `false`, 모름은 `null`, 스크립트로 일괄). 안 넣으면 새 조건에서 입력 필요가 된다. 수급 사실을 "주거"로 적은 케이스가 있는지 확인한다.
- `ai/eval/cases/sh-happy/`: 생계급여만 받는 사람 + 주거급여 계층 → 지원 불가, `trap: WRONG_ELIGIBLE`.
- `ai/eval/cases/lh-general-purchase/`: 교육급여만 받는 사람 → 1순위 지원 가능.

**미성년 예외**

- `ai/src/oinkoink_ai/extract/prompts.py`: 미성년 예외 지시를 넣는다. 자가 확인 대안 예시는 컬럼에 없는 사실의 다른 예시로 바꾼다.
- `ai/eval/cases/lh-general-purchase/`: 17세·자녀 있음·세대주 미입력 → NEEDS_INPUT, 물을 칸 `is_householder`. 자녀가 없으면 조건이 바로 거짓이라 자녀 있음으로 둔다.

**케이스별 답**

- `ai/src/oinkoink_ai/evaluation/runner.py`: 케이스의 `self_check_answers`를 topic으로 풀어 공고 답 위에 덮어쓴다. 위 오류 두 가지. 옛 규칙처럼 `topic_code`가 빈 규칙은 `natural_key` 마지막 조각을 쓴다.
- `ai/tests/evaluation/test_runner.py`: 덮어쓰기, 같은 문장 복제, 다른 문장 오류, 맞는 규칙 없음 오류.
- `ai/eval/README.md`: 새 칸과 오류. **실제 케이스의 답은 337 뒤에 채운다.** 지금 채우면 재추출로 topic이 바뀌었을 때 오류로 멈춘다.

**테스트·문서**

- `ai/tests/extract/test_rules.py`: 지시 문구. 304의 "성년자" 자가 확인 검사를 바꾼다.
- `ai/src/oinkoink_ai/extract/README.md`: 설명.
- `docs/result/ai/S15P31A303-363-benefit-minor-answers.md`: 형제 부양 예외, 전후, 쓴 크레딧, 남은 것.

## 검증 — 단계 → 확인 방법

1. 코드 검사 → `ai/`에서 `uv run pytest`, `ruff check`, `ruff format --check`. BE는 `AskFieldLabeler` 테스트를 돌린다.
2. 재생(0크레딧) → 기존 케이스 점수가 칸 추가로 바뀌지 않는지 본다. 지금 기준: 전북 11/12(임시 답), 든든 2/12, 김제 2/11, SH 14/24. 새 케이스 3개는 재추출 전이라 틀릴 수 있어 따로 적는다.
3. 사본 계산(0크레딧) → 추출 결과 사본에서 전북 미성년 규칙을 조건식으로 바꿔 LGP-11과 새 케이스를 채점한다. 사본에서 SH `B29-02`를 `is_housing_benefit`로 바꿔 생계급여 케이스를 본다. 저장소·shim 원본은 고치지 않는다.
4. 실호출(크레딧, 실행 전 확인받음) → 전북 B03·B04, SH `B29`. 추정 약 2,300크레딧. 로컬 실행이고 S3·DB에 쓰지 않는다. LLM이 새 칸과 미성년 조건식을 쓰는지 본다.

## 하지 않을 것

- 전체 재추출·재적재, 실제 케이스 답 채우기 → 337.
- 프로필 입력 화면, BE 입력 전달 → 은진·석호님과 정한다. 입력이 없으면 엔진이 입력 필요로 묻는다.
- 조건식 안 자가 확인 → 2차. 장애 정도 칸 → 보류.
- `is_basic_livelihood`를 4칸으로 나누기, 평가 케이스 68개의 뜻 바꾸기.
- 336, `INCOME_ASSET`, 선정 단계 순서, `REF_UNRESOLVED` 전파.

## 열린 질문

- **프로필에서 수급을 어떻게 물을까(은진님).** 제안: "해당 급여를 모두 고르세요: 생계·의료·주거·교육"으로 묻고, BE가 3칸으로 나눈다(`is_basic_livelihood` = 생계·의료·주거 중 하나). 이 티켓의 코드는 답에 기대지 않는다.
