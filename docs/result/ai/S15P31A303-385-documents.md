# S15P31A303-385 — 판정 엔진 서류 선별(documents)과 doc_state

## 1. 머리말

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-385
- 브랜치: `feat/S15P31A303-385-documents` (develop `9f92341`에서 분리, 커밋 전 `9288a8a`로 올림)
- 계획서: [S15P31A303-385-documents.md](../../plan/ai/S15P31A303-385-documents.md)
- 한 줄 요약: 판정 엔진이 신청 구분마다 서류 선별(`documents`)을 낸다. 서류마다 필요·불필요·확인 필요와 사유·빠진 칸을 정하고, 지금 서류 단계·다음 단계·미리 보기를 정한다. 「세대원 각각」 서류를 세대원마다 펼치고, 서류 조건 안의 `doc_state`를 계산한다. 서류 화면 API는 명세가 없어 넣지 않았다.

## 2. 구조

| 위치 | 내용 |
| --- | --- |
| `ai/src/oinkoink_ai/judgment/documents.py`(새) | `build_documents`: 단계, 서류 결정 표, 세대원 펼치기, `doc_state`(고리 참조 처리) |
| `judgment/engine.py` | 신청 구분마다 `documents`, `ENGINE_VERSION` `0.4.0` |
| `judgment/contract.py` | `DocItem.reason`에 `SELF_CHECK` 추가 |
| `judgment/context.py`·`operands.py` | `doc_state` 피연산자(서류 선별 안에서만 읽음) |
| `judgment/evaluate.py` | `uses_points_selected` |
| `ai/tests/judgment/test_documents.py`(새) | 서류 선별 정답 3건 + 단계·지원 불가·세대원 펼치기·자가 확인·판정 불가·`doc_state` (8건) |
| `ai/tests/fixtures/judgment_cases/README.md` | 정답 칸 안내 |
| `backend/.../client/dto/JudgmentDtoTest` | 엔진이 낸 `documents` JSON이 Java DTO로 오가는지 |
| `backend/src/main/resources/application.yml` | `engine-version` 기본 `0.4.0` |
| 명세 변경 이력 「11/03 서류 선별 (-385)」 | 엔진 쪽만 됐고 화면 API는 없음 |

## 3. 코드

계획서 열린 질문 1~6은 추천안대로 했다(11/03).

- **명세 재점검**: Drive 「FE-BE API 명세서(11/02)」 노션 최종 수정이 11/03 14:33으로 바뀌었지만 서류 쪽 변경은 없다. 서류 목록 API가 명세에 없어 엔진 응답만 채웠다. FE 서류 연동 티켓(-334, 5주차 스프린트)에 앞서 화면 API 모양을 정해야 한다.
- **서류 결정**: 계획서 1절 표 그대로다.
  - 판정 불가 서류(UNSUPPORTED·UNRESOLVED) → 확인 필요(EXPR_ERROR)
  - 자가 확인 서류 → 확인 필요(SELF_CHECK, 묻지 않음, -392와 같은 방향)
  - 면제 조건 충족 → 불필요
  - 조건 충족 → 필요
  - 조건 미충족 → 불필요. 받으려는 배점 항목 조건이면 사유 `POINTS_NOT_SELECTED`(해당하는 가점 항목이 아님)
  - 빠짐·모름 → 확인 필요(INFO_MISSING + 빠진 칸)
  - 서류 칸은 물을 칸에 넣지 않는다(D15).
- **단계**: 요청 `submitted_doc_stages` 기준. 안 낸 첫 단계가 지금 단계이고, 그 뒤 단계 서류는 `preview: true`, 낸 단계 서류는 뺀다. 다 냈으면 마지막 단계다. BE가 아직 이 칸을 보내지 않아 지금은 늘 첫 단계다.
- **세대원 펼치기**: `household_scope_id` + `per_member`가 있을 때만 세대범위 구성원마다 한 줄(본인은 `member_id: null`)이다. 포함 여부를 모르는 사람은 확인 필요 줄이다.
- **`doc_state`**: 서류 조건 안에서만 읽고, 참조한 서류를 먼저 계산한다. 고리 참조는 고리에 든 서류 모두 확인 필요다. 자격 규칙 안에서는 지금처럼 판정 불가다.
- **지원 불가·서류 없음**: `documents: null`.
- **받으려는 배점 항목(11/03 사용자 결정)**: 사용자가 고르지 않고 해당 항목은 모두 받는다. 서류 조건의 `points_selected`를 같은 판정의 가점 결과(-275)로 읽는다. 점수 받음 → 받으려 함, 해당 없음·없는 항목 → 안 받음, 모름 → 빠진 칸이다. 요청 `points_selected`는 서류 선별에서 읽지 않는다. 저장 기능 티켓은 만들지 않았다.
- **샘플 코드 불일치**: 제주 DR-M08-04 조건의 배점 항목 코드(`SUBSCRIPTION_PAYMENT_COUNT`)가 규칙 `points_item`(`POINTS_SUBSCRIPTION`, A4 `itemCode`)과 다르다. 엔진은 A4 코드로 읽는다. 테스트에서 샘플 코드를 맞춰 쓰고, 옛 코드면 고르지 않은 것으로 나오는 것도 확인했다. 추출 쪽 정리는 재현님 몫이다.
- **BE**: Java DTO(`Documents`·`DocItem`)가 이미 같은 모양이라 코드 변경은 없다.

