# S15P31A303-374 — 홈 공고 일정 조회 API

## 티켓·완료 기준

- 티켓: https://ssafy.atlassian.net/browse/S15P31A303-374
- 브랜치: `feat/S15P31A303-374-home-schedules`
- 완료 기준:
  - [ ] 인증된 사용자의 `GET /api/me/home/schedules` 제공. from·to 양 끝 포함 최대 31일이며 역전·초과·잘못된 입력은 400.
  - [ ] 관심 지역의 접수 예정·접수 중 공고는 접수 시작·마감만 포함.
  - [ ] 내 진행 중 신청 공고는 지역과 무관하게 모든 FIXED 일정 포함.
  - [ ] 현재 버전·차수만 조회하고 TBD·INDIVIDUAL_NOTICE 날짜를 만들지 않음. 원문 시각이 없으면 null.
  - [ ] 기간은 START·END, 하루 일정은 point=null. KST asOf 및 명세 필드를 제공하고 날짜순 정렬·중복 제거.
  - [ ] A20과 동일한 5자리 region 반복 쿼리를 적용하고 A21 명세 갱신.
  - [ ] 관련 테스트·문서·리뷰·실제 머지 완료. 머지는 사람이 수행.

## 왜 필요한가

홈 달력에서 관심 지역의 신청 기회와 내가 신청한 공고의 후속 일정을 함께 확인한다.
사용자 지시에 따라 일정 포함 범위는 374 본문대로 구현한다.
252의 전체 목록·상세 API 완료는 개발 착수 조건으로 두지 않는다.

## 할 일 — 파일 단위

- `backend/src/main/java/com/oinkoink/domain/housingapplication/application/ActiveApplicationNoticeQuery.java`:
  회원 ID를 받아 진행 중인 LINKED 신청에 연결된 공고 내부 ID 집합을 반환하는 공개 조회 계약을 추가한다.
  중복과 MANUAL 기록을 제외하며, UNKNOWN을 포함한다. A22와 동일하게 CLOSED만 종료로 제외하고 CONTRACTED도 포함한다.
- `backend/src/main/java/com/oinkoink/domain/housingapplication/infrastructure/JdbcActiveApplicationNoticeQuery.java`:
  기존 `housing.housing_application_record`에서 위 계약을 구현한다. 252의 Entity·목록 응답을 선행 구현하지 않는다.
  운영 코드에서 항상 빈 집합을 반환하는 임시 구현은 사용하지 않는다.
- `backend/src/main/java/com/oinkoink/domain/notice/presentation/HomeSchedule*.java`:
  인증·날짜·지역 입력과 오류 응답, OpenAPI 계약을 구현한다.
- `backend/src/main/java/com/oinkoink/domain/notice/application/HomeSchedule*.java` 및 `notice/domain/`의 필요한 일정 규칙:
  두 조회 범위를 합쳐 기간 끝점 변환·필터·중복 제거·정렬·응답 조립을 구현한다.
  같은 event 코드라는 이유로 서로 다른 모집 구분의 일정을 제거하지 않도록 원본 일정 식별자를 보존한다.
- `backend/src/main/java/com/oinkoink/domain/notice/infrastructure/`:
  기존 지역·접수 상태·현재 버전 판정과 일정 조회를 재사용하고 필요한 조회만 추가한다.
  신청 모듈 내부 Repository에 직접 의존하지 않고 공개 application 계약을 사용한다.
- `backend/src/test/java/com/oinkoink/domain/notice/`, `housingapplication/`:
  조회 계약을 대역으로 주입한 일정 조립 테스트와 실제 DB 조회·API 통합 테스트를 작성한다.
- `docs/api/notice-analysis-api.md`, 관련 모듈 README, `docs/result/backend/S15P31A303-374-home-schedules.md`:
  일정 범위 확정·지역 코드 전환·담당 티켓과 252가 재사용할 조회 계약을 기록한다.

## 검증 — 단계 → 확인 방법

- HTTP → 인증 누락, 날짜 형식·필수값·역전·31일/32일 경계, 지역 반복·잘못된 코드 검사.
- 일정 조립 → 관심 지역 접수 일정, 지역 밖 내 신청, FIXED/미확정, 시각 null, 기간/하루, 현재 버전 정정, 중복·동일 종류의 별개 일정, 빈 결과 검사.
- DB → 실제 신청 기록 fixture로 회원 간 격리·진행 상태·공고 ID 중복 제거 및 실제 공고 일정과의 연결 검사.
- 전체 검사 → `backend`에서 `.\gradlew.bat build` 실행. Docker/Testcontainers 등 환경 문제로 실행 불가하면 그대로 기록한다.
- 252 연결 후 → 동일 조회 계약을 통한 실제 신청 생성·상태 변경과 홈 달력의 통합 검증을 수행한다.
  252 미연결 항목은 결과 문서에 남기고 374 전체 완료로 기록하지 않는다.

## 하지 않을 것

- 252 전체 목록·상세 API, 신청 등록·상태 변경 기능 구현.
- 직접 추가 할 일, 스크랩, A20·A22 동작 변경, FE 구현.
- DB 스키마 변경, 무관한 리팩터링·의존성 추가.
- Jira 의존 링크·본문의 임의 변경, 승인 없는 커밋·push·MR, AI 머지.

## 열린 질문

- 사용자에게 추가로 결정받을 일정 포함 범위는 없음. 374 본문대로 진행한다.
- 진행 중 판별은 A22의 CLOSED 제외 규칙으로 확인했다. 구현은 계획 승인 후 진행한다.
