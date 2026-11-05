# S15P31A303-280 — 공고 판정 결과 조회 API 2차: 다건 조회·화면 문구·판정 기록 재사용 연결

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-280
- 브랜치: `feat/S15P31A303-280-notice-judgment-api-v2` (develop `b7482fd`에서 분리)
- 계획서: [S15P31A303-280-notice-judgment-api-v2.md](../../plan/backend/S15P31A303-280-notice-judgment-api-v2.md)
- 한 줄 요약: `GET /api/notices/{noticeVersionId}/judgment` 응답의 경로마다 02 화면 값(`view`)을 붙였다. 공고 대표 값에는 "지원 가능 n / 전체 m"과 이전 결과의 "MM.DD 공고 기준"을 더했다. 01·Home용 다건 조회 메서드도 만들었다. 실제 ai 판정 API와 로컬 DB로 제주 청년매입을 조회해 민수 문장 "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인"이 나오는 것을 확인했다.

## 2. 구조

`backend/src/main/java/com/oinkoink/domain/judgment/` 아래. 마이그레이션 변경은 없다.

| 위치 | 내용 |
| --- | --- |
| `dto/response/TrackView.java` (신규) | 경로 결과 변형 하나의 화면 값: `headline`·`summary`, `rankCardOpen`, `metConditions`, `askCount`, `reviewReason`, `unmetCondition`, `otherRankHint` |
| `dto/response/ConditionLine.java` (신규) | 조건 한 줄(규칙 id, 대상 이름, 원문 표현, 근거 조항 id) |
| `dto/response/NoticeJudgmentSummary.java` (신규) | 다건 조회 한 건(상태, 대표 결과, `unitCountLabel`, 경로 요약) |
| `dto/response/TrackJudgment.java` | `view` 칸 추가. 정적 `from`은 조립기로 옮겼다 |
| `dto/response/NoticeJudgmentResponse.java` | `unitCountLabel`, `previousBasisLabel` 추가. 팩토리가 조립된 경로 목록을 받는다 |
| `service/TrackJudgmentAssembler.java` (신규) | 판정 응답 + 요청(세대원 관계) → 경로 화면 값 |
| `service/JudgmentPhrases.java` (신규) | 문장 틀, 사유 코드 → U4 3절 문구, 목적격 조사 |
| `service/AskFieldLabeler.java` (신규) | 물을 칸 이름("부모 소득") |
| `service/AssessmentRecordMapper.java` | `readRequest`: 기록에 저장된 판정 요청 되읽기 |
| `service/NoticeJudgmentService.java` | 세 경로(새 판정·재사용·이전 결과)에서 조립기 사용, 이전 결과에 공고일 표시, `findNoticeJudgmentSummaries` 추가 |
| `repository/JudgmentTargetReader.java` | `findNoticeVersions`(여러 건, 받은 순서), `findNoticeDate`. 공고 버전 SELECT를 상수로 묶었다 |
| `README.md` | 「경로 화면 값」·「다건 조회」 단락, 새 응답 칸 |

테스트(`backend/src/test/java/com/oinkoink/domain/judgment/`):

| 위치 | 내용 |
| --- | --- |
| `service/TrackJudgmentAssemblerTest.java` (신규) | 9건. 민수(U4-08) 문장, NEEDS_INPUT·NEEDS_REVIEW(MT-02), INELIGIBLE, 확인 필요 묶음은 안내 안 함, 가장 높은 순위만 안내, 칸 이름 대체 순서, 조사, n/m 생략 |
| `service/NoticeJudgmentRecordTest.java` | +7건. U4 27~30, 공고일 없는 이전 결과, 재사용 기록의 화면 값, 다건 조회의 DB 조회(없는 버전 제외·닫힌 상품) |
| `service/NoticeJudgmentServiceTest.java` | +3건. 다건 조회: 실패한 공고만 비움·닫힌 상품은 보내지 않음, 프로필 없음, 열린 공고 없음 |
| `controller/NoticeJudgmentControllerTest.java` | 새 칸 JSON(`unitCountLabel`, `tracks[0].view.*`) |

## 3. 코드

