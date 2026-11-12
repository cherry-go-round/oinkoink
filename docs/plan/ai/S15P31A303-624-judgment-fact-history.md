# S15P31A303-624 — 판정 엔진이 프로필 시점별 값(fact_history)을 규칙 기준일로 골라 판정

## 티켓·완료 기준

- 티켓: [S15P31A303-624](https://ssafy.atlassian.net/browse/S15P31A303-624) (관련: BE [S15P31A303-578](https://ssafy.atlassian.net/browse/S15P31A303-578), ADR 0020)
- 브랜치: `feat/S15P31A303-624-judgment-fact-history`
- 크기: 큼(판정 요청 계약에 칸을 더하고 엔진 여러 모듈이 바뀜)
- 완료 기준:
  - [ ] 계약 `Person`에 `fact_history`를 더한다(`from`은 Python 예약어라 alias). 이 칸이 없는 요청은 지금과 결과가 같다
  - [ ] 규칙을 계산할 때 그 규칙의 기준일로 값을 고른다. 값뿐 아니라 모름·해당 없음·미입력 상태도 그 시점 것을 쓴다
  - [ ] 규칙 밖에서 읽는 곳은 공고일 기준으로 고른다
  - [ ] 조건 표시(`display.user_value`)가 고른 값을 보여 준다
  - [ ] 판정 사례 테스트: 9/3 250만 → 10/15 300만(기준일 10/14·10/15), 첫 `from`보다 앞선 기준일, 신청일 기준 규칙, 값 → 모름으로 바뀐 칸, 거주지 묶음(주소·시작일이 같은 날 바뀜)
  - [ ] 기존 판정 정답 JSON·평가셋 결과가 그대로다(이력 없는 요청)
  - [ ] `ENGINE_VERSION`을 올리고 BE `oinkoink.judgment.engine-version` 기본값도 맞춘다
  - [ ] 판정 계약 설명(계약 주석)에 `fact_history`를 적는다
  - [ ] 빌드·테스트, 리뷰와 develop Merge, AI 개발 서버 배포 확인, 결과 문서 작성
  - [ ] 배포 뒤 가은님께 알리고, 개발 서버 `backend.env`에 `JUDGMENT_SEND_FACT_HISTORY=true`를 넣는다

## 왜 필요한가

9/3에 소득 250만 원을 넣고 10/15에 300만 원으로 고친 회원이 공고일 10/14 공고를 보면 250만 원으로 판정해야 한다(통합 요구사항 6.1). BE는 -578로 시점별 값을 쌓고 있지만, 엔진 `Person`이 모르는 칸을 거부(`extra="forbid"`)해서 보내기를 꺼 두었다. 엔진이 이 칸을 받아 **규칙마다 그 규칙의 기준일 값**을 골라야 BE가 보내기를 켤 수 있다.

## 설계 선택 — 값을 어디서 바꿔 끼울까

지금 엔진은 사람 값을 모두 `ctx.request.person`(본인 칸·배우자 `spouse_*`·같은 등본 묶음 `co_registered_*`·5-2 주택 답·계산 칼럼)에서 읽는다.

| 방식 | 동작 | 장점 | 단점 | 적합도 |
| --- | --- | --- | --- | --- |
| **A. 기준일 맥락으로 갈아 끼우기 (추천)** | `JudgmentContext.with_fact_date(day)`가 `person.facts`·`unknown_fields`·`not_applicable_fields`를 그날 값으로 바꾼 요청을 든 맥락을 돌려준다. 규칙 계산·조건 표시는 시작할 때 규칙 기준일로 갈아 끼우고, 맥락을 처음 만들 때는 공고일로 둔다 | 값을 읽는 곳을 하나도 안 고친다. 배우자·묶음·5-2·계산 칼럼이 저절로 그날 값을 읽는다. 이력이 없으면 맥락을 그대로 돌려줘 지금과 똑같다 | 규칙마다 요청 사본이 생긴다 → 날짜별로 한 번만 만들고 다시 쓴다(캐시) | 높음 |
| B. 값을 읽을 때 날짜 넘기기 | `Subject.get_fact(name, day)`처럼 읽는 함수마다 날짜를 받아 이력을 본다 | 사본이 없다 | `Subject`·`read_user_field`의 답 있음 검사·5-2·묶음·계산 칼럼 등 읽는 곳을 모두 고쳐야 하고, 하나라도 빠뜨리면 현재 값을 읽는다 | 낮음 |
| C. BE가 골라 보내기 | 계약 그대로 | 엔진 변경 없음 | BE가 규칙을 몰라 못 한다(ADR 0020 「검토한 대안」) | 해당 없음 |

### 어느 날 값을 읽나 (A 기준)

| 읽는 곳 | 고르는 날 |
| --- | --- |
| 자격·순위·가점 규칙 계산(`evaluate_rule`), 그 안의 세대범위 구성원·한정자 | 규칙 `base_date`: 공고일(`notice`) → `notice_date`, 신청일(`context`) → `judge_date`, 고정 날짜(`const`) → 그 날 |
| 조건 표시 `display`(`user_value`·기준표 축 값) | 그 규칙과 같은 날 |
| 기준일을 못 읽은 규칙(`UNSUPPORTED`로 덮임) | 공고일 |
| 경로 식별(`type_condition`)·식별 표시, 서류 선별, 임대 조건·일정 적용 대상(`applies`) | 공고일 |

### 값 고르기 규칙 (11/09 합의, ADR 0020)

- 기준일과 같거나 앞인 `from` 중 가장 늦은 행. 기준일이 첫 `from`보다 앞이면 첫 행.
- 고른 행의 상태로 칸을 다시 둔다: `ANSWERED` → `facts[칸] = value`, `UNKNOWN` → 모름, `NOT_APPLICABLE` → 해당 없음, `NOT_ANSWERED` → 키 없음(미입력). 지금 값의 상태는 지운다.
- 이력에 없는 칸은 지금처럼 `facts` 등을 읽는다. 행 순서에 기대지 않고 `from`으로 고른다.
- 공고 전용 답(`notice_answers`)과 같은 칸이면 공고 답이 앞선다(지금 규칙 「같은 칸이면 공고 답이 앞선다」). 공고 답을 덮을 때 그 칸을 이력에서 뺀다.

## 할 일 — 파일 단위

- `ai/src/oinkoink_ai/judgment/contract.py`: `FactHistoryEntry`(`from_` ↔ JSON `from`, `state`, `value`)와 `Person.fact_history: dict[str, list[FactHistoryEntry]] = {}`. alias는 `schema/expr.py`처럼 이름·별칭 모두 받고 별칭으로 내보낸다. `Person` 주석에 칸 설명을 적는다(완료 기준 「계약 설명」).
- `ai/src/oinkoink_ai/judgment/fact_history.py`(새 파일): `find_fact_entry(entries, day)`(행 고르기), `apply_fact_history(person, day)`(그날 값으로 바꾼 `Person`, 이력 없으면 그대로).
- `ai/src/oinkoink_ai/judgment/context.py`: `JudgmentContext.fact_date`와 `with_fact_date(day)`(날짜별 요청 캐시), `create()`가 공고일 맥락으로 시작. `apply_notice_answers`가 공고 답 칸을 `fact_history`에서 뺀다.
- `ai/src/oinkoink_ai/judgment/evaluate.py`: `read_rule_fact_date(rule, ctx)`, `evaluate_rule` 시작에서 규칙 기준일 맥락으로 갈아 끼운다(가점 규칙도 이 길).
- `ai/src/oinkoink_ai/judgment/display.py`: `build_display`가 같은 날 맥락으로 재료를 읽는다.
- `ai/src/oinkoink_ai/judgment/engine.py`: `ENGINE_VERSION` 0.6.6 → 0.7.0(열린 질문 3).
- `backend/src/main/resources/application.yml`: `engine-version` 기본값 0.6.5 → 0.7.0(지금 이미 엔진 0.6.6과 어긋나 있다).
- `ai/tests/judgment/test_fact_history.py`(새 파일): 완료 기준의 사례 5종 + 행 고르기 단위 + 공고 답 우선 + 「지금 값과 같은 이력을 실어도 U4·MT 정답 응답이 같다」 동치 검사.
- `ai/tests/api/test_judgments.py`: `person.fact_history`가 든 상세·묶음 요청이 422가 아니고, JSON 키 `from`을 읽는지.
- `infra/deploy/README.md`: 「백엔드 비밀값」 표에 `JUDGMENT_SEND_FACT_HISTORY`(필수 아님, 기본 `false`, 엔진 0.7.0 배포 뒤 켬) 한 줄. 서버에 넣는 값을 문서에도 남긴다.
- `docs/result/ai/S15P31A303-624-judgment-fact-history.md`: 결과 문서.

## 검증 — 단계 → 확인 방법

- 새 사례·단위 → `ai/`에서 `uv run pytest tests/judgment/test_fact_history.py tests/api/test_judgments.py`
- 이력 없는 요청이 그대로 → `uv run pytest tests/judgment`(U4·MT 정답 JSON 그대로) + 동치 검사
- AI 전체 → `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run python -m compileall -q src`
- 평가셋 → **실행하지 않는다(결정 (나))**. 추출 결과 폴더가 이 PC에 없고, 평가셋 사람 정보에는 `fact_history`가 없어 엔진이 이력 없는 길(맥락을 그대로 돌려줌)로만 지나간다. 판정 정답 JSON 테스트·동치 검사로 갈음하고 결과 문서에 「실행 안 함·이유」를 적는다
- BE 기본값 → `backend/`에서 `./gradlew build`(Docker 켜고 1회)
- 최신 반영 → 커밋 전 `git fetch origin`, `git rebase origin/develop` 뒤 영향 검사 재실행
- `git diff --check`

## 배포 뒤 보내기 켜기 — 지영님이 한다

이 MR은 `ai/src/`와 `backend/`를 함께 바꿔서, 머지하면 develop 파이프라인에서 `deploy-ai`와 `deploy-backend`가 **둘 다** 돈다(같은 `resource_group`이라 하나씩, 순서는 정해지지 않음). 그래서 서버 값은 **두 job이 모두 초록불이 된 뒤에** 넣는다. 먼저 넣으면 새 백엔드가 옛 엔진에 이력을 보내 422가 날 수 있다.

1. **배포 확인**(GitLab): 머지 파이프라인의 `deploy-ai`·`deploy-backend`가 성공. 서버에서 엔진 버전 확인:
   `docker exec oinkoink-ai-api python -c "from oinkoink_ai.judgment import ENGINE_VERSION; print(ENGINE_VERSION)"` → `0.7.0`
2. **가은님께 알림**: 엔진 0.7.0 배포 완료, 보내기를 켠다.
3. **값 넣기**(서버, MobaXterm): 파일에 비밀값이 있어 전체를 출력하지 않는다.
   - 이미 있는지: `sudo grep -n '^JUDGMENT_SEND_FACT_HISTORY=' /opt/oinkoink/env/backend.env`
   - 없으면 끝에 더하기: `echo 'JUDGMENT_SEND_FACT_HISTORY=true' | sudo tee -a /opt/oinkoink/env/backend.env >/dev/null` (있으면 `sudo nano`로 `true`로 고친다)
   - 권한 그대로인지: `ls -l /opt/oinkoink/env/backend.env` → `ubuntu gitlab-runner`, `-rw-r-----`
4. **백엔드 컨테이너 새로 만들기**: env 파일은 컨테이너를 **만들 때만** 읽어서 `docker restart`로는 반영되지 않는다. GitLab에서 가장 최근 develop 파이프라인의 `deploy-backend` job을 **Retry**한다(infra/deploy/README 「백엔드 비밀값」과 같은 방법. 상태 확인·실패 시 되돌리기가 함께 돈다).
5. **켜졌는지 확인**:
   - `docker exec oinkoink-backend printenv JUDGMENT_SEND_FACT_HISTORY` → `true`
   - 시험 계정으로 내 정보에서 월소득을 바꾼 뒤(이력 행 2개), 공고일이 오늘보다 앞인 공고 상세를 연다 → 판정이 오류 없이 나오고 소득 조건 표시가 **바꾸기 전 값**이다
   - `docker logs --since 10m oinkoink-ai-api 2>&1 | grep ' 422 '` → 없음
6. **되돌리기**: 그 줄을 지우거나 `false`로 고친 뒤 4를 다시 한다.

## 하지 않을 것

- 「기준일이 전입일보다 앞이면 확인 필요」 처리(ADR 0020 한계). 필요하면 후속 티켓으로 나눈다.
- 세대원 행·인원 칸(`co_registered_counts`)·혼인·학생·취업 준비 여부의 시점별 값(BE가 현재 값만 둔다). 소득 기준표의 세대원 수는 현재 인원으로 찾는다.
- 응답 계약 변경(어느 날 값을 썼는지 따로 내는 칸 등). `display.base_date`가 이미 규칙 기준일을 낸다.
- BE 판정 README·보내기 설정 변경. 보내기는 배포 뒤 환경 변수로 켠다.

## 열린 질문

1. **설계 방식**: 위 표의 A(기준일 맥락으로 갈아 끼우기)로 가도 될까요?
2. **공고일이 「확인 필요」(추정)인 공고**: 규칙은 어차피 `BASE_DATE_UNKNOWN`으로 덮이지만 사용자 쪽 사유(빠짐·모름)는 보여 준다. 이때 값도 **추정 공고일 기준**으로 고를까요(추천, 다른 날을 쓸 근거가 없음), 아니면 판정일(최신 값)로 고를까요?
3. **엔진 버전**: 계약에 칸이 늘어난 기능 추가라 0.6.6 → **0.7.0**(추천) / 0.6.7 중 어느 쪽으로 할까요? BE 기본값은 지금 0.6.5라 같이 맞춥니다.
4. ~~평가셋 실행~~ → **결정(11/10): (나)** 판정 정답 JSON 테스트·동치 검사로 갈음하고 결과 문서에 이유를 적는다.
5. ~~보내기 켜는 사람~~ → **결정(11/10): 지영님**. 절차는 위 「배포 뒤 보내기 켜기」.
6. **SP**: 티켓에 SP가 비어 있습니다. 1~2일 구현이라 **3**을 넣을까요?
