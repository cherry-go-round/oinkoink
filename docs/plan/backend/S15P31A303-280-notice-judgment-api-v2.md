# S15P31A303-280 — 공고 판정 결과 조회 API 2차: 다건 조회·화면 문구·판정 기록 재사용 연결

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-280
- 브랜치: `feat/S15P31A303-280-notice-judgment-api-v2` (develop `b7482fd`, -236 머지 후에서 분리)
- 완료 기준:
  - [ ] -236 판정 기록 재사용을 거쳐 응답한다
  - [ ] 02 경로 결과 변형 문구·"지원 가능 n / 전체 m" 값
  - [ ] 01·Home용 다건 조회 메서드
  - [ ] U4 27~30·민수 예 테스트 통과, 제주 청년매입 02 실제 판정 표시

## 왜 필요한가

-176은 판정 API 응답을 거의 그대로 내린다. 그래서 화면이 경로 결과마다 무엇을 보여 줄지(충족 목록, 물을 칸 수, 사유 한 줄, 다른 순위 안내)를 직접 조립해야 한다. 01 목록·Home은 공고 여러 건의 대표 결과가 필요한데 아직 메서드가 없다. -236이 기록 재사용과 이전 기준 결과(`previousResult`)를 붙였지만 "MM.DD 공고 기준" 표시 값은 없다.

이 티켓에서 상세 응답에 화면용 값을 더하고, 다건 조회 내부 메서드를 만든다. 문장은 D18대로 Java가 정해진 틀로 만든다(LLM 없음).

## 현재 상태 (develop `b7482fd` 기준)

| 해야 할 일 | 상태 | 이번에 할 것 |
| --- | --- | --- |
| 1. -236 서비스 연결, 실패는 기록 안 함 | -236에서 끝남(`NoticeJudgmentService`) | 테스트로만 다시 확인 |
| 2. UPDATING·FAILED 때 이전 결과 + "MM.DD 공고 기준" | 이전 결과·`previousResult`는 있음. 날짜 표시 값 없음 | 이전 기록 공고 버전의 `notice_version.notice_date`로 표시 값 추가 |
| 3. 02 경로 결과 변형 데이터 | 없음 | 아래 「경로 결과 화면 값」 |
| 4. 01·Home 다건 조회 | `JudgmentClient.judgeBatch`만 있음 | 서비스 메서드 추가 |
| 5. U4 27~30·민수 예 테스트 | 27·29·30은 상태만 -236 테스트에 일부 있음 | 화면 값까지 확인하는 테스트 |
| 6. `X-User-Id`·`DevProfileStore` 교체 | 사용자·프로필 저장소가 아직 없음(`domain/`에 `judgment`만 있음) | 바꾸지 않음. 결과 문서에 남김 |

## 설계

### 경로 결과 화면 값 (`TrackJudgment`에 칸 추가)

경로마다 화면 변형 하나를 고르고 그 변형에 필요한 값만 채운다. 판정 API 응답(`conditions`·`scopeUnits`·`fieldsToAsk`·`rank`)에서 계산한다.

| `result` | 채우는 값 | 예 |
| --- | --- | --- |
| ELIGIBLE | `rank`(이미 있음), 순위·가점 카드 열림 = true | "지원 가능 (3순위)" |
| NEEDS_INPUT | 충족 조건 목록(`subjectLabel`·근거), 물을 칸 수 n | "추가 확인이 필요해요 (2)" |
| NEEDS_REVIEW | 사유 한 줄: `mainReason` 코드 → U4 3절 사유 문구 | "공고문에서 이 기준을 찾지 못했어요" |
| INELIGIBLE | 확정된 미충족 1줄: 경로 결과를 낸 NOT_MET 조건 하나의 `subjectLabel` + 미충족 틀(U4 EVD 틀) | "월평균 소득: 400만 원, 기준 350만 원 이하에 맞지 않음" |