- **해야 할 일 1·2(-236 연결, 이전 결과)**: 연결 자체는 -236에서 끝나 있었다. 이번에는 새 판정, 재사용, 이전 결과의 세 경로가 모두 조립기를 거치도록 했다. 이전 결과는 그 기록 공고 버전의 `notice_version.notice_date`로 "MM.DD 공고 기준"을 만든다. 공고일이 NULL(원문 미확인)이면 날짜를 지어내지 않고 null로 둔다.
- **경로 화면 값**: 경로 `result`마다 그 변형에 쓰는 칸만 채운다. 문장은 BE가 정해진 틀로 만들고, 재료(순위, n, 조건 목록)도 함께 준다(열린 질문 1 결정).
  - ELIGIBLE: `rank.state = RANKED`이면 "지원 가능 (k순위)", 아니면 "지원 가능"이다.
  - NEEDS_INPUT: 충족 목록은 종합에 반영한(`counted`) MET 조건이고, n은 경로 `fields_to_ask` 수다.
  - NEEDS_REVIEW: `main_reason` 코드를 U4 3절 문구로 바꾼다. 모르는 코드는 "공고문 또는 기관 확인이 필요해요"다.
  - INELIGIBLE: `decisive_rule_ids` 중 NOT_MET인 첫 조건을 고르고, 없으면 종합 반영 NOT_MET의 첫 조건을 고른다. 엔진 재료에 사용자 값·기준값이 다 들어오는 경우가 드물다. 그래서 U4 EVD의 "{사용자 값}, 기준 {기준값}" 틀 대신 원문 표현(`source_label`)으로 "충족하지 못한 조건: …"을 만든다.
- **다른 순위 안내**: 예상 순위 k보다 높은 순위 묶음(`scope_units` RANK < k) 중 NEEDS_INPUT인 가장 높은 순위 j를 고른다. 그 순위의 물을 칸 이름을 중복 없이 이어 "○○을 입력하면 j순위 가능 여부 확인"을 만든다. 엔진이 ELIGIBLE 묶음보다 낮은 순위의 칸은 빼므로(-270 D15), 높은 순위 칸만 남아 있다. NEEDS_REVIEW 묶음("모름")은 안내하지 않는다(열린 질문 3 결정).
- **칸 이름**: 계획에서는 제주·U4에 나오는 칸만 넣기로 했다. 그런데 저장소에 ai 임시 칸 목록(`ai/src/oinkoink_ai/extract/columns.py`)이 이미 있어서, 그 목록의 뜻을 짧게 줄여 전체를 넣었다(계획서에 반영). 세대원 칸은 판정 요청 `members[].relation`으로 대상을 붙인다. 부모 두 명의 `monthly_income`은 같은 이름 "부모 소득"이 되어 한 번만 나온다. 기록에서 되살린 응답은 기록에 저장된 요청(`assessment_input_json`)의 세대원을 쓴다. 요청에 없는 세대원 id는 "세대원"으로 표시한다. `Map.of`는 null 키 조회를 허용하지 않아서 관계를 먼저 거른다. 첫 빌드에서 이 NPE가 16건 나 고쳤다.
- **조사**: 마지막 음절의 받침으로 "을/를"을 고르고, 한글이 아니면 "을(를)"을 쓴다.
- **"지원 가능 n / 전체 m"**: `NoticeJudgmentResponse.unitCountLabel`에 한 번만 두고 상세·다건이 같이 쓴다. m ≤ 1이면 null이다.
- **다건 조회**: `findNoticeJudgmentSummaries(userId, ids)`는 받은 순서대로 돌려준다. DB에 없는 버전은 뺀다(열린 질문 4 결정). 프로필·회원이 없으면 판정 API를 부르지 않고 모두 `NOT_EVALUATED`다. `judgment_enabled = false`는 묶음에 넣지 않고 `NOT_SUPPORTED`다. 나머지는 `judgeBatch` 한 번이고, 결과는 요청 순서대로 온다(클라이언트 계약). 실패한 공고만 `FAILED`(+ 사유)이고 다른 공고는 영향을 받지 않는다. -249·-236 결정대로 기록 재사용·저장·이전 결과는 하지 않는다. 묶음 요청은 사람 스냅샷이 하나라서 공고별 답(facts)은 보내지 않고, 공고별 선택값만 `items`에 담는다(기존 요청 조립기 규칙).
- **하지 않은 것**: `X-User-Id`·`DevProfileStore` 교체(사용자·프로필 저장소가 아직 없다. `domain/`에 `judgment`만 있음), 목록·Home API, 가점 카드 내용(-275).

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `cd backend && ./gradlew build` (1회차) | 실패. `AskFieldLabeler`가 요청에 없는 세대원 id에서 `Map.of().getOrDefault(null)`로 NPE를 냈다(16건) |
| `cd backend && ./gradlew build` (수정 후) | 성공. 테스트 94건, 실패·오류·건너뜀 0. checkstyle main·test 위반 0 |
| 판정 테스트 클래스별(`build/test-results`) | `TrackJudgmentAssemblerTest` 9, `NoticeJudgmentRecordTest` 19, `NoticeJudgmentServiceTest` 17, `NoticeJudgmentControllerTest` 6, 그 밖 기존 판정 테스트 40 모두 통과 |
| 관통 확인: 로컬 PostgreSQL 18.6(docker) + `./gradlew bootRun` + ai store로 제주 샘플 적재·회원 `minsu` 추가 + `JUDGMENT_SAMPLE_DIR=tests/fixtures/judgment_api uv run oinkoink-ai-api` → `GET /api/notices/NV-M08-1/judgment` 2회 | 1회차 `JUDGED`, 대표 ELIGIBLE 1/1(`unitCountLabel` null), 경로 RANKED 3, `view.headline` = "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인". 2회차 응답 동일. 기록 1건, 판정 API JUDGED 호출 1회(재사용) |
| 위에 이어 `member.input_version` 7→8, ai-api 중지 후 같은 조회 | `FAILED`·`CONNECTION`, `previousResult: true`, `previousBasisLabel` "10.02 공고 기준"(샘플 공고일), 이전 ELIGIBLE과 같은 headline |

