# api

ai-api의 HTTP 라우터를 둔다. ai-api는 내부망 전용이고 backend(Java)만 호출한다. 앱은 ai-api에 직접 닿지 않는다(결정 82).

## 여기에 두는 것

- 상태 확인(`/health`). 지금은 `main.py`에 있고, 라우터가 늘면 여기로 옮긴다.
- **판정 API** (`judgments.py`, -273): Java가 사용자 스냅샷 + 공고 버전 id + 판정 날짜를 보내면 공고 규칙으로 계산해 돌려준다(결정 82). 요청·응답 모델은 `judgment/contract.py`(183).
  - `POST /internal/judgments`(상세), `POST /internal/judgments/batch`(묶음, 최대 100건, 넘으면 422). 상태는 공고마다 JUDGED·NOT_SUPPORTED·NOT_READY·ERROR. 걸러내기는 엔진 안 `judgment/gate.py`가 한다.
  - 실패 처리(-249): 동시 계산 상한(`JUDGMENT_MAX_CONCURRENCY`)이면 503, 시간 상한(상세 1.5초·묶음 3초)을 넘으면 504. 예상하지 못한 예외는 그 공고만 ERROR.
  - 공고 번들은 `bundles.py`의 `get_bundle_source` 의존성으로 찾는다. 기본은 housing DB(`store/bundle_store.py`, -276)이고, 요청 하나에 연결 1개를 계산 스레드 안에서 열고 닫는다. `JUDGMENT_SAMPLE_DIR`를 정하면 샘플 JSON을 읽는다(로컬 확인·테스트용). 없는 버전·공개 차수가 없는 버전은 NOT_READY, 연결을 못 열면 요청의 공고마다 ERROR. 공개 차수 추출 결과는 워커 프로세스마다 캐시에 담는다(`JUDGMENT_BUNDLE_CACHE_SIZE`, 기본 32, -364).
  - 요청받은 공고 버전만 판정한다. 새 버전 처리 중에 이전 공개 버전을 보여 줄지는 보낼 버전 id를 고르는 Java 쪽 일이다(-276).
  - 사람 칸 이름은 카탈로그 식별자다(-414). 값 있음은 `facts`, 모름은 `unknown_fields`, 앞 답 때문에 묻지 않은 칸(해당 없음)은 `not_applicable_fields`, 미입력은 키 없음이다(`Person`·`Member`). 세대원 행 관계는 카탈로그 코드(GRANDPARENT·SPOUSE_PARENT_OR_GRANDPARENT·GRANDCHILD 포함)를 그대로 받고, 배우자는 행 없이 본인 칸 `spouse_*`로 받는다(엔진이 사람으로 만든다, 세대원 id `SPOUSE`). 조건 결과는 모름 칸을 `unknown_fields`로 함께 낸다.
  - 규칙 분류(-392, `judgment/classify.py`): 규칙이 읽는 칸의 카탈로그 분류로 가른다. 결격 칼럼 규칙은 계산하지 않고 경로의 `check_guides[]`(규칙 id·결격 칼럼 키·카탈로그 이름·근거 조항)로 내며, 조건 목록에도 종합에서 뺀 줄(NEEDS_REVIEW, 사유 `DIRECT_CHECK`)로 둔다. 절차·기업 칼럼 규칙은 조건 목록에서 뺀다. 검토 후보·카탈로그에 없는 본인 칸·결격과 다른 칸이 섞인 규칙은 확인 필요(`UNSUPPORTED`)다. 재추출 전 자가 확인 규칙은 막는 효과면 직접 확인, 그 밖이면 확인 필요다(답을 받지 않는다).
  - 자가 확인 질문은 없다(-392). 요청에 `self_check_answers`가 없고, 물을 칸에 `SELF_CHECK`·질문 문구가 없다. 공고 전용 칸 답은 공고별 칸 `notice_answers`(사람 스냅샷과 같은 꼴: `facts`·`unknown_fields`·`not_applicable_fields`·`members[]`)로 받아, 그 공고를 판정할 때만 사람 스냅샷 위에 덮어 읽는다. 묶음 요청은 `items[]`마다 다르다.
  - 옛 칸 이름(-415 전 임시 목록)으로 공개된 규칙은 `judgment/legacy_fields.py`가 번들을 만들 때 한 번 카탈로그 이름으로 바꾼다(DB 로더·샘플 로더·`NoticeBundle.create`, -364). 대응 칸이 없는 옛 칸은 판정 불가다. 옛 이름 공개 차수가 0건이 되면 지운다(S15P31A303-461). 요청 쪽 옛 이름 변환은 -402에서 지웠다(BE가 회원 저장 프로필의 카탈로그 이름만 보낸다).
- 중복신청 대조: 판정 API 응답 칸으로 함께 내고, 판정을 부르지 않는 화면용 대조 전용 엔드포인트를 둘 수 있다(10/28 논의, 칸 모양은 미확정).
- **배치 트리거** (`batches.py`, 294): `POST /internal/batches` `{kind, slot_key}`. `batch_job` 행만 넣고 바로 202로 답한다(실제 수집·처리는 ai-worker). 같은 `slot_key`면 기존 배치를 200으로, 다른 배치가 대기·실행 중이면 409(`detail`에 진행 중 배치 id·상태), DB 연결 실패는 503. 접수끼리는 트랜잭션 잠금으로 한 줄로 세운다.
- 재처리 트리거(`kind = REPROCESS`)의 실제 처리는 아직 없다(배치 흐름은 정기 수집만 한다).
- 요청·응답 모델은 라우터 옆에 둔다. 파이프라인 결과 형식은 `schema/`, 판정 계약은 `judgment/`를 쓴다.

## 두지 않는 것

- 외부 LLM·Upstage 호출. 판정 API는 외부 호출을 하지 않는다. 외부 호출은 배치(`worker/`)에서만 한다.
- 사용자 스냅샷을 로그·지표·S3에 남기는 코드(`core/README.md` 「로그에 남기지 않는 것」).
- 관리자·점검 화면용 API → 만들지 않기로 했다(U6, 10/23).
- 수집·파싱·추출 같은 오래 걸리는 작업의 실제 실행 → `worker/`.
- 평가(정답 케이스로 엔진 채점) → CLI `python -m oinkoink_ai.evaluation`(`evaluation/`, 171).