- **다른 순위 안내 한 줄**: 경로가 ELIGIBLE(k순위)이고 그보다 높은 순위 묶음(`scopeUnits` RANK < k)이 NEEDS_INPUT이면, 그 묶음의 물을 칸 이름으로 "{칸 이름}을 입력하면 {j}순위 가능 여부 확인"을 만든다. 높은 순위 묶음이 여럿이면 가장 높은 순위 하나만 쓴다. 민수 예: "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인".
- **칸 이름**: 지금 저장소에 칸 키 → 한국어 이름 사전이 없다. `judgment` 안에 작은 이름표(`AskFieldLabeler`, 가칭)를 둔다. 본인 칸은 칸 키 이름(예: `monthly_income` → "소득"), 세대원 칸은 요청의 `members[].relation`으로 대상을 붙인다(`PARENT` 두 명 → "부모 소득"). 사전에 없는 칸은 `AskField.question`, 그것도 없으면 칸 키를 그대로 쓴다. 1차 사전은 제주 청년매입 샘플과 U4 정답 10건에 나오는 칸만 넣는다.
- 문장 틀과 사유 문구는 상수 한 곳(`JudgmentPhrases`, 가칭)에 모은다.

### 공고 대표 값

- `NoticeJudgmentResponse`에 "지원 가능 n / 전체 m" 표시 값을 더한다. m = 1이면 null(생략).
- 이전 기준 결과면 `previousBasisLabel` = "MM.DD 공고 기준"(이전 기록의 공고 버전 `notice_date`). `notice_date`가 null이면 null로 두고 화면은 "이전 기준"만 쓴다.

### 다건 조회 (01·Home)

- `NoticeJudgmentService.findNoticeJudgmentSummaries(userId, List<noticeVersionId>)` → 공고별 요약 목록(목록 조회라 네이밍 문서대로 `find…s`, 없으면 빈 목록).
- 프로필·회원이 없으면 모두 NOT_EVALUATED. DB에 없는 공고 버전은 결과에서 뺀다(404 대신). `judgment_enabled = false`면 판정 API에 보내지 않고 NOT_SUPPORTED.
- 나머지는 `judgeBatch` 한 번(100건 나눔·timeout·재시도는 -274 클라이언트가 한다). 공고별 `JudgmentResult`를 상태로 바꾼다. 실패한 공고는 결과 칸 없이 FAILED, 나머지는 그대로 둔다.
- 기록 재사용·저장·이전 결과는 하지 않는다(-249: 목록·Home은 이전 결과를 보이지 않음, -236 결과 문서와 같음).
- 공고 버전 여러 건을 한 번에 읽는 `JudgmentTargetReader.findNoticeVersions` 추가.
- 컨트롤러는 만들지 않는다(-170·-247이 부른다).

## 할 일 — 파일 단위

`backend/src/main/java/com/oinkoink/domain/judgment/` 아래.

- `dto/response/TrackJudgment.java`: 화면 값 칸 `view` 추가
- `dto/response/TrackView.java`(신규): 변형 값(한 줄 요약·headline, 충족 목록, 물을 칸 수, 사유 한 줄, 미충족 한 줄, 다른 순위 안내, 순위 카드 열림)
- `dto/response/ConditionLine.java`(신규): 충족 목록·미충족 1줄의 조건 한 줄(규칙 id, 대상 이름, 원문 표현, 근거 조항 id)
- `dto/response/NoticeJudgmentResponse.java`: `unitCountLabel`("지원 가능 n / 전체 m"), `previousBasisLabel`
- `dto/response/NoticeJudgmentSummary.java`(신규): 다건 조회 한 건(공고 버전 id, 판정 상태, 대표 결과, n/m 표시 값, 경로 요약)
- `service/TrackJudgmentAssembler.java`(신규): 판정 응답 → 경로 화면 값
- `service/AskFieldLabeler.java`(신규): 칸 이름
- `service/JudgmentPhrases.java`(신규): 문장 틀·사유 문구 상수
- `service/AssessmentRecordMapper.java`: 기록의 판정 요청 되읽기(`readRequest`, 이전 결과의 세대원 관계용)
- `service/NoticeJudgmentService.java`: 조립기 사용, 이전 결과에 공고일 표시, 다건 조회 `findNoticeJudgmentSummaries`
- `repository/JudgmentTargetReader.java`: 공고 버전 여러 건 조회(`findNoticeVersions`), 공고 버전 `notice_date` 조회(`findNoticeDate`)
- `README.md`: 응답 칸·다건 조회 단락 갱신

테스트(`backend/src/test/`):