### 가독성 검토 (`docs/conventions/backend/readability.md`)

- Java 본 코드 변경은 없다(설정 값 1줄). 테스트는 엔진 JSON을 그대로 문자열로 두어 어떤 응답을 읽는지 보이게 했다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `uv run pytest tests/judgment -q` (`ai/`) | 성공. 206건(새 `test_documents.py` 8건 포함) |
| `uv run ruff check src tests`, `uv run ruff format --check src tests` (`ai/`) | 성공 |
| `uv run pytest -q` (`ai/` 전체) | 성공. 946건(건너뜀 35). develop `9288a8a`로 올린 뒤 다시 실행: 958건(건너뜀 37) |
| `./gradlew clean build` (`backend/`, Docker Desktop 켬) | 성공. checkstyle·NullAway 컴파일·테스트 339건(실패 0, 건너뜀 0). develop `9288a8a`로 올린 뒤 다시 실행: 365건(실패 0, 건너뜀 0) |
| 서류 선별 정답 3건 | (a) 제주 U4-01: 공통 3 필요, 청약 확인서 불필요(샘플 조건의 옛 항목 코드), 장애인증명서 확인 필요 + `is_disabled` (b) 청약 30회(가점 점수 받음) + 본인 장애 → 둘 다 필요, 3회 → 청약 확인서 불필요(POINTS_NOT_SELECTED), 납입 횟수 미입력 → 확인 필요 + `subscription_payment_count` (c) 전세임대: 부모 한 명이 수급자면 수급자 증명서 필요 |
| 엔진 JSON → Java DTO | 엔진이 낸 `documents`(3줄)를 `JudgmentDtoTest`에서 왕복 확인 |
| 화면 | 해당 없음. 서류 화면 API가 없다 |

- 생략·실행 불가 항목과 이유: 화면 확인(API 없음)
- 최신 기준 브랜치 반영 여부: 작업 중 develop에 -314(전세 예상 금액)·-321(근거 API)·-391 등이 들어와 `9288a8a`로 올렸다(명세만 겹쳤고 충돌 없음). 올린 뒤 판정 테스트·백엔드 빌드·AI 전체 테스트를 다시 돌렸다

## 5. 남은 것·위험

- 미충족 완료 기준: 「리뷰와 develop Merge」(전달 전)
- 남은 작업·위험:
  - **서류 화면 API 없음**: FE -334(서류 목록·발급 기준·체크리스트 API 연동, 5주차 스프린트)가 부를 BE API와 그 명세가 없다. 화면 API 모양을 FE(예원님)와 정하고 BE 티켓을 따로 낸다. 판정 기록에 `documents`가 쌓이므로 API는 그 값에 서류요건 원문 정보를 붙이면 된다.
  - BE가 `submitted_doc_stages`를 아직 보내지 않아(개발용 프로필 JSON), 실제로는 늘 첫 단계다. 신청 기록(-186)이 생기면 연결해야 한다
  - 샘플 배점 항목 코드 불일치: 서류 조건의 옛 코드가 가점 항목 코드와 달라 그 증빙 서류는 가점 결과와 이어지지 않는다(재현님께 알림)
  - 서류 대상자 칸이 없어 세대원 한 사람용 서류는 펼치지 않음, `REGIONAL_GUIDE`는 쓰지 않음
  - 엔진 버전 `0.4.0`: 개발 서버 `JUDGMENT_ENGINE_VERSION`을 따로 두었다면 맞춰야 한다
- 전달 상태: 미커밋, 미push, MR 없음.
