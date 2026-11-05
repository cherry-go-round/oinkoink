# S15P31A303-379 — 직접 추가 할 일 API

## 티켓·완료 기준

- 티켓: [S15P31A303-379](https://ssafy.atlassian.net/browse/S15P31A303-379)
- 브랜치: `feat/S15P31A303-379-custom-tasks`
- 기준: `origin/develop`의 `4c978d9`, 2026-11-05 fetch 후 분리.
- 크기: 큼. DB 소유권·제약·트리거와 신규 공개 API 계약을 함께 변경한다.
- 상태: 2026-11-05 사용자 구현 승인. 아래 제안 설계를 기준으로 구현한다.
- 완료 기준:
  - [ ] 제목·선택 기한·메모·선택 연결 신청 기록을 CUSTOM 출처로 저장한다.
  - [ ] 본인 할 일만 수정·삭제·완료 체크하고 다른 회원 신청 기록 연결을 거부한다.
  - [ ] 공고 정정으로 직접 입력한 값과 완료 상태를 덮어쓰지 않는다.
  - [ ] 기한 없음·연결 없음·CRUD·완료/해제·권한·정정 후 유지 테스트를 통과한다.
  - [ ] API 문서·결과 문서·리뷰·사람의 실제 머지를 완료한다.

## 왜 필요한가

07-7에서 직접 추가한 할 일을 저장하고 254 달력·243 다음 할 일에서 조회할 수 있게 한다.
252는 Jira에서 진행 중이지만 본인 기록 조회 코드와 계약이 develop에 머지되어 있다.
`ApplicationCardQuery.findCard(memberId, applicationId)`를 재사용할 수 있으므로 252의 실제 등록 흐름 통합 검증 완료를 기다리지 않는다.
186 상태 변경·254 달력 구현은 선행 조건이 아니다.

기존 `housing.preparation_item`에 CUSTOM 제목·날짜·시각·메모·완료 상태가 이미 있다.
다만 신청 기록 FK가 NOT NULL이고 소유권이 신청에 종속되어 연결 없는 할 일을 저장할 수 없다.
기존 구조를 재사용하되 CUSTOM의 회원 소유권을 명시하는 방향을 제안한다.

## 제안 설계 — 확인 대상

### 저장·권한

- 새 할 일 테이블을 병설하지 않고 `preparation_item.CUSTOM`을 확장한다.
- CUSTOM의 소유 회원을 저장하는 `member_id`를 추가하고 기존 CUSTOM은 연결 신청의 회원으로 채운다.
- 신청 FK의 NOT NULL을 완화하되 DOCUMENT·PROCEDURE에는 CHECK로 연결 필수를 유지한다. CUSTOM만 연결을 생략할 수 있다.
- 연결이 있으면 회원·신청 소유권 일치를 DB 제약/트리거와 application 검증으로 보장한다. 사전 조회만으로 검증을 끝내지 않는다.
- 기존 신청 삭제 CASCADE는 연결된 CUSTOM에도 유지한다. 연결 없는 CUSTOM은 회원 삭제 시 삭제한다. 삭제 정책은 아래 열린 질문의 승인 대상이다.
- 기존 읽기 전용·출처 키 트리거와 조회 뷰를 검토하여 CUSTOM의 연결 변경만 허용하고 DOCUMENT·PROCEDURE 불변 조건을 보존한다.
- CUSTOM은 공고 판본·차수·요건을 참조하지 않는다. 정정 처리에서 CUSTOM을 갱신하지 않는다.
- 기존 마이그레이션을 수정하지 않고 새 Flyway 마이그레이션을 추가한다. 중요한 저장 결정은 새 ADR에 Proposed로 기록하고 확인 후 Accepted로 바꾼다.

### HTTP·공개 application 계약

다음은 신규 계약 제안이다. FE와 공유할 명세에 요청·응답 예시를 추가한다.

| 메서드·경로 | 역할 |
| --- | --- |
| `POST /api/me/custom-tasks` | 생성. 201 + 생성된 항목 |
| `GET /api/me/custom-tasks` | 본인 목록. 생성 ID 내림차순 |
| `GET /api/me/custom-tasks/{taskId}` | 본인 항목 조회 |
| `PUT /api/me/custom-tasks/{taskId}` | 제목·기한·메모·연결 전체 교체. 완료 상태는 유지 |
| `PUT /api/me/custom-tasks/{taskId}/completion` | `{ "completed": true/false }`로 완료·해제. 같은 값 반복 허용 |
| `DELETE /api/me/custom-tasks/{taskId}` | 본인 CUSTOM 물리 삭제. 성공 응답은 공통 ApiResponse 사용 |

- 입력: `title`, `dueDate`, `dueTime`, `memo`, `applicationId`. 제목 외에는 nullable.
- 제안 제한: 제목 trim 후 1~200자, 메모 최대 2000자. 빈 선택 메모는 null로 정규화한다.
- 날짜는 `YYYY-MM-DD`, 시각은 `HH:mm`. 날짜 없이 시각만 보내면 400. 날짜만 있으면 시각을 만들지 않는다. 과거 날짜도 허용한다.
- 응답: 문자열 `taskId`, `source: CUSTOM`, 입력 필드, `completed`. 회원 ID는 요청에서 받지 않는다.
- 다른 회원·없는 할 일·CUSTOM이 아닌 ID는 모두 `404 CUSTOM_TASK_NOT_FOUND`. 다른 회원·없는 연결 기록은 `404 APPLICATION_NOT_FOUND`.
- 종료한 본인 신청도 연결 가능하게 제안한다. 신청 상태·판정·제출 기록은 변경하지 않는다.
- 수정·완료는 마지막 저장을 따른다. 수정과 완료 요청이 서로의 다른 칸을 덮어쓰지 않도록 UPDATE 칼럼을 분리한다.
- `preparation` 업무 모듈의 공개 application 조회 계약을 두어 254·243에 회원별 CUSTOM 목록과 기한 범위 조회를 제공한다. 기한 없는 항목의 날짜를 합성하지 않고 완료 여부도 반환한다. 달력 노출 규칙은 소비 티켓에서 결정한다.

## 할 일 — 파일 단위

- `backend/src/main/resources/db/migration/V<구현 시 충돌 없는 버전>__support_unlinked_custom_tasks.sql`: 회원 소유권·기존 CUSTOM 이관·제약·트리거·뷰 변경. 실제 버전은 구현 시 최신 목록에서 확인한다.
- `backend/src/main/java/com/oinkoink/domain/preparation/domain/`: CUSTOM 모델·필수값·기한 규칙.
- `backend/src/main/java/com/oinkoink/domain/preparation/application/`: CRUD·완료 사용 사례와 공개 조회 계약. housingapplication 내부 Repository에 의존하지 않는다.
- `backend/src/main/java/com/oinkoink/domain/preparation/infrastructure/`: JDBC 저장·조회. 모든 변경 SQL에 회원·CUSTOM 조건을 포함한다.
- `backend/src/main/java/com/oinkoink/domain/preparation/presentation/`: 인증 회원 기반 Controller·검증·업무 오류 응답.
- 새 Java 하위 패키지의 `package-info.java`: JSpecify NullMarked 적용.
- `backend/src/test/java/com/oinkoink/domain/preparation/`, 해당 SQL fixture: 단위·DB·HTTP 검증.
- `backend/src/test/java/com/oinkoink/global/config/OpenApiDocumentationTest.java`: 신규 경로 계약 확인.
- `docs/api/notice-analysis-api.md`: CUSTOM HTTP 계약과 254·243 소비 계약 추가. 기존 B번호와 겹치지 않게 배정.
- `backend/docs/adr/`: 회원 소유 CUSTOM 저장 결정 및 목록 갱신. 구현 시 사용하지 않은 다음 번호 확인.
- `backend/src/main/java/com/oinkoink/domain/README.md`, 스키마 문서/카탈로그의 실제 원본: 구현 상태와 변경된 DB 계약 반영. 자동 생성 파일은 기존 생성 절차 확인 후 갱신.
- `docs/result/backend/S15P31A303-379-custom-tasks.md`: 구조·코드·실행한 검증·미충족 기준 기록.

## 검증 — 단계 → 확인 방법

- 구현 전 → backend 가독성·함수 네이밍·검사 명령 문서를 읽고 인접 코드 패턴 확인.
- 마이그레이션 → Testcontainers PostgreSQL에서 기존 CUSTOM 이관, 연결 없는 CUSTOM, 다른 회원 연결 거부, 연결된 신청 삭제 CASCADE, 회원 삭제 확인. DOCUMENT·PROCEDURE의 필수 연결·읽기 전용 규칙 회귀 확인.
- CRUD → 연결/기한 유무, 입력 경계, 완료·해제 반복, 저장 후 재조회, 삭제 후 404, 남의 항목 읽기·쓰기 차단, DOCUMENT·PROCEDURE ID 오용 차단.
- 정정 → 실제 정정 관련 DB 갱신 전후 CUSTOM 제목·기한·메모·완료 상태가 동일한지 검증.
- 후속 조회 계약 → 회원 격리, 날짜 범위 경계, 기한 없음 구분, 완료 여부 반환 검증.
- 컴파일 → `backend`에서 `.\gradlew.bat compileJava`(NullAway 포함).
- 관련 검사 → `.\gradlew.bat test --tests "com.oinkoink.domain.preparation.*" --tests "com.oinkoink.domain.housingapplication.*" --tests "com.oinkoink.global.config.OpenApiDocumentationTest"`.
- 전체 검사 → `.\gradlew.bat build`(Docker 필요). 실패·생략은 실제 이유를 기록한다.
- 실제 신청 등록부터의 UI 통합 검증은 310·FE 구현 가용성에 따라 구분한다. fixture 통과를 UI 통과로 기록하지 않는다.
- DB 변경이므로 MR 머지 전 DB 담당자 승인 필요. 커밋·push·MR은 각 승인 절차를 따른다.

## 하지 않을 것

- 254 달력·243 다음 할 일 화면/조합 구현, FE 화면 변경.
- 공고 일정 계산, 서류 체크·진행률, 신청 상태 변경, 알림·반복 일정.
- 외부 의존성 추가, 기존 신청 조회 구조 리팩터링, 운영 DB 직접 변경.
- 기존 미추적 `docs/api/S15P31A303-375-frontend-handoff.md` 수정·stage.

## 열린 질문

계획 확인 시 다음 제안도 함께 확정해야 한다. 확인 전 구현하지 않는다.

1. 기존 CUSTOM 확장과 회원 소유권 추가에 동의하는가? 별도 테이블 대신 기존 준비사항 모델을 유지하는 안이다.
2. 연결한 신청 기록 삭제 시 할 일도 삭제하는 기존 CASCADE를 유지할 것인가? 권장안은 유지이며, 할 일 보존·연결 해제가 필요하면 FK/트리거 설계와 검증을 바꾼다.
3. API 경로·입력 길이·선택 시각·종료 기록 연결·수정 시 연결 변경을 위 제안대로 사용할 것인가? FE에 별도 합의가 있으면 그 계약을 우선한다.

## 모델 추천

- 구현: GPT-6.1 Sol + Medium 권장(후속 사용자 대화 반영). 이 티켓은 DB 제약·트리거·권한·API를 함께 다루므로 여러 단계 검토가 필요하다.
- Astra는 저장 설계의 대안이 갈리거나 해결되지 않는 복잡한 회귀가 생겼을 때 검토할 선택지다.
- 이는 작업 특성에 따른 추천이며 모델을 자동 변경하지 않는다.
- 근거: [OpenAI 공식 모델 안내](https://learn.chatgpt.com/docs/models?surface=web). Sol은 장시간 코드 작업, Astra는 가장 어려운 작업에 권장되며 High는 여러 단계·절충이 있는 작업에 적합하다고 안내한다.

구현 구체화: 마이그레이션은 V202611051100, ADR은 0010을 사용한다. 공개 조회는 별도 인터페이스 없이 CustomTaskService에 둔다. 컬럼 카탈로그는 회원 프로필 칼럼 전용이므로 이 변경 대상이 아니다.