U4 테스트 27~30(`NoticeJudgmentRecordTest`, U4 문서 6절 「판정 상태와 접수 상태」 표):

| U4 | 상황 | 확인 |
| --- | --- | --- |
| 27 | 규칙 추출 전체 실패(판정 API ERROR, 이전 기록 없음) | `FAILED`·`JUDGMENT_ERROR`, 결과 칸·`unitCountLabel`·`previousBasisLabel` 없음 |
| 28 | 처음 분석 중(NOT_READY, 이전 기록 없음) | `UPDATING`, 결과 칸 없음 |
| 29 | 정정 재처리 중, 이전 ELIGIBLE | `UPDATING`, `previousResult: true`, "10.20 공고 기준", 이전 경로 "지원 가능 (3순위)"·순위 카드 열림 |
| 30 | 프로필 미등록 | `NOT_EVALUATED`, 결과 칸 없음, 판정 API 호출 없음 |

- 관통 확인 데이터: 관통 확인에 쓴 DB 컨테이너는 확인 후 지웠다. 적재 스크립트는 세션 임시 폴더에만 있고 저장소에는 넣지 않았다. 처음 ai-api를 `JUDGMENT_SAMPLE_DIR` 없이 띄웠을 때는 모든 공고가 NOT_READY → `UPDATING`이었다(샘플 폴더를 정하지 않은 ai-api의 정상 동작).
- 생략·실행 불가 항목과 이유: 없음.
- 최신 기준 브랜치 반영 여부: `git fetch origin` 결과, 분리 뒤 `origin/develop`에 -158(DB 계정 분리 마이그레이션 `V202610301100__create_db_roles.sql` 등) 커밋이 들어왔다. 이 티켓의 파일과 겹치는 파일은 없다. 미커밋 상태라 임시 커밋·stash 없이 rebase하지 않았다. 커밋 허락 후 `git rebase origin/develop`과 `./gradlew build`를 다시 실행한다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. 네 항목 모두 위 테스트와 관통 확인으로 확인했다.
- 남은 작업·위험:
  - **임시 연결 유지**: `X-User-Id` = `kakao_subject`, `DevProfileStore`, `JudgmentTargetReader`는 그대로다(해야 할 일 6). 사용자·프로필 저장소 티켓에서 바꾼다.
  - **개발용 프로필과 정답 JSON의 세대원 id가 다르다**: `dev/profiles/minsu.json`은 `M-1`·`M-2`, 182 정답 U4-08은 `M1`·`M2`다. 실제 판정 API는 요청 id를 그대로 돌려줘서 관통 확인에서는 "부모 소득"이 나왔다. 하지만 가짜 판정 API에 정답 JSON을 그대로 돌려주는 DB 테스트에서는 이름이 "세대원 소득"이 된다. 그 테스트는 순위 요약까지만 확인한다.
  - **FE 합의(-197)**: 새 칸 `tracks[].view`(문장 + 재료), `unitCountLabel`, `previousBasisLabel`을 FE와 맞춰야 한다. 문장을 FE가 만들기로 바뀌면 `headline`·`summary`·`reviewReason`·`otherRankHint`만 빼면 된다.
  - **INELIGIBLE 1줄은 원문 표현이다**: 공고 원문이 길면 줄이 길다. 사용자 값·기준값 틀은 EVD(사유 문구) 작업에서 다시 본다.
  - **칸 이름은 임시 목록 기준**: U1 프로필 칸 정의가 정해지면 `AskFieldLabeler`를 맞춘다.
  - **다건 조회를 부르는 곳이 아직 없다**: -170·-247이 연결한다. DB에 없는 공고 버전을 빼는 동작을 그쪽에서 확인해야 한다.
- 전달 상태: 미커밋·미push·MR 없음. 공용 코드·DB 변경은 없다(조회 SQL만 추가).