- `.../service/TrackJudgmentAssemblerTest.java`(신규): 네 변형, 다른 순위 안내, 칸 이름 대체 순서, n/m 생략. U4-08(민수) 정답 JSON으로 "지원 가능 (3순위) · 부모 소득을 입력하면 2순위 가능 여부 확인"
- `.../service/NoticeJudgmentRecordTest.java`: U4 27~30 화면 값(아래 표), "MM.DD 공고 기준"
- `.../service/NoticeJudgmentServiceTest.java`: 다건 조회(일부 실패만 비움, 미지원은 호출 안 함, 프로필 없음)
- `.../controller/NoticeJudgmentControllerTest.java`: 새 응답 칸 JSON 모양

| U4 | 상황 | 기대 |
| --- | --- | --- |
| 27 | 규칙 추출 전체 실패 | FAILED, 결과 칸 없음 |
| 28 | 처음 분석 중(판정 API NOT_READY, 이전 기록 없음) | UPDATING, 결과 칸 없음 |
| 29 | 정정 재처리 중, 이전 ELIGIBLE | UPDATING, 이전 ELIGIBLE, `previousResult` true, "MM.DD 공고 기준" |
| 30 | 프로필 미등록 | NOT_EVALUATED, 결과 칸 없음 |

## 검증 — 단계 → 확인 방법

- 최신 반영 → `git fetch origin`, `git rebase origin/develop`
- 전체 검사 → `cd backend && ./gradlew build`(테스트·checkstyle 포함). 실패 없음
- 민수 예 → `TrackJudgmentAssemblerTest`가 정확한 문장을 비교
- U4 27~30 → `NoticeJudgmentRecordTest` 해당 테스트 통과
- 제주 청년매입 02 실제 판정 → ai 판정 API(`ai-api`, `JUDGMENT_SAMPLE_DIR=tests/fixtures/judgment_api`)를 띄우고, 로컬 DB에 ai store로 제주 샘플을 적재하고 회원 행을 넣은 뒤 `GET /api/notices/NV-M08-1/judgment`를 호출한다. 경로 화면 값이 채워진 응답을 결과 문서에 붙인다. 준비가 막히면 막힌 지점을 결과 문서에 적고 사용자에게 알린다

## 하지 않을 것

- 사용자·프로필 저장소 연결(`X-User-Id`·`DevProfileStore` 교체). 그 저장소 티켓이 아직 없다
- 01 목록·Home API(-170·-247), 다건 조회 기록 재사용
- 가점 카드 내용(-275), 조건별 사유 문장 전체(EVD), 신청 제한(DUP)
- 판정 API·엔진(Python) 변경, DB 마이그레이션

## 열린 질문

10/30 사용자 확인: 아래 네 질문 모두 제안안대로 진행한다(BE가 문장과 재료를 함께 내림, 칸 이름은 BE 하드코딩 + 대체 순서, 다른 순위 안내는 NEEDS_INPUT만, 다건 조회는 DB에 없는 공고 버전을 뺌). 칸 이름의 1차 사전은 저장소에 이미 있는 ai 임시 칸 목록(`ai/src/oinkoink_ai/extract/columns.py`) 전체를 줄여 쓰기로 범위를 넓혔다.

1. **문장을 어디서 만드나**: 계획은 BE가 완성 문장("추가 확인이 필요해요 (2)", 다른 순위 안내 등)과 그 재료(n, 순위, 칸 이름)를 함께 내리는 안이다. FE(-197)가 재료만 받아 문장을 만들기로 했다면 문장 칸을 빼겠다. 어느 쪽인가?
2. **칸 이름 사전**: 1차는 제주 샘플·U4 정답에 나오는 칸만 BE에 하드코딩하고, 없으면 `question` → 칸 키로 대체하는 안이다. 다른 곳(U1 프로필 칸 정의 등)에 이미 정해진 이름이 있으면 알려 달라.
3. **다른 순위 안내 범위**: 높은 순위 묶음이 NEEDS_INPUT일 때만 안내하고, NEEDS_REVIEW(예: 부모 소득 "모름")일 때는 안내하지 않는 안이다. "모름"일 때도 "2순위는 확인 필요" 같은 줄이 필요한가?
4. **다건 조회에서 DB에 없는 공고 버전**: 결과에서 빼는 안이다. 목록 쪽(-170)에서 다른 처리를 원하면 맞춘다.
