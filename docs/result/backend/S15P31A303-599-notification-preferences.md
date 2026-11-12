# S15P31A303-599 — 알림 받을 항목 설정 조회·수정 API

## 1. 머리말

- 티켓: [S15P31A303-599](https://ssafy.atlassian.net/browse/S15P31A303-599)
- 브랜치: `feat/S15P31A303-599-notification-preferences`
- 계획서: [알림 설정 계획](../../plan/backend/S15P31A303-599-notification-preferences.md)
- 한 줄 요약: 인증된 회원의 알림 설정을 조회하고 전체 교체한다.

## 2. 구조

- notification 모듈에 설정 API·서비스·JDBC 저장소·응답을 추가했다.
- Flyway로 회원당 한 행의 설정과 회원 삭제 cascade, backend CRUD 권한을 추가하고 권한 검사에 포함했다.
- 통합 테스트, OpenAPI 경로 검사 및 FE-BE 계약을 보완했다.

## 3. 코드

설정 행이 없으면 미선택과 세 항목 모두 false를 반환한다. 저장된 행의 존재는 선택 완료를 뜻하므로 명시적으로 모두 끈 상태와 구별된다. 회원 식별자는 인증 정보에서만 가져온다. PostgreSQL upsert와 회원 기본키로 동시 최초 저장도 한 행을 유지하며 마지막에 반영된 전체 값을 따른다. 계정 삭제는 외래키 cascade로 설정을 삭제한다.

가독성 검토: 세 필드의 이름을 API부터 SQL까지 일치시키고 미선택 생성과 저장 경로를 분리했다. boolean 위치 인자 세 개를 전달하는 비용이 남지만 이 작은 계약에 별도 입력 타입을 추가하지 않았다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| `backend/.\gradlew.bat build` | 통과. 컴파일·정적 검사·스타일 및 전체 테스트 수행. PostgreSQL Testcontainers에서 기본값·저장·회원 격리·입력 오류·미인증·삭제 cascade·동시 저장·Flyway 및 DB 역할 권한 확인 |
| 첫 `build` | 1,370개 테스트 중 OpenAPI 경로 수 검사 1건 실패. 새 경로와 GET·PUT 확인을 반영한 뒤 전체 build 재실행 성공 |
| `bootTestRun` 및 HTTP 요청 (`Invoke-RestMethod`, `Invoke-WebRequest`) | 임시 PostgreSQL에서 로그인 후 미선택 기본값, 세 항목 저장·재조회 성공. 필수 항목 누락은 400 `VALIDATION_FAILED`, 미인증은 401 `UNAUTHORIZED`. 확인 후 서버 종료 |
| `git diff --check` | 통과 |
| `git ls-remote origin refs/heads/develop` | 검증 전 `342c393855296972442de951ea4489b9ef3077ed` 확인, 작업 브랜치에 반영 |

- 생략·실행 불가 항목과 이유: 없음.
- 선행 !358은 CI 성공 후 머지된 것을 확인하고 develop에 포함했다. 이후 develop이 `459a430f`로 갱신되어 커밋 승인 후 최신 반영과 재검증이 필요하다.

## 5. 남은 것·위험

- 미충족 완료 기준: 없음. DB 변경의 담당자 승인을 포함한 머지 조건은 아직 충족하지 않았다.
- 공고 변경 설정은 보관만 하며 발송 조건과 실제 푸시 발송은 후속 작업이다.
- 전달 상태: 커밋·push·MR·머지 전. 커밋과 push·MR은 각각 별도 사용자 승인이 필요하다.
