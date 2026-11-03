# S15P31A303-275 — 판정 엔진 가점 계산과 A4 가점 연결

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-275
- 브랜치: `feat/S15P31A303-275-points-documents-applies` (develop `24e6957`에서 분리, 커밋 뒤 `144c914`로 올림)
- 계획서: [S15P31A303-275-points-documents-applies.md](../../plan/ai/S15P31A303-275-points-documents-applies.md)
- 한 줄 요약: 판정 엔진 5단계 가점을 만들고(항목 묶기·순위별 항목·합계·증빙 서류·가점 칸 ④), 계약 `PointItem`을 항목 단위(C3)로 바꿨다. A4 `points`를 채우고 A7 `POINTS_ITEM`을 항목 코드로 찾게 했다. 서류 선별은 -385, 적용 대상 조건은 -386으로 나눴다(11/03).

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/points.py`(새) | 5단계 가점 `build_points`: 비움·`applicable: false`·계산(D25), 항목 묶기·만점(D26), 가점 기준 순위, 증빙 서류, 물을 칸 ④에 넘길 입력 필요 규칙 |
| `judgment/contract.py` | `PointItem` 항목 단위(C3) + `reasons`·`main_reason`과 사유 검사 |
| `judgment/engine.py` | 순위 다음에 가점, 가점 규칙 기준일을 `judged`에 포함, `ENGINE_VERSION` `0.2.0` |
| `judgment/ask.py` | 물을 칸 ④(purpose `POINTS`)를 자격·순위 칸 뒤에. 앞 단계에 같은 칸이 있으면 넣지 않음 |
| `judgment/evaluate.py` | 주석만(가점 규칙은 `points.py`가 평가) |
| `ai/tests/judgment/test_points.py`(새) | 가점 정답 3건 + 계산 규칙 3건(제주 샘플) |
| `ai/tests/judgment/test_cases.py`·`test_engine.py`, 182 정답 8건(`judgment_cases/U4-*.json`), 정답 README | 가점 칸 ④가 붙은 물을 칸 정답, 조건 정합 검사에서 가점 칸 제외 |
| `backend/.../judgment/infrastructure/client/dto/PointItem.java` | 계약 C3 모양 |
| `backend/.../judgment/application/PointsAssembler.java`(새)·`AssessmentRankingService` | A4 `points` 조립, 증빙 서류 이름 조회 |
| `backend/.../judgment/application/AssessmentEvidenceService` | A7 `POINTS_ITEM`을 `item_code`로 |
| `backend/.../notice/application/NoticeTrackQuery`·`infrastructure/JdbcNoticeTrackQuery` | `findDocRequirementLabels`(서류 요건 id → 원문 이름) |
| `RankingResponse` Javadoc, `application.yml`(`engine-version` 기본 `0.2.0`), 판정 모듈 README | 안내·설정 |
| 백엔드 테스트 `PointsAssemblerTest`(새, 4)·`JdbcNoticeTrackQueryTest`(새, 1)·`AssessmentEvidenceServiceTest` | 조립·엔진 JSON 읽기·서류 이름·A7 항목 코드 |
| 명세 A4 「BE 구현(-275)」, A7 BE 구현 한 줄, 변경 이력 | 정한 것 |

## 3. 코드

계획서 열린 질문 1~5는 추천안대로 했다(11/03).

- **명세 재점검**: Drive 「FE-BE API 명세서(11/02)」(노션 11/02 16:23)는 지난 확인과 같다. 명세 `proofDocumentNames` 예시 「청약통장 순위(가입) 확인서」는 서류 요건 `source_label`에 있다. `name`은 코드(`subscription_account_rank_certificate`)라 원문 이름을 썼다. -275 본문 할 일의 `name`은 티켓을 나누며 고쳤다.
- **가점 기준 순위**: 순위가 붙은 규칙(제주 ① 1순위만, ④ 2순위·3순위 기준이 다름)은 신청서에서 고른 순위(`selected.rank`) → 예상 순위(RANKED) 순서로 정한 순위의 것만 남긴다. 남은 규칙이 없으면 그 항목을 싣지 않는다. 순위를 모르면 `UNDETERMINED`·`FIELD_MISSING`·빠진 칸 `rank`로 두고 묻지 않는다(자격 칸을 답하면 순위가 정해진다).
- **항목 상태·점수**: MET이 있으면 SCORED(가장 큰 점수, 감점은 음수), 전부 NOT_MET(해당 없음 포함)이면 NOT_MET(0점), 그 밖은 UNDETERMINED(점수 비움). 사유는 미확정 규칙들의 사유를 모으고, 대표 사유는 Condition과 같은 우선순위로 고른다.
- **합계**: `total_known`은 SCORED 합, `max`는 공고 `points_max`가 있을 때만. 가점 집계 조건·효과 결합이 있으면 합계를 내지 않고 `undetermined: true`(D25 1차 범위).
- **물을 칸 ④**: 미확정 항목 중 입력 필요(NEEDS_INPUT) 규칙의 칸만 묻는다. 확인 필요(NEEDS_REVIEW)는 답으로 풀리지 않아 묻지 않는다(D15). 자격·순위 칸에 이미 있는 칸이면 ④에 두지 않는다. 그 칸의 근거 규칙에 가점 규칙을 합치면 기존 자격 칸 정답(MT-02)이 바뀌어서다.
- **182 정답 갱신**: 제주 8건은 가점 칸 ④가 경로·공고 물을 칸 끝에 붙었다(부모 두 명의 무주택·장애, 본인 장애, 청약 횟수). 갱신 스크립트로 「가점 칸을 빼면 기존 정답과 같고, 가점 칸은 끝에만 붙는다」를 확인한 뒤 붙였다. 다른 칸은 바꾸지 않았다.
- **엔진 버전**: 같은 입력의 응답이 바뀌어 `0.2.0`으로 올리고 Java 기본값도 같이 올렸다. 개발 서버에 `JUDGMENT_ENGINE_VERSION` 환경 변수를 따로 두면 같이 바꿔야 한다(저장소의 배포 설정에는 없다).
- **A4 조립**: `itemId` = `itemCode` = `item_code`. 점수는 SCORED일 때만, `reasonCode`는 UNDETERMINED일 때만. `missingFields`는 A3 `splitMissingFields`로 관계를 붙이고 같은 칸(부모 두 명)은 하나로. 빠진 칸이 있으면 `linkAction` INPUT. 서류 이름은 판정 기록의 공고 버전·규칙 차수로 읽는다.
- **모듈 경계**: 서류 이름 읽기는 공고 모듈 공개 계약 `NoticeTrackQuery`(판정 모듈이 이미 쓰는 계약)에 더했다.

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- `PointsAssembler`: 순위 조립(`RankingAssembler`)과 나눠 A4 `points`만 맡는다. `createPoints`(합계) → `createItem`(항목) 순서로 읽힌다. 서류 이름은 서비스가 먼저 읽어 넘겨서 조립기는 DB를 모른다.
- `PointsItem` 생성은 위치 인자 11개다. 명세 칸 순서 그대로인 기존 record(-356)라 바꾸지 않았다. 대신 같은 타입이 이어지는 `itemId`·`itemCode`에 「같은 값」이라는 주석을 Javadoc에 남겼다.
- `AssessmentRankingService`: 증빙 서류가 없으면 조회하지 않는다(빈 맵).
- 남은 한계: 엔진 계약 DTO `PointItem`도 칸 11개 위치 인자다. 외부 계약(Python) 칸 순서를 그대로 옮긴 것이라 묶지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/judgment -q` (`ai/`) | 성공. 191건(새 `test_points.py` 6건 포함) |
| `uv run ruff check src tests`, `uv run ruff format --check src tests` (`ai/`) | 성공 |
| `uv run pytest -q` (`ai/` 전체) | 성공. 922건, 건너뜀 35 |
| `./gradlew compileJava compileTestJava checkstyleMain checkstyleTest` (`backend/`) | 성공 |
| `./gradlew test --tests '*PointsAssemblerTest' --tests '*AssessmentEvidenceServiceTest' --tests '*JdbcNoticeTrackQueryTest' --tests '*AssessmentConditionServiceTest' --tests '*RankingAssemblerTest'` | 성공 |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬) | 성공. checkstyle·NullAway 컴파일·테스트 315건(실패 0, 건너뜀 0) |
| 가점 정답 3건(제주) | (a) 모두 아는 2순위: 부모 무주택 2 + 청약 30회 3 = 5점, 나머지 NOT_MET (b) 청약 횟수 미입력: ⑤ UNDETERMINED + 물을 칸 ④ (c) 고른 순위 1·3: ①·④ 항목이 순위대로 바뀜 |
| Python 엔진 JSON → Java DTO | 엔진 실제 출력(U4-01 항목 2개)을 `PointsAssemblerTest`에서 `JudgmentJsonMapper`로 읽고 조립 |
| FE 가점 카드 실 API 표시 | 하지 않았다. 로그인 회원·프로필 저장(-281)과 개발 서버 배포가 필요하다 |

- 생략·실행 불가 항목과 이유: FE 실 API 확인(위)
- 최신 기준 브랜치 반영 여부: 커밋 뒤 develop `144c914`(-360·-351·-322 등) 위로 올렸다(충돌 없음). 올린 뒤 `./gradlew clean build` 성공(테스트 315건, 실패 0), `uv run pytest tests/judgment` 191건 통과.

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(전달 전)
- 남은 작업·위험:
  - 서류 선별(`documents`·`doc_state`·`points_selected`)은 -385, 적용 대상 조건(`applies`·`unit_attr`)은 -386
  - 계약 변경(PointItem C3)은 재현님(엔진 계약)·석호님(Java DTO)께 알려야 한다
  - 가점 질문 id(`linkAction.questionIds`)는 -309
  - 개발 서버 판정 API와 backend가 같이 배포돼야 엔진 버전·계약이 맞는다. 한쪽만 바뀌었을 때 옛 DTO가 새 가점 응답을 읽는지는 확인하지 않았다
  - 제주 `title`은 「⑤ 청약저축… 24회 이상 3점」처럼 첫 구간 문구다(명세 「230에서 항목 이름으로 정리 예정」)
- 전달 상태: 커밋 3개, 미push, MR 없음.
