# S15P31A303-838 — 시연 연습용 QA 계정 qx08~qx26 추가하고 시연 시작 상태로 맞추기

## 1. 머리말

- 티켓: [S15P31A303-838](https://ssafy.atlassian.net/browse/S15P31A303-838)
- 브랜치: `chore/S15P31A303-838-more-qa-accounts`
- 계획서: [S15P31A303-838-more-qa-accounts.md](../../plan/backend/S15P31A303-838-more-qa-accounts.md)
- 한 줄 요약: 시연 연습용 QA 계정 qx08~qx26(23개)을 새 마이그레이션으로 더하고, README 계정 표와 시연 대본 계정 표에 적었다. 배포 뒤 시드로 시작 상태를 맞춘다.

## 2. 구조

| 파일 | 바뀐 것 |
| --- | --- |
| `backend/src/main/resources/db/migration/V202611161130__seed_qx08_to_qx26_accounts.sql` | 새 파일. `member` 23행(BCrypt 해시)과 `member_term_agreement`(SERVICE · PRIVACY · SENSITIVE) 69행 |
| `backend/src/main/resources/db/migration/README.md` | 계정 표에 qx08~qx26(용도 「QA(시연 연습)」) 23줄, 설명에 새 파일 |
| `docs/demo/scenario-1118.md` | 「계정 나누기」 표에 qx08~qx26 줄, 이미 쓴 계정(qx10 · qx13 · qx11) 메모, 세팅 명령에 qx08~qx26 |

## 3. 코드

- 마이그레이션은 qx16~qx24 파일(`V202611111751`)과 같은 모양이다. `kakao_subject`는 `test-login:qaNN`(NOT NULL · UNIQUE라 카카오 회원 번호와 겹치지 않는 값), 민감정보 동의 버전 2026-11-01, 온보딩 미완료(`profile_completed_at` NULL)로 시작한다. 파일 이름의 시각은 만든 시각(11/16 11:30)이고 develop의 마지막 마이그레이션(`V202611141900`)보다 뒤다.
- 비밀번호는 기존처럼 `qa-` + 16진 8자리를 계정마다 새로 만들었다(Node `crypto.randomBytes`). 해시는 백엔드가 쓰는 `BCryptPasswordEncoder`(spring-security-crypto 7.1.2, cost 10)로 만들었다. 비밀번호 원문은 README 표에만 있고 화면 · 로그에 찍지 않았다.
- 만드는 중에 Java가 해시 파일을 Windows 줄바꿈(CRLF)으로 써서 해시 끝에 `\r`가 붙은 채 마이그레이션에 들어간 것을 확인 단계에서 찾았다(`matches` 1/23). `\r`를 지운 뒤 다시 확인해 23/23이 됐다.
- 시드 스크립트는 고치지 않았다. 아이디를 인자로 받아 README 표에서 비밀번호를 읽는다.

## 4. 검증 결과

| 명령·확인 방법 | 결과 |
| --- | --- |
| 생성 직후 `BCryptPasswordEncoder.matches`(비밀번호 ↔ 해시) | 23/23, 모두 `$2a$10$` |
| 마이그레이션 파일의 해시 ↔ 생성한 비밀번호 | 23/23(`\r` 제거 뒤) |
| README 표의 비밀번호 ↔ 마이그레이션 해시(시드가 읽는 값) | 23/23 |
| `git diff --check` | 통과 |
| `.\gradlew.bat test`(backend, `FlywayMigrationTest` 포함, 11/16 1차) | BUILD FAILED. 1,732개 중 541개 실패 — 모두 스프링 컨텍스트를 못 띄운 것이고 원인은 「Could not find a valid Docker environment」(PC에 Docker Desktop이 꺼져 있어 Testcontainers PostgreSQL을 못 띄움). 이번 변경과 무관 |
| `.\gradlew.bat test`(backend, Docker Desktop 켠 뒤 11/16 2차) | BUILD SUCCESSFUL(10분 25초). 1,732개 통과 · 실패 0 · 건너뜀 0. 새 파일까지 적용하는 `FlywayMigrationTest` 통과 |
| 마이그레이션 규칙 대조(`db/migration/README.md`) | 파일 이름 `V<yyyyMMddHHmm>__<영문 소문자·밑줄>` 맞음. 머지된 파일은 안 고침. 11/16 develop(`f64db2c2`)의 마지막 마이그레이션 `V202611141900`보다 뒤 |

- 배포 뒤 시드 실행과 DB 확인은 머지 · 배포 뒤에 한다(아래 남은 것).

## 5. 남은 것·위험

- 미충족 완료 기준: 배포 뒤 시드를 돌려 qx08~qx26이 qx23 · qx24과 같은 시작 상태인지 개발 DB에서 확인하기.
- 위험:
  - DB 마이그레이션이라 머지 전에 BE 담당자(석호님) 승인이 필요하다.
  - README에 테스트 계정 비밀번호가 평문으로 있다(기존 qx15~qx24과 같은 방식, 개발 서버 테스트 계정 전용).
  - 다른 브랜치가 이 파일보다 앞선 시각의 마이그레이션을 늦게 머지하면 Flyway 순서 검사에 걸릴 수 있다. 머지 직전 develop의 마지막 마이그레이션 시각을 다시 본다.
- 전달 상태: 커밋 전.
